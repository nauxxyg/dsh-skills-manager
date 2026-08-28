# dsh-skills-manager 0.2.1

修复 0.2.0 中文摘要生成在推理（thinking）模型上失败的问题。

## 修复内容

- **令牌预算不足导致整批失败**：升级推理模型默认会在输出前消耗大量推理令牌，
  0.2.0 的 `maxTokens=512` 常被推理耗尽 → 「summarization truncated at the token cap」。
  现改为**首选 `reasoningEffort: "off"`**（摘要任务不需要思考，最快最省）；若模型不支持
  关闭推理（`UNSUPPORTED_REASONING_EFFORT`），自动回退到模型默认推理并放宽
  `maxTokens=8192`。
- **截断时抢救部分结果**：即使输出被截断，已生成的条目不再整体丢弃——只要解析到
  任意一对 name/summary 就保存并返回（部分结果优于零结果）。
- **部分 JSON 兜底解析**：`parseSummaryBatch` 新增顺序扫描 `"name"…"summary"` 字符串对的
  后备路径，截断后的残缺 JSON 也能提取有效条目（此前要求严格 JSON）。
- 摘要 token 上限由 512 提升至 2048（关闭推理时）。

## 验证

- 单测 23/23 通过（含截断输出兜底解析用例）。
- 真实环境端到端：`a/deepseek-v4-pro-0813` 一次生成 2 条中文摘要；
  缓存文件落盘；二次调用 32ms 秒回、不消耗 LLM。
