package locator

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
)

var ErrNotFound = errors.New("Cursor not found")

type Config struct {
	CursorExe string `json:"cursor_exe"`
}

func LoadConfig(configPath string) (string, error) {
	data, err := os.ReadFile(configPath)
	if err != nil {
		return "", err
	}
	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return "", err
	}
	return strings.TrimSpace(cfg.CursorExe), nil
}

func SaveConfig(configPath, exePath string) error {
	if dir := filepath.Dir(configPath); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return err
		}
	}
	data, err := json.MarshalIndent(Config{CursorExe: exePath}, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(configPath, data, 0o644)
}

// LocateCursor searches config, platform default installation paths, and platform discovery.
func LocateCursor(configPath string) (string, error) {
	if configPath != "" {
		if p, err := LoadConfig(configPath); err == nil {
			resolved := ResolveExecutablePath(p)
			if isFile(resolved) {
				return resolved, nil
			}
		}
	}

	for _, c := range defaultCandidates() {
		if isFile(c) {
			return c, nil
		}
	}

	if platPath := findInPlatform(); isFile(platPath) {
		return platPath, nil
	}

	return "", ErrNotFound
}

func isFile(p string) bool {
	if p == "" {
		return false
	}
	info, err := os.Stat(p)
	return err == nil && !info.IsDir()
}
