# dsh-skills-manager — 动态插件原型（cordis_define 格式）

> **约束提醒**：本文件是**参考/原型代码**。`cordis_run` 会在**当前桌面进程**激活插件，
> 违反"插件未完全开发好前不应用到桌面端调试"。请只在**web 端**（`dsh --profile web`）验证，
> 且**确保 web 端数据与桌面端分离、插件集合与桌面端一致**。

动态插件的 host 端**只能使用 Inspect 确认的 Builtin**（`ctx`/`harness`/`console`/`btoa`/`atob`/`TextEncoder`/`TextDecoder`），
**没有 `process`/`Buffer`/`require`/node:fs**。因此 host 内：
- list → 用 `ctx.get('skills').snapshot({ cwd })` + `ctx.get('fs')` 读 SKILL.md。
- 软链接/复制/git 等文件操作 → 需 `ctx.get('subprocess')`（受限，规范未完全固定）或完整 Node（打包版 host）。
- 网络（GitHub manifest）→ `ctx.get('web').fetch(...)`。

**结论**：完整能力（软链接/复制/卸载/git 市场安装）在**打包版 host**（`src/index.ts`，完整 Node）实现。
动态原型主要演示 **shell.overlay 右侧卡片 + host.call RPC** 的写法；文件操作部分已标注降级。

---

## code.host

```javascript
// 动态插件 host：Package-private Client RPC。
// 服务可选（ctx.get + 判空）；hard 依赖用 inject。
// 注意：受限 Builtin，无 process/node:fs。
return {
  apply(ctx) {
    const skills = ctx.get('skills');
    const fs = ctx.get('fs');
    const web = ctx.get('web');

    harness.handle('skills-manager:list', async (args) => {
      const cwd = args?.cwd;
      // 1) 注册表清单（bundled / runtime，host 层是否含 project/user 取决于 provider 所在层）
      const snapshot = skills ? await skills.snapshot({ cwd, signal: args?.signal }) : { skills: [], complete: true };
      const groups = new Map();
      for (const s of snapshot.skills) {
        const key = s.source ?? s.provider ?? 'other';
        const list = groups.get(key) ?? [];
        list.push({
          name: s.name,
          description: s.description,
          whenToUse: s.whenToUse,
          provider: s.provider,
          source: s.source,
          path: s.resourceBase?.kind === 'directory' ? s.resourceBase.path : undefined,
          modelInvocable: s.invocation?.modelInvocable ?? false,
          userInvocable: s.invocation?.userInvocable ?? false,
        });
        groups.set(key, list);
      }
      return { groups: [...groups.entries()].map(([key, skills]) => ({ key, skills })), complete: snapshot.complete, cwd };
    });

    // 降级：切换模型可调用（改 frontmatter disable-model-invocation）。需 fs。
    harness.handle('skills-manager:toggle', async (args) => {
      const name = args?.name;
      if (!name) return { ok: false, error: 'name required' };
      if (!fs) return { ok: false, error: 'fs unavailable in dynamic host; use the packaged plugin (full Node) for link/copy/git operations' };
      // 找到 SKILL.md：用 list 结果里 path；此原型不实现完整查找（打包版实现）。
      return { ok: false, error: 'full management lives in the packaged host (src/index.ts)' };
    });

    // 市场列表：web.fetch 拉 manifest（best-effort）。
    harness.handle('skills-manager:market-list', async (args) => {
      if (!web) return { ok: false, error: 'web service unavailable' };
      const url = args?.url;
      if (!url) return { ok: false, error: 'url required' };
      const res = await web.fetch({ url });
      return { ok: true, status: res?.status, body: res?.content ?? res?.text ?? null };
    });
  },
};
```

## code.client

```javascript
// 客户端必须用 React.createElement（无 JSX/TS）。注册到 shell.overlay。
return {
  apply(ctx) {
    const slots = ctx.get('slots');
    if (slots === undefined) return;

    const S = {
      fab: { position: 'fixed', right: 16, bottom: 16, zIndex: 9999, width: 44, height: 44, borderRadius: 22,
             background: '#2563eb', color: '#fff', border: 'none', cursor: 'pointer', fontSize: 20,
             boxShadow: '0 6px 18px rgba(0,0,0,.28)' },
      overlay: { position: 'fixed', inset: 0, zIndex: 9998, background: 'rgba(8,10,16,.45)', display: 'flex', justifyContent: 'flex-end' },
      card: { width: 'min(380px,92vw)', height: '100%', background: '#fdfdfd', color: '#1c1e26',
              display: 'flex', flexDirection: 'column', boxShadow: '-12px 0 40px rgba(0,0,0,.24)' },
      head: { display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px' },
      headTitle: { flex: 1, margin: 0, fontSize: 15, fontWeight: 600 },
      body: { flex: 1, overflowY: 'auto', padding: 12 },
    };

    function Card(props) {
      const [open, setOpen] = React.useState(false);
      const [data, setData] = React.useState(undefined);
      const load = async () => {
        try { setData(await host.call('skills-manager:list', { cwd: props?.cwd })); }
        catch (e) { setData({ error: String(e?.message ?? e) }); }
      };
      React.useEffect(() => { if (open) load(); }, [open]);
      return (
        <React.Fragment>
          <button style={S.fab} onClick={() => setOpen((v) => !v)}>⚙</button>
          {open && (
            <div style={S.overlay} onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
              <div style={S.card}>
                <div style={S.head}>
                  <h2 style={S.headTitle}>技能管理</h2>
                  <button onClick={() => setOpen(false)}>关闭</button>
                </div>
                <div style={S.body}>
                  {data?.error ? String(data.error)
                    : !data ? '加载中…'
                    : (data.groups ?? []).map((g) =>
                        React.createElement('section', { key: g.key },
                          React.createElement('h3', null, String(g.key)),
                          g.skills.map((s) => React.createElement('div', { key: s.name },
                            React.createElement('strong', null, s.name),
                            React.createElement('span', null, ' · ' + (s.description ?? ''))))))}
                </div>
              </div>
            </div>
          )}
        </React.Fragment>
      );
    }

    slots.inject('shell.overlay', () => slots.register(
      { name: 'shell.overlay', id: 'skills-manager-card' },
      (props) => React.createElement(Card, props),
    ));
  },
};
```

---

## 说明

- 动态原型**只演示 UI + RPC 骨架**，完整能力（软链接/复制/卸载/git 市场）在**打包版 host** `src/index.ts`（完整 Node）。
- 在 web 端验证时，用 `cordis_define`（host + 上述 client）+ `cordis_run`；授权后等待异步加载。
- **切勿在桌面端 `cordis_run`**。两端数据与插件集合保持以桌面端为参照。
