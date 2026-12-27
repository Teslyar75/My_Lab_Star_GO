package main

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const (
	StateStopped  = "stopped"
	StateStarting = "starting"
	StateRunning  = "running"
	StateStopping = "stopping"
	StateError    = "error"
)

type ServiceStatus struct {
	State   string `json:"state"`
	PID     int32  `json:"pid"`
	URL     string `json:"url,omitempty"`
	Error   string `json:"error,omitempty"`
	Message string `json:"message,omitempty"`
}

type StatusResponse struct {
	DBMode     string        `json:"dbMode"`
	Server     ServiceStatus `json:"server"`
	Web        ServiceStatus `json:"web"`
	Mobile     ServiceStatus `json:"mobile"`
	BackendDir string        `json:"backendDir"`
	WebDir     string        `json:"webDir"`
	MobileDir  string        `json:"mobileDir"`
}

type managedProc struct {
	status ServiceStatus
	cmd    *exec.Cmd
	gen    uint64
}

type Manager struct {
	backendDir string
	webDir     string
	mobileDir  string
	logs       *LogStore

	mu     sync.Mutex
	dbMode string
	server managedProc
	web    managedProc
	mobile managedProc

	serverStartMu sync.Mutex
}

var expoURLRegex = regexp.MustCompile(`exp://[^\s]+`)

func NewManager(backendDir, webDir, mobileDir string, logs *LogStore) *Manager {
	return &Manager{
		backendDir: backendDir,
		webDir:     webDir,
		mobileDir:  mobileDir,
		logs:       logs,
		dbMode:     "sqlite",
		server:     managedProc{status: ServiceStatus{State: StateStopped}},
		web:        managedProc{status: ServiceStatus{State: StateStopped}},
		mobile:     managedProc{status: ServiceStatus{State: StateStopped}},
	}
}

func (m *Manager) Status() StatusResponse {
	m.mu.Lock()
	defer m.mu.Unlock()
	return StatusResponse{
		DBMode:     m.dbMode,
		Server:     m.server.status,
		Web:        m.web.status,
		Mobile:     m.mobile.status,
		BackendDir: m.backendDir,
		WebDir:     m.webDir,
		MobileDir:  m.mobileDir,
	}
}

func (m *Manager) ManagedPIDs() (int32, []int32) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var serverPID int32
	if m.server.status.PID > 0 && (m.server.status.State == StateRunning || m.server.status.State == StateStarting) {
		serverPID = m.server.status.PID
	}
	var apps []int32
	if m.web.status.PID > 0 && (m.web.status.State == StateRunning || m.web.status.State == StateStarting) {
		apps = append(apps, m.web.status.PID)
	}
	if m.mobile.status.PID > 0 && (m.mobile.status.State == StateRunning || m.mobile.status.State == StateStarting) {
		apps = append(apps, m.mobile.status.PID)
	}
	return serverPID, apps
}

