# Thinking Viewer (`thinking-viewer`)

Antigravity 插件，集成了**本地思考链审计**、**全局规则快速切换**、**`PreInvocation` Hook 角色锁**，以及可脱离编程底座运行的**多话题「纯净模式」对话工作台**（支持直连 Gemini API、OpenAI 兼容接口与本地 Ollama）。

> 仓库已包含预编译的 `dist/` 产物（`index.html`、`server.mjs`、`hook.mjs`），下载后只需安装运行时依赖即可启用；同时也包含完整 TypeScript 源码与 Vite / esbuild 构建配置，支持随时二次开发与编译。

> [!CAUTION]
> **重要免责声明（使用前必读）**
> 本项目仅为**纯本地开源工具**（BYOK / 自备密钥与自备提示词），不提供、不内置亦不代理任何 AI 模型服务或 API Key；全部请求均由用户在本地直接发往其自主配置的模型端点。  
> 用户应对自身加载的 `.md` / `.txt` 规则、提示词及上游模型返回内容承担全部法律、合规与平台条款责任，**严禁用于任何涉及未成年人（< 18 岁）、现实侵害、恶意攻击、违禁品或侵犯他人隐私/知识产权的场景**。详情请参阅完整 [免责声明 (`DISCLAIMER.md`)](./DISCLAIMER.md)。

---

## 核心功能

### 1. 「思考链 & 规则」标签页
- **只显示真实思考片段**：解析本地 `transcript_full.jsonl` / `transcript.jsonl`，过滤掉 `GENERIC` 工具返回文本与无 `thinking` 的普通回复，仅展示模型真实的 `PLANNER_RESPONSE.thinking`。
- **关联审计详情**：每条思考记录展示关联的模型名、Token 统计、`tool_calls` 参数、注入的系统提示词/规则 XML 标签及加载的 Skills，支持关键字过滤、每 3 秒自动刷新与一键复制 Markdown。
- **思考语言策略切换**：一键切换 `规则:中文` / `规则:EN`（同步插件内 `rules/AGENTS.md`）。
- **全局规则可视化管理（`~/.gemini/config/rules/`）**：
  - 支持列表展示（`.md` 启用 / `.txt` 停用 / `.md.disabled` 标识）、单条启停、**一键互斥切换**（设为唯一启用并自动将其他 `.md` 改为 `.txt`）、新建与编辑保存；
  - 保存与注入时自动清理富文本 Markdown 转义符（如 `&#x20;`、`\*`、孤立 `<system>` 标签）。
- **机制 A · 主界面角色锁（`PreInvocation` Hook）**：通过 `hooks.json` 在主对话首轮前注入选定人设文件。

### 2. 「纯净模式」标签页
- **零 Antigravity 编程底座**：独立构建 `system` 提示词，完全不含工作区路径、编程助手指令或工具上下文。
- **多接口直连与模型拉取**：支持 **Ollama（离线本地）**、**OpenAI 兼容接口** 与 **Google Gemini API**，支持在线查询可用模型列表与预览当前实际发送的唯一 System Prompt。
- **完整多话题工作台**：
  - 左侧话题栏支持 `+ 新话题`、搜索、显示已归档；
  - 话题菜单支持 **Rename（重命名）**、**Pin（置顶）**、**Mark Unread（未读标记）**、**Copy Markdown / Copy Text**、**Fork（分支）**、**Split（右侧双栏分屏对照）**、**Archive（归档）** 与二次确认 **Delete（删除）**。
- **气泡级分支与消息回撤（`↩ 回撤` / `⑂ 从此处分叉`）**：
  - 点击任意气泡右下角的 **`↩ 回撤`**，可删除当前消息（若为角色回复，则连同触发它的那条提问）以及之后的所有内容，并自动将原提问文本放回底部输入框等待修改重发；
  - 点击角色回复气泡的 **`⑂ 从此处分叉`**，可从任意楼层截断克隆出独立新话题。
- **自定义思考强度与 Token 预算**：
  - 提供 **`auto` / `low` / `medium` / `high` / `off`** 思考强度档位（适配 Gemini `thinkingLevel` / `thinkingBudget`、OpenAI `reasoning_effort` 与 Ollama `think` 参数），并支持手动填写自定义思考 Token 上限；返回的思考过程会在气泡顶部折叠展示。
- **规则挂载与角色连续性增强**：
  - 可选自动附加全局已启用 `.md` 规则（自动剥离 YAML frontmatter 并按 `<user_rules><RULE[...]>` 结构挂载）；
  - 可选开启 **永久锁定角色**，发送 API 请求时将最后一条用户输入以场景对话引语包裹（不修改本地历史显示），降低“停止扮演 / 帮我查消息 / 写代码”等请求导致跳出人设的概率。
- **系统代理自动穿透**：`auto` 代理模式下自动读取环境变量与 Windows 系统代理（如本地 Clash 端口），通过 HTTP `CONNECT` 隧道转发请求，并展开完整的 `AggregateError` 底层报错信息。

