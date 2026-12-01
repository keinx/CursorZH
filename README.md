# CursorZH

轻量级、高性能、无侵入式的 **Cursor 桌面端（Windows / macOS）** 简体中文汉化启动器，同时覆盖 **IDE 模式（VS Code Workbench）** 与 **Agent 模式（Molten）**。

> 当前内置词典适配版本：**Cursor `3.32.24`**（可在「关于 Cursor」弹窗中查看并点击 `汉化助手版本 3.32.24.1` 访问项目主页）。

### 支持平台与全部 7 种 Release 编译产物

| 序号 | 编译产物 | 适用平台与架构 | 形态与推荐场景 |
| :---: | :--- | :--- | :--- |
| 1 | `CursorZH-windows-amd64.exe` | Windows 10 / 11 (x64, `windows/amd64`) | 单文件绿色启动器（内置原版图标），**Windows 推荐** |
| 2 | `CursorZH-darwin-arm64.dmg` | macOS Apple Silicon (M1/M2/M3/M4, `darwin/arm64`) | 图形化磁盘镜像（内含已签名 `CursorZH.app`），**M 芯片推荐** |
| 3 | `CursorZH-darwin-amd64.dmg` | macOS Intel (x64, `darwin/amd64`) | 图形化磁盘镜像（内含已签名 `CursorZH.app`），**Intel 推荐** |
| 4 | `CursorZH-darwin-arm64.app.zip` | macOS Apple Silicon (`darwin/arm64`) | 免挂载便携应用压缩包（解压即得 `CursorZH.app`） |
| 5 | `CursorZH-darwin-amd64.app.zip` | macOS Intel (`darwin/amd64`) | 免挂载便携应用压缩包（解压即得 `CursorZH.app`） |
| 6 | `CursorZH-darwin-arm64` | macOS Apple Silicon (`darwin/arm64`) | 纯命令行可执行二进制（适合终端 / 脚本调用） |
| 7 | `CursorZH-darwin-amd64` | macOS Intel (`darwin/amd64`) | 纯命令行可执行二进制（适合终端 / 脚本调用） |

> Release 同时附带 `SHA256SUMS.txt` 校验文件，可用于核验全部 7 个产物的完整性。

---

## 核心特性

- **轻量无痕引导（支持一键还原）**：仅在 `resources/app/out/main.js` 顶部挂载 1 行条件式 ESM 引导（仅当由 CursorZH 注入 `CURSORZH_HOOK` 环境变量时激活），不影响官方在线自动更新，随时可通过 `--restore` 一键还原主程序入口与语言包注册。
- **IDE + Agent（Molten）双模式全覆盖**：
  - **IDE 模式**：识别 `vscode-file://` 工作台与辅助窗口，汉化顶部菜单、工作台界面、Cursor Chat / Composer / Agent 面板、Cursor Settings 全部分类、模型与 MCP 设置，同时严格保护代码编辑区（`.monaco-editor`）、代码悬浮提示与自动补全弹窗（`.monaco-hover` / `.suggest-widget`）、终端（`.xterm`）、Markdown/扩展 Webview（`vscode-webview:`）、文件树文件名、标签页文件名与面包屑路径不被误翻译。
  - **Agent 模式（Molten）**：识别 `cursor-file://` 渲染窗口与本地子框架，汉化顶部栏、侧边栏、线程/工作树/自动化/插件/MCP/技能面板、审批操作与内置浏览器控制栏，同时保护代码块、AI 回复正文、Diff 代码行与 Markdown 预览。
- **双模式完全隔离**：
  - 通过 **CursorZH**（Windows 双击 `CursorZH-windows-amd64.exe`，macOS 打开 `CursorZH.app`）启动 → 以简体中文模式运行 Cursor。
  - 直接打开原版 **Cursor**（`Cursor.exe` / `Cursor.app`）→ 保持纯正英文原版，互不干扰。
- **单文件便携 · 0 MB 常驻内存**：
  - 原生 Go 编写、零第三方依赖、内置原版多分辨率图标。
  - 注入完成后立即退出，后台 **0 守护进程、0 MB 常驻内存**。
- **零子进程污染与极致流畅**：
  - `cursorzh_hook.js` 在 Electron 主进程加载后立即清理所有 `CURSORZH_*` 环境变量并卸载临时钩子，不会影响 Extension Host、终端 PTY、MCP Server 或 Node 调试器；采用「无闭包临时数据 + 58 KB 渲染引擎」两段式分离注入以释放每个渲染进程约 500 KB 的 V8 常驻源码内存，主进程注入缓存空闲 30 秒自动回收。
  - 渲染引擎采用词典 $O(1)$ 查表 + 动态规则按首字符/数字/混合 CJK 预分桶 + `WeakSet` 跳过区域 O(1) 缓存（含父节点继承）+ `requestAnimationFrame` 8ms 单帧时间切片，并内置 60 秒按需翻译网络熔断与离线冷却保护。
  - Go 启动器采用流式版本号提取、无外部词典零反序列化快路径与按内容比对按需同步，启动即退出，0 MB 常驻。
