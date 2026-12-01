package launcher

import (
	"bytes"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	"cursor-zh/assets"
)

const cursorZhLangPackID = "cursorzh.language-pack-zh-hans"

type PatternRule struct {
	Regex         string `json:"regex"`
	Flags         string `json:"flags,omitempty"`
	Replace       string `json:"replace"`
	AllowMixedCJK bool   `json:"allowMixedCJK,omitempty"`
}

type Dictionary struct {
	Version       string            `json:"version"`
	Menus         map[string]string `json:"menus"`
	Exact         map[string]string `json:"exact"`
	Attributes    map[string]string `json:"attributes"`
	Patterns      []PatternRule     `json:"patterns"`
	SkipSelectors []string          `json:"skipSelectors"`
}

type RuntimePaths struct {
	HookPath           string
	RendererPath       string
	DictPath           string
	VscodeLangPackPath string
	VscodeLangPackHash string
	DictVersion        string
}

// CursorUserDataDir returns Cursor's standard user-data directory where languagepacks.json resides.
func CursorUserDataDir() string {
	if runtime.GOOS == "darwin" {
		if home, err := os.UserHomeDir(); err == nil && home != "" {
			return filepath.Join(home, "Library", "Application Support", "Cursor")
		}
	}
	if appData := os.Getenv("APPDATA"); appData != "" {
		return filepath.Join(appData, "Cursor")
	}
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		return filepath.Join(home, "AppData", "Roaming", "Cursor")
	}
	return ""
}

// SyncRuntimeFiles materializes embedded localization assets and merged dictionary into runtimeDir.
// Files are only written when missing or content differs (zero unnecessary disk I/O).
func SyncRuntimeFiles(runtimeDir, externalDictPath string) (RuntimePaths, error) {
	if err := os.MkdirAll(runtimeDir, 0o755); err != nil {
		return RuntimePaths{}, fmt.Errorf("create runtime dir: %w", err)
	}
	langPackDir := filepath.Join(runtimeDir, "langpack")
	if err := os.MkdirAll(langPackDir, 0o755); err != nil {
		return RuntimePaths{}, fmt.Errorf("create langpack dir: %w", err)
	}

	mergedDict, version, err := buildMergedDict(assets.DefaultDictJSON, externalDictPath)
	if err != nil {
		return RuntimePaths{}, fmt.Errorf("build dictionary: %w", err)
	}

	paths := RuntimePaths{
		HookPath:           filepath.Join(runtimeDir, "cursorzh_hook.js"),
		RendererPath:       filepath.Join(runtimeDir, "renderer_i18n.js"),
		DictPath:           filepath.Join(runtimeDir, "dict_zh_cn.json"),
		VscodeLangPackPath: filepath.Join(langPackDir, "vscode_zh_cn.json"),
		VscodeLangPackHash: langPackHash(assets.VscodeLangPackJSON),
		DictVersion:        version,
	}

	if err := writeIfChanged(paths.HookPath, assets.HookJS); err != nil {
		return RuntimePaths{}, err
	}
	if err := writeIfChanged(paths.RendererPath, assets.RendererJS); err != nil {
		return RuntimePaths{}, err
	}
	if err := writeIfChanged(paths.DictPath, mergedDict); err != nil {
		return RuntimePaths{}, err
	}
	if err := writeIfChanged(paths.VscodeLangPackPath, assets.VscodeLangPackJSON); err != nil {
		return RuntimePaths{}, err
	}
	return paths, nil
}

// langPackHash returns the change-detection hash Cursor stores for a language pack (not security-sensitive).
func langPackHash(b []byte) string {
	h := fnv.New64a()
	_, _ = h.Write(b)
	return hex.EncodeToString(h.Sum(nil))
}

