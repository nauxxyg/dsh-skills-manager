# dsh-skills-manager v0.1.0

DSH 插件：在右侧侧栏（与 文件/变更 等并列的「技能管理」标签）管理当前工作区的 skills。

## 功能

- **技能浏览**：按来源分组（project / custom / user / bundled / runtime），搜索、路径、描述、whenToUse、部署状态、模型可调用状态
- **部署 / 停用**：技能 ↔ `~/.agents/skills`（DSH agents 技能根）软链接（Windows junction）或复制，立即生效
- **模型可调用开关**：外科手术式修改 `disable-model-invocation`，其余 frontmatter 逐字节保留
- **卸载 + 回收站**：卸载进 `.trash`，支持恢复（同名自动 `-restored`）、永久删除、一键清空
- **GitHub 技能市场**：Anthropic / Vercel 社区技能目录列举（带描述、30 分钟缓存）、一键安装（`git clone --depth 1`，支持 `repo#subpath`）、**搜索**、**市场源管理**（增删源、持久化）

## 与 DSH 运行时对齐

- 与 `@deepseek-ai/dsh-skill-filesystem` 逐条对齐：yaml 前言解析、`name`+`description` 必填校验、`isSkillName` 名称语法、技能根目录与优先级、布尔字段语义（`disable-model-invocation` / `user-invocable`）
- Windows 专属（`os: win32`），junction 部署无需管理员

## 安全

- `/api/dsh-skills-manager/*` 仅限 loopback：回环地址 + Host 校验（防 DNS rebinding）+ Origin/`Sec-Fetch-Site` 校验（防跨站调用）
- 变更操作全部可逆；市场安装 subpath 白名单校验，杜绝路径逃逸；所有网络请求带超时

## 质量

- 18 项 vitest 单测（解析对齐 / 部署 / 回收站 / 市场源持久化 / URL 解析）
- `npm test`、`npm run build`、`prepublishOnly`（发布前强制构建+测试）

## 安装

```
dsh plugin --profile web add link:https://github.com/<owner>/dsh-skills-manager
# 或
npm install dsh-skills-manager
```

## 支持平台

Windows（DSH 桌面端 / web 端）。
