'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { createTranslator, splitTipTranslation } = require('./renderer_i18n.js');

const dict = JSON.parse(fs.readFileSync(path.join(__dirname, 'dict_zh_cn.json'), 'utf8'));
const { translateString } = createTranslator(dict);

// 1. Version & dictionary scale
assert.strictEqual(dict.version, '3.32.10.0');
assert.ok(Object.keys(dict.exact).length >= 5000, 'expected full source-derived dictionary (>= 5000 exact entries)');

// 2. Top-level menu & IDE workbench core strings
assert.strictEqual(translateString('File', false), '文件');
assert.strictEqual(translateString('Edit', false), '编辑');
assert.strictEqual(translateString('Selection', false), '选择');
assert.strictEqual(translateString('View', false), '视图');
assert.strictEqual(translateString('Go', false), '转到');
assert.strictEqual(translateString('Run', false), '运行');
assert.strictEqual(translateString('Terminal', false), '终端');
assert.strictEqual(translateString('Window', false), '窗口');
assert.strictEqual(translateString('Help', false), '帮助');
assert.strictEqual(translateString('Check for Updates\u2026', false), '检查更新...');
assert.strictEqual(translateString('About Cursor', false), '关于 Cursor');
assert.strictEqual(translateString('Match Case', false), '区分大小写');
assert.strictEqual(translateString('No problems have been detected in the workspace.', false), '工作区中未检测到问题。');

// 3. Cursor IDE & Glass mode (Settings, Composer/Chat, Modes, Rules, MCP, Models)
assert.strictEqual(translateString('Cursor Settings', false), 'Cursor 设置');
assert.strictEqual(translateString('General', false), '常规');
assert.strictEqual(translateString('Models', false), '模型');
assert.strictEqual(translateString('Tools & MCP', false), '工具与 MCP');
assert.strictEqual(translateString('Rules & Memories', false), '规则与记忆');
assert.strictEqual(translateString('Indexing & Docs', false), '索引与文档');
assert.strictEqual(translateString('Cloud Agents', false), '云端智能体');
assert.strictEqual(translateString('Billing & Invoices', false), '账单与发票');
assert.strictEqual(translateString('Privacy Mode', false), '隐私模式');
assert.strictEqual(translateString('Follow System Color Scheme', false), '跟随系统配色方案');
assert.strictEqual(translateString('UI Font Family', false), '界面字体');
assert.strictEqual(translateString('Code Font Family', false), '代码字体');
assert.strictEqual(translateString('Plan, search, make edits, run commands', false), '规划、搜索、编辑代码并运行命令');
assert.strictEqual(translateString('Open as Editor', false), '以编辑器标签页打开');
assert.strictEqual(translateString('Open as Pane', false), '以侧边面板打开');
assert.strictEqual(translateString('Context Usage', false), '上下文用量');
assert.strictEqual(translateString('Extend Cursor with Plugins', false), '使用插件扩展 Cursor');
assert.strictEqual(translateString('Teach Cursor New Skills', false), '为 Cursor 教授新技能');
assert.strictEqual(translateString('Accept All', false), '全部接受');
assert.strictEqual(translateString('Reject All', false), '全部拒绝');
assert.strictEqual(translateString('Keep All', false), '全部保留');
assert.strictEqual(translateString('Undo All', false), '全部撤销');
assert.strictEqual(translateString('Add Context', false), '添加上下文');
assert.strictEqual(translateString('Plan, search, build anything', true), '规划、搜索、构建任何内容');

// 4. Cursor Agent mode (Molten) core & official zh-CN.gen entries
assert.strictEqual(translateString('Agents', false), '智能体');
assert.strictEqual(translateString('New Agent', false), '新建智能体');
assert.strictEqual(translateString('Open in Editor', false), '在编辑器中打开');
assert.strictEqual(translateString('Switch to Editor', false), '切换到编辑器');
assert.strictEqual(translateString('Switch to Agents', false), '切换到智能体');
assert.strictEqual(translateString('Automations', false), '自动化任务');
assert.strictEqual(translateString('Worktrees', false), '工作树');
assert.strictEqual(translateString('Changes', false), '更改');
assert.strictEqual(translateString('Browser', false), '浏览器');
assert.strictEqual(translateString('Search threads...', true), '搜索对话线程...');
assert.strictEqual(translateString('Ask anything...', true), '随便问点什么...');

