# dsh-skills-manager

DSH 插件：在右侧侧栏（dsh-better-sidebar 的「技能管理」标签，与 文件/变更 等并列）管理当前工作区的 skills——浏览、部署/停用、模型可调用开关、卸载（回收站可恢复）、GitHub 技能市场安装。

适用于 DSH 桌面端与 web 端（`dsh web --profile web`），同一份构建产物。

## 功能

- **技能浏览**：按来源分组（bundled / project-dsh / project-agents / project-skills / custom / user-dsh / user-agents / runtime），关键字搜索，显示描述、whenToUse、路径、来源、部署状态、模型可调用状态。
- **部署 / 停用**：把一个技能部署到 agents 根 `~/.agents/skills`（DSH 的 user-agents 技能根，立即对 DSH 生效），或从 agents 根移除。项目自有 `skills/` 目录的技能**不是** DSH 直接扫描的根——必须通过本插件部署后才会被 DSH 发现（UI 提示已说明）。
- **模型可调用开关**：修改 `SKILL.md` 前言的 `disable-model-invocation`（外科手术式单行编辑，其余前言行、注释、块标量逐字节保留）。
- **卸载 + 回收站**：卸载 = 移入 `<原位置>/.trash/<时间戳>-<名字>`，可恢复（原位置原名，同名冲突自动 `<name>-restored`）、单项永久删除、一键清空。
- **市场**：按 GitHub 目录列举技能（Anthropic 官方 + Vercel 社区），带描述（GitHub contents API 抓取，30 分钟缓存），`git clone --depth 1` 安装；支持 `repo#subpath` 形式；所有网络请求带超时。
- **中文总结**（自动）：**所有**技能/市场条目都会生成一句 **≤40 字**（含标点）的中文总结（概括核心功能与触发时机，非逐句翻译），用 DSH 自身的 LLM（`ctx.llm`，路由优先级：`summaryProvider/summaryModel` 配置 → 活动会话路由 → 应用默认路由 `settings.yaml` 的 `agent-default-model` → 首个 provider）批量生成，8 条/批、输入截断 400 字符，首选关闭推理（`reasoningEffort: off`），不支持时自动回退默认推理 + 8192 token；超过 40 字的条目自动二次压缩，仍超长则以省略号硬截断兜底；缓存于 `<dshHome>/.dsh-skills-manager-summaries.json`（`fmt:2` + 内容哈希，变化自动重新生成）；原文保留在「查看原文」折叠块；无可用模型/调用失败时回退原文并显示错误（含 provider/model 与原因）。

## 与 DSH 运行时的对齐（重要）

以 `@deepseek-ai/dsh-skill-filesystem` 源码为准，本插件与其逐条对齐：

| 项 | DSH 实际行为 | 本插件 |
|---|---|---|
| 前言解析 | `yaml` 包完整解析 | `yaml` 包（同一依赖） |
| 生效条件 | 必须有 `name` + `description`，`name` 需匹配 `isSkillName` | 一致，否则跳过 |
| 布尔值 | 支持 `true/false/yes/no/on/off/1/0` 及带引号写法 | 一致（`yamlBoolean`） |
| 非法布尔 | 整个文件被忽略 | 一致 |
| 技能名字法 | `/^[a-z0-9]+(?:-[a-z0-9]+)*$/` | 一致（`NAME_PATTERN`） |
| 技能根 | 项目 `.dsh/skills`(100)、`.agents/skills`(200)、custom(300)、`~/.dsh/skills`(400)、`~/.agents/skills`(500)、bundled(600)、runtime(250) | 一致（另加参考 App 约定 `项目/skills/` 仅用于管理展示） |
| agents 根 | `DSH_AGENTS_HOME ?? ~/.agents` | 一致 |

## 安全模型

- 所有 `/api/dsh-skills-manager/*` 仅对 **loopback 请求**开放：
  1. `socket.remoteAddress` 必须是回环地址；
  2. `Host` 头必须是回环主机名（防 DNS rebinding）；
  3. 若带 `Origin` 头，必须与本主机一致（防来自其他 web 页面的跨站调用）；
  4. `Sec-Fetch-Site: cross-site` 直接拒绝。