func (m *Manager) SetDBMode(mode string) error {
	mode = strings.ToLower(strings.TrimSpace(mode))
	if mode != "sqlite" && mode != "postgres" {
		return errors.New("неверный режим базы данных: выберите sqlite или postgres")
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.server.status.State == StateRunning || m.server.status.State == StateStarting {
		return errors.New("остановите сервер перед переключением базы данных")
	}
	m.dbMode = mode
	return nil
}

func (m *Manager) ToggleApp(name string) (string, error) {
	m.mu.Lock()
	var st string
	switch name {
	case "web":
		st = m.web.status.State
	case "mobile":
		st = m.mobile.status.State
	default:
		m.mu.Unlock()
		return "", fmt.Errorf("неизвестное приложение: %s", name)
	}
	m.mu.Unlock()

	if st == StateRunning || st == StateStarting {
		m.StopApp(name)
		return "stopped", nil
	}

	switch name {
	case "web":
		go m.startWebAsync()
	case "mobile":
		go m.startMobileAsync()
	}
	return "starting", nil
}

func (m *Manager) EnsureServer() error {
	m.serverStartMu.Lock()
	defer m.serverStartMu.Unlock()

	m.mu.Lock()
	if m.server.status.State == StateRunning {
		m.mu.Unlock()
		return nil
	}
	dbMode := m.dbMode
	m.server.gen++
	gen := m.server.gen
	m.server.status = ServiceStatus{
		State:   StateStarting,
		Message: "Запускается...",
	}
	m.mu.Unlock()

	envMap := loadEnvMap(filepath.Join(m.backendDir, ".env"))
	if envMap["PORT"] == "" {
		envMap["PORT"] = "8080"
	}
	if envMap["MEDIA_DIR"] == "" {
		envMap["MEDIA_DIR"] = "./media"
	}
	if envMap["ADMIN_EMAILS"] == "" {
		envMap["ADMIN_EMAILS"] = "admin@example.com,test@example.com"
	}

	if dbMode == "sqlite" {
		envMap["DB_DRIVER"] = "sqlite"
		if envMap["SQLITE_PATH"] == "" {
			envMap["SQLITE_PATH"] = "./data/my_lab_star.db"
		}
		delete(envMap, "DATABASE_URL")
	} else {
		envMap["DB_DRIVER"] = "postgres"
		if envMap["DATABASE_URL"] == "" {
			envMap["DATABASE_URL"] = "postgres://lobstars:lobstars@localhost:5432/lobstars?sslmode=disable"
		}
	}

	envSlice := mapToEnvSlice(envMap)
	port := envMap["PORT"]

	if dbMode == "sqlite" {
		dbFile := envMap["SQLITE_PATH"]
		if !filepath.IsAbs(dbFile) {
			dbFile = filepath.Join(m.backendDir, dbFile)
		}
		if _, err := os.Stat(dbFile); os.IsNotExist(err) {
			m.logs.Append("server", "База SQLite не найдена — выполняется первичная инициализация (seed)...")
			seedCmd := m.buildGoBinaryOrRun("my-lab-star-seed", "./cmd/seed")
			seedCmd.Dir = m.backendDir
			seedCmd.Env = envSlice
			if err := m.runAndStream(seedCmd, "server"); err != nil {
				msg := fmt.Sprintf("Ошибка seed: %v", err)
				m.logs.Append("server", msg)
				m.setServerError(gen, msg)
				return errors.New(msg)
			}
			m.logs.Append("server", "Первичная инициализация базы завершена.")
		}
	}

	m.logs.Append("server", fmt.Sprintf("Запуск Go-сервера (режим: %s, порт: %s)...", dbMode, port))
	cmd := m.buildGoBinaryOrRun("my-lab-star-api", "./cmd/api")
	cmd.Dir = m.backendDir
	cmd.Env = envSlice

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		m.setServerError(gen, err.Error())
		return err
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		m.setServerError(gen, err.Error())
		return err
	}

	if err := cmd.Start(); err != nil {
		msg := fmt.Sprintf("Не удалось запустить сервер: %v", err)
		m.logs.Append("server", msg)
		m.setServerError(gen, msg)
		return errors.New(msg)
	}

	pid := int32(cmd.Process.Pid)
	m.mu.Lock()
	if m.server.gen != gen {
		m.mu.Unlock()
		_ = killProcessTree(pid)
		return errors.New("запуск сервера отменён")
	}
	m.server.cmd = cmd
	m.server.status.PID = pid
	m.mu.Unlock()

	go m.streamOutput("server", stdout, nil)
	go m.streamOutput("server", stderr, nil)

	exitCh := make(chan error, 1)
	go func() {
		waitErr := cmd.Wait()
		exitCh <- waitErr
		m.mu.Lock()
		defer m.mu.Unlock()
		if m.server.gen == gen {
			wasStopping := m.server.status.State == StateStopping
			m.server.cmd = nil
			m.server.status.PID = 0
			if wasStopping {
				m.server.status.State = StateStopped
				m.server.status.URL = ""
				m.server.status.Error = ""
				m.server.status.Message = ""
			} else {
				m.server.status.State = StateStopped
				if waitErr != nil {
					m.server.status.Error = fmt.Sprintf("Сервер завершился: %v", waitErr)
				}
			}
		}
	}()

	healthURL := fmt.Sprintf("http://127.0.0.1:%s/health", port)
	if err := waitForHTTP(healthURL, 45*time.Second, exitCh); err != nil {
		msg := fmt.Sprintf("Сервер не ответил на /health: %v", err)
		m.logs.Append("server", msg)
		_ = killProcessTree(pid)
		m.setServerError(gen, msg)
		return errors.New(msg)
	}

	m.mu.Lock()
	if m.server.gen == gen && m.server.status.State == StateStarting {
		m.server.status.State = StateRunning
		m.server.status.URL = fmt.Sprintf("http://localhost:%s", port)
		m.server.status.Error = ""
		m.server.status.Message = ""
	}
	m.mu.Unlock()
	m.logs.Append("server", fmt.Sprintf("Go-сервер готов на http://localhost:%s", port))
	return nil
}

