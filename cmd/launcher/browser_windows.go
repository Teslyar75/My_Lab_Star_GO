//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
)

func openAppWindow(url string) {
	edgeCandidates := []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Microsoft", "Edge", "Application", "msedge.exe"),
	}
	if p, err := exec.LookPath("msedge.exe"); err == nil {
		edgeCandidates = append([]string{p}, edgeCandidates...)
	}
	for _, bin := range edgeCandidates {
		if bin != "" {
			if _, err := os.Stat(bin); err == nil {
				cmd := exec.Command(bin, "--app="+url, "--window-size=1140,600", "--new-window")
				_ = cmd.Start()
				return
			}
		}
	}

	chromeCandidates := []string{
		filepath.Join(os.Getenv("ProgramFiles"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("LocalAppData"), "Google", "Chrome", "Application", "chrome.exe"),
	}
	if p, err := exec.LookPath("chrome.exe"); err == nil {
		chromeCandidates = append([]string{p}, chromeCandidates...)
	}
	for _, bin := range chromeCandidates {
		if bin != "" {
			if _, err := os.Stat(bin); err == nil {
				cmd := exec.Command(bin, "--app="+url, "--window-size=1140,600", "--new-window")
				_ = cmd.Start()
				return
			}
		}
	}

	openURL(url)
}

func openURL(url string) {
	cmd := exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	prepareCmd(cmd)
	_ = cmd.Start()
}
