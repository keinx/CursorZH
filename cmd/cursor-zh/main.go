package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"cursor-zh/assets"
	"cursor-zh/internal/launcher"
	"cursor-zh/internal/locator"
	"cursor-zh/internal/patcher"
	"cursor-zh/internal/proc"
	"cursor-zh/internal/winui"
)

const appTitle = "Cursor 汉化启动器"

func main() {
	selfExe, err := os.Executable()
	if err != nil {
		selfExe = "."
	} else if resolved, symErr := filepath.EvalSymlinks(selfExe); symErr == nil {
		selfExe = resolved
	}
	userDataDir := getUserDataDir(selfExe)

	var debugMode bool
	var exportDict bool
	var restoreMode bool
	var passthroughArgs []string

	for _, arg := range os.Args[1:] {
		if runtime.GOOS == "darwin" && strings.HasPrefix(arg, "-psn_") {
			// Ignore macOS LaunchServices process serial number argument when launched as a .app bundle.
			continue
		}
		switch arg {
		case "--cursorzh-debug", "--debug":
			debugMode = true
		case "--export-dict":
			exportDict = true
		case "--restore":
			restoreMode = true
		default:
			passthroughArgs = append(passthroughArgs, arg)
		}
	}

	if exportDict {
		if err := os.MkdirAll(userDataDir, 0o755); err != nil {
			winui.MessageBoxError(appTitle, fmt.Sprintf("创建配置目录失败：%v", err))
			os.Exit(1)
		}
		outPath := filepath.Join(userDataDir, "dict_zh_cn.json")
		basePath := launcher.DictBaselinePath(outPath)
		var formatted bytes.Buffer
		exportBytes := assets.DefaultDictJSON
		if json.Indent(&formatted, assets.DefaultDictJSON, "", "  ") == nil {
			formatted.WriteByte('\n')
			exportBytes = formatted.Bytes()
		}
		if err := os.WriteFile(outPath, exportBytes, 0o644); err != nil {
			winui.MessageBoxError(appTitle, fmt.Sprintf("导出词库失败：%v", err))
			os.Exit(1)
		}
		_ = os.WriteFile(basePath, assets.DefaultDictJSON, 0o644)
		winui.MessageBoxInfo(appTitle, fmt.Sprintf("已导出内置词库到：\n%s\n\n你可以直接编辑该文件，下次启动时将自动生效（已同步保存基线快照，升级后仅叠加你修改过的词条）。", outPath))
		return
	}

	configPath := filepath.Join(userDataDir, "cursor-zh.json")
	exePath, err := locator.LocateCursor(configPath)
	pickedManually := false
	if err != nil {
		picked, ok := winui.BrowseForExe("未自动找到 Cursor，请手动选择安装位置")
		if !ok || picked == "" {
			return
		}
		exePath = locator.ResolveExecutablePath(picked)
		pickedManually = true
	}

	mainJSPath := patcher.MainJSPath(exePath)
	if pickedManually {
		if info, statErr := os.Stat(mainJSPath); statErr == nil && !info.IsDir() {
			_ = locator.SaveConfig(configPath, exePath)
		}
	}

	if restoreMode {
		restored, err := patcher.RestoreBootHook(mainJSPath)
		if err != nil {
			if patcher.IsPermissionError(err) {
				winui.MessageBoxError(appTitle, fmt.Sprintf("权限不足，无法还原：\n%s\n\n请右键选择「以管理员身份运行」再执行 --restore。", mainJSPath))
			} else {
				winui.MessageBoxError(appTitle, fmt.Sprintf("还原失败：%v", err))
			}
			os.Exit(1)
		}
		_ = launcher.UnregisterLanguagePack(launcher.CursorUserDataDir())
		if restored {
			winui.MessageBoxInfo(appTitle, fmt.Sprintf("已无痕还原 Cursor 主程序入口与语言包配置：\n%s", mainJSPath))
		} else {
			winui.MessageBoxInfo(appTitle, "Cursor 主程序当前未挂载汉化引导，已确认清理相关语言包配置。")
		}
		return
	}

	// Ensure 1-line conditional ESM boot hook is present in resources/app/out/main.js.
	// Original Cursor stays pure English because the hook only runs when CURSORZH_HOOK is set by CursorZH.
	if _, err := patcher.EnsureBootHook(mainJSPath); err != nil {
		if patcher.IsPermissionError(err) {
			winui.MessageBoxError(appTitle, fmt.Sprintf(
				"首次挂载汉化引导需要写入权限：\n%s\n\n请右键点击 CursorZH 选择「以管理员身份运行」一次完成挂载，之后日常直接双击即可。",
				mainJSPath,
			))
		} else {
			winui.MessageBoxError(appTitle, fmt.Sprintf("挂载汉化引导失败：%v", err))
		}
		os.Exit(1)
	}

	runtimeDir := getRuntimeDir()

	// Handle Cursor single-instance lock cleanly. An already-localized instance just receives the forwarded args.
	procName := locator.TargetProcessName()
	if pids, err := proc.FindPIDsByName(procName); err == nil && len(pids) > 0 && !launcher.IsLocalizedInstanceRunning(runtimeDir, pids) {
		ok := winui.MessageBoxConfirm(appTitle,
			"检测到 Cursor 正在运行。\n\n"+
				"由于 Cursor 为单实例应用，需要关闭当前实例并重新以汉化模式启动。\n"+
				"是否立即重启为汉化模式？")
		if !ok {
			return
		}
		if exited, _ := proc.CloseAndWait(procName, 10*time.Second); !exited {
			force := winui.MessageBoxConfirm(appTitle,
				"Cursor 未能在 10 秒内退出，可能正在等待你处理未保存的更改。\n\n"+
					"是否强制关闭？（未保存的内容可能丢失）")
			if !force {
				return
			}
			_ = proc.ForceKill(procName)
		}
	}

	externalDict := filepath.Join(userDataDir, "dict_zh_cn.json")
	rtPaths, err := launcher.SyncRuntimeFiles(runtimeDir, externalDict)
	if err != nil {
		winui.MessageBoxError(appTitle, fmt.Sprintf("准备汉化运行文件失败：%v", err))
		os.Exit(1)
	}

	// Also register official-format Simplified Chinese language pack for IDE mode NLS.
	_ = launcher.EnsureLanguagePackRegistered(launcher.CursorUserDataDir(), rtPaths.VscodeLangPackPath, rtPaths.VscodeLangPackHash, rtPaths.DictVersion)

	if err := launcher.Launch(exePath, passthroughArgs, rtPaths, debugMode); err != nil {
		winui.MessageBoxError(appTitle, fmt.Sprintf("启动 Cursor 失败：%v", err))
		os.Exit(1)
	}
	// Exit immediately -> 0 MB resident memory!
}

func isMacAppBundle(exePath string) bool {
	if runtime.GOOS != "darwin" {
		return false
	}
	macosDir := filepath.Dir(exePath)
	contentsDir := filepath.Dir(macosDir)
	appDir := filepath.Dir(contentsDir)
	return strings.EqualFold(filepath.Base(macosDir), "MacOS") &&
		strings.EqualFold(filepath.Base(contentsDir), "Contents") &&
		strings.HasSuffix(strings.ToLower(appDir), ".app")
}

func getUserDataDir(exePath string) string {
	if isMacAppBundle(exePath) {
		if home, err := os.UserHomeDir(); err == nil && home != "" {
			return filepath.Join(home, "Library", "Application Support", "CursorZH")
		}
	}
	return filepath.Dir(exePath)
}

func getRuntimeDir() string {
	if runtime.GOOS == "darwin" {
		if home, err := os.UserHomeDir(); err == nil && home != "" {
			return filepath.Join(home, "Library", "Application Support", "CursorZH", "runtime")
		}
	}
	if base := os.Getenv("LOCALAPPDATA"); base != "" {
		return filepath.Join(base, "CursorZH", "runtime")
	}
	return filepath.Join(os.TempDir(), "CursorZH", "runtime")
}
