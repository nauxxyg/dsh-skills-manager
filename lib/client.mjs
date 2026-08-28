window.__ModuleLoader__.load({
  id: "dsh-skills-manager",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
const React = require("react");
const { jsx, jsxs } = require("react/jsx-runtime");
//#region src/client/api.ts
/** Browser-half API client for the dsh-skills-manager host route family. */
const API = {
	list: "/api/dsh-skills-manager/list",
	toggle: "/api/dsh-skills-manager/toggle",
	uninstall: "/api/dsh-skills-manager/uninstall",
	trashList: "/api/dsh-skills-manager/trash/list",
	trashRestore: "/api/dsh-skills-manager/trash/restore",
	trashDelete: "/api/dsh-skills-manager/trash/delete",
	trashEmpty: "/api/dsh-skills-manager/trash/empty",
	marketSources: "/api/dsh-skills-manager/market/sources",
	marketList: "/api/dsh-skills-manager/market/list",
	marketInstall: "/api/dsh-skills-manager/market/install",
	summaryRefresh: "/api/dsh-skills-manager/summary/refresh"
};
var ApiError = class extends Error {};
async function request(path, options = {}, timeoutMs = 12e3) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	let res;
	try {
		res = await fetch(path, {
			method: options.method ?? "GET",
			headers: options.body === void 0 ? void 0 : { "content-type": "application/json" },
			body: options.body === void 0 ? void 0 : JSON.stringify(options.body),
			signal: controller.signal
		});
	} catch (err) {
		if (err?.name === "AbortError") throw new ApiError(`request timeout (${timeoutMs}ms): ${path}`);
		throw new ApiError(String(err?.message ?? err));
	} finally {
		clearTimeout(timer);
	}
	let body;
	try {
		body = await res.json();
	} catch {
		body = void 0;
	}
	if (!res.ok) throw new ApiError(typeof body === "object" && body !== null && typeof body.error === "string" ? body.error : `HTTP ${res.status}`);
	return body;
}
const skillsApi = {
	list(cwd) {
		return request(typeof cwd === "string" && cwd.trim() !== "" ? `${API.list}?cwd=${encodeURIComponent(cwd)}` : API.list);
	},
	toggleAgent(name) {
		return request(API.toggle, {
			method: "POST",
			body: {
				name,
				target: "agents"
			}
		});
	},
	toggleModel(name) {
		return request(API.toggle, {
			method: "POST",
			body: {
				name,
				target: "model"
			}
		});
	},
	uninstall(name) {
		return request(API.uninstall, {
			method: "POST",
			body: { name }
		});
	},
	trashList() {
		return request(API.trashList);
	},
	trashRestore(item) {
		return request(API.trashRestore, {
			method: "POST",
			body: {
				root: item.root,
				entry: item.entry
			}
		});
	},
	trashDelete(item) {
		return request(API.trashDelete, {
			method: "POST",
			body: {
				root: item.root,
				entry: item.entry
			}
		});
	},
	trashEmpty() {
		return request(API.trashEmpty, {
			method: "POST",
			body: {}
		});
	},
	marketSourcesList() {
		return request(API.marketSources);
	},
	marketSourcesSave(sources) {
		return request(API.marketSources, {
			method: "POST",
			body: { sources }
		});
	},
	marketList(source) {
		return request(source ? `${API.marketList}?source=${encodeURIComponent(source)}` : API.marketList, {}, 3e4);
	},
	marketInstall(item) {
		return request(API.marketInstall, {
			method: "POST",
			body: {
				name: item.name,
				url: item.url
			}
		});
	},
	summaryRefresh(payload) {
		return request(API.summaryRefresh, {
			method: "POST",
			body: payload ?? {}
		}, 6e4);
	}
};
//#endregion
//#region src/client/locales.ts
/** dsh-skills-manager surface copy. zh is the key source; en mirrors every key. */
const zh = {
	"entry.label": "技能管理",
	"card.title": "技能管理",
	"tab.skills": "技能",
	"tab.market": "市场",
	"tab.trash": "回收站",
	"search.placeholder": "搜索技能…",
	"refresh": "刷新",
	"close": "关闭",
	"group.bundled": "系统内置",
	"group.project-dsh": "项目技能（.dsh/skills）",
	"group.project-agents": "项目技能（.agents/skills）",
	"group.project-skills": "项目技能库（skills/）",
	"group.custom": "自定义目录",
	"group.user-dsh": "用户技能（~/.dsh/skills）",
	"group.user-agents": "用户技能（~/.agents/skills）",
	"group.runtime": "运行时注册",
	"groupHint.bundled": "DSH 内置与插件随附的全局技能",
	"groupHint.project-dsh": "存放于项目目录，作用于所在项目",
	"groupHint.project-agents": "存放于项目目录，作用于对应项目",
	"groupHint.project-skills": "项目自有技能库（参考 App 约定）；DSH 不直接扫描此目录，部署到 agents 后全局生效",
	"groupHint.custom": "customSkillDirs 自定义配置目录",
	"groupHint.user-dsh": "全局技能（~/.dsh/skills），本机所有项目共享",
	"groupHint.user-agents": "全局技能（~/.agents/skills），本机所有项目共享",
	"groupHint.runtime": "插件运行时代码内嵌注册",
	"list.loading": "加载中…",
	"list.loadFailed": "加载失败：{error}",
	"list.empty": "没有匹配的技能。",
	"list.count": "{count} 个",
	"list.when": "适用：{when}",
	"list.path": "路径：{path}",
	"list.deployed": "已部署",
	"list.deploy": "部署到 agents",
	"list.undeploy": "从 agents 移除",
	"list.modelOn": "模型可调用",
	"list.modelOff": "模型不可调用",
	"list.uninstall": "卸载",
	"list.uninstallConfirm": "卸载技能「{name}」？将移入 .trash。",
	"list.actionFailed": "操作失败：{error}",
	"summary.generating": "正在生成中文总结…",
	"summary.failed": "总结生成失败：{error}",
	"summary.label": "总结",
	"summary.original": "查看原文",
	"trash.title": "回收站",
	"trash.loadFailed": "回收站加载失败：{error}",
	"trash.emptyHint": "回收站是空的。通过本插件卸载的技能会移入回收站，可在这里恢复。",
	"trash.empty": "清空回收站",
	"trash.restore": "恢复",
	"trash.delete": "永久删除",
	"trash.restoreOk": "已恢复：{name}",
	"trash.restoreFailed": "恢复失败：{error}",
	"trash.deleteOk": "已删除：{name}",
	"trash.deleteFailed": "删除失败：{error}",
	"trash.emptyOk": "已清空回收站（{count} 项）",
	"trash.emptyFailed": "清空失败：{error}",
	"trash.confirmDelete": "确定永久删除「{name}」？此操作不可恢复。",
	"trash.confirmEmpty": "确定清空回收站？所有回收站项目将被永久删除，不可恢复。",
	"trash.note": "仅能恢复通过本插件卸载的技能；同名冲突时自动恢复为 {name}-restored。",
	"market.title": "GitHub 技能市场",
	"market.source": "市场源",
	"market.searchPlaceholder": "搜索市场技能…",
	"market.listingFailed": "市场源列表抓取失败（可能 GitHub API 限流，约 1 小时后自动恢复）；可稍后刷新重试，或直接安装下方兜底条目。",
	"market.loadFailed": "加载失败：{error}",
	"market.empty": "该源暂无技能。",
	"market.install": "安装",
	"market.installFailed": "安装失败：{error}",
	"market.installOk": "已安装：{name}",
	"market.note": "安装会把技能下载到 ~/.dsh/skills。源为 GitHub 技能目录列表；首次加载需从 GitHub 抓取（约 10-30 秒），此后缓存 30 分钟。",
	"market.sources": "管理市场源",
	"market.sourceName": "名称",
	"market.sourceUrl": "仓库 URL",
	"market.sourceListPath": "技能目录",
	"market.addSource": "添加",
	"market.removeSource": "移除",
	"market.saveSources": "保存市场源",
	"market.sourcesSaved": "市场源已保存",
	"market.sourcesSaveFailed": "保存失败：{error}"
};
const en = {
	"entry.label": "Skills",
	"card.title": "Skills Manager",
	"tab.skills": "Skills",
	"tab.market": "Market",
	"tab.trash": "Trash",
	"search.placeholder": "Search skills…",
	"refresh": "Refresh",
	"close": "Close",
	"group.bundled": "System bundled",
	"group.project-dsh": "Project skills (.dsh/skills)",
	"group.project-agents": "Project skills (.agents/skills)",
	"group.project-skills": "Project skills library (skills/)",
	"group.custom": "Custom directories",
	"group.user-dsh": "User skills (~/.dsh/skills)",
	"group.user-agents": "User skills (~/.agents/skills)",
	"group.runtime": "Runtime registered",
	"groupHint.bundled": "Global skills shipped with DSH and its plugins",
	"groupHint.project-dsh": "Located in the project directory, scoped to its workspace",
	"groupHint.project-agents": "Located in the project directory, scoped to its workspace",
	"groupHint.project-skills": "Project-owned skill library (reference-app convention); DSH does not scan it directly - deploy to agents to activate globally",
	"groupHint.custom": "customSkillDirs config",
	"groupHint.user-dsh": "Global skills (~/.dsh/skills), shared across all projects",
	"groupHint.user-agents": "Global skills (~/.agents/skills), shared across all projects",
	"groupHint.runtime": "Skills registered at runtime by plugins",
	"list.loading": "Loading…",
	"list.loadFailed": "Failed to load: {error}",
	"list.empty": "No matching skills.",
	"list.count": "{count}",
	"list.when": "When: {when}",
	"list.path": "Path: {path}",
	"list.deployed": "deployed",
	"list.deploy": "Deploy to agents",
	"list.undeploy": "Remove from agents",
	"list.modelOn": "model-invocable",
	"list.modelOff": "model-disabled",
	"list.uninstall": "Uninstall",
	"list.uninstallConfirm": "Uninstall skill \"{name}\"? It moves into .trash.",
	"list.actionFailed": "Action failed: {error}",
	"summary.generating": "Generating Chinese summaries…",
	"summary.failed": "Summary failed: {error}",
	"summary.label": "Summary",
	"summary.original": "View original",
	"trash.title": "Trash",
	"trash.loadFailed": "Failed to load trash: {error}",
	"trash.emptyHint": "Trash is empty. Skills uninstalled via this plugin move here and can be restored.",
	"trash.empty": "Empty trash",
	"trash.restore": "Restore",
	"trash.delete": "Delete permanently",
	"trash.restoreOk": "Restored: {name}",
	"trash.restoreFailed": "Restore failed: {error}",
	"trash.deleteOk": "Deleted: {name}",
	"trash.deleteFailed": "Delete failed: {error}",
	"trash.emptyOk": "Trash emptied ({count} items)",
	"trash.emptyFailed": "Empty failed: {error}",
	"trash.confirmDelete": "Permanently delete \"{name}\"? This cannot be undone.",
	"trash.confirmEmpty": "Empty the trash? All items will be permanently deleted.",
	"trash.note": "Only skills uninstalled through this plugin can be restored; on name conflict it restores as {name}-restored.",
	"market.title": "GitHub skill market",
	"market.source": "Source",
	"market.searchPlaceholder": "Search market skills…",
	"market.listingFailed": "Market listing failed (likely GitHub API rate limit, recovers in ~1h); refresh later or install the fallback entry below.",
	"market.loadFailed": "Failed to load: {error}",
	"market.empty": "No skills in this source.",
	"market.install": "Install",
	"market.installFailed": "Install failed: {error}",
	"market.installOk": "Installed: {name}",
	"market.note": "Installing downloads the skill into ~/.dsh/skills. Sources are GitHub skill dir listings; the first load fetches from GitHub (about 10-30s) and is then cached for 30 minutes.",
	"market.sources": "Manage sources",
	"market.sourceName": "Name",
	"market.sourceUrl": "Repo URL",
	"market.sourceListPath": "Skills dir",
	"market.addSource": "Add",
	"market.removeSource": "Remove",
	"market.saveSources": "Save sources",
	"market.sourcesSaved": "Market sources saved",
	"market.sourcesSaveFailed": "Failed to save: {error}"
};
//#endregion
//#region src/client/index.tsx
/** Locale namespace owned by this plugin. */
const NS = "dsh-skills-manager";
/** Required services (fiber inject waiting); the side-card service is injected lazily via ctx.inject. */
const inject = ["locale"];
function dict() {
	return (typeof document !== "undefined" ? document.documentElement.lang : "zh").toLowerCase().startsWith("en") ? en : zh;
}
function tt(key, values) {
	let text = dict()[key] ?? key;
	if (values) for (const [name, value] of Object.entries(values)) text = text.replaceAll(`{${name}}`, String(value));
	return text;
}
/** Same rule as the host: every skill gets a concise zh summary. */
function needsSummary(skill) {
	const name = skill?.name ?? "";
	return typeof name === "string" && name !== "";
}
const S = {
	search: {
		width: "100%",
		boxSizing: "border-box",
		padding: "8px 10px",
		borderRadius: 8,
		border: "1px solid var(--dsw-alias-border-l1, #d7dae0)",
		marginBottom: 10,
		fontSize: 13
	},
	group: { marginBottom: 14 },
	groupTitle: {
		fontSize: 13,
		fontWeight: 600,
		margin: "0 0 4px",
		display: "flex",
		alignItems: "center",
		gap: 6
	},
	count: {
		fontSize: 11,
		fontWeight: 400,
		color: "var(--dsw-alias-label-tertiary, #8a8f9c)"
	},
	hint: {
		fontSize: 11,
		color: "var(--dsw-alias-label-tertiary, #8a8f9c)",
		margin: "0 0 6px"
	},
	skill: {
		border: "1px solid var(--dsw-alias-border-l1, #e6e7eb)",
		borderRadius: 10,
		padding: "8px 10px",
		marginBottom: 6
	},
	skillHead: {
		display: "flex",
		alignItems: "center",
		gap: 6,
		flexWrap: "wrap"
	},
	name: {
		fontWeight: 600,
		fontSize: 13
	},
	badge: {
		fontSize: 10,
		borderRadius: 4,
		padding: "1px 5px",
		background: "var(--dsw-alias-interactive-bg-hover, #f0f1f4)",
		color: "var(--dsw-alias-label-secondary, #5b6070)"
	},
	skillDesc: {
		fontSize: 12,
		color: "var(--dsw-alias-label-secondary, #5b6070)",
		margin: "4px 0 0"
	},
	summary: {
		fontSize: 12,
		margin: "4px 0 0",
		lineHeight: 1.5
	},
	summaryLabel: {
		fontSize: 10,
		fontWeight: 600,
		color: "var(--dsw-alias-label-secondary, #5b6070)",
		marginRight: 6
	},
	summaryToggle: {
		fontSize: 10,
		cursor: "pointer",
		color: "var(--dsw-alias-label-tertiary, #8a8f9c)",
		userSelect: "none"
	},
	skillPath: {
		fontSize: 10,
		color: "var(--dsw-alias-label-tertiary, #8a8f9c)",
		margin: "4px 0 0",
		wordBreak: "break-all"
	},
	actions: {
		display: "flex",
		gap: 6,
		flexWrap: "wrap",
		marginTop: 8
	},
	action: {
		fontSize: 11,
		border: "1px solid var(--dsw-alias-border-l1, #d7dae0)",
		borderRadius: 6,
		padding: "3px 8px",
		cursor: "pointer",
		background: "transparent"
	},
	danger: {
		color: "#c0392b",
		borderColor: "#c0392b33"
	},
	feedback: {
		fontSize: 11,
		margin: "4px 0 0",
		color: "var(--dsw-alias-state-error-primary, #c0392b)"
	},
	success: {
		fontSize: 11,
		margin: "4px 0 0",
		color: "var(--dsw-alias-state-success-primary, #18a058)"
	},
	note: {
		fontSize: 11,
		color: "var(--dsw-alias-label-tertiary, #8a8f9c)",
		marginTop: 12
	},
	status: {
		padding: "16px 8px",
		textAlign: "center",
		color: "var(--dsw-alias-label-tertiary, #8a8f9c)",
		fontSize: 13
	},
	marketItem: {
		border: "1px solid var(--dsw-alias-border-l1, #e6e7eb)",
		borderRadius: 10,
		padding: "8px 10px",
		marginBottom: 6
	},
	head: {
		display: "flex",
		alignItems: "center",
		gap: 8,
		padding: "10px 12px",
		borderBottom: "1px solid var(--dsw-alias-border-l2, #e6e7eb)"
	},
	headTitle: {
		flex: 1,
		margin: 0,
		fontSize: 14,
		fontWeight: 600
	},
	headBtn: {
		border: "none",
		borderRadius: 6,
		padding: "3px 9px",
		fontSize: 12,
		cursor: "pointer",
		background: "var(--dsw-alias-interactive-bg-hover, #f0f1f4)"
	},
	body: {
		flex: 1,
		overflowY: "auto",
		padding: 10,
		minHeight: 0
	}
};
/** One skill card (browse / toggle / uninstall). */
function SkillRow({ skill, onChanged }) {
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState(void 0);
	const run = async (fn) => {
		if (busy) return;
		setBusy(true);
		setError(void 0);
		try {
			await fn();
			onChanged();
		} catch (err) {
			setError(tt("list.actionFailed", { error: err?.message ?? String(err) }));
		} finally {
			setBusy(false);
		}
	};
	return /* @__PURE__ */ jsxs("div", {
		style: S.skill,
		"data-dsh-part": "skill-row",
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: S.skillHead,
				children: [
					/* @__PURE__ */ jsx("span", {
						style: S.name,
						children: skill.name
					}),
					skill.provider && /* @__PURE__ */ jsx("span", {
						style: S.badge,
						children: skill.provider
					}),
					skill.deployed && /* @__PURE__ */ jsx("span", {
						style: S.badge,
						children: tt("list.deployed")
					}),
					/* @__PURE__ */ jsx("span", {
						style: S.badge,
						children: skill.modelInvocable ? tt("list.modelOn") : tt("list.modelOff")
					})
				]
			}),
			skill.summary && /* @__PURE__ */ jsxs("p", {
				style: S.summary,
				children: [/* @__PURE__ */ jsx("span", {
					style: S.summaryLabel,
					children: tt("summary.label")
				}), skill.summary]
			}),
			skill.description && (skill.summary ? /* @__PURE__ */ jsxs("details", {
				style: { margin: "2px 0 0" },
				children: [/* @__PURE__ */ jsx("summary", {
					style: S.summaryToggle,
					children: tt("summary.original")
				}), /* @__PURE__ */ jsx("p", {
					style: S.skillDesc,
					children: skill.description
				})]
			}) : /* @__PURE__ */ jsx("p", {
				style: S.skillDesc,
				children: skill.description
			})),
			skill.whenToUse && !skill.summary && /* @__PURE__ */ jsx("p", {
				style: S.skillDesc,
				children: tt("list.when", { when: skill.whenToUse })
			}),
			skill.path && /* @__PURE__ */ jsx("p", {
				style: S.skillPath,
				children: tt("list.path", { path: skill.path })
			}),
			/* @__PURE__ */ jsxs("div", {
				style: S.actions,
				children: [
					/* @__PURE__ */ jsx("button", {
						style: S.action,
						disabled: busy,
						onClick: () => run(() => skillsApi.toggleAgent(skill.name)),
						children: skill.deployed ? tt("list.undeploy") : tt("list.deploy")
					}),
					skill.path && /* @__PURE__ */ jsx("button", {
						style: S.action,
						disabled: busy,
						onClick: () => run(() => skillsApi.toggleModel(skill.name)),
						children: skill.modelInvocable ? tt("list.modelOff") : tt("list.modelOn")
					}),
					skill.path && /* @__PURE__ */ jsx("button", {
						style: {
							...S.action,
							...S.danger
						},
						disabled: busy,
						onClick: () => {
							if (!window.confirm(tt("list.uninstallConfirm", { name: skill.name }))) return;
							run(() => skillsApi.uninstall(skill.name));
						},
						children: tt("list.uninstall")
					})
				]
			}),
			error && /* @__PURE__ */ jsx("p", {
				style: S.feedback,
				children: error
			})
		]
	});
}
/** Skills browsing tab. */
function SkillsTab({ cwd }) {
	const [payload, setPayload] = React.useState(void 0);
	const [error, setError] = React.useState(void 0);
	const [query, setQuery] = React.useState("");
	const [tick, setTick] = React.useState(0);
	const [sumStatus, setSumStatus] = React.useState(void 0);
	const load = async () => {
		try {
			setPayload(await skillsApi.list(cwd));
			setError(void 0);
		} catch (err) {
			setError(err?.message ?? String(err));
		}
	};
	React.useEffect(() => {
		load();
	}, [tick, cwd]);
	const refreshSummaries = async () => {
		if ((payload?.groups ?? []).flatMap((g) => g.skills).filter((s) => needsSummary(s) && !s.summary).length === 0) return;
		setSumStatus({
			text: tt("summary.generating"),
			busy: true
		});
		try {
			const map = (await skillsApi.summaryRefresh({}))?.summaries ?? {};
			setPayload((prev) => ({
				...prev,
				groups: (prev?.groups ?? []).map((g) => ({
					...g,
					skills: g.skills.map((s) => map[s.name] ? {
						...s,
						summary: map[s.name]
					} : s)
				}))
			}));
			setSumStatus(void 0);
		} catch (err) {
			setSumStatus({
				text: tt("summary.failed", { error: err?.message ?? String(err) }),
				busy: false
			});
		}
	};
	React.useEffect(() => {
		refreshSummaries();
	}, [payload?.groups]);
	if (error && !payload) return /* @__PURE__ */ jsx("div", {
		style: S.status,
		children: tt("list.loadFailed", { error })
	});
	if (!payload) return /* @__PURE__ */ jsx("div", {
		style: S.status,
		children: tt("list.loading")
	});
	const q = query.trim().toLowerCase();
	const groups = (payload.groups ?? []).map((g) => ({
		...g,
		skills: g.skills.filter((s) => !q || s.name.toLowerCase().includes(q) || (s.description ?? "").toLowerCase().includes(q))
	})).filter((g) => g.skills.length > 0);
	return /* @__PURE__ */ jsxs("div", { children: [
		/* @__PURE__ */ jsx("input", {
			style: S.search,
			value: query,
			placeholder: tt("search.placeholder"),
			onChange: (e) => setQuery(e.target.value)
		}),
		sumStatus && /* @__PURE__ */ jsx("p", {
			style: sumStatus.busy ? S.hint : S.feedback,
			children: sumStatus.text
		}),
		groups.length === 0 && /* @__PURE__ */ jsx("div", {
			style: S.status,
			children: tt("list.empty")
		}),
		groups.map((g) => {
			const titleKey = `group.${g.key}`;
			const hintKey = `groupHint.${g.key}`;
			const title = titleKey in zh ? tt(titleKey) : g.title;
			const hint = hintKey in zh ? tt(hintKey) : g.hint;
			return /* @__PURE__ */ jsxs("section", {
				style: S.group,
				children: [
					/* @__PURE__ */ jsxs("h3", {
						style: S.groupTitle,
						children: [title, /* @__PURE__ */ jsx("span", {
							style: S.count,
							children: tt("list.count", { count: String(g.skills.length) })
						})]
					}),
					hint && hint !== "" && /* @__PURE__ */ jsx("p", {
						style: S.hint,
						children: hint
					}),
					g.skills.map((s) => /* @__PURE__ */ jsx(SkillRow, {
						skill: s,
						onChanged: () => setTick((t) => t + 1)
					}, s.name))
				]
			}, g.key);
		}),
		payload.complete === false && /* @__PURE__ */ jsx("p", {
			style: S.feedback,
			children: tt("list.loadFailed", { error: "incomplete" })
		})
	] });
}
/** GitHub market tab. */
function MarketTab() {
	const [data, setData] = React.useState(void 0);
	const [error, setError] = React.useState(void 0);
	const [source, setSource] = React.useState(void 0);
	const [feedback, setFeedback] = React.useState(void 0);
	const [editing, setEditing] = React.useState(false);
	const [sources, setSources] = React.useState([]);
	const [newName, setNewName] = React.useState("");
	const [newUrl, setNewUrl] = React.useState("");
	const [newPath, setNewPath] = React.useState("");
	const [srcMsg, setSrcMsg] = React.useState(void 0);
	const [query, setQuery] = React.useState("");
	const [sumStatus, setSumStatus] = React.useState(void 0);
	const load = async (sel) => {
		try {
			const next = await skillsApi.marketList(sel);
			setData(next);
			setSources(next.sources ?? []);
			setSource((s) => sel ? s : next.selected);
			setError(void 0);
		} catch (err) {
			setError(err?.message ?? String(err));
		}
	};
	React.useEffect(() => {
		load(source);
	}, [source]);
	const refreshSummaries = async () => {
		const missing = (data?.items ?? []).filter((it) => needsSummary(it) && !it.summary);
		if (missing.length === 0) return;
		setSumStatus({
			text: tt("summary.generating"),
			busy: true
		});
		try {
			const map = (await skillsApi.summaryRefresh({
				scope: "market",
				items: missing.map((it) => ({
					name: it.name,
					description: it.description ?? "",
					whenToUse: it.whenToUse ?? ""
				}))
			}))?.summaries ?? {};
			setData((prev) => ({
				...prev,
				items: (prev?.items ?? []).map((it) => map[it.name] ? {
					...it,
					summary: map[it.name]
				} : it)
			}));
			setSumStatus(void 0);
		} catch (err) {
			setSumStatus({
				text: tt("summary.failed", { error: err?.message ?? String(err) }),
				busy: false
			});
		}
	};
	React.useEffect(() => {
		refreshSummaries();
	}, [data?.items]);
	const install = async (item) => {
		setFeedback(void 0);
		try {
			await skillsApi.marketInstall(item);
			setFeedback(tt("market.installOk", { name: item.name }));
		} catch (err) {
			setFeedback(tt("market.installFailed", { error: err?.message ?? String(err) }));
		}
	};
	const addSource = () => {
		const name = newName.trim();
		const url = newUrl.trim();
		if (name === "" || url === "") return;
		setSources((list) => [...list, {
			name,
			url,
			listPath: newPath.trim() || void 0,
			description: ""
		}]);
		setNewName("");
		setNewUrl("");
		setNewPath("");
	};
	const removeSource = (name) => setSources((list) => list.filter((s) => s.name !== name));
	const saveSources = async () => {
		setSrcMsg(void 0);
		try {
			await skillsApi.marketSourcesSave(sources);
			setSrcMsg({
				text: tt("market.sourcesSaved"),
				ok: true
			});
			const keep = sources.some((s) => s.name === source);
			await load(keep ? source : void 0);
		} catch (err) {
			setSrcMsg({
				text: tt("market.sourcesSaveFailed", { error: err?.message ?? String(err) }),
				ok: false
			});
		}
	};
	if (error && !data) return /* @__PURE__ */ jsx("div", {
		style: S.status,
		children: tt("market.loadFailed", { error })
	});
	if (!data) return /* @__PURE__ */ jsx("div", {
		style: S.status,
		children: tt("list.loading")
	});
	const q = query.trim().toLowerCase();
	const items = (data.items ?? []).filter((it) => !q || it.name.toLowerCase().includes(q) || (it.description ?? "").toLowerCase().includes(q));
	return /* @__PURE__ */ jsxs("div", { children: [
		/* @__PURE__ */ jsxs("label", {
			style: {
				fontSize: 12,
				display: "block",
				marginBottom: 6
			},
			children: [tt("market.source"), /* @__PURE__ */ jsx("select", {
				style: {
					...S.search,
					marginBottom: 0
				},
				value: source ?? "",
				onChange: (e) => setSource(e.target.value),
				children: (data.sources ?? []).map((s) => /* @__PURE__ */ jsx("option", {
					value: s.name,
					children: s.name
				}, s.name))
			})]
		}),
		/* @__PURE__ */ jsx("input", {
			style: S.search,
			value: query,
			placeholder: tt("market.searchPlaceholder"),
			onChange: (e) => setQuery(e.target.value)
		}),
		data.listingFailed && /* @__PURE__ */ jsx("p", {
			style: S.feedback,
			children: tt("market.listingFailed")
		}),
		/* @__PURE__ */ jsx("button", {
			style: {
				...S.action,
				margin: "6px 0"
			},
			onClick: () => setEditing((e) => !e),
			children: tt("market.sources")
		}),
		editing && /* @__PURE__ */ jsxs("div", { children: [
			sources.map((s) => /* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 6,
					marginBottom: 4
				},
				children: [/* @__PURE__ */ jsxs("span", {
					style: {
						flex: 1,
						fontSize: 12,
						wordBreak: "break-all"
					},
					children: [
						s.name,
						" ",
						/* @__PURE__ */ jsx("span", {
							style: S.badge,
							children: s.url
						})
					]
				}), /* @__PURE__ */ jsx("button", {
					style: {
						...S.action,
						...S.danger
					},
					onClick: () => removeSource(s.name),
					children: tt("market.removeSource")
				})]
			}, s.name)),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 4,
					flexWrap: "wrap",
					margin: "6px 0"
				},
				children: [
					/* @__PURE__ */ jsx("input", {
						style: {
							...S.search,
							marginBottom: 0,
							width: 120
						},
						placeholder: tt("market.sourceName"),
						value: newName,
						onChange: (e) => setNewName(e.target.value)
					}),
					/* @__PURE__ */ jsx("input", {
						style: {
							...S.search,
							marginBottom: 0,
							flex: 1
						},
						placeholder: tt("market.sourceUrl"),
						value: newUrl,
						onChange: (e) => setNewUrl(e.target.value)
					}),
					/* @__PURE__ */ jsx("input", {
						style: {
							...S.search,
							marginBottom: 0,
							width: 110
						},
						placeholder: tt("market.sourceListPath"),
						value: newPath,
						onChange: (e) => setNewPath(e.target.value)
					}),
					/* @__PURE__ */ jsx("button", {
						style: S.action,
						onClick: addSource,
						children: tt("market.addSource")
					})
				]
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 6,
					alignItems: "center"
				},
				children: [/* @__PURE__ */ jsx("button", {
					style: S.action,
					onClick: () => saveSources(),
					children: tt("market.saveSources")
				}), srcMsg && /* @__PURE__ */ jsx("span", {
					style: srcMsg.ok ? S.success : S.feedback,
					children: srcMsg.text
				})]
			})
		] }),
		feedback && /* @__PURE__ */ jsx("p", {
			style: S.feedback,
			children: feedback
		}),
		sumStatus && /* @__PURE__ */ jsx("p", {
			style: sumStatus.busy ? S.hint : S.feedback,
			children: sumStatus.text
		}),
		items.length === 0 && /* @__PURE__ */ jsx("div", {
			style: S.status,
			children: tt("market.empty")
		}),
		items.map((it) => /* @__PURE__ */ jsxs("div", {
			style: S.marketItem,
			children: [
				/* @__PURE__ */ jsxs("div", {
					style: S.skillHead,
					children: [/* @__PURE__ */ jsx("span", {
						style: S.name,
						children: it.name
					}), it.author && /* @__PURE__ */ jsx("span", {
						style: S.badge,
						children: it.author
					})]
				}),
				it.summary && /* @__PURE__ */ jsxs("p", {
					style: S.summary,
					children: [/* @__PURE__ */ jsx("span", {
						style: S.summaryLabel,
						children: tt("summary.label")
					}), it.summary]
				}),
				it.description && (it.summary ? /* @__PURE__ */ jsxs("details", {
					style: { margin: "2px 0 0" },
					children: [/* @__PURE__ */ jsx("summary", {
						style: S.summaryToggle,
						children: tt("summary.original")
					}), /* @__PURE__ */ jsx("p", {
						style: S.skillDesc,
						children: it.description
					})]
				}) : /* @__PURE__ */ jsx("p", {
					style: S.skillDesc,
					children: it.description
				})),
				/* @__PURE__ */ jsx("div", {
					style: S.actions,
					children: /* @__PURE__ */ jsx("button", {
						style: S.action,
						onClick: () => install(it),
						children: tt("market.install")
					})
				})
			]
		}, it.name)),
		/* @__PURE__ */ jsx("p", {
			style: S.note,
			children: tt("market.note")
		})
	] });
}
/** Trash tab: restore / permanently delete uninstalled skills. */
function TrashTab() {
	const [items, setItems] = React.useState(void 0);
	const [error, setError] = React.useState(void 0);
	const [msg, setMsg] = React.useState(void 0);
	const load = async () => {
		try {
			setItems((await skillsApi.trashList()).items ?? []);
			setError(void 0);
		} catch (err) {
			setError(err?.message ?? String(err));
		}
	};
	React.useEffect(() => {
		load();
	}, []);
	const act = async (fn, okKey, okValues) => {
		setMsg(void 0);
		try {
			await fn();
			setMsg({
				text: tt(okKey, okValues),
				ok: true
			});
			await load();
		} catch (err) {
			setMsg({
				text: tt("trash.restoreFailed", { error: err?.message ?? String(err) }),
				ok: false
			});
		}
	};
	const restore = (it) => act(() => skillsApi.trashRestore(it), "trash.restoreOk", { name: it.name });
	const del = (it) => {
		if (!window.confirm(tt("trash.confirmDelete", { name: it.name }))) return;
		act(() => skillsApi.trashDelete(it), "trash.deleteOk", { name: it.name });
	};
	const empty = () => {
		if (!window.confirm(tt("trash.confirmEmpty"))) return;
		act(() => skillsApi.trashEmpty(), "trash.emptyOk", { count: String(items?.length ?? 0) });
	};
	if (error && !items) return /* @__PURE__ */ jsx("div", {
		style: S.status,
		children: tt("trash.loadFailed", { error })
	});
	if (!items) return /* @__PURE__ */ jsx("div", {
		style: S.status,
		children: tt("list.loading")
	});
	return /* @__PURE__ */ jsxs("div", { children: [
		msg && /* @__PURE__ */ jsx("p", {
			style: msg.ok ? S.success : S.feedback,
			children: msg.text
		}),
		items.length > 0 && /* @__PURE__ */ jsx("div", {
			style: {
				display: "flex",
				justifyContent: "flex-end",
				marginBottom: 8
			},
			children: /* @__PURE__ */ jsx("button", {
				style: S.action,
				onClick: empty,
				children: tt("trash.empty")
			})
		}),
		items.length === 0 && /* @__PURE__ */ jsx("div", {
			style: S.status,
			children: tt("trash.emptyHint")
		}),
		items.map((it) => /* @__PURE__ */ jsxs("div", {
			style: S.skill,
			children: [
				/* @__PURE__ */ jsxs("div", {
					style: S.skillHead,
					children: [/* @__PURE__ */ jsx("span", {
						style: S.name,
						children: it.name
					}), it.source && /* @__PURE__ */ jsx("span", {
						style: S.badge,
						children: it.source
					})]
				}),
				it.description && /* @__PURE__ */ jsx("p", {
					style: S.skillDesc,
					children: it.description
				}),
				it.trashedAt > 0 && /* @__PURE__ */ jsx("p", {
					style: S.skillPath,
					children: new Date(it.trashedAt).toLocaleString()
				}),
				/* @__PURE__ */ jsxs("div", {
					style: S.actions,
					children: [/* @__PURE__ */ jsx("button", {
						style: S.action,
						onClick: () => restore(it),
						children: tt("trash.restore")
					}), /* @__PURE__ */ jsx("button", {
						style: {
							...S.action,
							...S.danger
						},
						onClick: () => del(it),
						children: tt("trash.delete")
					})]
				})
			]
		}, it.entry)),
		/* @__PURE__ */ jsx("p", {
			style: S.note,
			children: tt("trash.note", { name: "<name>" })
		})
	] });
}
/** The side-card tab content: local tab bar (技能/市场/回收站) + the active view. */
function SkillsView() {
	const [tab, setTab] = React.useState("skills");
	const [refreshKey, setRefreshKey] = React.useState(0);
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			height: "100%",
			minHeight: 0,
			overflow: "hidden"
		},
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: S.head,
				children: [/* @__PURE__ */ jsx("h2", {
					style: S.headTitle,
					children: tt("card.title")
				}), /* @__PURE__ */ jsx("button", {
					style: S.headBtn,
					onClick: () => setRefreshKey((k) => k + 1),
					children: tt("refresh")
				})]
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					display: "flex",
					margin: "6px 10px 0",
					border: "1px solid var(--dsw-alias-border-l1, #d7dae0)",
					borderRadius: 8,
					overflow: "hidden"
				},
				children: [
					"skills",
					"market",
					"trash"
				].map((k) => /* @__PURE__ */ jsx("button", {
					onClick: () => setTab(k),
					style: {
						flex: 1,
						padding: "6px 8px",
						fontSize: 13,
						cursor: "pointer",
						border: "none",
						background: tab === k ? "var(--dsw-alias-accent-primary, #2563eb)" : "transparent",
						color: tab === k ? "#fff" : "var(--dsw-alias-label-secondary, #5b6070)",
						fontWeight: tab === k ? 600 : 400
					},
					children: tt(k === "skills" ? "tab.skills" : k === "market" ? "tab.market" : "tab.trash")
				}, k))
			}),
			/* @__PURE__ */ jsx("div", {
				style: S.body,
				children: tab === "skills" ? /* @__PURE__ */ jsx(SkillsTab, {}) : tab === "market" ? /* @__PURE__ */ jsx(MarketTab, {}) : /* @__PURE__ */ jsx(TrashTab, {})
			}, refreshKey)
		]
	});
}
/** Small book icon for the side-card tab (mirrors the reference app). */
function BookIcon({ size }) {
	return React.createElement("svg", {
		viewBox: "0 0 16 16",
		width: size ?? 16,
		height: size ?? 16,
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 1.3,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": true
	}, React.createElement("path", { d: "M8 3.2C6.6 2 4.5 2 3 2v10.5c1.5 0 3.6 0 5 1.3 1.4-1.3 3.5-1.3 5-1.3V2c-1.5 0-3.6 0-5 1.2z" }), React.createElement("path", { d: "M8 3.2v10.6" }));
}
function apply(ctx) {
	ctx.effect(() => {
		try {
			return ctx.get("locale")?.register(NS, {
				zh,
				en
			});
		} catch {
			return () => {};
		}
	}, "skills-manager: dictionaries");
	ctx.inject(["betterSidebar"], (scope) => {
		return scope.betterSidebar.registerTab({
			id: "skills-manager",
			title: () => tt("entry.label"),
			icon: (size) => React.createElement(BookIcon, { size }),
			order: 40,
			single: true,
			component: (props) => React.createElement(SkillsView, props)
		});
	});
}
//#endregion
module.exports = { NS, apply, inject };
    return module.exports;
  }
});
