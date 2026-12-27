//go:build windows

package main

import (
	"os/exec"
	"strconv"
	"syscall"
)

const createNoWindow = 0x08000000

func prepareCmd(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CreationFlags: createNoWindow,
	}
}

func shellCommand(command string) *exec.Cmd {
	cmd := exec.Command("cmd", "/C", command)
	prepareCmd(cmd)
	return cmd
}

func killProcessTree(pid int32) error {
	if pid <= 0 {
		return nil
	}
	cmd := exec.Command("taskkill", "/T", "/F", "/PID", strconv.Itoa(int(pid)))
	prepareCmd(cmd)
	return cmd.Run()
}

func exeName(name string) string {
	return name + ".exe"
}