func (m *Manager) startWebAsync() {
	m.mu.Lock()
	if m.web.status.State == StateRunning || m.web.status.State == StateStarting {
		m.mu.Unlock()
		return
	}
	m.web.gen++
	gen := m.web.gen
	m.web.status = ServiceStatus{
		State:   StateStarting,
		Message: "Запускается...",
	}
	m.mu.Unlock()

	if _, err := os.Stat(m.webDir); err != nil {
		msg := fmt.Sprintf("Папка веб-версии не найдена: %s", m.webDir)
		m.logs.Append("web", msg)
		m.setAppError("web", gen, msg)
		return
	}

	if err := m.EnsureServer(); err != nil {
		m.setAppError("web", gen, "Ошибка запуска сервера: "+err.Error())
		return
	}

	if !m.isGenActive("web", gen) {
		return
	}

	if _, err := os.Stat(filepath.Join(m.webDir, "node_modules")); os.IsNotExist(err) {
		m.logs.Append("web", "Папка node_modules не найдена — выполняется npm install...")
		m.setAppMessage("web", gen, "Установка зависимостей (npm install)...")
		installCmd := shellCommand("npm install")
		installCmd.Dir = m.webDir
		if err := m.runAndStream(installCmd, "web"); err != nil {
			msg := fmt.Sprintf("Ошибка npm install: %v", err)
			m.logs.Append("web", msg)
			m.setAppError("web", gen, msg)
			return
		}
	}

	if !m.isGenActive("web", gen) {
		return
	}

	m.logs.Append("web", "Запуск веб-версии (npm run dev)...")
	m.setAppMessage("web", gen, "Запускается Vite...")
	cmd := shellCommand("npm run dev")
	cmd.Dir = m.webDir

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		m.setAppError("web", gen, err.Error())
		return
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		m.setAppError("web", gen, err.Error())
		return
	}

	if err := cmd.Start(); err != nil {
		msg := fmt.Sprintf("Не удалось запустить веб-версию: %v", err)
		m.logs.Append("web", msg)
		m.setAppError("web", gen, msg)
		return
	}

	pid := int32(cmd.Process.Pid)
	m.mu.Lock()
	if m.web.gen != gen {
		m.mu.Unlock()
		_ = killProcessTree(pid)
		return
	}
	m.web.cmd = cmd
	m.web.status.PID = pid
	m.mu.Unlock()

	go m.streamOutput("web", stdout, nil)
	go m.streamOutput("web", stderr, nil)

	exitCh := make(chan error, 1)
	go func() {
		waitErr := cmd.Wait()
		exitCh <- waitErr
		m.mu.Lock()
		defer m.mu.Unlock()
		if m.web.gen == gen {
			wasStopping := m.web.status.State == StateStopping
			m.web.cmd = nil
			m.web.status.PID = 0
			m.web.status.State = StateStopped
			m.web.status.URL = ""
			m.web.status.Message = ""
			if !wasStopping && waitErr != nil {
				m.web.status.Error = fmt.Sprintf("Процесс завершился: %v", waitErr)
			}
		}
	}()

	if err := waitForHTTP("http://127.0.0.1:5173", 45*time.Second, exitCh); err != nil {
		msg := fmt.Sprintf("Веб-версия не ответила на порту 5173: %v", err)
		m.logs.Append("web", msg)
		_ = killProcessTree(pid)
		m.setAppError("web", gen, msg)
		return
	}

	m.mu.Lock()
	if m.web.gen == gen && m.web.status.State == StateStarting {
		m.web.status.State = StateRunning
		m.web.status.URL = "http://localhost:5173"
		m.web.status.Error = ""
		m.web.status.Message = ""
	}
	m.mu.Unlock()

	m.logs.Append("web", "Веб-версия запущена: http://localhost:5173")
	openURL("http://localhost:5173")
}

