# dsh-skills-manager v0.2.0

新增：**自动中文摘要**（本版本核心特性）
- 自动检测"英文且描述冗长"的技能/市场条目
- 用 DSH 自身 LLM（沿用应用默认路由）批量生成 ≤40 字中文摘要（功能+触发时机）
- 缓存于 <dshHome>/.dsh-skills-manager-summaries.json，内容变更自动重新生成
- 原文保留在「查看原文」折叠块；摘要优先展示
- 错误含 provider/model 与原因；无 LLM 可用时回退原文
- 路由优先级：summaryProvider/summaryModel 配置 → 活动会话路由 → 应用默认路由 → 首个 provider

其他：市场搜索、市场源管理（v0.1.0 后新增）、23 项 vitest 单测。
