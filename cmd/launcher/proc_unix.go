//go:build !windows

package main

import (
	"os/exec"
	"syscall"
)

func prepareCmd(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{
		Setpgid: true,
	}
}

func shellCommand(command string) *exec.Cmd {
	cmd := exec.Command("sh", "-c", command)
	prepareCmd(cmd)
	return cmd
}

func killProcessTree(pid int32) error {
	if pid <= 0 {
		return nil
	}
	// Kill entire process group first; fall back to single process.
	if err := syscall.Kill(-int(pid), syscall.SIGKILL); err != nil {
		return syscall.Kill(int(pid), syscall.SIGKILL)
	}
	return nil
}

func exeName(name string) string {
	return name
}