func (m *Manager) startMobileAsync() {
	m.mu.Lock()
	if m.mobile.status.State == StateRunning || m.mobile.status.State == StateStarting {
		m.mu.Unlock()
		return
	}
	m.mobile.gen++
	gen := m.mobile.gen
	m.mobile.status = ServiceStatus{
		State:   StateStarting,
		Message: "Запускается...",
	}
	m.mu.Unlock()

	if _, err := os.Stat(m.mobileDir); err != nil {
		msg := fmt.Sprintf("Папка мобильного приложения не найдена: %s", m.mobileDir)
		m.logs.Append("mobile", msg)
		m.setAppError("mobile", gen, msg)
		return
	}

	if err := m.EnsureServer(); err != nil {
		m.setAppError("mobile", gen, "Ошибка запуска сервера: "+err.Error())
		return
	}

	if !m.isGenActive("mobile", gen) {
		return
	}

	if _, err := os.Stat(filepath.Join(m.mobileDir, "node_modules")); os.IsNotExist(err) {
		m.logs.Append("mobile", "Папка node_modules не найдена — выполняется npm install...")
		m.setAppMessage("mobile", gen, "Установка зависимостей (npm install)...")
		installCmd := shellCommand("npm install")
		installCmd.Dir = m.mobileDir
		if err := m.runAndStream(installCmd, "mobile"); err != nil {
			msg := fmt.Sprintf("Ошибка npm install: %v", err)
			m.logs.Append("mobile", msg)
			m.setAppError("mobile", gen, msg)
			return
		}
	}

	if !m.isGenActive("mobile", gen) {
		return
	}

	m.logs.Append("mobile", "Запуск мобильного приложения (npx expo start)...")
	m.setAppMessage("mobile", gen, "Запускается Expo...")
	cmd := shellCommand("npx expo start")
	cmd.Dir = m.mobileDir

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		m.setAppError("mobile", gen, err.Error())
		return
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		m.setAppError("mobile", gen, err.Error())
		return
	}

	if err := cmd.Start(); err != nil {
		msg := fmt.Sprintf("Не удалось запустить Expo: %v", err)
		m.logs.Append("mobile", msg)
		m.setAppError("mobile", gen, msg)
		return
	}

	pid := int32(cmd.Process.Pid)
	m.mu.Lock()
	if m.mobile.gen != gen {
		m.mu.Unlock()
		_ = killProcessTree(pid)
		return
	}
	m.mobile.cmd = cmd
	m.mobile.status.PID = pid
	m.mobile.status.State = StateRunning
	m.mobile.status.Error = ""
	m.mobile.status.Message = ""
	m.mu.Unlock()

	onLine := func(line string) {
		if match := expoURLRegex.FindString(line); match != "" {
			m.mu.Lock()
			if m.mobile.gen == gen && m.mobile.status.State == StateRunning {
				m.mobile.status.URL = match
			}
			m.mu.Unlock()
		}
	}
	go m.streamOutput("mobile", stdout, onLine)
	go m.streamOutput("mobile", stderr, onLine)

	go func() {
		waitErr := cmd.Wait()
		m.mu.Lock()
		defer m.mu.Unlock()
		if m.mobile.gen == gen {
			wasStopping := m.mobile.status.State == StateStopping
			m.mobile.cmd = nil
			m.mobile.status.PID = 0
			m.mobile.status.State = StateStopped
			m.mobile.status.URL = ""
			m.mobile.status.Message = ""
			if !wasStopping && waitErr != nil {
				m.mobile.status.Error = fmt.Sprintf("Expo завершился: %v", waitErr)
			}
		}
	}()
}

func (m *Manager) StopApp(name string) {
	var pid int32
	var shouldStopServer bool

	m.mu.Lock()
	switch name {
	case "web":
		m.web.gen++
		pid = m.web.status.PID
		m.web.cmd = nil
		m.web.status = ServiceStatus{State: StateStopped}
	case "mobile":
		m.mobile.gen++
		pid = m.mobile.status.PID
		m.mobile.cmd = nil
		m.mobile.status = ServiceStatus{State: StateStopped}
	}
	webActive := m.web.status.State == StateRunning || m.web.status.State == StateStarting
	mobActive := m.mobile.status.State == StateRunning || m.mobile.status.State == StateStarting
	if !webActive && !mobActive {
		shouldStopServer = true
	}
	m.mu.Unlock()

	if pid > 0 {
		m.logs.Append(name, fmt.Sprintf("Остановка процесса (PID %d)...", pid))
		_ = killProcessTree(pid)
	}
	if shouldStopServer {
		m.StopServer()
	}
}

func (m *Manager) StopServer() {
	m.mu.Lock()
	m.server.gen++
	pid := m.server.status.PID
	m.server.cmd = nil
	m.server.status = ServiceStatus{State: StateStopped}
	m.mu.Unlock()

	if pid > 0 {
		m.logs.Append("server", fmt.Sprintf("Остановка Go-сервера (PID %d)...", pid))
		_ = killProcessTree(pid)
	}
}