// EnsureLanguagePackRegistered registers CursorZH's embedded Simplified Chinese language pack
// in Cursor's user-data languagepacks.json without modifying Cursor's installation directory or argv.json.
// If the user already has a valid third-party zh-cn language pack (e.g. Microsoft's official pack),
// it is preserved untouched. An empty packHash is computed from vscodePackPath.
func EnsureLanguagePackRegistered(cursorUserDataDir, vscodePackPath, packHash, version string) error {
	if cursorUserDataDir == "" || vscodePackPath == "" {
		return nil
	}
	if packHash == "" {
		packBytes, err := os.ReadFile(vscodePackPath)
		if err != nil {
			return fmt.Errorf("read vscode language pack: %w", err)
		}
		packHash = langPackHash(packBytes)
	}
	if version == "" {
		version = "3.32.24.1"
	}

	if err := os.MkdirAll(cursorUserDataDir, 0o755); err != nil {
		return fmt.Errorf("create cursor user data dir: %w", err)
	}

	lpPath := filepath.Join(cursorUserDataDir, "languagepacks.json")
	packs := map[string]any{}
	if existingBytes, err := os.ReadFile(lpPath); err == nil {
		trimmed := bytes.TrimSpace(bytes.TrimPrefix(existingBytes, []byte{0xEF, 0xBB, 0xBF}))
		if len(trimmed) > 0 {
			if err := json.Unmarshal(trimmed, &packs); err != nil {
				return fmt.Errorf("parse existing languagepacks.json: %w", err)
			}
		}
	} else if !os.IsNotExist(err) {
		return fmt.Errorf("read languagepacks.json: %w", err)
	}

	// Preserve any existing valid third-party zh-cn language pack (such as ms-ceintl.vscode-language-pack-zh-hans).
	if rawEntry, ok := packs["zh-cn"]; ok {
		if entryMap, ok := rawEntry.(map[string]any); ok {
			if !isCursorZhEntry(entryMap) && hasValidVscodeTranslationFile(entryMap) {
				return nil
			}
		}
	}

	packs["zh-cn"] = map[string]any{
		"hash": packHash,
		"extensions": []map[string]any{
			{
				"extensionIdentifier": map[string]any{
					"id": cursorZhLangPackID,
				},
				"version": version,
			},
		},
		"translations": map[string]string{
			"vscode": vscodePackPath,
		},
		"label": "中文(简体)",
	}

	data, err := json.MarshalIndent(packs, "", "\t")
	if err != nil {
		return err
	}
	return writeIfChanged(lpPath, data)
}