- 变更操作全部**可逆**（回收站 / 移除再部署 / 布尔翻转再翻转）；永久删除与清空有确认弹窗。
- 市场安装 URL 的 `#subpath` 段仅允许 `[A-Za-z0-9_.-]`，杜绝路径逃逸；`item.name` 用技能名语法校验。
- 说明：任何本机进程都能直接调用本 API（同用户信任边界，与 DSH 其他本机服务一致）；本插件不提供跨机访问。

## 安装

```
# 方式A：GitHub 克隆后本地 link 安装（开发调试）
git clone https://github.com/nauxxyg/dsh-skills-manager
dsh plugin --profile web add link:<克隆路径>/dsh-skills-manager

# 方式B：npm 安装（发布到 registry 后）
npm install dsh-skills-manager

# 方式C：加进 profile package.json dependencies 再列入 dsh.profile.bundles，然后重装依赖重启 dsh
```

前置：`git` 在 PATH（市场安装用）。

## 构建与测试

```
npm install
npm run build     # tsc typecheck → tsdown → scripts/wrap-client.mjs（__ModuleLoader__ 客户端包装）
npm test          # vitest：解析对齐/部署/回收站/URL 解析等 17 项单测（无需 DSH 运行时）
```

产物：`lib/index.mjs`（host，ESM）、`lib/client.mjs`（web client module）、`cordis.patch.yml`（bundle 插入行）。

## 配置

| 键 | 默认 | 说明 |
|---|---|---|
| `enabled` | true | `false` 完全禁用 |
| `dshHome` | `DSH_HOME ?? ~/.dsh` | 库所在 |
| `agentsHome` | `DSH_AGENTS_HOME ?? ~/.agents` | 部署目标 |
| `deployMode` | `link`（Windows junction） | `copy` 用复制 |
| `marketSources` | 默认内置 Anthropic/Vercel 两个源 | UI「管理市场源」或 JSON 文件覆盖 |
| `customSkillDirs` | `[]` | 额外技能根 |

市场源优先级：`~/`dsh`/.dsh-skills-manager-market.json`（UI 保存）→ 插件配置 `marketSources` → 源码默认值。文件位于插件配置目录（`dshHome`）内，格式为 `[{ "name", "description", "url", "listPath" }]`。

## API

| 方法/路径 | 作用 |
|---|---|
| `GET /api/dsh-skills-manager/list?cwd=` | 分组技能 + 来源/部署/模型状态 |
| `POST /api/dsh-skills-manager/toggle {name,target:"agents"\|"model"}` | 部署/停用；模型开关 |
| `POST /api/dsh-skills-manager/uninstall {name}` | 移入回收站 |
| `GET /api/dsh-skills-manager/trash/list` | 回收站列表 |
| `POST /api/dsh-skills-manager/trash/restore\|delete\|empty` | 恢复 / 永久删除 / 清空 |
| `GET /api/dsh-skills-manager/market/sources` | 市场源列表（含持久化） |
| `POST /api/dsh-skills-manager/market/sources {sources}` | 保存市场源（校验+去重，原子写） |
| `GET /api/dsh-skills-manager/market/list?source=` | 市场源 + 条目（30 分钟缓存） |
| `POST /api/dsh-skills-manager/market/install {name,url}` | git clone 安装 |
| `GET /api/dsh-skills-manager/health` | 健康检查 |

## 已知边界 / 待办

- **平台**：**Windows 专属**（`package.json` 已声明 `os: win32`）。部署默认 Windows junction（无需管理员）；`deployMode: "copy"` 亦支持。Windows 以外的平台不在支持范围。
- **无 E2E**：目前为单测 + 手工 API 验证；市场流程（clone 安装、描述抓取）依赖 GitHub 网络可用性。
- **卸载项目技能**会把项目里的目录移入 `项目/skills/.trash`——请在确认弹窗中注意，回收站恢复了就行。
- 桌面端 profile 已含本插件（`link:`），桌面端重启后即生效（host/client 均为最新构建）。
