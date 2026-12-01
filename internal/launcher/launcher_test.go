package launcher

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"cursor-zh/assets"
)

func TestBuildLaunchArgs(t *testing.T) {
	got := BuildLaunchArgs([]string{"."})
	if len(got) != 2 || got[0] != "--locale=zh-cn" || got[1] != "." {
		t.Fatalf("unexpected default launch args: %v", got)
	}

	custom := BuildLaunchArgs([]string{"--locale=en", "."})
	if len(custom) != 2 || custom[0] != "--locale=en" || custom[1] != "." {
		t.Fatalf("should preserve caller --locale, got: %v", custom)
	}
}

func TestIsLocalizedInstanceRunning(t *testing.T) {
	dir := t.TempDir()
	running := []uint32{100, 4242, 9000}

	if IsLocalizedInstanceRunning(dir, running) {
		t.Fatal("missing marker should not be treated as localized")
	}

	marker := filepath.Join(dir, "active.json")
	if err := os.WriteFile(marker, []byte(`{"pid":4242}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if !IsLocalizedInstanceRunning(dir, running) {
		t.Fatal("marker PID among running PIDs should be treated as localized")
	}
	if IsLocalizedInstanceRunning(dir, []uint32{100, 9000}) {
		t.Fatal("stale marker PID should not be treated as localized")
	}

	if err := os.WriteFile(marker, []byte(`{"pid":`), 0o644); err != nil {
		t.Fatal(err)
	}
	if IsLocalizedInstanceRunning(dir, running) {
		t.Fatal("corrupted marker should not be treated as localized")
	}
}

func TestSyncRuntimeFilesAndExternalOverride(t *testing.T) {
	dir := t.TempDir()
	rtDir := filepath.Join(dir, "runtime")
	extDict := filepath.Join(dir, "dict_zh_cn.json")

	override := `{"exact":{"Settings":"自定义设置","Custom Key":"自定义项"},"menus":{"File":"自定义文件"}}`
	if err := os.WriteFile(extDict, []byte(override), 0o644); err != nil {
		t.Fatal(err)
	}

	paths, err := SyncRuntimeFiles(rtDir, extDict)
	if err != nil {
		t.Fatalf("SyncRuntimeFiles failed: %v", err)
	}

	dictBytes, err := os.ReadFile(paths.DictPath)
	if err != nil {
		t.Fatalf("read merged dict: %v", err)
	}
	var merged Dictionary
	if err := json.Unmarshal(dictBytes, &merged); err != nil {
		t.Fatalf("unmarshal merged dict: %v", err)
	}

	if merged.Exact["Settings"] != "自定义设置" {
		t.Fatalf("expected override for Settings, got %q", merged.Exact["Settings"])
	}
	if merged.Exact["Custom Key"] != "自定义项" {
		t.Fatalf("expected new key Custom Key, got %q", merged.Exact["Custom Key"])
	}
	if merged.Menus["New Agent"] != "新建智能体" {
		t.Fatalf("expected built-in menu key preserved, got %q", merged.Menus["New Agent"])
	}
	if merged.Exact["Cloud Agents"] != "云端智能体" {
		t.Fatalf("expected built-in exact key preserved, got %q", merged.Exact["Cloud Agents"])
	}
	if merged.Menus["File"] != "自定义文件" {
		t.Fatalf("expected menu override for File, got %q", merged.Menus["File"])
	}
	if _, err := os.Stat(paths.VscodeLangPackPath); err != nil {
		t.Fatalf("expected vscode language pack to exist: %v", err)
	}

	// Second call should hit cache cleanly without modifying timestamps.
	info1, _ := os.Stat(paths.VscodeLangPackPath)
	if _, err := SyncRuntimeFiles(rtDir, extDict); err != nil {
		t.Fatalf("second SyncRuntimeFiles failed: %v", err)
	}
	info2, _ := os.Stat(paths.VscodeLangPackPath)
	if !info1.ModTime().Equal(info2.ModTime()) {
		t.Fatalf("expected cached file not to be rewritten")
	}
}

func TestEnsureLanguagePackRegistered(t *testing.T) {
	dir := t.TempDir()
	cursorDataDir := filepath.Join(dir, "Cursor")
	packPath := filepath.Join(dir, "vscode_zh_cn.json")
	if err := os.WriteFile(packPath, []byte(`{"contents":{"vs/test":{"k":"测试"}}}`), 0o644); err != nil {
		t.Fatal(err)
	}

	// 1. Fresh registration creates languagepacks.json with zh-cn entry.
	if err := EnsureLanguagePackRegistered(cursorDataDir, packPath, "", "3.32.10"); err != nil {
		t.Fatalf("EnsureLanguagePackRegistered failed: %v", err)
	}
	lpPath := filepath.Join(cursorDataDir, "languagepacks.json")
	raw, err := os.ReadFile(lpPath)
	if err != nil {
		t.Fatalf("read languagepacks.json: %v", err)
	}
	var parsed map[string]map[string]any
	if err := json.Unmarshal(raw, &parsed); err != nil {
		t.Fatalf("unmarshal languagepacks.json: %v", err)
	}
	zhEntry, ok := parsed["zh-cn"]
	if !ok {
		t.Fatalf("expected zh-cn entry in languagepacks.json")
	}
	if tx, ok := zhEntry["translations"].(map[string]any); !ok || tx["vscode"] != packPath {
		t.Fatalf("unexpected translations.vscode: %v", zhEntry["translations"])
	}

	// 2. Existing valid third-party (Microsoft official) zh-cn pack must be preserved untouched.
	msPackPath := filepath.Join(dir, "ms_zh_hans.json")
	if err := os.WriteFile(msPackPath, []byte(`{"contents":{}}`), 0o644); err != nil {
		t.Fatal(err)
	}
	msJSON := map[string]any{
		"zh-cn": map[string]any{
			"hash": "ms-official-hash",
			"extensions": []map[string]any{
				{"extensionIdentifier": map[string]any{"id": "ms-ceintl.vscode-language-pack-zh-hans"}, "version": "1.99.0"},
			},
			"translations": map[string]string{"vscode": msPackPath},
			"label":        "中文(简体)",
		},
	}
	msBytes, _ := json.Marshal(msJSON)
	if err := os.WriteFile(lpPath, msBytes, 0o644); err != nil {
		t.Fatal(err)
	}
	if err := EnsureLanguagePackRegistered(cursorDataDir, packPath, "", "3.32.10"); err != nil {
		t.Fatalf("EnsureLanguagePackRegistered with existing ms pack failed: %v", err)
	}
	raw2, _ := os.ReadFile(lpPath)
	var parsed2 map[string]map[string]any
	_ = json.Unmarshal(raw2, &parsed2)
	if parsed2["zh-cn"]["hash"] != "ms-official-hash" {
		t.Fatalf("expected official Microsoft zh-cn pack to be preserved, got hash=%v", parsed2["zh-cn"]["hash"])
	}

	// 3. UnregisterLanguagePack must NOT remove third-party Microsoft zh-cn pack.
	if err := UnregisterLanguagePack(cursorDataDir); err != nil {
		t.Fatalf("UnregisterLanguagePack with ms pack failed: %v", err)
	}
	raw3, _ := os.ReadFile(lpPath)
	var parsed3 map[string]map[string]any
	_ = json.Unmarshal(raw3, &parsed3)
	if parsed3["zh-cn"]["hash"] != "ms-official-hash" {
		t.Fatalf("expected UnregisterLanguagePack to preserve third-party zh-cn pack")
	}

	// 4. UnregisterLanguagePack MUST remove CursorZH's own zh-cn entry.
	_ = os.Remove(lpPath)
	if err := EnsureLanguagePackRegistered(cursorDataDir, packPath, "", "3.32.10"); err != nil {
		t.Fatalf("re-register failed: %v", err)
	}
	if err := UnregisterLanguagePack(cursorDataDir); err != nil {
		t.Fatalf("UnregisterLanguagePack failed: %v", err)
	}
	raw4, _ := os.ReadFile(lpPath)
	var parsed4 map[string]map[string]any
	_ = json.Unmarshal(raw4, &parsed4)
	if _, exists := parsed4["zh-cn"]; exists {
		t.Fatalf("expected CursorZH zh-cn entry to be removed on unregister")
	}
}

func TestBuildMergedDictFastPath(t *testing.T) {
	dir := t.TempDir()
	rtDir := filepath.Join(dir, "runtime")
	paths, err := SyncRuntimeFiles(rtDir, filepath.Join(dir, "nonexistent.json"))
	if err != nil {
		t.Fatalf("SyncRuntimeFiles fast path failed: %v", err)
	}
	if paths.DictVersion != "3.32.24.1" {
		t.Fatalf("expected version 3.32.24.1, got %q", paths.DictVersion)
	}
}

func TestBuildMergedDictDeduplicatesPatternsAndSelectors(t *testing.T) {
	dir := t.TempDir()
	extDict := filepath.Join(dir, "dict_zh_cn.json")

	// Simulate a full --export-dict file with one customized pattern override and one new selector.
	var exported Dictionary
	if err := json.Unmarshal(assets.DefaultDictJSON, &exported); err != nil {
		t.Fatalf("unmarshal default dict: %v", err)
	}
	origPatternCount := len(exported.Patterns)
	origSelectorCount := len(exported.SkipSelectors)
	exported.Patterns[0].Replace = "自定义版本 $1"
	exported.SkipSelectors = append(exported.SkipSelectors, ".custom-skip-box")
	rawExported, err := json.Marshal(exported)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(extDict, rawExported, 0o644); err != nil {
		t.Fatal(err)
	}

	mergedBytes, ver, err := buildMergedDict(assets.DefaultDictJSON, extDict)
	if err != nil {
		t.Fatalf("buildMergedDict failed: %v", err)
	}
	if ver != "3.32.24.1" {
		t.Fatalf("expected version 3.32.24.1, got %q", ver)
	}
	var merged Dictionary
	if err := json.Unmarshal(mergedBytes, &merged); err != nil {
		t.Fatalf("unmarshal merged dict: %v", err)
	}
	if len(merged.Patterns) != origPatternCount {
		t.Fatalf("expected %d deduplicated patterns, got %d", origPatternCount, len(merged.Patterns))
	}
	if merged.Patterns[0].Replace != "自定义版本 $1" {
		t.Fatalf("expected external pattern override to take precedence, got %q", merged.Patterns[0].Replace)
	}
	if len(merged.SkipSelectors) != origSelectorCount+1 {
		t.Fatalf("expected %d deduplicated skipSelectors, got %d", origSelectorCount+1, len(merged.SkipSelectors))
	}
}

func TestBuildMergedDictBaselineDiffPreservesNewBuiltinUpdates(t *testing.T) {
	dir := t.TempDir()
	extDict := filepath.Join(dir, "dict_zh_cn.json")
	baseSnap := DictBaselinePath(extDict)

	oldBaseline := Dictionary{
		Version: "3.32.10",
		Menus:   map[string]string{"File": "文件"},
		Exact: map[string]string{
			"Settings": "设置",
			"Old Key":  "旧译文",
		},
		Attributes: map[string]string{"Search": "搜索"},
		Patterns: []PatternRule{
			{Regex: `^Version\s+([\d.]+)$`, Replace: "版本 $1"},
			{Regex: `^Enable (.+)$`, Replace: "启用 $1"},
		},
		SkipSelectors: []string{".monaco-editor"},
	}

	// User exported oldBaseline, edited Settings + Version pattern, and added a custom skipSelector.
	userEdited := Dictionary{
		Version: "3.32.10",
		Menus:   map[string]string{"File": "文件"},
		Exact: map[string]string{
			"Settings": "我的设置",
			"Old Key":  "旧译文",
		},
		Attributes: map[string]string{"Search": "搜索"},
		Patterns: []PatternRule{
			{Regex: `^Version\s+([\d.]+)$`, Replace: "自定义版本 $1"},
			{Regex: `^Enable (.+)$`, Replace: "启用 $1"},
		},
		SkipSelectors: []string{".monaco-editor", ".my-custom-skip"},
	}

	// New built-in dict improved Old Key and tightened the Enable regex.
	newBuiltin := Dictionary{
		Version: "3.32.11",
		Menus:   map[string]string{"File": "文件"},
		Exact: map[string]string{
			"Settings": "设置",
			"Old Key":  "新版译文",
		},
		Attributes: map[string]string{"Search": "搜索"},
		Patterns: []PatternRule{
			{Regex: `^Version\s+([\d.]+)$`, Replace: "版本 $1"},
			{Regex: `^Enable ([^.,;!?]{1,42})$`, Replace: "启用 $1"},
		},
		SkipSelectors: []string{".monaco-editor", ".monaco-hover"},
	}

	oldSnapBytes, _ := json.Marshal(oldBaseline)
	userBytes, _ := json.Marshal(userEdited)
	newBuiltinBytes, _ := json.Marshal(newBuiltin)
	if err := os.WriteFile(baseSnap, oldSnapBytes, 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(extDict, userBytes, 0o644); err != nil {
		t.Fatal(err)
	}

	mergedBytes, ver, err := buildMergedDict(newBuiltinBytes, extDict)
	if err != nil {
		t.Fatalf("buildMergedDict with baseline failed: %v", err)
	}
	if ver != "3.32.11" {
		t.Fatalf("expected new built-in version 3.32.11, got %q", ver)
	}
	var merged Dictionary
	if err := json.Unmarshal(mergedBytes, &merged); err != nil {
		t.Fatal(err)
	}
	if merged.Exact["Settings"] != "我的设置" {
		t.Fatalf("expected user-edited Settings preserved, got %q", merged.Exact["Settings"])
	}
	if merged.Exact["Old Key"] != "新版译文" {
		t.Fatalf("expected upgraded built-in Old Key not shadowed by stale export, got %q", merged.Exact["Old Key"])
	}
	if len(merged.Patterns) != 2 {
		t.Fatalf("expected 2 patterns (stale ^Enable (.+)$ dropped), got %d: %+v", len(merged.Patterns), merged.Patterns)
	}
	if merged.Patterns[0].Replace != "自定义版本 $1" {
		t.Fatalf("expected user-edited Version pattern override, got %+v", merged.Patterns[0])
	}
	if merged.Patterns[1].Regex != `^Enable ([^.,;!?]{1,42})$` {
		t.Fatalf("expected tightened built-in Enable pattern, got %+v", merged.Patterns[1])
	}
	if len(merged.SkipSelectors) != 3 {
		t.Fatalf("expected 3 deduplicated skipSelectors, got %v", merged.SkipSelectors)
	}
}

func TestEnsureLanguagePackRegisteredPreservesCorruptAndBOMFile(t *testing.T) {
	dir := t.TempDir()
	cursorDataDir := filepath.Join(dir, "Cursor")
	if err := os.MkdirAll(cursorDataDir, 0o755); err != nil {
		t.Fatal(err)
	}
	packPath := filepath.Join(dir, "vscode_zh_cn.json")
	if err := os.WriteFile(packPath, []byte(`{"contents":{}}`), 0o644); err != nil {
		t.Fatal(err)
	}

	lpPath := filepath.Join(cursorDataDir, "languagepacks.json")

	// 1. Corrupt non-empty JSON must return an error and NOT be clobbered.
	corrupt := "{corrupt-json"
	if err := os.WriteFile(lpPath, []byte(corrupt), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := EnsureLanguagePackRegistered(cursorDataDir, packPath, "", "3.32.10"); err == nil {
		t.Fatalf("expected error on corrupt languagepacks.json, got nil")
	}
	afterCorrupt, _ := os.ReadFile(lpPath)
	if string(afterCorrupt) != corrupt {
		t.Fatalf("corrupt languagepacks.json was unexpectedly modified: %q", string(afterCorrupt))
	}

	// 2. UTF-8 BOM JSON with another locale must be parsed cleanly and preserve other locales.
	bomJSON := "\xEF\xBB\xBF" + `{"ja":{"hash":"jp-hash","label":"日本語"}}`
	if err := os.WriteFile(lpPath, []byte(bomJSON), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := EnsureLanguagePackRegistered(cursorDataDir, packPath, "", "3.32.10"); err != nil {
		t.Fatalf("EnsureLanguagePackRegistered failed on UTF-8 BOM JSON: %v", err)
	}
	raw, _ := os.ReadFile(lpPath)
	var parsed map[string]map[string]any
	if err := json.Unmarshal(raw, &parsed); err != nil {
		t.Fatalf("unmarshal updated languagepacks.json: %v", err)
	}
	if parsed["ja"]["hash"] != "jp-hash" {
		t.Fatalf("expected existing ja locale preserved, got %+v", parsed["ja"])
	}
	if _, ok := parsed["zh-cn"]; !ok {
		t.Fatalf("expected zh-cn entry registered alongside ja")
	}
}

func TestUnregisterLanguagePackWithUTF8BOM(t *testing.T) {
	dir := t.TempDir()
	cursorDataDir := filepath.Join(dir, "Cursor")
	if err := os.MkdirAll(cursorDataDir, 0o755); err != nil {
		t.Fatal(err)
	}
	lpPath := filepath.Join(cursorDataDir, "languagepacks.json")
	bomJSON := "\xEF\xBB\xBF" + `{
		"ja": {"hash": "jp-hash", "label": "日本語"},
		"zh-cn": {
			"hash": "abc123",
			"extensions": [{"extensionIdentifier": {"id": "cursorzh.language-pack-zh-hans"}, "version": "3.32.24.0"}],
			"translations": {"vscode": "/tmp/vscode_zh_cn.json"},
			"label": "中文(简体)"
		}
	}`
	if err := os.WriteFile(lpPath, []byte(bomJSON), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := UnregisterLanguagePack(cursorDataDir); err != nil {
		t.Fatalf("UnregisterLanguagePack failed on UTF-8 BOM JSON: %v", err)
	}
	raw, err := os.ReadFile(lpPath)
	if err != nil {
		t.Fatal(err)
	}
	var parsed map[string]map[string]any
	if err := json.Unmarshal(raw, &parsed); err != nil {
		t.Fatalf("unmarshal updated languagepacks.json: %v", err)
	}
	if _, stillThere := parsed["zh-cn"]; stillThere {
		t.Fatalf("expected CursorZH zh-cn entry removed from BOM languagepacks.json")
	}
	if parsed["ja"]["hash"] != "jp-hash" {
		t.Fatalf("expected existing ja locale preserved, got %+v", parsed["ja"])
	}
}