// UnregisterLanguagePack removes CursorZH's zh-cn entry from Cursor's languagepacks.json on --restore,
// while leaving any third-party zh-cn language pack (e.g. Microsoft's official pack) untouched.
func UnregisterLanguagePack(cursorUserDataDir string) error {
	if cursorUserDataDir == "" {
		return nil
	}
	lpPath := filepath.Join(cursorUserDataDir, "languagepacks.json")
	existingBytes, err := os.ReadFile(lpPath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	trimmed := bytes.TrimSpace(bytes.TrimPrefix(existingBytes, []byte{0xEF, 0xBB, 0xBF}))
	if len(trimmed) == 0 {
		return nil
	}
	packs := map[string]any{}
	if err := json.Unmarshal(trimmed, &packs); err != nil {
		return nil
	}
	rawEntry, ok := packs["zh-cn"]
	if !ok {
		return nil
	}
	entryMap, ok := rawEntry.(map[string]any)
	if !ok || !isCursorZhEntry(entryMap) {
		return nil
	}
	delete(packs, "zh-cn")
	data, err := json.MarshalIndent(packs, "", "\t")
	if err != nil {
		return err
	}
	return writeIfChanged(lpPath, data)
}

func isCursorZhEntry(entry map[string]any) bool {
	exts, ok := entry["extensions"].([]any)
	if !ok {
		return false
	}
	for _, item := range exts {
		m, ok := item.(map[string]any)
		if !ok {
			continue
		}
		idObj, ok := m["extensionIdentifier"].(map[string]any)
		if !ok {
			continue
		}
		if id, ok := idObj["id"].(string); ok && strings.EqualFold(id, cursorZhLangPackID) {
			return true
		}
	}
	return false
}

func hasValidVscodeTranslationFile(entry map[string]any) bool {
	tx, ok := entry["translations"].(map[string]any)
	if !ok {
		return false
	}
	vsPath, ok := tx["vscode"].(string)
	if !ok || strings.TrimSpace(vsPath) == "" {
		return false
	}
	info, err := os.Stat(vsPath)
	return err == nil && !info.IsDir()
}

func extractDictVersion(baseBytes []byte) (string, error) {
	dec := json.NewDecoder(bytes.NewReader(baseBytes))
	tok, err := dec.Token()
	if err != nil {
		return "", err
	}
	if delim, ok := tok.(json.Delim); !ok || delim != '{' {
		return "", fmt.Errorf("expected JSON object")
	}
	for dec.More() {
		keyTok, err := dec.Token()
		if err != nil {
			return "", err
		}
		key, ok := keyTok.(string)
		if !ok {
			return "", fmt.Errorf("expected JSON key")
		}
		if key == "version" {
			var ver string
			if err := dec.Decode(&ver); err != nil {
				return "", err
			}
			return ver, nil
		}
		var discard json.RawMessage
		if err := dec.Decode(&discard); err != nil {
			return "", err
		}
	}
	return "", nil
}

// DictBaselinePath returns the sibling baseline snapshot path paired with an exported dictionary file.
func DictBaselinePath(externalDictPath string) string {
	if strings.HasSuffix(strings.ToLower(externalDictPath), ".json") {
		return externalDictPath[:len(externalDictPath)-len(".json")] + ".base.json"
	}
	return externalDictPath + ".base.json"
}

func buildMergedDict(baseBytes []byte, externalDictPath string) ([]byte, string, error) {
	// Fast path: 99% of launches have no external dict, so avoid unmarshaling 7,800+ entries.
	if externalDictPath == "" {
		ver, err := extractDictVersion(baseBytes)
		return baseBytes, ver, err
	}
	extBytes, err := os.ReadFile(externalDictPath)
	if err != nil {
		if os.IsNotExist(err) {
			ver, vErr := extractDictVersion(baseBytes)
			return baseBytes, ver, vErr
		}
		return nil, "", err
	}

	var ext Dictionary
	if err := json.Unmarshal(extBytes, &ext); err != nil {
		return nil, "", fmt.Errorf("invalid external dict %s: %w", externalDictPath, err)
	}

	// If a baseline snapshot exists alongside the exported dict, overlay ONLY entries the user
	// actually added or modified relative to the baseline so upgrading CursorZH never gets shadowed
	// by stale exported entries or outdated regex patterns.
	var baseline Dictionary
	hasBaseline := false
	if baseSnapBytes, bErr := os.ReadFile(DictBaselinePath(externalDictPath)); bErr == nil && len(bytes.TrimSpace(baseSnapBytes)) > 0 {
		if json.Unmarshal(baseSnapBytes, &baseline) == nil {
			hasBaseline = true
		}
	}

	if hasBaseline {
		diffMenus := diffStringMap(ext.Menus, baseline.Menus)
		diffExact := diffStringMap(ext.Exact, baseline.Exact)
		diffAttrs := diffStringMap(ext.Attributes, baseline.Attributes)
		diffPatterns := diffPatternSlice(ext.Patterns, baseline.Patterns)
		diffSelectors := diffStringSlice(ext.SkipSelectors, baseline.SkipSelectors)
		if len(diffMenus) == 0 && len(diffExact) == 0 && len(diffAttrs) == 0 && len(diffPatterns) == 0 && len(diffSelectors) == 0 {
			ver, vErr := extractDictVersion(baseBytes)
			return baseBytes, ver, vErr
		}
		ext = Dictionary{
			Menus:         diffMenus,
			Exact:         diffExact,
			Attributes:    diffAttrs,
			Patterns:      diffPatterns,
			SkipSelectors: diffSelectors,
		}
	}

	var base Dictionary
	if err := json.Unmarshal(baseBytes, &base); err != nil {
		return nil, "", err
	}

	if base.Menus == nil {
		base.Menus = map[string]string{}
	}
	for k, v := range ext.Menus {
		base.Menus[k] = v
	}
	if base.Exact == nil {
		base.Exact = map[string]string{}
	}
	for k, v := range ext.Exact {
		base.Exact[k] = v
	}
	if base.Attributes == nil {
		base.Attributes = map[string]string{}
	}
	for k, v := range ext.Attributes {
		base.Attributes[k] = v
	}
	if len(ext.Patterns) > 0 {
		seen := make(map[string]struct{}, len(ext.Patterns)+len(base.Patterns))
		mergedPatterns := make([]PatternRule, 0, len(ext.Patterns)+len(base.Patterns))
		for _, p := range ext.Patterns {
			key := p.Regex + "\x00" + p.Flags
			if _, dup := seen[key]; dup {
				continue
			}
			seen[key] = struct{}{}
			mergedPatterns = append(mergedPatterns, p)
		}
		for _, p := range base.Patterns {
			key := p.Regex + "\x00" + p.Flags
			if _, dup := seen[key]; dup {
				continue
			}
			seen[key] = struct{}{}
			mergedPatterns = append(mergedPatterns, p)
		}
		base.Patterns = mergedPatterns
	}
	if len(ext.SkipSelectors) > 0 {
		seenSel := make(map[string]struct{}, len(ext.SkipSelectors)+len(base.SkipSelectors))
		mergedSel := make([]string, 0, len(ext.SkipSelectors)+len(base.SkipSelectors))
		for _, s := range ext.SkipSelectors {
			if _, dup := seenSel[s]; dup {
				continue
			}
			seenSel[s] = struct{}{}
			mergedSel = append(mergedSel, s)
		}
		for _, s := range base.SkipSelectors {
			if _, dup := seenSel[s]; dup {
				continue
			}
			seenSel[s] = struct{}{}
			mergedSel = append(mergedSel, s)
		}
		base.SkipSelectors = mergedSel
	}
	merged, err := json.Marshal(base)
	return merged, base.Version, err
}

func diffStringMap(ext, baseline map[string]string) map[string]string {
	if len(ext) == 0 {
		return nil
	}
	var diff map[string]string
	for k, v := range ext {
		if bv, ok := baseline[k]; ok && bv == v {
			continue
		}
		if diff == nil {
			diff = make(map[string]string)
		}
		diff[k] = v
	}
	return diff
}

func diffPatternSlice(ext, baseline []PatternRule) []PatternRule {
	if len(ext) == 0 {
		return nil
	}
	baseSet := make(map[PatternRule]struct{}, len(baseline))
	for _, p := range baseline {
		baseSet[p] = struct{}{}
	}
	var diff []PatternRule
	for _, p := range ext {
		if _, same := baseSet[p]; same {
			continue
		}
		diff = append(diff, p)
	}
	return diff
}

func diffStringSlice(ext, baseline []string) []string {
	if len(ext) == 0 {
		return nil
	}
	baseSet := make(map[string]struct{}, len(baseline))
	for _, s := range baseline {
		baseSet[s] = struct{}{}
	}
	var diff []string
	for _, s := range ext {
		if _, same := baseSet[s]; same {
			continue
		}
		diff = append(diff, s)
	}
	return diff
}

func writeIfChanged(path string, content []byte) error {
	if existing, err := os.ReadFile(path); err == nil && bytes.Equal(existing, content) {
		return nil
	}
	tmp := fmt.Sprintf("%s.%d.tmp", path, os.Getpid())
	if err := os.WriteFile(tmp, content, 0o644); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	if err := os.Rename(tmp, path); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return nil
}

// IsLocalizedInstanceRunning reports whether one of the running Cursor PIDs is the localized
// main process recorded by cursorzh_hook.js in runtimeDir/active.json.
func IsLocalizedInstanceRunning(runtimeDir string, pids []uint32) bool {
	data, err := os.ReadFile(filepath.Join(runtimeDir, "active.json"))
	if err != nil {
		return false
	}
	var marker struct {
		PID uint32 `json:"pid"`
	}
	if json.Unmarshal(data, &marker) != nil || marker.PID == 0 {
		return false
	}
	for _, pid := range pids {
		if pid == marker.PID {
			return true
		}
	}
	return false
}

// HasLocaleArg reports whether the caller already specified a --locale argument.
func HasLocaleArg(args []string) bool {
	for _, a := range args {
		if a == "--locale" || strings.HasPrefix(a, "--locale=") {
			return true
		}
	}
	return false
}

// BuildLaunchArgs prepends --locale=zh-cn when no explicit --locale flag is provided.
// This activates Cursor's official language pack mechanism (IDE NLS + Molten's 10,987 built-in zh-CN strings)
// for this launch only, without modifying Cursor's installation directory or argv.json.
func BuildLaunchArgs(args []string) []string {
	if HasLocaleArg(args) {
		out := make([]string, len(args))
		copy(out, args)
		return out
	}
	out := make([]string, 0, len(args)+1)
	out = append(out, "--locale=zh-cn")
	out = append(out, args...)
	return out
}

// Launch starts Cursor with CURSORZH_HOOK / CURSORZH_RENDERER / CURSORZH_DICT environment variables
// (loaded by the 1-line conditional ESM boot hook in out/main.js) plus --locale=zh-cn,
// then exits immediately (0 MB resident memory).
func Launch(exePath string, args []string, rt RuntimePaths, debug bool) error {
	launchArgs := BuildLaunchArgs(args)
	cmd := exec.Command(exePath, launchArgs...)
	cmd.Dir = filepath.Dir(exePath)

	env := make([]string, 0, len(os.Environ())+6)
	for _, kv := range os.Environ() {
		upper := strings.ToUpper(kv)
		if strings.HasPrefix(upper, "CURSORZH_") {
			continue
		}
		env = append(env, kv)
	}
	env = append(env,
		"CURSORZH_HOOK="+rt.HookPath,
		"CURSORZH_RENDERER="+rt.RendererPath,
		"CURSORZH_DICT="+rt.DictPath,
	)
	if debug {
		env = append(env, "CURSORZH_DEBUG=1")
	}
	cmd.Env = env

	// Detach child process so CursorZH exits immediately after launching Cursor.
	applyDetachedSysProcAttr(cmd)

	if err := cmd.Start(); err != nil {
		return fmt.Errorf("start Cursor: %w", err)
	}
	return nil
}
