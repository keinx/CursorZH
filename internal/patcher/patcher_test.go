package patcher

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMainJSPathForOS(t *testing.T) {
	win := mainJSPathForOS(filepath.Join("D:", "Program Files", "cursor", "Cursor.exe"), "windows")
	if !strings.HasSuffix(filepath.ToSlash(win), "/resources/app/out/main.js") {
		t.Fatalf("unexpected windows main.js path: %q", win)
	}

	mac := mainJSPathForOS("/Applications/Cursor.app/Contents/MacOS/Cursor", "darwin")
	if !strings.HasSuffix(filepath.ToSlash(mac), "/Cursor.app/Contents/Resources/app/out/main.js") {
		t.Fatalf("unexpected darwin main.js path: %q", mac)
	}
}

func TestEnsureAndRestoreBootHook(t *testing.T) {
	dir := t.TempDir()
	mainJS := filepath.Join(dir, "main.js")
	orig := "import * as fs from 'fs';\nconsole.log('cursor main');\n"
	if err := os.WriteFile(mainJS, []byte(orig), 0o644); err != nil {
		t.Fatal(err)
	}

	// First call patches main.js and creates backup.
	patched, err := EnsureBootHook(mainJS)
	if err != nil || !patched {
		t.Fatalf("first EnsureBootHook: patched=%v err=%v", patched, err)
	}
	got, _ := os.ReadFile(mainJS)
	if !strings.Contains(string(got), HookMarker) || !strings.HasSuffix(string(got), orig) {
		t.Fatalf("unexpected patched content: %q", string(got))
	}
	if _, err := os.Stat(mainJS + ".cursorzh.bak"); err != nil {
		t.Fatalf("expected backup file to exist: %v", err)
	}

	// Second call is idempotent (no-op).
	patched2, err := EnsureBootHook(mainJS)
	if err != nil || patched2 {
		t.Fatalf("second EnsureBootHook should be no-op: patched=%v err=%v", patched2, err)
	}

	// Restore removes the 1-line hook and returns exact original bytes.
	restored, err := RestoreBootHook(mainJS)
	if err != nil || !restored {
		t.Fatalf("RestoreBootHook: restored=%v err=%v", restored, err)
	}
	after, _ := os.ReadFile(mainJS)
	if string(after) != orig {
		t.Fatalf("restored content mismatch:\ngot:  %q\nwant: %q", string(after), orig)
	}
	if _, err := os.Stat(mainJS + ".cursorzh.bak"); !os.IsNotExist(err) {
		t.Fatalf("expected backup file to be removed after restore")
	}
}

func TestEnsureAndRestoreBootHookWithBOMAndShebang(t *testing.T) {
	dir := t.TempDir()
	mainJS := filepath.Join(dir, "main.js")
	orig := "\xEF\xBB\xBF#!/usr/bin/env node\nimport 'electron';\n"
	if err := os.WriteFile(mainJS, []byte(orig), 0o644); err != nil {
		t.Fatal(err)
	}

	patched, err := EnsureBootHook(mainJS)
	if err != nil || !patched {
		t.Fatalf("EnsureBootHook failed: patched=%v err=%v", patched, err)
	}
	gotBytes, _ := os.ReadFile(mainJS)
	got := string(gotBytes)
	if !strings.HasPrefix(got, "\xEF\xBB\xBF#!/usr/bin/env node\n") {
		t.Fatalf("expected BOM + shebang to remain on line 1, got: %q", got)
	}
	if !strings.Contains(got, HookMarker) {
		t.Fatalf("expected HookMarker in patched file")
	}

	restored, err := RestoreBootHook(mainJS)
	if err != nil || !restored {
		t.Fatalf("RestoreBootHook failed: restored=%v err=%v", restored, err)
	}
	after, _ := os.ReadFile(mainJS)
	if string(after) != orig {
		t.Fatalf("restored content mismatch:\ngot:  %q\nwant: %q", string(after), orig)
	}

	// BOM-only (without shebang) must also round-trip cleanly.
	bomOrig := "\xEF\xBB\xBFimport 'electron';\n"
	if err := os.WriteFile(mainJS, []byte(bomOrig), 0o644); err != nil {
		t.Fatal(err)
	}
	if patched, err := EnsureBootHook(mainJS); err != nil || !patched {
		t.Fatalf("BOM-only EnsureBootHook failed: patched=%v err=%v", patched, err)
	}
	if restored, err := RestoreBootHook(mainJS); err != nil || !restored {
		t.Fatalf("BOM-only RestoreBootHook failed: restored=%v err=%v", restored, err)
	}
	bomAfter, _ := os.ReadFile(mainJS)
	if string(bomAfter) != bomOrig {
		t.Fatalf("BOM-only restore mismatch:\ngot:  %q\nwant: %q", string(bomAfter), bomOrig)
	}
}