// 5. Dynamic regex patterns (counts, times, thinking, status bar)
assert.strictEqual(translateString('Thinking for 12s', false), '已思考 12 秒');
assert.strictEqual(translateString('3 files changed', false), '已更改 3 个文件');
assert.strictEqual(translateString('1 file changed', false), '已更改 1 个文件');
assert.strictEqual(translateString('5 minutes ago', false), '5 分钟前');
assert.strictEqual(translateString('2 hours ago', false), '2 小时前');
assert.strictEqual(translateString('just now', false), '刚刚');
assert.strictEqual(translateString('Version 3.32.10', false), '版本 3.32.10');
assert.strictEqual(translateString('Editing main.go', false), '正在编辑 main.go');
assert.strictEqual(translateString('Reading package.json', false), '正在读取 package.json');
assert.strictEqual(translateString('Ln 42, Col 8', false), '行 42，列 8');
assert.strictEqual(translateString('Spaces: 4', false), '空格：4');
assert.strictEqual(translateString('Showing 0', false), '显示 0 项');
assert.strictEqual(translateString('9 tools enabled', false), '已启用 9 个工具');
assert.strictEqual(translateString('36 tools enabled', false), '已启用 36 个工具');
assert.strictEqual(translateString('New Browser', false), '新建浏览器');
assert.strictEqual(translateString('Open IDE', false), '打开 IDE');
assert.strictEqual(translateString('View License', false), '查看许可证');
assert.strictEqual(translateString('Featured', false), '精选推荐');
assert.strictEqual(translateString('Add', false), '添加');
assert.strictEqual(translateString('Open config', false), '打开配置');
assert.strictEqual(translateString('Cursor Marketplace', false), 'Cursor 插件市场');
assert.strictEqual(translateString('Search This PC...', true), '搜索此电脑...');
assert.strictEqual(translateString('Plan, Build, / for skills, @ for context', true), '规划、构建，输入 / 调用技能，输入 @ 添加上下文');
assert.strictEqual(translateString('Review code instead of editing it', false), '仅审查代码而不进行修改');
assert.strictEqual(translateString('Create Cursor rules for persistent AI guidance.', false), '创建 Cursor 规则以提供持久的 AI 指导。');
assert.strictEqual(translateString('Create Cursor Agent Skills.', false), '创建 Cursor 智能体技能。');
assert.strictEqual(translateString('Scaffold a new Agent SDK agent: short AskQuestion interview, then verify', false), '脚手架创建新的 Agent SDK 智能体：通过简短问答生成并验证项目。');
assert.strictEqual(translateString('Keep a PR merge-ready by triaging comments, resolving clear conflicts, and fixing CI', false), '自动处理 PR 评论、解决明显冲突并修复 CI，保持 PR 随时可合并。');
assert.strictEqual(translateString('Fast', false), '极速');
assert.strictEqual(translateString('Context', false), '上下文');
assert.strictEqual(translateString('Effort', false), '推理深度');
assert.strictEqual(translateString('Extra High', false), '超高');
assert.strictEqual(translateString('High Fast', false), '高 · 极速');
assert.strictEqual(translateString('Significantly faster but consumes more usage', false), '速度显著更快，但会消耗更多用量');
assert.strictEqual(translateString("SpaceXAI's most powerful model, built for complex coding and knowledge work.", false), 'SpaceXAI 最强大的模型，专为复杂编程与知识工作打造。');
assert.strictEqual(translateString('256k context window', false), '256k 上下文窗口');
assert.strictEqual(translateString('Version: high effort', false), '版本：高推理深度');
assert.strictEqual(translateString('Version 3.32.10 (user setup)', false), '版本 3.32.10（用户安装版）');
assert.strictEqual(translateString('2026年11月26日 13:52 (1 day ago)', false), '2026年11月26日 13:52（1 天前）');
assert.strictEqual(translateString('Copy version info', false), '复制版本信息');
assert.strictEqual(translateString('Copyright © 2026 Anysphere. All rights reserved.', false), '版权所有 © 2026 Anysphere。保留所有权利。');
assert.strictEqual(translateString('Search or enter URL', true), '搜索或输入网址');
assert.strictEqual(translateString('Search or enter URL...', true), '搜索或输入网址...');
assert.strictEqual(translateString('来自 the Cursor 插件市场', false), '来自 Cursor 插件市场');
assert.strictEqual(translateString('Cursor Tab', false), 'Cursor 智能补全');
assert.strictEqual(translateString('1 Terminal', false), '1 个终端');
assert.strictEqual(translateString('Take Screenshot', false), '截取屏幕截图');
assert.strictEqual(translateString('Hard Reload', false), '强制重新加载');
assert.strictEqual(translateString('Copy Current URL', false), '复制当前网址');
assert.strictEqual(translateString('Idea', false), '想法');
assert.strictEqual(translateString('Urgent', false), '紧急');
assert.strictEqual(translateString('Apps Panel', false), '应用面板');
assert.strictEqual(translateString('Toggle Performance Debug Bar', false), '切换性能调试栏');
assert.strictEqual(translateString('Questionnaire', false), '问卷调查');
assert.strictEqual(translateString('Queued Message', false), '排队消息');
assert.strictEqual(translateString('Show Notification Progress Demo', false), '显示通知进度演示');
assert.strictEqual(translateString('Update Cursor', false), '更新 Cursor');
assert.strictEqual(translateString('Developer', false), '开发者');
assert.strictEqual(translateString('Developer: Reveal User Data Folder', false), '开发者：打开用户数据文件夹');
assert.strictEqual(translateString('Auto-Approve Mode Transitions', false), '自动批准模式切换');
assert.strictEqual(translateString('Auto-Accept Web Search', false), '自动接受联网搜索');
assert.strictEqual(translateString('11m', false), '11分钟');
assert.strictEqual(translateString('3h', false), '3小时');
assert.strictEqual(translateString('2d', false), '2天');
assert.strictEqual(translateString('Could not open your SSH configuration file.', false), '无法打开你的 SSH 配置文件。');
assert.strictEqual(translateString('Plan changes', true), '规划更改');
assert.strictEqual(translateString('Debug issues', true), '调试问题');
assert.strictEqual(translateString('Coordinate tasks', true), '协同任务');
assert.strictEqual(translateString('Ask questions', true), '提出问题');
assert.strictEqual(translateString('Cycle Effort', false), '切换推理深度');
assert.strictEqual(translateString('to dictate', false), '开始语音输入');
assert.strictEqual(translateString('Search repositories, environments...', true), '搜索代码仓库、环境...');
assert.strictEqual(translateString('Add to Cursor', false), '添加到 Cursor');
assert.strictEqual(translateString('Manual', false), '手动');
assert.strictEqual(translateString('Startup', false), '启动');
assert.strictEqual(translateString('Tips', false), '使用技巧');
assert.strictEqual(translateString('Default Sound', false), '默认提示音');
assert.strictEqual(translateString('Extension Security', false), '扩展安全');
assert.strictEqual(translateString('Verify Extension Signatures', false), '验证扩展签名');
assert.strictEqual(translateString('Improve Cursor for everyone', false), '帮助改进 Cursor');
assert.strictEqual(translateString('No updates available', false), '当前已是最新版本');
assert.strictEqual(translateString('Code Block Word Wrap', false), '代码块自动换行');
assert.strictEqual(translateString('Themed Diff Backgrounds', false), '主题差异背景色');
assert.strictEqual(translateString('Zoom', false), '缩放');
assert.strictEqual(translateString('System font', false), '系统字体');
assert.strictEqual(translateString('All Fonts', false), '全部字体');
assert.strictEqual(translateString('System monospace', false), '系统等宽字体');
assert.strictEqual(translateString('On', false), '开启');
assert.strictEqual(translateString('Adjust Plan', false), '调整方案');
assert.strictEqual(translateString('Included in Pro', false), 'Pro 方案包含');
assert.strictEqual(translateString('Usage limits reset on 12月22日 (26 days left)', false), '用量限额将于 12月22日 重置（剩余 26 天）');
assert.strictEqual(translateString('On-demand limit saved successfully', false), '按需用量限额已保存');
assert.strictEqual(translateString('Third-Party Imports', false), '第三方导入');
assert.strictEqual(translateString('Import Claude Code Conversations', false), '导入 Claude Code 对话');
assert.strictEqual(translateString('Context and Tools', false), '上下文与工具');
assert.strictEqual(translateString('Web Search Tool', false), '联网搜索工具');
assert.strictEqual(translateString('Web Fetch Tool', false), '网页抓取工具');
assert.strictEqual(translateString('Execution and Approvals', false), '执行与审批');
assert.strictEqual(translateString('Run Mode', false), '运行模式');
assert.strictEqual(translateString('Allowlist', false), '允许列表');
assert.strictEqual(translateString('File-Deletion Protection', false), '文件删除保护');
assert.strictEqual(translateString('External-File Protection', false), '外部文件保护');
assert.strictEqual(translateString('Command Allowlist', false), '命令允许列表');
assert.strictEqual(translateString('Self-Hosted Workers', false), '自托管工作节点');
assert.strictEqual(translateString('启用 local self-hosted workers', false), '启用本地自托管工作节点');
assert.strictEqual(translateString('Task Models', false), '任务模型');
assert.strictEqual(translateString('Explore Subagent Model', false), '探索子智能体模型');
assert.strictEqual(translateString('Coordinator effort', false), '协调器推理深度');
assert.strictEqual(translateString('Status Chimes', false), '状态提示音');
assert.strictEqual(translateString('Inside Cursor', false), '在 Cursor 内打开');
assert.strictEqual(translateString('Browser & Network', false), '浏览器与网络');
assert.strictEqual(translateString('Network Diagnostics', false), '网络诊断');
assert.strictEqual(translateString('Run Diagnostic', false), '运行诊断');
assert.strictEqual(translateString('Tab', false), 'Tab 补全');
assert.strictEqual(translateString('Partial Accepts', false), '部分接受');
assert.strictEqual(translateString('Auto Import for Python', false), 'Python 自动导入');
assert.strictEqual(translateString('Enable auto import for Python. This is a beta feature.', false), '启用 Python 自动导入（测试版功能）。');
assert.strictEqual(translateString('Enable LSPs for Worktrees', false), '为工作树启用 LSP');
assert.strictEqual(translateString('Keybinding: Ctrl+RightArrow', false), '快捷键：Ctrl+RightArrow');
assert.strictEqual(translateString("Automatically update Cursor while you're away", false), '在你离开电脑时自动更新 Cursor');
assert.strictEqual(translateString('to set up specialized agents that Cursor can use to parallelize work', false), '来配置专用子智能体，让 Cursor 并行处理任务');
assert.strictEqual(translateString('Configure Computer Use', false), '配置 Computer Use');
assert.strictEqual(translateString('1 source', false), '1 个来源');
assert.strictEqual(translateString('Running Diagnostic', false), '正在运行诊断');
assert.strictEqual(translateString('New Window with Profile', false), '使用配置文件新建窗口');
assert.strictEqual(translateString('Reopen Closed Editor', false), '重新打开已关闭的编辑器');
assert.strictEqual(translateString('Export Profile (默认)...', false), '导出配置文件（默认）...');
assert.strictEqual(translateString('Configure Snippets', false), '配置代码片段');
assert.strictEqual(translateString('Duplicate Selection', false), '复制所选内容');
assert.strictEqual(translateString('Sticky Scroll', false), '粘性滚动');
assert.strictEqual(translateString('Split Up', false), '向上拆分');
assert.strictEqual(translateString('Grid (2x2)', false), '网格 (2x2)');
assert.strictEqual(translateString('Multiple Tabs', false), '多个标签页');
assert.strictEqual(translateString('Next Used Editor in Group', false), '组中的下一个已使用编辑器');
assert.strictEqual(translateString('Add Symbol to Current Chat', false), '将符号添加到当前对话');
assert.strictEqual(translateString('Go to Bracket', false), '转到括号');
assert.strictEqual(translateString('Next Problem', false), '下一个问题');
assert.strictEqual(translateString('New Breakpoint', false), '新建断点');
assert.strictEqual(translateString('Conditional Breakpoint...', false), '条件断点...');
assert.strictEqual(translateString('Show Running Tasks...', false), '显示正在运行的任务...');
assert.strictEqual(translateString('Configure Default Build Task...', false), '配置默认生成任务...');
assert.strictEqual(translateString('Show Release Notes', false), '显示发行说明');
assert.strictEqual(translateString('Give Feedback...', false), '提供反馈...');
assert.strictEqual(translateString('Toggle Agents (Ctrl+Alt+J)', false), '切换智能体 (Ctrl+Alt+J)');
assert.strictEqual(translateString('Open Cursor Settings', false), '打开 Cursor 设置');
assert.strictEqual(translateString('Agents Window', false), '智能体窗口');
assert.strictEqual(translateString('Show Chat History', false), '显示对话历史');
assert.strictEqual(translateString('Show Opened Editors', false), '显示已打开的编辑器');
assert.strictEqual(translateString('Configure Icon Visibility', false), '配置图标可见性');
assert.strictEqual(translateString('Open project', false), '打开项目');
assert.strictEqual(translateString('Clone repo', false), '克隆仓库');
assert.strictEqual(translateString('Try a new window for running parallel agents', false), '体验用于并行运行智能体的新窗口');
assert.strictEqual(translateString('Import Settings from VS Code', false), '从 VS Code 导入设置');
assert.strictEqual(translateString('Reset "Don\'t Ask Again" Dialogs', false), '重置“不再询问”对话框');
assert.strictEqual(translateString('Window Layout', false), '窗口布局');
assert.strictEqual(translateString('Conversation Density', false), '对话密度');
assert.strictEqual(translateString('Auto-Hide Editor When Empty', false), '空编辑器时自动隐藏');
assert.strictEqual(translateString('Open Chat as Editor Tabs', false), '以编辑器标签页打开对话');
assert.strictEqual(translateString('NEW', false), '新');
assert.strictEqual(translateString('Applying Changes', false), '应用更改');
assert.strictEqual(translateString('Inline Diffs', false), '行内差异对比');
assert.strictEqual(translateString('Auto Format on Agent Finish', false), '智能体完成后自动格式化');
assert.strictEqual(translateString('Terminal Hint', false), '终端提示');
assert.strictEqual(translateString('Cloud Agents require a Git repository in an open folder.', false), '云端智能体需要在已打开的文件夹中包含 Git 仓库。');
assert.strictEqual(translateString('Switch to Agents Window', false), '切换到智能体窗口');
assert.strictEqual(translateString('Group 1', false), '组 1');
assert.strictEqual(translateString('Group 5', false), '组 5');
assert.strictEqual(translateString('Next Group', false), '下一组');
assert.strictEqual(translateString('Group Below', false), '下方组');
assert.strictEqual(translateString('Search settings Ctrl+F', true), '搜索设置 Ctrl+F');
assert.strictEqual(translateString('Open a Remote Window', false), '打开远程窗口');
assert.strictEqual(translateString('Select an option to open a Remote Window', true), '选择一个选项以打开远程窗口');
assert.strictEqual(translateString('Remote-SSH', false), '远程 - SSH');
assert.strictEqual(translateString('Dev Container', false), '开发容器');
assert.strictEqual(translateString('NO FOLDER OPENED', false), '尚未打开文件夹');
assert.strictEqual(translateString('You have not yet opened a folder.', false), '尚未打开文件夹。');
assert.strictEqual(translateString('You can clone a repository locally.', false), '你可以将代码仓库克隆到本地。');
assert.strictEqual(translateString('files to include', false), '要包含的文件');
assert.strictEqual(translateString('files to exclude', false), '要排除的文件');
assert.strictEqual(translateString('In order to use Git features, you can open a folder containing a Git repository or clone from a URL.', false), '若要使用 Git 功能，你可以打开包含 Git 仓库的文件夹，或从 URL 克隆仓库。');
assert.strictEqual(translateString('Search Extensions in Marketplace', true), '在扩展市场中搜索扩展');
assert.strictEqual(translateString('Click to import all local Cursor extensions', false), '点击导入所有本地 Cursor 扩展');
assert.strictEqual(translateString("(don't show again)", false), '（不再显示）');
assert.strictEqual(translateString('SSH TARGETS', false), 'SSH 目标');
assert.strictEqual(translateString('Add New', false), '新增');
assert.strictEqual(translateString('The active editor cannot provide outline information.', false), '活动编辑器无法提供大纲信息。');
assert.strictEqual(translateString('The active editor cannot provide timeline information.', false), '活动编辑器无法提供时间线信息。');
assert.strictEqual(translateString('Pin Current Timeline', false), '固定当前时间线');
assert.strictEqual(translateString('Filter Timeline', false), '筛选时间线');
assert.strictEqual(translateString('Disable globally', false), '全局禁用');
assert.strictEqual(translateString('auto (default)', false), '自动（默认）');
assert.strictEqual(translateString('fast', false), '极速');
assert.strictEqual(translateString('Snooze', false), '暂停');
assert.strictEqual(translateString('No Notifications', false), '没有通知');
assert.strictEqual(translateString('Editor Settings', false), '编辑器设置');
assert.strictEqual(translateString('Configure font, formatting, minimap and more', false), '配置字体、格式化、缩略图等');
assert.strictEqual(translateString('Edit keyboard shortcuts', false), '编辑键盘快捷方式');
assert.strictEqual(translateString('Island', false), '悬浮岛');
assert.strictEqual(translateString('Text Size', false), '文字大小');
assert.strictEqual(translateString('Small', false), '小');
assert.strictEqual(translateString('Large', false), '大');
assert.strictEqual(translateString('Extra Large', false), '特大');
assert.strictEqual(translateString('Agent Autocomplete', false), '智能体自动补全');
assert.strictEqual(translateString('Agent Review', false), '智能体代码审查');
assert.strictEqual(translateString('Start Agent Review on Commit', false), '提交时启动智能体审查');
assert.strictEqual(translateString('Include Submodules in Agent Review', false), '在智能体审查中包含子模块');
assert.strictEqual(translateString('Default Approach', false), '默认审查方式');
assert.strictEqual(translateString('No forwarded ports. Forward a port to access your locally running services over the internet.', false), '尚无已转发的端口。转发端口即可通过互联网访问本地运行的服务。');
assert.strictEqual(translateString('Forward a Port', false), '转发端口');
assert.strictEqual(translateString('Please start a debug session to evaluate expressions', true), '请先启动调试会话以计算表达式');
assert.strictEqual(translateString('Filter (e.g. text, !exclude, \\escape)', true), '筛选（例如 text、!exclude、\\escape）');
assert.strictEqual(translateString('Debug Console: Focus Find (Ctrl+Alt+F)', false), '调试控制台：聚焦查找 (Ctrl+Alt+F)');
assert.strictEqual(translateString('Clear Console', false), '清空控制台');
assert.strictEqual(translateString('Hide Panel (Ctrl+J)', false), '隐藏面板 (Ctrl+J)');
assert.strictEqual(translateString('More Filters...', false), '更多筛选条件...');
assert.strictEqual(translateString('Add files', false), '添加文件');
assert.strictEqual(translateString('Add Skills', false), '添加技能');
assert.strictEqual(translateString('Terminals', false), '终端');
assert.strictEqual(translateString('Past Chats', false), '历史对话');
assert.strictEqual(translateString('Branch (Diff with Main)', false), '分支（与主分支对比差异）');
assert.strictEqual(translateString('Search Agents...', true), '搜索智能体...');
assert.strictEqual(translateString('Tab Stats: 0/0 (0%)', false), '补全统计：0/0 (0%)');
assert.strictEqual(translateString('Agent Stats: 0/0 (0%)', false), '智能体统计：0/0 (0%)');
assert.strictEqual(translateString('No commit scored', false), '暂无提交评分');
assert.strictEqual(translateString('Additional Views', false), '更多视图');
assert.strictEqual(translateString('Turn Auto Scrolling Off', false), '关闭自动滚动');
assert.strictEqual(translateString('Open Output in Editor', false), '在编辑器中打开输出');
assert.strictEqual(translateString('Open Output in New Window', false), '在新窗口中打开输出');
assert.strictEqual(translateString('Save Output As...', false), '将输出另存为...');
assert.strictEqual(translateString('Show Active File Only', false), '仅显示当前活动文件');
assert.strictEqual(translateString('Launch Profile...', false), '启动配置文件...');
assert.strictEqual(translateString('Clear Terminal', false), '清空终端');
assert.strictEqual(translateString('Configure Terminal Settings', false), '配置终端设置');
assert.strictEqual(translateString('Select Default Profile', false), '选择默认配置文件');
assert.strictEqual(translateString('Forwarded Address', false), '转发地址');
assert.strictEqual(translateString('Running Process', false), '正在运行的进程');
assert.strictEqual(translateString('Local History: Find Entry to Restore...', false), '本地历史记录：查找要恢复的条目...');
assert.strictEqual(translateString('Follow Cursor', false), '跟随光标');
assert.strictEqual(translateString('Sort By: Position', false), '排序方式：位置');
assert.strictEqual(translateString('Clear Extensions Search Results', false), '清除扩展搜索结果');
assert.strictEqual(translateString('Most Popular', false), '最热门');
assert.strictEqual(translateString('Recently Published', false), '最新发布');
assert.strictEqual(translateString('Workspace Unsupported', false), '工作区不支持');
assert.strictEqual(translateString('Programming Languages', false), '编程语言');
assert.strictEqual(translateString('Install Count', false), '安装次数');
assert.strictEqual(translateString('Actions...', false), '操作...');
assert.strictEqual(translateString('Remote Explorer', false), '远程资源管理器');
assert.strictEqual(translateString('Select Color Theme for System Light Mode', true), '选择系统浅色模式的颜色主题');
assert.strictEqual(translateString('Browse Additional Color Themes...', false), '浏览更多颜色主题...');
assert.strictEqual(translateString('light themes', false), '浅色主题');
assert.strictEqual(translateString('dark themes', false), '深色主题');
assert.strictEqual(translateString('Close Pane', false), '关闭窗格');
assert.strictEqual(translateString("We've introduced a new home for all the ways to customize Cursor.", false), '我们为所有自定义 Cursor 的方式打造了全新的统一入口。');
assert.strictEqual(translateString('Manage your account and billing', false), '管理你的账号与账单');

