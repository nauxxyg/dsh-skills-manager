import React from "react";
import { skillsApi } from "./api";
import { zh, en } from "./locales";

/** Locale namespace owned by this plugin. */
export const NS = "dsh-skills-manager";
/** Required services (fiber inject waiting); the side-card service is injected lazily via ctx.inject. */
export const inject = ["locale"];

// ── tiny i18n ──
function dict() {
  const lang = typeof document !== "undefined" ? document.documentElement.lang : "zh";
  return lang.toLowerCase().startsWith("en") ? en : zh;
}
function tt(key: string, values?: Record<string, string>) {
  let text = (dict() as Record<string, string>)[key] ?? key;
  if (values) for (const [name, value] of Object.entries(values)) text = text.replaceAll(`{${name}}`, String(value));
  return text;
}
/** Same rule as the host: every skill gets a concise zh summary. */
function needsSummary(skill: any) {
  const name = skill?.name ?? "";
  return typeof name === "string" && name !== "";
}

// ── styles (inline; the side-card shell provides the tab chrome) ──
const S: Record<string, React.CSSProperties> = {
  search: { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--dsw-alias-border-l1, #d7dae0)", marginBottom: 10, fontSize: 13 },
  group: { marginBottom: 14 },
  groupTitle: { fontSize: 13, fontWeight: 600, margin: "0 0 4px", display: "flex", alignItems: "center", gap: 6 },
  count: { fontSize: 11, fontWeight: 400, color: "var(--dsw-alias-label-tertiary, #8a8f9c)" },
  hint: { fontSize: 11, color: "var(--dsw-alias-label-tertiary, #8a8f9c)", margin: "0 0 6px" },
  skill: { border: "1px solid var(--dsw-alias-border-l1, #e6e7eb)", borderRadius: 10, padding: "8px 10px", marginBottom: 6 },
  skillHead: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" },
  name: { fontWeight: 600, fontSize: 13 },
  badge: { fontSize: 10, borderRadius: 4, padding: "1px 5px", background: "var(--dsw-alias-interactive-bg-hover, #f0f1f4)", color: "var(--dsw-alias-label-secondary, #5b6070)" },
  skillDesc: { fontSize: 12, color: "var(--dsw-alias-label-secondary, #5b6070)", margin: "4px 0 0" },
  summary: { fontSize: 12, margin: "4px 0 0", lineHeight: 1.5 },
  summaryLabel: { fontSize: 10, fontWeight: 600, color: "var(--dsw-alias-label-secondary, #5b6070)", marginRight: 6 },
  summaryToggle: { fontSize: 10, cursor: "pointer", color: "var(--dsw-alias-label-tertiary, #8a8f9c)", userSelect: "none" },
  skillPath: { fontSize: 10, color: "var(--dsw-alias-label-tertiary, #8a8f9c)", margin: "4px 0 0", wordBreak: "break-all" },
  actions: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 },
  action: { fontSize: 11, border: "1px solid var(--dsw-alias-border-l1, #d7dae0)", borderRadius: 6, padding: "3px 8px", cursor: "pointer", background: "transparent" },
  danger: { color: "#c0392b", borderColor: "#c0392b33" },
  feedback: { fontSize: 11, margin: "4px 0 0", color: "var(--dsw-alias-state-error-primary, #c0392b)" },
  success: { fontSize: 11, margin: "4px 0 0", color: "var(--dsw-alias-state-success-primary, #18a058)" },
  note: { fontSize: 11, color: "var(--dsw-alias-label-tertiary, #8a8f9c)", marginTop: 12 },
  status: { padding: "16px 8px", textAlign: "center", color: "var(--dsw-alias-label-tertiary, #8a8f9c)", fontSize: 13 },
  marketItem: { border: "1px solid var(--dsw-alias-border-l1, #e6e7eb)", borderRadius: 10, padding: "8px 10px", marginBottom: 6 },
  head: { display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderBottom: "1px solid var(--dsw-alias-border-l2, #e6e7eb)" },
  headTitle: { flex: 1, margin: 0, fontSize: 14, fontWeight: 600 },
  headBtn: { border: "none", borderRadius: 6, padding: "3px 9px", fontSize: 12, cursor: "pointer", background: "var(--dsw-alias-interactive-bg-hover, #f0f1f4)" },
  body: { flex: 1, overflowY: "auto", padding: 10, minHeight: 0 },
};

