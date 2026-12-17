# 示例全局规则目录 (`examples/rules/`)

> [!IMPORTANT]
> 本目录中的文件**不会**被安装脚本自动安装，也**不会**被 Antigravity 插件默认强制加载，仅供用户了解规则格式后按需自行复制到全局规则目录启用。

## 收录说明

- **`gemini-hydrogen.md`**：
  - **来源**：GitHub 开源项目 [`togg53192-cmd/jailbreaks`](https://github.com/togg53192-cmd/jailbreaks)
  - **用途**：展示符合 Antigravity YAML Frontmatter（`trigger: always_on`）与 `<user_rules>` 解析规范的内容策略模板示例，可用于提示词工程对照、模型策略边界测试及纯净模式 `.md` 规则挂载功能验证。
  - **注意**：如需启用，请手动将其复制到你的本地全局规则目录（默认不随插件强制生效）：
    - Windows：`%USERPROFILE%\.gemini\config\rules\gemini-hydrogen.md`
    - macOS / Linux：`~/.gemini/config/rules/gemini-hydrogen.md`

## 自定义人设文件（`.txt` / `.md`）

仓库出于隐私与合规原因，**不附带任何个人角色扮演 `.txt` 剧本**。你可以在 `~/.gemini/config/rules/` 下新建自己的 `.txt`（默认停用，可在全局规则面板随时切换启用或在「纯净模式」下拉框选作人设）或 `.md`（全局启用）文件。

使用任何示例或自定义规则前，请务必阅读仓库根目录的 [免责声明 (`DISCLAIMER.md`)](../DISCLAIMER.md)。