// 5b. Agent home rotating tips & footer CTA + inline pill splitter
assert.strictEqual(
  translateString('Messages sent while Cursor is working can steer it mid-run without interrupting - turn it on under New Messages in Agent settings', false),
  '在 Cursor 运行时发送消息可在不中断任务的情况下实时引导方向 — 可在智能体设置的“新消息”中开启'
);
assert.strictEqual(
  translateString('Plugins help you customize Cursor for your workflows - use /add-plugin to get started', false),
  '插件可帮助你为工作流自定义 Cursor — 使用 /add-plugin 开始体验'
);
assert.strictEqual(
  translateString('Voice mode lets you dictate better prompts for your agents', false),
  '语音模式让你可以用口述为智能体输入更清晰的提示词'
);
assert.strictEqual(
  translateString('Use /loop to run a prompt on a schedule', false),
  '使用 /loop 按计划定时运行提示词'
);
assert.strictEqual(translateString('Tip dismissed. You can turn off future tips in Settings', false), '已隐藏提示，可在设置中关闭后续提示');
assert.strictEqual(translateString('Hide tips', true), '隐藏提示');
assert.strictEqual(translateString('Import your Claude Code conversations', false), '导入你的 Claude Code 对话');
assert.strictEqual(translateString('Sync your chats and continue them in Cursor', false), '同步你的对话并在 Cursor 中继续');
assert.strictEqual(translateString('Pin to workspace', false), '固定到工作区');
assert.strictEqual(translateString('Unpin from workspace', false), '取消固定到工作区');
assert.strictEqual(translateString('Change All Occurrences', false), '更改所有匹配项');
assert.strictEqual(translateString('Refactor...', false), '重构...');
assert.strictEqual(translateString('Source Action...', false), '源代码操作...');
assert.strictEqual(translateString('Rename Symbol', false), '重命名符号');
assert.strictEqual(translateString('Format Document', false), '格式化文档');
assert.strictEqual(translateString('Show rotating tips on the empty screen', false), '在空白首页显示轮播使用提示');
assert.strictEqual(translateString('Controls which windows Cursor restores on startup', false), '控制 Cursor 在启动时恢复哪些窗口');
assert.strictEqual(translateString('Show Cursor in system tray', false), '在系统托盘中显示 Cursor 图标');
assert.strictEqual(translateString('Choose Custom Sound...', false), '选择自定义提示音...');
assert.strictEqual(translateString('Include Third-Party Plugins, Skills, and Other Configs', false), '包含第三方插件、技能及其他配置');
assert.strictEqual(translateString('Allow Agent to search the web for relevant information', false), '允许智能体联网搜索相关信息');
assert.strictEqual(translateString('Use the legacy terminal tool in agent mode, for use on systems with unsupported shell configurations', false), '在智能体模式下使用旧版终端工具，适用于不支持当前 Shell 配置的系统');
assert.strictEqual(translateString('Accept the next word of a suggestion via Ctrl+Right', false), '按 Ctrl+Right 接受建议中的下一个单词');
assert.strictEqual(translateString('Submit with Ctrl + Enter', false), '使用 Ctrl + Enter 发送');
assert.strictEqual(translateString('Submit with \u2318 + Enter', false), '使用 \u2318 + Enter 发送');
assert.strictEqual(translateString('Ctrl+Enter submits chat, Enter inserts a newline, and primary actions move to Ctrl+Alt+Enter', false), '按 Ctrl+Enter 发送对话，按 Enter 换行，主要快捷操作移至 Ctrl+Alt+Enter');
assert.strictEqual(translateString('\u2318Enter submits chat, Enter inserts a newline, and primary actions move to \u2325\u2318Enter', false), '按 \u2318Enter 发送对话，按 Enter 换行，主要快捷操作移至 \u2325\u2318Enter');
assert.strictEqual(translateString('Open Agents Window on Startup', false), '启动时打开智能体窗口');