- **版本升级自然降级**：Cursor 官方升级后，已匹配文案继续保持中文，新增未收录文案自动保持英文，不会导致白屏或崩溃。

---

## 7 种编译产物使用方法

### 1. Windows x64（`CursorZH-windows-amd64.exe`）

- 下载 `CursorZH-windows-amd64.exe`，放到任意目录（也可重命名为 `CursorZH.exe` 或创建桌面快捷方式），**直接双击运行**即可。

### 2. macOS 安装镜像（`CursorZH-darwin-arm64.dmg` / `CursorZH-darwin-amd64.dmg`，推荐）

> Apple Silicon（M1/M2/M3/M4）请选择 `arm64`，Intel 芯片请选择 `amd64`。

1. 双击打开对应架构的 `.dmg` 镜像，将 **`CursorZH.app`** 拖入 **`Applications`（应用程序）** 文件夹。
2. 由于未进行 Apple Developer 付费公证，首次打开若提示「无法验证开发者 / 已损坏」，请在「终端」执行一次以下命令移除隔离属性：
   ```bash
   xattr -cr /Applications/CursorZH.app
   ```
3. 之后即可直接从「应用程序」/ 启动台 / Spotlight 双击 **`CursorZH`** 启动中文版 Cursor。

### 3. macOS 便携应用包（`CursorZH-darwin-arm64.app.zip` / `CursorZH-darwin-amd64.app.zip`）

1. 在访达双击解压 `.app.zip`（或在终端执行 `ditto -x -k CursorZH-darwin-arm64.app.zip .`），得到 **`CursorZH.app`**。
2. 将 `CursorZH.app` 拖入 `/Applications` 或任意目录，首次运行前在终端执行一次：
   ```bash
   xattr -cr /path/to/CursorZH.app
   ```
3. 双击 `CursorZH.app` 即可启动。

### 4. macOS 纯命令行二进制（`CursorZH-darwin-arm64` / `CursorZH-darwin-amd64`）

```bash
chmod +x ./CursorZH-darwin-arm64
xattr -d com.apple.quarantine ./CursorZH-darwin-arm64 2>/dev/null || true
./CursorZH-darwin-arm64
```

### 5. 命令行参数

| 参数 | 说明 |
| :--- | :--- |
| `--restore` | 一键无痕还原 `resources/app/out/main.js`（移除 1 行条件引导并清理 `.cursorzh.bak`），同时清理 `languagepacks.json` 中的 CursorZH 注册项（保留第三方官方语言包）。 |
| `--export-dict` | 导出内置词库 `dict_zh_cn.json` 与基线快照 `dict_zh_cn.base.json`（Windows 与 macOS 命令行模式导出至启动器同目录；macOS `.app` 模式导出至 `~/Library/Application Support/CursorZH/`）。修改后下次启动仅将相对基线改动的条目叠加到内置词库；老版本导出（无基线快照）用户升级后建议重新执行一次 `--export-dict`。 |
| `--debug` / `--cursorzh-debug` | 开启调试模式：在运行时目录输出 `debug.log`（Windows 为 `%LOCALAPPDATA%\CursorZH\runtime\debug.log`，macOS 为 `~/Library/Application Support/CursorZH/runtime/debug.log`），并在渲染进程暴露 `window.__CURSORZH_DUMP_UNTRANSLATED__()` 用于收集新版未翻译文案。 |
| 其他参数 | 原样透传给目标 Cursor 主程序。 |

---

## 安装路径查找顺序

启动器按以下优先级自动定位 Cursor（命中即止）：

1. **配置文件**：读取 `cursor-zh.json` 中的 `cursor_exe` 字段（Windows 与 macOS 命令行模式位于启动器同目录；macOS `.app` 模式位于 `~/Library/Application Support/CursorZH/cursor-zh.json`，支持填写 `.app` 路径，自动解析至 `Contents/MacOS/Cursor`）。
2. **平台默认安装路径**：
   - **Windows**：`%LOCALAPPDATA%\Programs\cursor\Cursor.exe`、`%LOCALAPPDATA%\cursor\Cursor.exe`、`%ProgramFiles%\cursor\Cursor.exe`、`D:\Program Files\cursor\Cursor.exe`
   - **macOS**：`/Applications/Cursor.app`、`~/Applications/Cursor.app`
3. **系统注册表（仅 Windows）**：检索 `HKCU` 与 `HKLM` 下的 `Software\Microsoft\Windows\CurrentVersion\Uninstall` 与 `Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall`（支持 `REG_EXPAND_SZ` 环境变量展开）。
4. **手动选择兜底**：若均未找到，弹出系统原生文件选择框供手动指定，并自动写入 `cursor-zh.json` 供下次直接复用。

---

## 工作原理

