//go:build darwin

package locator

import (
	"os"
	"path/filepath"
	"strings"
)

func TargetProcessName() string {
	return "Cursor"
}

func defaultCandidates() []string {
	candidates := []string{
		"/Applications/Cursor.app/Contents/MacOS/Cursor",
	}
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		candidates = append(candidates,
			filepath.Join(home, "Applications", "Cursor.app", "Contents", "MacOS", "Cursor"),
		)
	}
	return candidates
}

func findInPlatform() string {
	return ""
}

// ResolveExecutablePath converts a selected macOS .app bundle path into its inner Mach-O executable.
func ResolveExecutablePath(p string) string {
	p = strings.TrimSpace(strings.TrimRight(p, "/"))
	if p == "" {
		return ""
	}
	if strings.HasSuffix(strings.ToLower(p), ".app") {
		cand := filepath.Join(p, "Contents", "MacOS", "Cursor")
		if isFile(cand) {
			return cand
		}
		// Fallback: pick first regular executable inside Contents/MacOS.
		macosDir := filepath.Join(p, "Contents", "MacOS")
		if entries, err := os.ReadDir(macosDir); err == nil {
			for _, e := range entries {
				if e.IsDir() {
					continue
				}
				full := filepath.Join(macosDir, e.Name())
				if info, statErr := os.Stat(full); statErr == nil && (info.Mode()&0o111) != 0 {
					return full
				}
			}
		}
	}
	return p
}