/** One skill card (browse / toggle / uninstall). */
function SkillRow({ skill, onChanged }: { skill: any; onChanged: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<any>(undefined);
  const run = async (fn: () => Promise<any>) => {
    if (busy) return;
    setBusy(true); setError(undefined);
    try { await fn(); onChanged(); }
    catch (err: any) { setError(tt("list.actionFailed", { error: err?.message ?? String(err) })); }
    finally { setBusy(false); }
  };
  return (
    <div style={S.skill} data-dsh-part="skill-row">
      <div style={S.skillHead}>
        <span style={S.name}>{skill.name}</span>
        {skill.provider && <span style={S.badge}>{skill.provider}</span>}
        {skill.deployed && <span style={S.badge}>{tt("list.deployed")}</span>}
        <span style={S.badge}>{skill.modelInvocable ? tt("list.modelOn") : tt("list.modelOff")}</span>
      </div>
      {skill.summary && <p style={S.summary}><span style={S.summaryLabel}>{tt("summary.label")}</span>{skill.summary}</p>}
      {skill.description && (
        skill.summary ? (
          <details style={{ margin: "2px 0 0" }}>
            <summary style={S.summaryToggle}>{tt("summary.original")}</summary>
            <p style={S.skillDesc}>{skill.description}</p>
          </details>
        ) : (
          <p style={S.skillDesc}>{skill.description}</p>
        )
      )}
      {skill.whenToUse && !skill.summary && <p style={S.skillDesc}>{tt("list.when", { when: skill.whenToUse })}</p>}
      {skill.path && <p style={S.skillPath}>{tt("list.path", { path: skill.path })}</p>}
      <div style={S.actions}>
        <button style={S.action} disabled={busy} onClick={() => run(() => skillsApi.toggleAgent(skill.name))}>
          {skill.deployed ? tt("list.undeploy") : tt("list.deploy")}
        </button>
        {skill.path && (
          <button style={S.action} disabled={busy} onClick={() => run(() => skillsApi.toggleModel(skill.name))}>
            {skill.modelInvocable ? tt("list.modelOff") : tt("list.modelOn")}
          </button>
        )}
        {skill.path && (
          <button style={{ ...S.action, ...S.danger }} disabled={busy} onClick={() => {
            if (!window.confirm(tt("list.uninstallConfirm", { name: skill.name }))) return;
            run(() => skillsApi.uninstall(skill.name));
          }}>{tt("list.uninstall")}</button>
        )}
      </div>
      {error && <p style={S.feedback}>{error}</p>}
    </div>
  );
}

/** Skills browsing tab. */
function SkillsTab({ cwd }: { cwd?: string }) {
  const [payload, setPayload] = React.useState<any>(undefined);
  const [error, setError] = React.useState<any>(undefined);
  const [query, setQuery] = React.useState("");
  const [tick, setTick] = React.useState(0);
  const [sumStatus, setSumStatus] = React.useState<any>(undefined);
  const load = async () => {
    try { setPayload(await skillsApi.list(cwd)); setError(undefined); }
    catch (err: any) { setError(err?.message ?? String(err)); }
  };
  React.useEffect(() => { load(); return undefined; }, [tick, cwd]);
  const refreshSummaries = async () => {
    const all: any[] = (payload?.groups ?? []).flatMap((g: any) => g.skills);
    const missing = all.filter((s: any) => needsSummary(s) && !s.summary);
    if (missing.length === 0) return;
    setSumStatus({ text: tt("summary.generating"), busy: true });
    try {
      const r = await skillsApi.summaryRefresh({});
      const map = r?.summaries ?? {};
      setPayload((prev: any) => ({
        ...prev,
        groups: (prev?.groups ?? []).map((g: any) => ({
          ...g,
          skills: g.skills.map((s: any) => (map[s.name] ? { ...s, summary: map[s.name] } : s)),
        })),
      }));
      setSumStatus(undefined);
    } catch (err: any) {
      setSumStatus({ text: tt("summary.failed", { error: err?.message ?? String(err) }), busy: false });
    }
  };
  React.useEffect(() => { void refreshSummaries(); return undefined; }, [payload?.groups]);
  if (error && !payload) return <div style={S.status}>{tt("list.loadFailed", { error })}</div>;
  if (!payload) return <div style={S.status}>{tt("list.loading")}</div>;
  const q = query.trim().toLowerCase();
  const groups = (payload.groups ?? [])
    .map((g: any) => ({ ...g, skills: g.skills.filter((s: any) => !q || s.name.toLowerCase().includes(q) || (s.description ?? "").toLowerCase().includes(q)) }))
    .filter((g: any) => g.skills.length > 0);
  return (
    <div>
      <input style={S.search} value={query} placeholder={tt("search.placeholder")} onChange={(e) => setQuery(e.target.value)} />
      {sumStatus && <p style={sumStatus.busy ? S.hint : S.feedback}>{sumStatus.text}</p>}
      {groups.length === 0 && <div style={S.status}>{tt("list.empty")}</div>}
      {groups.map((g: any) => {
        const titleKey = `group.${g.key}`;
        const hintKey = `groupHint.${g.key}`;
        const title = (titleKey in zh) ? tt(titleKey) : g.title;
        const hint = (hintKey in zh) ? tt(hintKey) : g.hint;
        return (
          <section style={S.group} key={g.key}>
            <h3 style={S.groupTitle}>{title}<span style={S.count}>{tt("list.count", { count: String(g.skills.length) })}</span></h3>
            {hint && hint !== "" && <p style={S.hint}>{hint}</p>}
            {g.skills.map((s: any) => <SkillRow key={s.name} skill={s} onChanged={() => setTick((t) => t + 1)} />)}
          </section>
        );
      })}
      {payload.complete === false && <p style={S.feedback}>{tt("list.loadFailed", { error: "incomplete" })}</p>}
    </div>
  );
}

/** GitHub market tab. */
function MarketTab() {
  const [data, setData] = React.useState<any>(undefined);
  const [error, setError] = React.useState<any>(undefined);
  const [source, setSource] = React.useState<any>(undefined);
  const [feedback, setFeedback] = React.useState<any>(undefined);
  const [editing, setEditing] = React.useState(false);
  const [sources, setSources] = React.useState<any>([]);
  const [newName, setNewName] = React.useState("");
  const [newUrl, setNewUrl] = React.useState("");
  const [newPath, setNewPath] = React.useState("");
  const [srcMsg, setSrcMsg] = React.useState<any>(undefined);
  const [query, setQuery] = React.useState("");
  const [sumStatus, setSumStatus] = React.useState<any>(undefined);
  const load = async (sel?: string) => {
    try {
      const next = await skillsApi.marketList(sel);
      setData(next);
      setSources(next.sources ?? []);
      setSource((s: any) => (sel ? s : next.selected));
      setError(undefined);
    } catch (err: any) { setError(err?.message ?? String(err)); }
  };
  React.useEffect(() => { load(source); return undefined; }, [source]);
  const refreshSummaries = async () => {
    const all: any[] = data?.items ?? [];
    const missing = all.filter((it: any) => needsSummary(it) && !it.summary);
    if (missing.length === 0) return;
    setSumStatus({ text: tt("summary.generating"), busy: true });
    try {
      const r = await skillsApi.summaryRefresh({
        scope: "market",
        items: missing.map((it: any) => ({ name: it.name, description: it.description ?? "", whenToUse: it.whenToUse ?? "" })),
      });
      const map = r?.summaries ?? {};
      setData((prev: any) => ({
        ...prev,
        items: (prev?.items ?? []).map((it: any) => (map[it.name] ? { ...it, summary: map[it.name] } : it)),
      }));
      setSumStatus(undefined);
    } catch (err: any) {
      setSumStatus({ text: tt("summary.failed", { error: err?.message ?? String(err) }), busy: false });
    }
  };
  React.useEffect(() => { void refreshSummaries(); return undefined; }, [data?.items]);
  const install = async (item: any) => {
    setFeedback(undefined);
    try { await skillsApi.marketInstall(item); setFeedback(tt("market.installOk", { name: item.name })); }
    catch (err: any) { setFeedback(tt("market.installFailed", { error: err?.message ?? String(err) })); }
  };
  const addSource = () => {
    const name = newName.trim();
    const url = newUrl.trim();
    if (name === "" || url === "") return;
    setSources((list: any) => [...list, { name, url, listPath: newPath.trim() || undefined, description: "" }]);
    setNewName(""); setNewUrl(""); setNewPath("");
  };
  const removeSource = (name: string) => setSources((list: any) => list.filter((s: any) => s.name !== name));
  const saveSources = async () => {
    setSrcMsg(undefined);
    try {
      await skillsApi.marketSourcesSave(sources);
      setSrcMsg({ text: tt("market.sourcesSaved"), ok: true });
      const keep = sources.some((s: any) => s.name === source);
      await load(keep ? source : undefined);
    } catch (err: any) {
      setSrcMsg({ text: tt("market.sourcesSaveFailed", { error: err?.message ?? String(err) }), ok: false });
    }
  };
  if (error && !data) return <div style={S.status}>{tt("market.loadFailed", { error })}</div>;
  if (!data) return <div style={S.status}>{tt("list.loading")}</div>;
  const q = query.trim().toLowerCase();
  const items = (data.items ?? []).filter(
    (it: any) => !q || it.name.toLowerCase().includes(q) || (it.description ?? "").toLowerCase().includes(q),
  );
  return (
    <div>
      <label style={{ fontSize: 12, display: "block", marginBottom: 6 }}>
        {tt("market.source")}
        <select style={{ ...S.search, marginBottom: 0 }} value={source ?? ""} onChange={(e) => setSource(e.target.value)}>
          {(data.sources ?? []).map((s: any) => <option key={s.name} value={s.name}>{s.name}</option>)}
        </select>
      </label>
      <input style={S.search} value={query} placeholder={tt("market.searchPlaceholder")} onChange={(e) => setQuery(e.target.value)} />
      {data.listingFailed && <p style={S.feedback}>{tt("market.listingFailed")}</p>}
      <button style={{ ...S.action, margin: "6px 0" }} onClick={() => setEditing((e) => !e)}>{tt("market.sources")}</button>
      {editing && (
        <div>
          {sources.map((s: any) => (
            <div key={s.name} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <span style={{ flex: 1, fontSize: 12, wordBreak: "break-all" }}>{s.name} <span style={S.badge}>{s.url}</span></span>
              <button style={{ ...S.action, ...S.danger }} onClick={() => removeSource(s.name)}>{tt("market.removeSource")}</button>
            </div>
          ))}
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", margin: "6px 0" }}>
            <input style={{ ...S.search, marginBottom: 0, width: 120 }} placeholder={tt("market.sourceName")} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <input style={{ ...S.search, marginBottom: 0, flex: 1 }} placeholder={tt("market.sourceUrl")} value={newUrl} onChange={(e) => setNewUrl(e.target.value)} />
            <input style={{ ...S.search, marginBottom: 0, width: 110 }} placeholder={tt("market.sourceListPath")} value={newPath} onChange={(e) => setNewPath(e.target.value)} />
            <button style={S.action} onClick={addSource}>{tt("market.addSource")}</button>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <button style={S.action} onClick={() => saveSources()}>{tt("market.saveSources")}</button>
            {srcMsg && <span style={srcMsg.ok ? S.success : S.feedback}>{srcMsg.text}</span>}
          </div>
        </div>
      )}
      {feedback && <p style={S.feedback}>{feedback}</p>}
      {sumStatus && <p style={sumStatus.busy ? S.hint : S.feedback}>{sumStatus.text}</p>}
      {items.length === 0 && <div style={S.status}>{tt("market.empty")}</div>}
      {items.map((it: any) => (
        <div style={S.marketItem} key={it.name}>
          <div style={S.skillHead}><span style={S.name}>{it.name}</span>{it.author && <span style={S.badge}>{it.author}</span>}</div>
          {it.summary && <p style={S.summary}><span style={S.summaryLabel}>{tt("summary.label")}</span>{it.summary}</p>}
          {it.description && (
            it.summary ? (
              <details style={{ margin: "2px 0 0" }}>
                <summary style={S.summaryToggle}>{tt("summary.original")}</summary>
                <p style={S.skillDesc}>{it.description}</p>
              </details>
            ) : (
              <p style={S.skillDesc}>{it.description}</p>
            )
          )}
          <div style={S.actions}><button style={S.action} onClick={() => install(it)}>{tt("market.install")}</button></div>
        </div>
      ))}
      <p style={S.note}>{tt("market.note")}</p>
    </div>
  );
}

/** Trash tab: restore / permanently delete uninstalled skills. */
function TrashTab() {
  const [items, setItems] = React.useState<any>(undefined);
  const [error, setError] = React.useState<any>(undefined);
  const [msg, setMsg] = React.useState<any>(undefined);
  const load = async () => {
    try { setItems((await skillsApi.trashList()).items ?? []); setError(undefined); }
    catch (err: any) { setError(err?.message ?? String(err)); }
  };
  React.useEffect(() => { load(); return undefined; }, []);
  const act = async (fn: () => Promise<any>, okKey: string, okValues?: Record<string, string>) => {
    setMsg(undefined);
    try { await fn(); setMsg({ text: tt(okKey, okValues), ok: true }); await load(); }
    catch (err: any) { setMsg({ text: tt("trash.restoreFailed", { error: err?.message ?? String(err) }), ok: false }); }
  };
  const restore = (it: any) => act(() => skillsApi.trashRestore(it), "trash.restoreOk", { name: it.name });
  const del = (it: any) => {
    if (!window.confirm(tt("trash.confirmDelete", { name: it.name }))) return;
    act(() => skillsApi.trashDelete(it), "trash.deleteOk", { name: it.name });
  };
  const empty = () => {
    if (!window.confirm(tt("trash.confirmEmpty"))) return;
    act(() => skillsApi.trashEmpty(), "trash.emptyOk", { count: String(items?.length ?? 0) });
  };
  if (error && !items) return <div style={S.status}>{tt("trash.loadFailed", { error })}</div>;
  if (!items) return <div style={S.status}>{tt("list.loading")}</div>;
  return (
    <div>
      {msg && <p style={msg.ok ? S.success : S.feedback}>{msg.text}</p>}
      {items.length > 0 && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
          <button style={S.action} onClick={empty}>{tt("trash.empty")}</button>
        </div>
      )}
      {items.length === 0 && <div style={S.status}>{tt("trash.emptyHint")}</div>}
      {items.map((it: any) => (
        <div style={S.skill} key={it.entry}>
          <div style={S.skillHead}>
            <span style={S.name}>{it.name}</span>
            {it.source && <span style={S.badge}>{it.source}</span>}
          </div>
          {it.description && <p style={S.skillDesc}>{it.description}</p>}
          {it.trashedAt > 0 && <p style={S.skillPath}>{new Date(it.trashedAt).toLocaleString()}</p>}
          <div style={S.actions}>
            <button style={S.action} onClick={() => restore(it)}>{tt("trash.restore")}</button>
            <button style={{ ...S.action, ...S.danger }} onClick={() => del(it)}>{tt("trash.delete")}</button>
          </div>
        </div>
      ))}
      <p style={S.note}>{tt("trash.note", { name: "<name>" })}</p>
    </div>
  );
}