assert.deepStrictEqual(
  splitTipTranslation('语音模式让你可以用口述为智能体输入更清晰的提示词', []),
  ['语音模式让你可以用口述为智能体输入更清晰的提示词']
);
assert.deepStrictEqual(
  splitTipTranslation('插件可帮助你为工作流自定义 Cursor — 使用 /add-plugin 开始体验', ['/add-plugin']),
  ['插件可帮助你为工作流自定义 Cursor — 使用 ', ' 开始体验']
);
assert.deepStrictEqual(
  splitTipTranslation('使用/loop按计划定时运行提示词', ['/loop']),
  ['使用 ', ' 按计划定时运行提示词']
);
assert.deepStrictEqual(
  splitTipTranslation('先使用/plan规划，再用@docs补充上下文', ['/plan', '@docs']),
  ['先使用 ', ' 规划，再用 ', ' 补充上下文']
);
assert.strictEqual(splitTipTranslation('使用添加插件命令开始体验', ['/add-plugin']), null);

// 6. AutoCache isolation (never leaks unless allowAutoCache is true)
const { translateString: txWithCache } = createTranslator(dict, {
  'GitHub MCP': 'GitHub MCP',
  'Connect your repositories and pull requests.': '连接你的代码仓库与拉取请求。'
});
assert.strictEqual(txWithCache('Connect your repositories and pull requests.', false, false), null);
assert.strictEqual(txWithCache('Connect your repositories and pull requests.', false, true), '连接你的代码仓库与拉取请求。');

