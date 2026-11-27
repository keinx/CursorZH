package patcher

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

const (
	// HookMarker uniquely identifies CursorZH's single-line conditional ESM boot hook in out/main.js.
	HookMarker = "__CURSORZH_BOOT_HOOK__"
	// HookLine is prepended to resources/app/out/main.js.
	// It is a complete no-op unless CURSORZH_HOOK is set by CursorZH, so launching original Cursor stays pure English.
	HookLine = `import { createRequire as __czhCR } from "node:module"; if (process.env.CURSORZH_HOOK) { try { __czhCR(import.meta.url)(process.env.CURSORZH_HOOK); } catch (_) {} } // __CURSORZH_BOOT_HOOK__`
)

// MainJSPath resolves Cursor's resources/app/out/main.js path from its executable path.
func MainJSPath(exePath string) string {
	return mainJSPathForOS(exePath, runtime.GOOS)
}

func mainJSPathForOS(exePath, goos string) string {
	if goos == "darwin" {
		// exePath is <App>.app/Contents/MacOS/Cursor -> <App>.app/Contents/Resources/app/out/main.js
		contentsDir := filepath.Dir(filepath.Dir(exePath))
		return filepath.Join(contentsDir, "Resources", "app", "out", "main.js")
	}
	// Windows: <InstallDir>/Cursor.exe -> <InstallDir>/resources/app/out/main.js
	return filepath.Join(filepath.Dir(exePath), "resources", "app", "out", "main.js")
}

// EnsureBootHook ensures out/main.js contains CursorZH's single-line conditional boot hook.
// If already present, it returns (false, nil) with zero disk writes.
// If Cursor auto-updated and overwrote out/main.js, it refreshes the clean backup and re-applies the 1-line hook.
func EnsureBootHook(mainJSPath string) (patched bool, err error) {
	raw, err := os.ReadFile(mainJSPath)
	if err != nil {
		return false, fmt.Errorf("read %s: %w", mainJSPath, err)
	}

	if bytes.Contains(raw, []byte(HookMarker)) {
		return false, nil
	}

	// Save a clean backup of the official main.js (refreshed whenever Cursor updates).
	bakPath := mainJSPath + ".cursorzh.bak"
	_ = os.WriteFile(bakPath, raw, 0o644)

	// Preserve optional UTF-8 BOM and/or line-1 shebang (#!) so out/main.js remains valid JS.
	var prefix []byte
	rest := raw
	if bytes.HasPrefix(rest, []byte{0xEF, 0xBB, 0xBF}) {
		prefix = append(prefix, rest[:3]...)
		rest = rest[3:]
	}
	if bytes.HasPrefix(rest, []byte("#!")) {
		if nl := bytes.IndexByte(rest, '\n'); nl >= 0 {
			prefix = append(prefix, rest[:nl+1]...)
			rest = rest[nl+1:]
		}
	}

	var buf bytes.Buffer
	buf.Grow(len(prefix) + len(HookLine) + 1 + len(rest))
	buf.Write(prefix)
	buf.WriteString(HookLine)
	buf.WriteByte('\n')
	buf.Write(rest)

	if err := writeAtomicOrDirect(mainJSPath, buf.Bytes()); err != nil {
		return false, err
	}
	return true, nil
}

// RestoreBootHook removes CursorZH's single-line boot hook from out/main.js and cleans up the backup file.
func RestoreBootHook(mainJSPath string) (restored bool, err error) {
	raw, err := os.ReadFile(mainJSPath)
	if err != nil {
		return false, fmt.Errorf("read %s: %w", mainJSPath, err)
	}

	bakPath := mainJSPath + ".cursorzh.bak"
	if !bytes.Contains(raw, []byte(HookMarker)) {
		_ = os.Remove(bakPath)
		return false, nil
	}

	// Strip only the line containing HookMarker so even if Cursor updated, we never restore a stale backup.
	// Preserve a leading UTF-8 BOM if HookLine was inserted immediately after the BOM.
	bom := []byte{0xEF, 0xBB, 0xBF}
	hasBOM := bytes.HasPrefix(raw, bom)
	body := raw
	if hasBOM {
		body = raw[3:]
	}
	lines := strings.Split(string(body), "\n")
	out := make([]string, 0, len(lines))
	for _, line := range lines {
		if strings.Contains(line, HookMarker) {
			continue
		}
		out = append(out, line)
	}
	cleaned := []byte(strings.Join(out, "\n"))
	if hasBOM {
		cleaned = append(bom, cleaned...)
	}

	if err := writeAtomicOrDirect(mainJSPath, cleaned); err != nil {
		return false, err
	}
	_ = os.Remove(bakPath)
	return true, nil
}

// IsPermissionError reports whether err is caused by insufficient filesystem write permissions.
func IsPermissionError(err error) bool {
	return err != nil && (os.IsPermission(err) || errors.Is(err, os.ErrPermission))
}

func writeAtomicOrDirect(target string, data []byte) error {
	tmp := fmt.Sprintf("%s.%d.cursorzh.tmp", target, os.Getpid())
	if err := os.WriteFile(tmp, data, 0o644); err == nil {
		if err := os.Rename(tmp, target); err == nil {
			return nil
		}
		_ = os.Remove(tmp)
	}
	// Fallback to direct overwrite (handles certain Windows ACL / replace behaviors cleanly).
	return os.WriteFile(target, data, 0o644)
}