/** The side-card tab content: local tab bar (技能/市场/回收站) + the active view. */
function SkillsView() {
  const [tab, setTab] = React.useState("skills");
  const [refreshKey, setRefreshKey] = React.useState(0);
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, overflow: "hidden" }}>
      <div style={S.head}>
        <h2 style={S.headTitle}>{tt("card.title")}</h2>
        <button style={S.headBtn} onClick={() => setRefreshKey((k) => k + 1)}>{tt("refresh")}</button>
      </div>
      <div style={{ display: "flex", margin: "6px 10px 0", border: "1px solid var(--dsw-alias-border-l1, #d7dae0)", borderRadius: 8, overflow: "hidden" }}>
        {["skills", "market", "trash"].map((k) => (
          <button key={k} onClick={() => setTab(k)} style={{
            flex: 1,
            padding: "6px 8px",
            fontSize: 13,
            cursor: "pointer",
            border: "none",
            background: tab === k ? "var(--dsw-alias-accent-primary, #2563eb)" : "transparent",
            color: tab === k ? "#fff" : "var(--dsw-alias-label-secondary, #5b6070)",
            fontWeight: tab === k ? 600 : 400,
          }}>
            {tt(k === "skills" ? "tab.skills" : k === "market" ? "tab.market" : "tab.trash")}
          </button>
        ))}
      </div>
      <div style={S.body} key={refreshKey}>{tab === "skills" ? <SkillsTab /> : tab === "market" ? <MarketTab /> : <TrashTab />}</div>
    </div>
  );
}

