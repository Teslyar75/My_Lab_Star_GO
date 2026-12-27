package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"
)

func main() {
	portFlag := flag.Int("port", 18080, "Starting HTTP port for launcher UI")
	noBrowser := flag.Bool("no-browser", false, "Do not automatically open the launcher window")
	backendFlag := flag.String("backend-dir", "", "Path to My_Lab_Star_GO backend directory")
	webFlag := flag.String("web-dir", "", "Path to Web_My_Lab_Star_GO directory")
	mobileFlag := flag.String("mobile-dir", "", "Path to mobile (Expo) directory")
	flag.Parse()

	backendDir, webDir, mobileDir := resolveDirs(*backendFlag, *webFlag, *mobileFlag)

	logs := NewLogStore(2000)
	mgr := NewManager(backendDir, webDir, mobileDir, logs)
	metrics := NewMetricsCollector(mgr, 180)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go metrics.Start(ctx)

	listener, port, err := listenAvailable(*portFlag, *portFlag+19)
	if err != nil {
		log.Fatalf("не удалось занять порт для лаунчера: %v", err)
	}

	url := fmt.Sprintf("http://127.0.0.1:%d", port)
	logs.Append("server", fmt.Sprintf("Лаунчер My_Lab_Star_GO запущен на %s", url))
	logs.Append("server", fmt.Sprintf("Папка бэкенда: %s", backendDir))
	logs.Append("server", fmt.Sprintf("Папка веба: %s", webDir))
	logs.Append("server", fmt.Sprintf("Папка мобильного: %s", mobileDir))

	srv := &http.Server{
		Handler:           newRouter(mgr, metrics, logs),
		ReadHeaderTimeout: 5 * time.Second,
	}

	go func() {
		if err := srv.Serve(listener); err != nil && err != http.ErrServerClosed {
			log.Printf("HTTP server error: %v", err)
		}
	}()

	if !*noBrowser {
		openAppWindow(url)
	}

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
	<-sigCh

	cancel()
	mgr.StopAll()
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer shutdownCancel()
	_ = srv.Shutdown(shutdownCtx)
}

func resolveDirs(backendFlag, webFlag, mobileFlag string) (string, string, string) {
	backendDir := backendFlag
	if backendDir == "" {
		if exePath, err := os.Executable(); err == nil {
			exeDir := filepath.Dir(exePath)
			if isBackendDir(exeDir) {
				backendDir = exeDir
			}
		}
	}
	if backendDir == "" {
		if cwd, err := os.Getwd(); err == nil {
			backendDir = cwd
		}
	}
	if abs, err := filepath.Abs(backendDir); err == nil {
		backendDir = abs
	}

	webDir := webFlag
	if webDir == "" {
		webDir = os.Getenv("WEB_DIR")
	}
	if webDir == "" {
		webDir = filepath.Join(backendDir, "..", "Web_My_Lab_Star_GO")
	}
	if abs, err := filepath.Abs(webDir); err == nil {
		webDir = abs
	}

	mobileDir := mobileFlag
	if mobileDir == "" {
		mobileDir = filepath.Join(backendDir, "mobile")
	}
	if abs, err := filepath.Abs(mobileDir); err == nil {
		mobileDir = abs
	}
	return backendDir, webDir, mobileDir
}

func isBackendDir(dir string) bool {
	markers := []string{
		exeName("my-lab-star-api"),
		"go.mod",
		filepath.Join("cmd", "api"),
	}
	for _, m := range markers {
		if _, err := os.Stat(filepath.Join(dir, m)); err == nil {
			return true
		}
	}
	return false
}

func listenAvailable(startPort, endPort int) (net.Listener, int, error) {
	var lastErr error
	for port := startPort; port <= endPort; port++ {
		ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
		if err == nil {
			return ln, port, nil
		}
		lastErr = err
	}
	return nil, 0, lastErr
}