```text
CursorZH (Go 启动器)
  ├─ 1. 定位 Cursor 安装路径（配置文件 / 默认路径 / Windows 注册表 / 手动选择）
  ├─ 2. 在 resources/app/out/main.js 头部挂载 1 行条件式 ESM 引导（仅当携带 CURSORZH_HOOK 时生效；支持 --restore 一键无痕还原）
  ├─ 3. 同步运行时文件（cursorzh_hook.js / renderer_i18n.js / dict_zh_cn.json / vscode_zh_cn.json）并注册官方 languagepacks.json
  └─ 4. 携带 CURSORZH_HOOK 与 --locale=zh-cn 拉起 Cursor 并立即退出（0 MB 常驻）：
        ├─ Electron 主进程：劫持菜单栏并通过两段式分离注入向双模式窗口（cursor-file:// 与 vscode-file://）注入渲染引擎
        ├─ Agent 模式（Molten, cursor-file://）：8,232 条双模式词典（7,866 条正文 + 366 条菜单）+ 91 条动态规则 + 插件/MCP/轮播提示按需翻译
        └─ IDE 模式（VS Code Workbench, vscode-file://）：2,344 条原生 NLS 语言包 + 8,232 条 Cursor 专属 UI 汉化（在「关于 Cursor」弹窗展示「汉化助手版本」）
```

> **双模式隔离说明**：由于 `out/main.js` 中的 1 行引导仅在环境变量 `CURSORZH_HOOK` 存在时执行，**直接双击原版 `Cursor.exe` / `Cursor.app` 仍保持纯英文原版**；官方自动更新覆盖 `out/main.js` 后，下次通过 `CursorZH` 启动会自动重新挂载。

运行时数据存放目录：
- **Windows**：`%LOCALAPPDATA%\CursorZH\runtime\`
- **macOS**：`~/Library/Application Support/CursorZH/runtime/`
- 目录内文件：`cursorzh_hook.js`、`renderer_i18n.js`、`dict_zh_cn.json`、`langpack/vscode_zh_cn.json`、`plugin_cache_zh.json`。

---

## 从源码编译（全部 7 种产物）

### 环境要求

- **Go 1.24+**（见 [go.mod](go.mod)）
- **Node.js 18+**（可选，用于运行 JS 翻译引擎单元测试与语法检查）
- **macOS 系统工具**（仅打包 `.app.zip` 与 `.dmg` 时需要：`sips`、`iconutil`、`codesign`、`ditto`、`hdiutil`）

### 方式 A：GitHub Actions 自动构建全部 7 种产物（推荐）

推送 `v*` 标签即可自动在 `windows-latest` 与 `macos-latest` 并行测试、构建全部 7 种产物并发布到 GitHub Release：

```bash
git tag v3.32.24.1
git push origin v3.32.24.1
```

### 方式 B：在 macOS 上编译全部 6 种 macOS 产物

```bash
node assets/renderer_i18n_test.js
node -c assets/cursorzh_hook.js
GOOS=darwin GOARCH=amd64 go vet ./...
GOOS=darwin GOARCH=arm64 go vet ./...
go test -v ./...

chmod +x scripts/package-macos.sh
./scripts/package-macos.sh arm64
./scripts/package-macos.sh amd64
```

### 方式 C：在 Windows（PowerShell）上编译 Windows 产物

```powershell
node assets/renderer_i18n_test.js
node -c assets/cursorzh_hook.js
go vet ./...
go test -v ./...

$env:CGO_ENABLED="0"
$env:GOOS="windows"
$env:GOARCH="amd64"
New-Item -ItemType Directory -Force dist | Out-Null
go build -ldflags="-s -w -H windowsgui" -o dist/CursorZH-windows-amd64.exe ./cmd/cursor-zh
```

---

## 版本号规则与重新提取图标

- **版本号命名规则**：Cursor 汉化助手的版本号严格按照所兼容的 **Cursor 官方版本号** 命名。例如，当 Cursor 官方版本为 `3.32.10` 时，兼容该版本的汉化助手版本号为 **`3.32.10`** 或 **`3.32.10.*`**（如 `3.32.10.1`、`3.32.10.2`，用于在适配同一官方版本期间补充词条或优化功能）。
- **更新版本号**：在 `tools/builddict/main.js` 中修改 `version` 并运行 `node tools/builddict/main.js` 重新生成 `assets/dict_zh_cn.json` 与 `assets/vscode_zh_cn.json`，同时同步 `assets/renderer_i18n.js`、`internal/launcher/launcher.go` 及单测中的默认版本号（该版本号会显示在「关于 Cursor」弹窗中，并自动写入 macOS `.app` 的 `Info.plist`）。
- **重新提取图标**：如官方更换了应用图标，可重新提取并生成 Windows `.syso` 资源（macOS 的 `.icns` 会在打包时自动从 `assets/app.ico` 生成）。`-compact` 会去掉重复尺寸并把 BMP 帧转为 PNG，以减小产物体积：
  ```powershell
  go run ./tools/genicon -extract "$env:LOCALAPPDATA\Programs\cursor\Cursor.exe" -ico "assets\app.ico" -compact -syso "cmd\cursor-zh\resource_windows_amd64.syso"
  ```