/** Small book icon for the side-card tab (mirrors the reference app). */
function BookIcon({ size }: { size?: number }) {
  return React.createElement("svg", {
    viewBox: "0 0 16 16", width: size ?? 16, height: size ?? 16, fill: "none", stroke: "currentColor",
    strokeWidth: 1.3, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
  },
  React.createElement("path", { d: "M8 3.2C6.6 2 4.5 2 3 2v10.5c1.5 0 3.6 0 5 1.3 1.4-1.3 3.5-1.3 5-1.3V2c-1.5 0-3.6 0-5 1.2z" }),
  React.createElement("path", { d: "M8 3.2v10.6" }),
  );
}

// ── plugin body: register a side-card tab via dsh-better-sidebar ──
export function apply(ctx: any) {
  ctx.effect(() => {
    try { return ctx.get("locale")?.register(NS, { zh, en }); } catch { return () => {}; }
  }, "skills-manager: dictionaries");

  // Wait for the side-card service, then register our tab beside 文件/变更/etc.
  ctx.inject(["betterSidebar"], (scope: any) => {
    const sidebar = scope.betterSidebar;
    return sidebar.registerTab({
      id: "skills-manager",
      title: () => tt("entry.label"),
      icon: (size: number) => React.createElement(BookIcon, { size }),
      order: 40,
      single: true,
      component: (props: any) => React.createElement(SkillsView, props),
    });
  });
}