// 7. Safety: already Chinese, numeric, unmatched, oversized, and long sentences NOT half-translated
assert.strictEqual(translateString('已经是中文', false), null);
assert.strictEqual(translateString('12345', false), null);
assert.strictEqual(translateString('Enter', false), null);
assert.strictEqual(translateString('Some brand new v4.0 experimental button', false), null);
assert.strictEqual(translateString('a'.repeat(700), false), null);
assert.strictEqual(translateString('Enable automatic saving of dirty editors after a delay.', false), null);
assert.strictEqual(translateString('Disable hardware acceleration if you experience visual artifacts.', false), null);
assert.strictEqual(translateString('Configure how the editor handles whitespace, indentation, and formatting.', false), null);
assert.strictEqual(translateString('Reading files from remote repositories may take longer on slow connections.', false), null);
assert.strictEqual(translateString('Included in this release are several stability improvements.', false), null);

// 7b. Top-level pipe alternation in custom patterns must match both sides
const { translateString: txCustomPipe } = createTranslator({
  patterns: [{ regex: '^Foo|Bar$', replace: '命中' }]
});
assert.strictEqual(txCustomPipe('Foo', false), '命中');
assert.strictEqual(txCustomPipe('Bar', false), '命中');

// 8. Performance benchmark (5000 unmatched English strings)
const t0 = Date.now();
for (let i = 0; i < 5000; i++) {
  translateString('Some unmatched English text string number ' + i, false);
}
const elapsedMs = Date.now() - t0;
console.log(
  'ALL CURSORZH JS TRANSLATOR TESTS PASSED (dict exact: ' +
  Object.keys(dict.exact).length + ', 5000 unmatched lookups: ' + elapsedMs + 'ms)'
);