func (m *Manager) StopAll() {
	m.mu.Lock()
	m.web.gen++
	webPID := m.web.status.PID
	m.web.cmd = nil
	m.web.status = ServiceStatus{State: StateStopped}

	m.mobile.gen++
	mobPID := m.mobile.status.PID
	m.mobile.cmd = nil
	m.mobile.status = ServiceStatus{State: StateStopped}

	m.server.gen++
	srvPID := m.server.status.PID
	m.server.cmd = nil
	m.server.status = ServiceStatus{State: StateStopped}
	m.mu.Unlock()

	var wg sync.WaitGroup
	killAsync := func(source string, pid int32) {
		if pid <= 0 {
			return
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			m.logs.Append(source, fmt.Sprintf("Остановка процесса (PID %d)...", pid))
			_ = killProcessTree(pid)
		}()
	}
	killAsync("web", webPID)
	killAsync("mobile", mobPID)
	killAsync("server", srvPID)
	wg.Wait()
}

func (m *Manager) buildGoBinaryOrRun(binaryBase, goPkg string) *exec.Cmd {
	binPath := filepath.Join(m.backendDir, exeName(binaryBase))
	if info, err := os.Stat(binPath); err == nil && !info.IsDir() {
		cmd := exec.Command(binPath)
		prepareCmd(cmd)
		return cmd
	}
	cmd := exec.Command("go", "run", goPkg)
	prepareCmd(cmd)
	return cmd
}

func (m *Manager) runAndStream(cmd *exec.Cmd, source string) error {
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return err
	}
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		m.streamOutput(source, stdout, nil)
	}()
	go func() {
		defer wg.Done()
		m.streamOutput(source, stderr, nil)
	}()
	waitErr := cmd.Wait()
	wg.Wait()
	return waitErr
}

func (m *Manager) streamOutput(source string, r io.Reader, onLine func(string)) {
	scanner := bufio.NewScanner(r)
	buf := make([]byte, 0, 64*1024)
	scanner.Buffer(buf, 512*1024)
	for scanner.Scan() {
		line := scanner.Text()
		m.logs.Append(source, line)
		if onLine != nil {
			onLine(line)
		}
	}
}

func (m *Manager) isGenActive(name string, gen uint64) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if name == "web" {
		return m.web.gen == gen
	}
	return m.mobile.gen == gen
}

func (m *Manager) setServerError(gen uint64, msg string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.server.gen == gen {
		m.server.cmd = nil
		m.server.status = ServiceStatus{State: StateError, Error: msg}
	}
}

func (m *Manager) setAppError(name string, gen uint64, msg string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if name == "web" && m.web.gen == gen {
		m.web.cmd = nil
		m.web.status = ServiceStatus{State: StateError, Error: msg}
	}
	if name == "mobile" && m.mobile.gen == gen {
		m.mobile.cmd = nil
		m.mobile.status = ServiceStatus{State: StateError, Error: msg}
	}
}

func (m *Manager) setAppMessage(name string, gen uint64, msg string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if name == "web" && m.web.gen == gen {
		m.web.status.Message = msg
	}
	if name == "mobile" && m.mobile.gen == gen {
		m.mobile.status.Message = msg
	}
}

func waitForHTTP(url string, timeout time.Duration, exitCh <-chan error) error {
	client := &http.Client{Timeout: 1500 * time.Millisecond}
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		select {
		case err := <-exitCh:
			if err != nil {
				return fmt.Errorf("процесс завершился до готовности: %w", err)
			}
			return errors.New("процесс завершился до готовности")
		default:
		}
		resp, err := client.Get(url)
		if err == nil {
			_ = resp.Body.Close()
			if resp.StatusCode >= 200 && resp.StatusCode < 400 {
				return nil
			}
		}
		time.Sleep(300 * time.Millisecond)
	}
	return errors.New("превышено время ожидания")
}

func loadEnvMap(envFile string) map[string]string {
	m := make(map[string]string)
	if data, err := os.ReadFile(envFile); err == nil {
		for _, rawLine := range strings.Split(string(data), "\n") {
			line := strings.TrimSpace(rawLine)
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			k, v, ok := strings.Cut(line, "=")
			if !ok {
				continue
			}
			k = strings.TrimSpace(k)
			v = strings.TrimSpace(v)
			v = strings.Trim(v, `"'`)
			if k != "" {
				m[k] = v
			}
		}
	}
	for _, kv := range os.Environ() {
		k, v, ok := strings.Cut(kv, "=")
		if ok && k != "" {
			m[k] = v
		}
	}
	return m
}

func mapToEnvSlice(m map[string]string) []string {
	out := make([]string, 0, len(m))
	for k, v := range m {
		out = append(out, k+"="+v)
	}
	return out
}