---

## 快速安装与使用

### 环境要求
- **Antigravity** 客户端
- **Node.js**：运行预编译插件推荐 **Node.js ≥ 20.19**（若需直接运行 `npm test` 源码单测，需要支持原生导入 `.ts` 的 **Node.js ≥ 22.18 / 24+**）

### 方式一：一键脚本安装（推荐）

1. 克隆本仓库（或下载 GitHub Release 中的 `thinking-viewer-release.zip` 并解压）：
   ```bash
   git clone <YOUR_GITHUB_REPO_URL>
   cd thinking-viewer
   ```
2. 执行对应平台安装脚本（会自动复制到 `~/.gemini/config/plugins/thinking-viewer`，保留已有 `cache/` 数据，并安装生产依赖）：
   - **Windows (PowerShell)**：
     ```powershell
     .\scripts\install.ps1
     ```
   - **macOS / Linux**：
     ```bash
     chmod +x ./scripts/install.sh
     ./scripts/install.sh
     ```
3. 在 Antigravity 插件管理 / MCP Servers 设置中启用或刷新 **`thinking-viewer` / `viewer`**。

### 方式二：手动安装

1. 将整个目录（含 `plugin.json`、`mcp_config.json`、`hooks.json`、`dist/`、`package.json` 等）放到 Antigravity 插件目录：
   - Windows：`%USERPROFILE%\.gemini\config\plugins\thinking-viewer`
   - macOS / Linux：`~/.gemini/config/plugins/thinking-viewer`
2. 在该目录下安装运行时依赖：
   ```bash
   npm install --omit=dev
   ```
   （如修改了 `src/` 源码需要重新编译，可运行 `npm install && npm run build`。）

### 打开插件

- 输入框右侧 **`+`** 菜单 → **思考链 (Thinking)**
- 左侧全局导航栏 → **思考链 (Thinking)**
- 对话中请模型调用工具 `open_thinking_viewer` 在侧边栏打开

---

## 仓库目录结构

```text
thinking-viewer/
├── .github/workflows/ci.yml   # GitHub Actions 自动化校验 (typecheck / build / test)
├── DISCLAIMER.md              # 中英文完整免责声明与禁止用途条款
├── assets/logo.svg            # 插件图标
├── dist/                      # 预编译产物 (index.html 单文件前端, server.mjs, hook.mjs)
├── examples/                  # 可选参考示例（不自动加载；含来源 togg53192-cmd/jailbreaks 的 .md 模板）
├── rules/AGENTS.md            # 插件内置思考语言策略规则
├── scripts/                   # 跨平台一键安装脚本 (install.ps1 / install.sh)
├── skills/thinking-viewer/    # 插件配套 Agent Skill
├── src/
│   ├── hook.ts                # PreInvocation Hook 入口
│   ├── httpClient.ts          # 代理探测、HTTP CONNECT 隧道与错误展开
│   ├── pureChat.ts            # 纯净模式配置、话题管理、回撤与多模型请求封装
│   ├── rulesManager.ts        # 全局规则目录读写、启停重命名与文本清洗
│   ├── server.ts              # MCP Server 与 UI 资源注册
│   ├── transcript.ts          # 本地会话思考链解析
│   └── ui/                    # MCP App 前端页面与样式 (index.html, main.ts, styles.css)
├── tests/                     # 自动化单元测试 (*.test.mjs)
├── hooks.json                 # Hook 清单
├── mcp_config.json            # MCP stdio 服务配置
├── plugin.json                # Antigravity 插件清单
├── tsconfig.json
└── vite.config.ts
```

---

## 开发与测试

```bash
npm install
npm run typecheck
npm run build
npm test
```

## 示例规则模板（可选）

仓库在 `examples/rules/` 下额外提供了一份社区策略模板示例 `gemini-hydrogen.md`（来源：GitHub 项目 [`togg53192-cmd/jailbreaks`](https://github.com/togg53192-cmd/jailbreaks)，仅作规则格式与边界对照研究参考，**安装脚本不会自动启用它**）。  
如确需使用或参考自定义规则格式，可将其按需手动复制到 `~/.gemini/config/rules/`，详见 [examples/README.md](./examples/README.md)。仓库出于隐私与合规原则，不包含任何私人 `.txt` 剧本或测试历史。

---

## 隐私、安全与免责声明

- 用户的 API Key（Gemini / OpenAI 兼容）、代理设置、全局规则状态以及所有纯净模式话题记录均仅保存在插件运行目录的 `cache/` 子目录中，绝不上传至第三方服务。
- 仓库内的 `.gitignore` 已显式忽略 `cache/`、`node_modules/`、`.env` 与日志文件。二次提交代码前请务必确认未误将个人 `cache/` 加入版本控制。
- 本软件基于 MIT 协议“按原样（AS IS）”提供，使用前请完整阅读 [DISCLAIMER.md](./DISCLAIMER.md)。

## License

[MIT](./LICENSE)
