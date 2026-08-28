import { homedir } from "node:os";
import { dirname, join, sep } from "node:path";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, readdir, readlink, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomBytes } from "node:crypto";
import { parse } from "yaml";
import { BlockAssembler, createUserMessage } from "@deepseek-ai/dsh-llm";
//#region src/index.ts
/**
* dsh-skills-manager — host half.
*
* Serves the skills-manager data source as a `/api/dsh-skills-manager` route
* family over the shared trust fence (loopback by default). The browser half
* (`./client`) renders the right-side floating card (shell.overlay).
*
* Core model (adapted from the reference `skills-manager` desktop app to DSH):
*   - LIBRARY root  = `<dshHome>/skills`   (~/.dsh/skills)      — mastered skills
*   - AGENTS root   = `<agentsHome>/skills` (~/.agents/skills)  — deployed/active skills
*   - ENABLE        = copy/symlink  library/<name>  -> agents/<name>
*   - DISABLE       = remove the link/copy from agents/<name> (library kept)
*   - UNINSTALL     = move library/<name> into `<dshHome>/skills/.trash`
*   - MARKET        = browse GitHub skill-market sources (manifest/index), then
*                     `git clone`/copy a skill folder into the library.
*/
const execFileAsync = promisify(execFile);
const SOURCE_GROUPS = [
	{
		key: "bundled",
		title: "System bundled",
		hint: "Global skills shipped with DSH and its plugins"
	},
	{
		key: "project-dsh",
		title: "Project skills (.dsh/skills)",
		hint: "Located in the project directory, scoped to its workspace"
	},
	{
		key: "project-agents",
		title: "Project skills (.agents/skills)",
		hint: "Located in the project directory, scoped to its workspace"
	},
	{
		key: "project-skills",
		title: "Project skills library (skills/)",
		hint: "Reference-app project skill library folder"
	},
	{
		key: "custom",
		title: "Custom directories",
		hint: "customSkillDirs config"
	},
	{
		key: "user-dsh",
		title: "User skills (~/.dsh/skills)",
		hint: "Global skills shared by all projects on this machine"
	},
	{
		key: "user-agents",
		title: "User skills (~/.agents/skills)",
		hint: "Global skills shared by all projects on this machine"
	},
	{
		key: "runtime",
		title: "Runtime registered",
		hint: "Skills registered at runtime by plugins"
	}
];
const REGISTRY_SOURCE_LEVEL = new Map(SOURCE_GROUPS.map((g) => [g.key, g.key]));
const LEVEL_PRIORITY = /* @__PURE__ */ new Map([
	["project-dsh", 0],
	["project-agents", 1],
	["project-skills", 2],
	["custom", 3],
	["user-dsh", 4],
	["user-agents", 5]
]);
const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function yamlBoolean(value) {
	if (typeof value === "boolean") return value;
	if (value === 1 || value === "1" || value === "true" || value === "yes" || value === "on") return true;
	if (value === 0 || value === "0" || value === "false" || value === "no" || value === "off") return false;
}
function parseSkillFrontmatter(content) {
	const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
	if (m === null) return void 0;
	let data;
	try {
		data = parse(m[1]);
	} catch {
		return;
	}
	if (typeof data !== "object" || data === null || Array.isArray(data)) return void 0;
	const name = typeof data.name === "string" ? data.name.trim() : "";
	const description = typeof data.description === "string" ? data.description.trim() : "";
	if (name === "" || description === "" || !NAME_PATTERN.test(name)) return void 0;
	const dm = yamlBoolean(data["disable-model-invocation"]);
	const ui = yamlBoolean(data["user-invocable"]);
	if (data["disable-model-invocation"] !== void 0 && dm === void 0) return void 0;
	if (data["user-invocable"] !== void 0 && ui === void 0) return void 0;
	return {
		name,
		description,
		whenToUse: typeof data.whenToUse === "string" ? data.whenToUse : void 0,
		modelInvocable: dm !== true,
		userInvocable: ui !== false
	};
}
async function readSkillFrontmatter(file) {
	try {
		return parseSkillFrontmatter(await readFile(file, "utf8"));
	} catch {
		return;
	}
}
function toggleFrontmatter(content) {
	const m = /^---\r?\n([\s\S]*?)\r?\n---([\s\S]*)$/.exec(content);
	if (m === null) throw new Error(`no frontmatter`);
	const front = m[1];
	const nl = front.includes("\r\n") ? "\r\n" : "\n";
	const lines = front.split(/\r?\n/);
	const idx = lines.findIndex((l) => /^\s*disable-model-invocation\s*:/.test(l));
	let disabledNow = false;
	if (idx !== -1) try {
		const v = parse(lines[idx])?.["disable-model-invocation"];
		disabledNow = v === true || v === 1 || v === "true" || v === "1";
	} catch {
		disabledNow = false;
	}
	if (disabledNow) {
		if (idx !== -1) lines.splice(idx, 1);
	} else if (idx === -1) lines.push("disable-model-invocation: true");
	else lines[idx] = lines[idx].replace(/:\s*.*$/, ": true");
	return `---${nl}${lines.join(nl)}${nl}---${m[2]}`;
}
async function toggleModelInvocable(file) {
	const { readFile, writeFile } = await import("node:fs/promises");
	await writeFile(file, toggleFrontmatter(await readFile(file, "utf8")), "utf8");
}
function findProjectRoot(cwd) {
	let current = cwd;
	for (;;) {
		if (existsSync(join(current, ".git"))) return current;
		const parent = dirname(current);
		if (parent === current) return cwd;
		current = parent;
	}
}
function rootsOf(opts) {
	const { cwd, dshHome, agentsHome, customSkillDirs, projectRoots } = opts;
	const projectRoot = findProjectRoot(cwd);
	const projects = projectRoots && projectRoots.length > 0 ? projectRoots : [projectRoot];
	const roots = [];
	for (const p of projects) {
		roots.push({
			path: join(p, ".dsh", "skills"),
			source: "project-dsh",
			level: "project-dsh"
		});
		roots.push({
			path: join(p, ".agents", "skills"),
			source: "project-agents",
			level: "project-agents"
		});
		roots.push({
			path: join(p, "skills"),
			source: "project-skills",
			level: "project-skills"
		});
	}
	for (const d of customSkillDirs ?? []) roots.push({
		path: d,
		source: "custom",
		level: "custom"
	});
	roots.push({
		path: join(dshHome, "skills"),
		source: "user-dsh",
		level: "user-dsh"
	});
	roots.push({
		path: join(agentsHome, "skills"),
		source: "user-agents",
		level: "user-agents"
	});
	return roots;
}
async function scanRoot(root, byName) {
	if (!existsSync(root.path)) return;
	let entries;
	try {
		entries = await readdir(root.path, { withFileTypes: true });
	} catch {
		return;
	}
	for (const entry of entries) {
		const name = entry.name;
		let file;
		let linked = false;
		let linkTarget;
		if (entry.isDirectory()) file = join(root.path, name, "SKILL.md");
		else if (entry.isFile() && name.endsWith(".md")) file = join(root.path, name);
		else if (entry.isSymbolicLink()) {
			linked = true;
			try {
				linkTarget = await readlink(join(root.path, name));
				const target = await stat(join(root.path, name));
				if (target.isDirectory()) file = join(root.path, name, "SKILL.md");
				else if (target.isFile() && name.endsWith(".md")) file = join(root.path, name);
				else continue;
			} catch {
				continue;
			}
		} else continue;
		if (!existsSync(file)) continue;
		const parsed = await readSkillFrontmatter(file);
		if (parsed === void 0) continue;
		const skillName = parsed.name;
		const priority = LEVEL_PRIORITY.get(root.level) ?? 99;
		const existing = byName.get(skillName);
		if (existing && (LEVEL_PRIORITY.get(existing.level) ?? 99) <= priority) continue;
		byName.set(skillName, {
			name: skillName,
			description: parsed.description,
			whenToUse: parsed.whenToUse,
			provider: "filesystem",
			level: root.level,
			source: root.source,
			path: file,
			linked,
			linkTarget,
			modelInvocable: parsed.modelInvocable,
			userInvocable: parsed.userInvocable
		});
	}
}
function serializeRegistry(skill) {
	return {
		name: skill.name,
		description: skill.description,
		whenToUse: skill.whenToUse,
		provider: skill.provider,
		level: REGISTRY_SOURCE_LEVEL.get(skill.source) ?? `other:${skill.source}`,
		source: skill.source,
		path: void 0,
		modelInvocable: skill.invocation?.modelInvocable ?? false,
		userInvocable: skill.invocation?.userInvocable ?? false
	};
}
function buildPayload(skills, complete, cwd, projectRoots) {
	const byLevel = /* @__PURE__ */ new Map();
	for (const s of skills) {
		const list = byLevel.get(s.level) ?? [];
		list.push(s);
		byLevel.set(s.level, list);
	}
	const known = new Set(SOURCE_GROUPS.map((g) => g.key));
	const groups = SOURCE_GROUPS.map((g) => ({
		key: g.key,
		title: g.title,
		hint: g.hint,
		skills: (byLevel.get(g.key) ?? []).sort((a, b) => a.name.localeCompare(b.name))
	})).filter((g) => g.skills.length > 0);
	const leftovers = [...byLevel.entries()].filter(([k]) => !known.has(k)).map(([k, list]) => ({
		key: k,
		title: k.startsWith("other:") ? `Other (${k.slice(6)})` : `Other (${k})`,
		hint: "",
		skills: list.sort((a, b) => a.name.localeCompare(b.name))
	}));
	return {
		cwd,
		projectRoots,
		complete,
		groups: [...groups, ...leftovers]
	};
}
async function collectSkills(opts) {
	const byName = /* @__PURE__ */ new Map();
	const roots = rootsOf(opts);
	await Promise.all(roots.map((root) => scanRoot(root, byName)));
	let complete = true;
	if (opts.registry) {
		const snapshotCwds = /* @__PURE__ */ new Set([opts.cwd, ...roots.map((r) => r.path)]);
		for (const sc of snapshotCwds) try {
			const snap = await opts.registry.snapshot({ cwd: sc });
			if (snap.complete !== true) complete = false;
			for (const skill of snap.skills) {
				const existing = byName.get(skill.name);
				const serialized = serializeRegistry(skill);
				if (existing === void 0) byName.set(skill.name, serialized);
				else {
					if (serialized.whenToUse !== void 0) existing.whenToUse = serialized.whenToUse;
					if (serialized.provider !== void 0) existing.provider = serialized.provider;
					existing.modelInvocable = serialized.modelInvocable;
					existing.userInvocable = serialized.userInvocable;
				}
			}
		} catch {
			complete = false;
		}
	}
	if (opts.agentsHome) {
		const agentsDir = join(opts.agentsHome, "skills");
		for (const s of byName.values()) s.deployed = existsSync(join(agentsDir, s.name));
	}
	return {
		skills: [...byName.values()],
		complete
	};
}
async function deployEnable(srcDir, agentsDir, name, mode) {
	const dstDir = join(agentsDir, name);
	if (!existsSync(join(srcDir, "SKILL.md"))) throw new Error(`skill ${name} has no SKILL.md at ${srcDir}`);
	if (existsSync(dstDir)) throw new Error(`skill ${name} is already deployed to ${agentsDir}`);
	await mkdir(agentsDir, { recursive: true });
	if (mode === "copy") await cp(srcDir, dstDir, {
		recursive: true,
		force: false
	});
	else await symlink(srcDir, dstDir, "junction");
	return dstDir;
}
async function deployDisable(agentsDir, name) {
	const dstDir = join(agentsDir, name);
	if (!existsSync(dstDir)) throw new Error(`skill ${name} is not deployed to ${agentsDir}`);
	await rm(dstDir, {
		recursive: true,
		force: true
	});
	return dstDir;
}
async function trashSkillDir(path) {
	const trashDir = join(dirname(path), ".trash");
	await mkdir(trashDir, { recursive: true });
	const dest = join(trashDir, `${Date.now()}-${nameOf(path)}`);
	await rename(path, dest);
	return dest;
}
function nameOf(p) {
	return p.split(sep).filter(Boolean).pop() ?? "skill";
}
function normaliseUrl(url) {
	const u = url.trim();
	if (/^https?:\/\//i.test(u)) return u;
	if (/^[\w.-]+\/[\w.-]+(?:\/.*)?$/.test(u)) return `https://github.com/${u}`;
	return `https://${u}`;
}
async function gitClone(url, dest) {
	await mkdir(dirname(dest), { recursive: true });
	const repo = normaliseUrl(url);
	await execFileAsync("git", [
		"clone",
		"--depth",
		"1",
		repo,
		dest
	], {
		cwd: dirname(dest),
		maxBuffer: 16 * 1024 * 1024,
		timeout: 12e4
	});
	return dest;
}
const FETCH_TIMEOUT_MS = 15e3;
async function readJsonUrl(url) {
	const res = await fetch(normaliseUrl(url), {
		headers: { accept: "application/json" },
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
	});
	if (!res.ok) throw new Error(`market fetch failed: HTTP ${res.status}`);
	return await res.json();
}
async function readGithubFile(gh, path) {
	const apiUrl = `https://api.github.com/repos/${gh.owner}/${gh.repo}/contents/${path}`;
	try {
		const res = await fetch(apiUrl, {
			headers: {
				accept: "application/json",
				"user-agent": "dsh-skills-manager"
			},
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
		});
		if (!res.ok) return null;
		const item = await res.json();
		if (typeof item?.content === "string") return Buffer.from(item.content, "base64").toString("utf8");
		return null;
	} catch {
		return null;
	}
}
function githubRepoFromUrl(url) {
	const cleaned = String(url).split("#")[0].split("?")[0].replace(/\/+$/, "");
	const m = /github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/i.exec(cleaned);
	if (m === null) return null;
	return {
		owner: m[1],
		repo: String(m[2]).replace(/\.git$/, "")
	};
}
/** List skill dirs under `<repo>/<path>` using the public contents API. */
async function listGithubSkillDirs(url, path) {
	const gh = githubRepoFromUrl(url);
	if (gh === null) return [];
	const apiUrl = `https://api.github.com/repos/${gh.owner}/${gh.repo}/contents/${String(path ?? "").replace(/^\/+/, "")}`;
	try {
		const res = await fetch(apiUrl, {
			headers: {
				accept: "application/json",
				"user-agent": "dsh-skills-manager"
			},
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
		});
		if (!res.ok) return [];
		const entries = await res.json();
		if (!Array.isArray(entries)) return [];
		return entries.filter((e) => e.type === "dir" && NAME_PATTERN.test(e.name)).map((e) => e.name);
	} catch {
		return [];
	}
}
const marketCache = /* @__PURE__ */ new Map();
const MARKET_CACHE_TTL = 1800 * 1e3;
/**
* Resolve a market source's skill list:
*   - `.json` URL            -> JSON manifest (`{ skills: [...] }`) used verbatim;
*   - GitHub repo + listPath -> every subdir under `<repo>/<listPath>` is a skill
*                               (SKILL.md fetched for its description);
*   - otherwise              -> fall back to a single entry at the repo root.
*/
async function marketList(source) {
	const url = normaliseUrl(source.url);
	const cacheKey = `market:${source.name}:${source.listPath ?? ""}`;
	const cached = marketCache.get(cacheKey);
	if (cached && Date.now() - cached.at < MARKET_CACHE_TTL) return cached.data;
	if (/\.json(?:\?.*)?$/i.test(url)) {
		let manifest = null;
		try {
			manifest = await readJsonUrl(url);
		} catch {
			manifest = null;
		}
		if (manifest && Array.isArray(manifest.skills)) {
			const items = manifest.skills.map((s) => ({
				name: s.name,
				description: s.description ?? "",
				url: s.url ?? source.url,
				author: s.author ?? source.name
			}));
			const data = {
				source: {
					name: source.name,
					url
				},
				skills: items
			};
			marketCache.set(cacheKey, {
				at: Date.now(),
				data
			});
			return data;
		}
	}
	const gh = githubRepoFromUrl(url);
	if (gh !== null && source.listPath !== void 0) {
		const names = await listGithubSkillDirs(url, source.listPath);
		if (names.length > 0) {
			const skills = await Promise.all(names.map(async (name) => {
				let description = "";
				const text = await readGithubFile(gh, `${source.listPath}/${name}/SKILL.md`);
				if (text !== null) description = parseSkillFrontmatter(text)?.description ?? "";
				return {
					name,
					description,
					url: `${url}#${source.listPath}/${name}`,
					author: source.name
				};
			}));
			const data = {
				source: {
					name: source.name,
					url
				},
				skills,
				listingFailed: false
			};
			marketCache.set(cacheKey, {
				at: Date.now(),
				data
			});
			return data;
		}
		const data = {
			source: {
				name: source.name,
				url
			},
			skills: [],
			listingFailed: true
		};
		marketCache.set(cacheKey, {
			at: Date.now(),
			data
		});
		return data;
	}
	const skills = [{
		name: source.listName ?? "default",
		description: source.description ?? source.name,
		url,
		author: source.name
	}];
	const data = {
		source: {
			name: source.name,
			url
		},
		skills,
		listingFailed: false
	};
	marketCache.set(cacheKey, {
		at: Date.now(),
		data
	});
	return data;
}
async function marketInstall(item, libraryDir) {
	let repoUrl = item.url;
	let subpath;
	const hash = repoUrl.indexOf("#");
	if (hash >= 0) {
		subpath = repoUrl.slice(hash + 1);
		repoUrl = repoUrl.slice(0, hash);
		const parts = subpath.split("/");
		if (parts.length === 0 || parts.some((seg) => !/^[A-Za-z0-9_.-]+$/.test(seg))) throw new Error(`invalid subpath in market url: ${subpath}`);
	}
	const tempDir = join(libraryDir, `.install-${randomBytes(4).toString("hex")}`);
	try {
		await gitClone(repoUrl, tempDir);
		const srcDir = subpath ? join(tempDir, ...subpath.split("/")) : tempDir;
		const destDir = join(libraryDir, item.name);
		if (!existsSync(join(srcDir, "SKILL.md"))) throw new Error(`installed source has no SKILL.md (${srcDir})`);
		if (existsSync(destDir)) throw new Error(`skill ${item.name} already exists in library`);
		await mkdir(libraryDir, { recursive: true });
		await cp(srcDir, destDir, { recursive: true });
		return destDir;
	} finally {
		await rm(tempDir, {
			recursive: true,
			force: true
		}).catch(() => {});
	}
}
const TRASH_ENTRY_PATTERN = /^\d+-[a-zA-Z0-9][a-zA-Z0-9-]*(?:\.md)?$/;
async function trashRootsOf(opts) {
	const seen = /* @__PURE__ */ new Set();
	const out = [];
	for (const r of rootsOf(opts)) {
		const trash = join(r.path, ".trash");
		const key = trash.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		out.push({
			root: trash,
			source: r.source
		});
	}
	return out;
}
async function listTrash(opts) {
	const roots = await trashRootsOf(opts);
	const items = [];
	for (const { root, source } of roots) {
		if (!existsSync(root)) continue;
		let entries;
		try {
			entries = await readdir(root, { withFileTypes: true });
		} catch {
			continue;
		}
		for (const e of entries) {
			if (!TRASH_ENTRY_PATTERN.test(e.name)) continue;
			const ts = e.name.split("-")[0];
			const originalName = e.name.slice(ts.length + 1);
			let name = originalName;
			let description = "";
			const skillMd = join(root, e.name, "SKILL.md");
			if (e.isDirectory() && existsSync(skillMd)) {
				const fm = await readSkillFrontmatter(skillMd);
				if (fm !== void 0) {
					name = fm.name;
					description = fm.description;
				}
			} else if (e.isFile() && e.name.endsWith(".md")) {
				const fm = await readSkillFrontmatter(join(root, e.name));
				if (fm !== void 0) name = fm.name;
			}
			items.push({
				entry: e.name,
				root,
				originalName,
				name,
				description,
				source,
				trashedAt: Number(ts)
			});
		}
	}
	items.sort((a, b) => b.trashedAt - a.trashedAt);
	return items;
}
function uniqueRestorePath(dir, originalName) {
	if (!existsSync(join(dir, originalName))) return join(dir, originalName);
	let dest = join(dir, `${originalName}-restored`);
	for (let i = 2; existsSync(dest); i += 1) dest = join(dir, `${originalName}-restored-${i}`);
	return dest;
}
async function restoreTrashEntry(root, entry) {
	const src = join(root, entry);
	if (!existsSync(src)) throw new Error(`trash entry not found: ${entry}`);
	const targetDir = dirname(root);
	await mkdir(targetDir, { recursive: true });
	const ts = entry.split("-")[0];
	const dest = uniqueRestorePath(targetDir, entry.slice(ts.length + 1));
	await rename(src, dest);
	return dest;
}
async function deleteTrashEntry(root, entry) {
	const src = join(root, entry);
	if (!existsSync(src)) throw new Error(`trash entry not found: ${entry}`);
	await rm(src, {
		recursive: true,
		force: true
	});
	return src;
}
async function emptyTrash(opts) {
	const roots = await trashRootsOf(opts);
	let count = 0;
	for (const { root } of roots) {
		if (!existsSync(root)) continue;
		let entries;
		try {
			entries = await readdir(root, { withFileTypes: true });
		} catch {
			continue;
		}
		for (const e of entries) {
			if (!TRASH_ENTRY_PATTERN.test(e.name)) continue;
			await rm(join(root, e.name), {
				recursive: true,
				force: true
			});
			count += 1;
		}
	}
	return count;
}
const SUMMARY_FILE = ".dsh-skills-manager-summaries.json";
const SUMMARY_BATCH_SIZE = 8;
const SUMMARY_MAX_TOKENS = 2048;
const SUMMARY_MAX_TOKENS_THINK = 8192;
const SUMMARY_INPUT_TRUNCATE = 400;
const SUMMARY_MAX_CHARS = 40;
const SUMMARY_CACHE_FMT = 2;
function summaryTextFor(item) {
	const desc = String(item.description ?? "").trim();
	const when = String(item.whenToUse ?? "").trim();
	return {
		desc,
		when,
		text: `${desc}${when ? `\nwhenToUse: ${when}` : ""}`.trim()
	};
}
/** Every skill gets a concise zh summary (user preference: all skills, ≤40 chars). */
function needsSummary(skill) {
	const name = skill?.name ?? "";
	return typeof name === "string" && name !== "";
}
function charCount(text) {
	return Array.from(text).length;
}
function cutToChars(text, max) {
	const chars = Array.from(text);
	if (chars.length <= max) return text;
	return `${chars.slice(0, max - 1).join("")}…`;
}
function hashText(text) {
	let h = 5381;
	for (let i = 0; i < text.length; i += 1) h = (h << 5) + h + text.charCodeAt(i) | 0;
	return String(h >>> 0);
}
async function loadSummaryCache(dshHome) {
	try {
		const raw = JSON.parse(await readFile(join(dshHome, SUMMARY_FILE), "utf8"));
		if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) return raw;
	} catch {}
	return {};
}
async function saveSummaryCache(dshHome, cache) {
	const file = join(dshHome, SUMMARY_FILE);
	await mkdir(dshHome, { recursive: true });
	const tmp = `${file}.tmp-${randomBytes(4).toString("hex")}`;
	await writeFile(tmp, JSON.stringify(cache, null, 2), "utf8");
	await rename(tmp, file);
}
function truncate(text, limit) {
	if (text.length <= limit) return text;
	return `${text.slice(0, limit)}…`;
}
function summarizePrompt(items, mode = "generate") {
	if (mode === "shrink") {
		const lines = items.map((it, i) => `${i + 1}. ${it.name}: ${truncate(String(it.description ?? ""), SUMMARY_INPUT_TRUNCATE)}`).join("\n");
		return `以下中文技能总结都超过 ${SUMMARY_MAX_CHARS} 字。请为每条重写为一句不超过 ${SUMMARY_MAX_CHARS} 字（含标点）的中文总结，概括核心功能与典型触发时机。严格按 JSON 数组输出，每项形如 {"name":"技能名","summary":"中文总结"}，不要输出任何其他内容。\n\n${lines}`;
	}
	const lines = items.map((it, i) => `${i + 1}. name: ${it.name}\n   description: ${truncate(String(it.description ?? ""), SUMMARY_INPUT_TRUNCATE)}\n   whenToUse: ${truncate(String(it.whenToUse ?? ""), SUMMARY_INPUT_TRUNCATE)}`).join("\n");
	return `以下是 ${items.length} 个 DSH（DeepSeek Harness）技能。请为每个技能写一句不超过 ${SUMMARY_MAX_CHARS} 字（含标点）的中文总结，概括它的核心功能与典型触发时机；用你自己的话精炼概括，不要逐句翻译原文。严格按 JSON 数组输出，每项形如 {"name":"技能名","summary":"中文总结"}，不要输出任何其他内容。\n\n${lines}`;
}
function parseSummaryBatch(text) {
	const m = /\[[\s\S]*\]/.exec(text);
	let parsed = null;
	if (m !== null) try {
		parsed = JSON.parse(m[0]);
	} catch {}
	if (!Array.isArray(parsed)) {
		const out2 = {};
		const pairRe = /"name"\s*:\s*"((?:\\.|[^"\\])*)"[\s\S]*?"summary"\s*:\s*"((?:\\.|[^"\\])*)"/g;
		let pm;
		while ((pm = pairRe.exec(text)) !== null) {
			const name = pm[1].replace(/\\"/g, "\"").trim();
			const summary = pm[2].replace(/\\"/g, "\"").trim();
			if (name !== "" && summary !== "") out2[name] = summary;
		}
		return Object.keys(out2).length > 0 ? out2 : null;
	}
	const out = {};
	for (const item of parsed) if (typeof item === "object" && item !== null && typeof item.name === "string" && typeof item.summary === "string" && item.summary.trim() !== "") out[item.name] = item.summary.trim();
	return Object.keys(out).length > 0 ? out : null;
}
async function readDefaultModelRoute(dshHome) {
	try {
		const d = parse(await readFile(join(dshHome, "settings.yaml"), "utf8"))?.["agent-default-model"];
		if (d && typeof d.provider === "string" && d.provider !== "" && typeof d.model === "string" && d.model !== "") return {
			provider: d.provider,
			model: d.model
		};
	} catch {}
}
async function pickLlmRoute(ctx, config, dshHome) {
	if (config?.summaryProvider !== void 0 && config?.summaryProvider !== "" && config?.summaryModel !== void 0 && config?.summaryModel !== "") return {
		provider: config.summaryProvider,
		model: config.summaryModel
	};
	const llm = ctx.llm;
	if (llm === void 0) return void 0;
	try {
		const sessions = typeof ctx.sessions?.list === "function" ? ctx.sessions.list() : [];
		for (const s of sessions) {
			const cfg = s?.requestHeader?.()?.config;
			if (cfg && typeof cfg.provider === "string" && cfg.provider !== "" && typeof cfg.model === "string" && cfg.model !== "") return {
				provider: cfg.provider,
				model: cfg.model
			};
		}
	} catch {}
	const fromSettings = await readDefaultModelRoute(dshHome);
	if (fromSettings !== void 0) return fromSettings;
	try {
		for (const p of llm.listProviders() ?? []) try {
			const models = await llm.listModels(p.id) ?? [];
			const m = models.find((x) => x && typeof x.id === "string" && x.id !== "") ?? models[0];
			if (m && typeof m.id === "string" && m.id !== "") return {
				provider: p.id,
				model: m.id
			};
		} catch {}
	} catch {}
}
async function llmSummaryBatch(ctx, route, items, opts = {}) {
	const assembler = new BlockAssembler();
	const messages = [createUserMessage({
		content: [{
			type: "text",
			text: summarizePrompt(items, opts.mode)
		}],
		source: {
			kind: "plugin",
			plugin: "dsh-skills-manager"
		}
	})];
	const options = {
		provider: route.provider,
		model: route.model,
		messages,
		system: "你是技能文档翻译助手。输出必须严格符合用户要求的 JSON 数组，不要输出任何其他文字。",
		maxTokens: opts.maxTokens ?? SUMMARY_MAX_TOKENS,
		...opts.reasoning === void 0 ? {} : { reasoningEffort: opts.reasoning },
		purpose: "skills-summary"
	};
	for await (const chunk of ctx.llm.stream(options)) assembler.push(chunk);
	const finish = assembler.finish;
	if (finish?.kind === "error" || finish?.kind === "aborted") {
		const error = new Error(finish.failure?.message ?? "llm stream failed");
		error.code = finish.failure?.code;
		throw error;
	}
	const text = assembler.blocks().filter((b) => b.type === "text").map((b) => b.text).join(" ").trim();
	if (text === "") {
		if (finish?.kind === "max-tokens") throw new Error("模型输出在 token 上限处被截断且未产生任何内容");
		throw new Error("model produced no text");
	}
	const parsed = parseSummaryBatch(text);
	if (parsed === null && finish?.kind === "max-tokens") throw new Error("模型输出在 token 上限处被截断且无法解析为摘要 JSON");
	return parsed;
}
/** Shrink any summary longer than SUMMARY_MAX_CHARS; hard-cap as final resort. */
async function shortenSummaries(ctx, route, parsed) {
	const out = { ...typeof parsed === "object" && parsed !== null ? parsed : {} };
	const tooLong = Object.entries(out).filter(([, s]) => typeof s === "string" && charCount(s) > SUMMARY_MAX_CHARS);
	if (tooLong.length === 0) return out;
	try {
		for (let i = 0; i < tooLong.length; i += SUMMARY_BATCH_SIZE) {
			const batch = tooLong.slice(i, i + SUMMARY_BATCH_SIZE).map(([name, summary]) => ({
				name,
				description: `当前总结：${summary}`
			}));
			let res;
			try {
				res = await llmSummaryBatch(ctx, route, batch, {
					reasoning: "off",
					mode: "shrink"
				});
			} catch (err) {
				if (err?.code === "UNSUPPORTED_REASONING_EFFORT") res = await llmSummaryBatch(ctx, route, batch, {
					reasoning: void 0,
					maxTokens: SUMMARY_MAX_TOKENS_THINK,
					mode: "shrink"
				});
				else throw err;
			}
			if (res !== null) for (const [name, summary] of tooLong) {
				const s = res[name];
				if (typeof s === "string" && s.trim() !== "") out[name] = s.trim();
			}
		}
	} catch {}
	for (const [name, s] of Object.entries(out)) if (charCount(s) > SUMMARY_MAX_CHARS) out[name] = cutToChars(s, SUMMARY_MAX_CHARS);
	return out;
}
/**
* Generate (or reuse cached) Chinese summaries for `items`.
* Cache key = `${scope}:${name}` (market names may collide with skill names).
*/
async function generateSummaries(ctx, config, dshHome, items, scope = "skills") {
	const cache = await loadSummaryCache(dshHome);
	const summaries = {};
	const missing = [];
	for (const it of items) {
		const key = `${scope}:${it.name}`;
		const hash = hashText(summaryTextFor(it).text);
		const rec = cache[key];
		if (rec && rec.fmt === SUMMARY_CACHE_FMT && rec.hash === hash && typeof rec.summary === "string" && rec.summary !== "") summaries[it.name] = rec.summary;
		else missing.push(it);
	}
	if (missing.length > 0) {
		const route = await pickLlmRoute(ctx, config, dshHome);
		if (route === void 0) {
			let diagnostics = "unknown";
			try {
				const llm = ctx.llm;
				const providers = llm && typeof llm.listProviders === "function" ? llm.listProviders() : void 0;
				diagnostics = `llm=${llm === void 0 ? "absent" : "present"}, providers=${Array.isArray(providers) ? providers.length : "n/a"}`;
			} catch (err) {
				diagnostics = `diagnostic error: ${String(err)}`;
			}
			throw new Error(`LLM 服务不可用：${diagnostics}（可在插件配置中设置 summaryProvider/summaryModel）`);
		}
		for (let i = 0; i < missing.length; i += SUMMARY_BATCH_SIZE) {
			const batch = missing.slice(i, i + SUMMARY_BATCH_SIZE);
			let parsed;
			try {
				parsed = await llmSummaryBatch(ctx, route, batch, {
					reasoning: "off",
					mode: "generate"
				});
			} catch (err) {
				if (err?.code === "UNSUPPORTED_REASONING_EFFORT") parsed = await llmSummaryBatch(ctx, route, batch, {
					reasoning: void 0,
					maxTokens: SUMMARY_MAX_TOKENS_THINK,
					mode: "generate"
				});
				else throw new Error(`摘要生成失败（${route.provider}/${route.model}）：${String(err?.message ?? err)}`);
			}
			if (parsed === null) throw new Error("模型输出无法解析为摘要 JSON");
			parsed = await shortenSummaries(ctx, route, parsed);
			for (const it of batch) {
				const summary = parsed[it.name];
				if (typeof summary === "string" && summary !== "") {
					const key = `${scope}:${it.name}`;
					cache[key] = {
						fmt: SUMMARY_CACHE_FMT,
						hash: hashText(summaryTextFor(it).text),
						summary,
						at: Date.now()
					};
					summaries[it.name] = summary;
				}
			}
		}
		await saveSummaryCache(dshHome, cache);
	}
	return summaries;
}
function isIPv4Loopback(v4) {
	const p = v4.split(".");
	return p.length === 4 && p[0] === "127" && p.every((x) => /^\d{1,3}$/.test(x) && Number(x) <= 255);
}
function isLoopbackAddress(address) {
	if (address === void 0) return false;
	const n = address.toLowerCase();
	if (n === "::1") return true;
	if (n.startsWith("::ffff:")) return isIPv4Loopback(n.slice(7));
	return isIPv4Loopback(n);
}
function isLoopbackRequest(req) {
	if (!isLoopbackAddress(req.socket.remoteAddress)) return false;
	const host = req.headers.host;
	if (typeof host !== "string") return false;
	let hostUrl;
	try {
		hostUrl = new URL("http://" + host);
	} catch {
		return false;
	}
	if (hostUrl.hostname !== "localhost" && hostUrl.hostname !== "[::1]" && !isIPv4Loopback(hostUrl.hostname)) return false;
	if (req.headers["sec-fetch-site"] === "cross-site") return false;
	const origin = req.headers.origin;
	if (origin === void 0) return true;
	try {
		return new URL(origin).host === hostUrl.host;
	} catch {
		return false;
	}
}
const JSON_HEADERS = {
	"content-type": "application/json; charset=utf-8",
	"referrer-policy": "no-referrer"
};
async function readJsonBody(req, maxBytes = 128 * 1024) {
	const chunks = [];
	let size = 0;
	for await (const c of req) {
		size += c.length;
		if (size > maxBytes) {
			req.destroy();
			return null;
		}
		chunks.push(c);
	}
	const text = Buffer.concat(chunks).toString("utf8");
	if (text === "") return null;
	try {
		const parsed = JSON.parse(text);
		if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
		return parsed;
	} catch {
		return null;
	}
}
function writeJson(res, status, body) {
	res.writeHead(status, JSON_HEADERS);
	res.end(JSON.stringify(body));
}
const name = "skills-manager";
const inject = [
	"webServer",
	"skills",
	"sessions",
	"llm"
];
function apply(ctx, config = {}) {
	if (config?.enabled === false) return;
	const dshHome = config?.dshHome ?? process.env.DSH_HOME ?? join(homedir(), ".dsh");
	const agentsHome = config?.agentsHome ?? process.env.DSH_AGENTS_HOME ?? join(homedir(), ".agents");
	const customSkillDirs = Array.isArray(config?.customSkillDirs) ? config.customSkillDirs : [];
	const copyMode = config?.deployMode === "copy" ? "copy" : "link";
	const libraryDir = join(dshHome, "skills");
	const agentsDir = join(agentsHome, "skills");
	const activeSessionCwds = () => {
		try {
			const sessions = ctx.sessions;
			if (typeof sessions?.list !== "function") return [];
			return sessions.list().map((s) => s.header?.cwd).filter((c) => typeof c === "string" && c !== "");
		} catch {
			return [];
		}
	};
	const collectOpts = (cwd) => ({
		cwd,
		projectRoots: activeSessionCwds().map(findProjectRoot),
		customSkillDirs,
		dshHome,
		agentsHome,
		registry: ctx.skills
	});
	const guard = (req, res, method) => {
		if (!isLoopbackRequest(req)) {
			writeJson(res, 403, { error: "forbidden: loopback-only" });
			return false;
		}
		if (req.method !== method) {
			writeJson(res, 405, { error: `method not allowed: ${req.method}` });
			return false;
		}
		return true;
	};
	const routes = [
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/list",
			handler: async (req, res) => {
				if (!guard(req, res, "GET")) return;
				try {
					const cwd = new URL(req.url ?? "/", "http://x").searchParams.get("cwd") ?? activeSessionCwds()[0] ?? process.cwd();
					const { skills, complete } = await collectSkills(collectOpts(cwd));
					writeJson(res, 200, buildPayload(skills, complete, cwd, [...new Set(activeSessionCwds().map(findProjectRoot))]));
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/toggle",
			handler: async (req, res) => {
				if (!guard(req, res, "POST")) return;
				try {
					const body = await readJsonBody(req);
					if (!body) {
						writeJson(res, 400, { error: "invalid JSON body" });
						return;
					}
					const { name, target } = body;
					if (typeof name !== "string" || !NAME_PATTERN.test(name)) {
						writeJson(res, 400, { error: "expected { name }" });
						return;
					}
					if (target === "agents") if (existsSync(join(agentsDir, name))) await deployDisable(agentsDir, name);
					else {
						const skill = await findByName(name, collectOpts(process.cwd()));
						if (!skill?.path) throw new Error(`skill ${name} is not a filesystem skill; cannot deploy`);
						await deployEnable(dirname(skill.path), agentsDir, name, copyMode);
					}
					else if (target === "model") {
						const skill = await findByName(name, collectOpts(process.cwd()));
						if (!skill?.path) {
							writeJson(res, 404, { error: `skill ${name} has no editable file` });
							return;
						}
						await toggleModelInvocable(skill.path);
					} else {
						writeJson(res, 400, { error: "target must be 'agents' or 'model'" });
						return;
					}
					writeJson(res, 200, {
						ok: true,
						name
					});
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/uninstall",
			handler: async (req, res) => {
				if (!guard(req, res, "POST")) return;
				try {
					const body = await readJsonBody(req);
					if (!body || typeof body.name !== "string" || !NAME_PATTERN.test(body.name)) {
						writeJson(res, 400, { error: "expected { name }" });
						return;
					}
					const { name } = body;
					const srcDir = existsSync(join(libraryDir, name)) ? join(libraryDir, name) : void 0;
					const skill = srcDir ? void 0 : await findByName(name, collectOpts(process.cwd()));
					const dir = srcDir ?? (skill?.path ? dirname(skill.path) : void 0);
					if (!dir || !existsSync(dir)) {
						writeJson(res, 404, { error: `skill ${name} not found` });
						return;
					}
					await deployDisable(agentsDir, name).catch(() => {});
					writeJson(res, 200, {
						ok: true,
						name,
						moved: await trashSkillDir(dir)
					});
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/trash/list",
			handler: async (req, res) => {
				if (!guard(req, res, "GET")) return;
				try {
					writeJson(res, 200, { items: await listTrash(collectOpts(process.cwd())) });
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/trash/restore",
			handler: async (req, res) => {
				if (!guard(req, res, "POST")) return;
				try {
					const body = await readJsonBody(req);
					if (!body || typeof body.root !== "string" || typeof body.entry !== "string" || !TRASH_ENTRY_PATTERN.test(body.entry)) {
						writeJson(res, 400, { error: "expected { root, entry }" });
						return;
					}
					if (!(await trashRootsOf(collectOpts(process.cwd()))).some((r) => r.root.toLowerCase() === body.root.toLowerCase())) {
						writeJson(res, 400, { error: "unknown trash root" });
						return;
					}
					const restored = await restoreTrashEntry(body.root, body.entry);
					writeJson(res, 200, {
						ok: true,
						entry: body.entry,
						path: restored
					});
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/trash/delete",
			handler: async (req, res) => {
				if (!guard(req, res, "POST")) return;
				try {
					const body = await readJsonBody(req);
					if (!body || typeof body.root !== "string" || typeof body.entry !== "string" || !TRASH_ENTRY_PATTERN.test(body.entry)) {
						writeJson(res, 400, { error: "expected { root, entry }" });
						return;
					}
					if (!(await trashRootsOf(collectOpts(process.cwd()))).some((r) => r.root.toLowerCase() === body.root.toLowerCase())) {
						writeJson(res, 400, { error: "unknown trash root" });
						return;
					}
					const removed = await deleteTrashEntry(body.root, body.entry);
					writeJson(res, 200, {
						ok: true,
						entry: body.entry,
						path: removed
					});
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/trash/empty",
			handler: async (req, res) => {
				if (!guard(req, res, "POST")) return;
				try {
					writeJson(res, 200, {
						ok: true,
						count: await emptyTrash(collectOpts(process.cwd()))
					});
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/market/sources",
			handler: async (req, res) => {
				if (!isLoopbackRequest(req)) {
					writeJson(res, 403, { error: "forbidden: loopback-only" });
					return;
				}
				if (req.method === "GET") {
					try {
						writeJson(res, 200, { sources: await loadMarketSources(config, dshHome) });
					} catch (error) {
						ctx.logger.warn(error);
						writeJson(res, 500, { error: String(error) });
					}
					return;
				}
				if (req.method === "POST") {
					try {
						const body = await readJsonBody(req);
						if (!body || !Array.isArray(body.sources)) {
							writeJson(res, 400, { error: "expected { sources: [...] }" });
							return;
						}
						writeJson(res, 200, {
							ok: true,
							sources: await saveMarketSources(dshHome, body.sources)
						});
					} catch (error) {
						ctx.logger.warn(error);
						writeJson(res, 500, { error: String(error) });
					}
					return;
				}
				writeJson(res, 405, { error: `method not allowed: ${req.method}` });
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/market/list",
			handler: async (req, res) => {
				if (!guard(req, res, "GET")) return;
				try {
					const src = new URL(req.url ?? "/", "http://x").searchParams.get("source");
					const sources = await loadMarketSources(config, dshHome);
					const selected = src ? sources.find((s) => s.name === src) : sources[0];
					if (!selected) {
						writeJson(res, 200, {
							sources,
							items: []
						});
						return;
					}
					const listing = await marketList(selected);
					writeJson(res, 200, {
						sources,
						selected: selected.name,
						items: listing.skills,
						listingFailed: listing.listingFailed === true
					});
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/market/install",
			handler: async (req, res) => {
				if (!guard(req, res, "POST")) return;
				try {
					const body = await readJsonBody(req);
					if (!body || typeof body.name !== "string" || !NAME_PATTERN.test(body.name) || typeof body.url !== "string") {
						writeJson(res, 400, { error: "expected { name, url }" });
						return;
					}
					const installed = await marketInstall({
						name: body.name,
						url: body.url
					}, libraryDir);
					writeJson(res, 200, {
						ok: true,
						name: body.name,
						path: installed
					});
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, {
						error: String(error),
						ok: false
					});
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/summary/refresh",
			handler: async (req, res) => {
				if (!guard(req, res, "POST")) return;
				try {
					const body = await readJsonBody(req);
					const scope = body?.scope === "market" ? "market" : "skills";
					let items = [];
					if (scope === "market") {
						if (!body || !Array.isArray(body.items)) {
							writeJson(res, 400, { error: "market scope requires { items: [...] }" });
							return;
						}
						items = body.items.map((it) => ({
							name: String(it?.name ?? ""),
							description: String(it?.description ?? ""),
							whenToUse: String(it?.whenToUse ?? "")
						})).filter((it) => it.name !== "" && needsSummary(it));
					} else {
						const { skills } = await collectSkills(collectOpts(process.cwd()));
						items = skills.filter((s) => needsSummary(s)).map((s) => ({
							name: s.name,
							description: s.description,
							whenToUse: s.whenToUse
						}));
					}
					const summaries = await generateSummaries(ctx, config, dshHome, items, scope);
					writeJson(res, 200, {
						ok: true,
						generated: Object.keys(summaries).length,
						summaries
					});
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		},
		{
			kind: "exact",
			path: "/api/dsh-skills-manager/health",
			handler: async (req, res) => {
				if (!guard(req, res, "GET")) return;
				try {
					const { skills } = await collectSkills(collectOpts(process.cwd()));
					writeJson(res, 200, {
						ok: true,
						plugin: "skills-manager",
						skills: skills.length
					});
				} catch (error) {
					ctx.logger.warn(error);
					writeJson(res, 500, { error: String(error) });
				}
			}
		}
	];
	ctx.effect(() => {
		const disposers = routes.map((r) => ctx.webServer.register(r));
		return () => {
			for (const d of disposers) d();
		};
	}, "skills-manager: routes");
	async function findByName(name, opts) {
		const { skills } = await collectSkills(opts);
		return skills.find((s) => s.name === name);
	}
}
const MARKET_SOURCES_FILE = ".dsh-skills-manager-market.json";
function defaultMarketSources() {
	return [{
		name: "Anthropic skills",
		description: "Anthropic official agent skills",
		url: "https://github.com/anthropics/skills",
		listPath: "skills",
		listName: "anthropic"
	}, {
		name: "Community skills (skills.sh)",
		description: "Community agent skills indexed by Vercel",
		url: "https://github.com/vercel-labs/agent-skills",
		listPath: "skills",
		listName: "community"
	}];
}
function validateMarketSource(s) {
	if (typeof s !== "object" || s === null || Array.isArray(s)) return void 0;
	const name = typeof s.name === "string" ? s.name.trim() : "";
	const url = typeof s.url === "string" ? s.url.trim() : "";
	if (name === "" || name.length > 80 || url === "") return void 0;
	return {
		name,
		description: typeof s.description === "string" ? s.description : "",
		url,
		...typeof s.listPath === "string" ? { listPath: s.listPath } : {},
		...typeof s.listName === "string" ? { listName: s.listName } : {}
	};
}
function normaliseMarketList(list) {
	const seen = /* @__PURE__ */ new Set();
	const out = [];
	for (const s of list) {
		const clean = validateMarketSource(s);
		if (clean === void 0 || seen.has(clean.name)) continue;
		seen.add(clean.name);
		out.push(clean);
	}
	return out;
}
async function loadMarketSources(config, dshHome) {
	const file = join(dshHome, MARKET_SOURCES_FILE);
	try {
		const raw = JSON.parse(await readFile(file, "utf8"));
		if (Array.isArray(raw)) return normaliseMarketList(raw);
	} catch {}
	if (Array.isArray(config?.marketSources) && config.marketSources.length > 0) return normaliseMarketList(config.marketSources);
	return defaultMarketSources();
}
async function saveMarketSources(dshHome, sources) {
	const out = normaliseMarketList(sources);
	const file = join(dshHome, MARKET_SOURCES_FILE);
	await mkdir(dshHome, { recursive: true });
	const tmp = `${file}.tmp-${randomBytes(4).toString("hex")}`;
	await writeFile(tmp, JSON.stringify(out, null, 2), "utf8");
	await rename(tmp, file);
	return out;
}
const ROUTES = [
	"/api/dsh-skills-manager/list",
	"/api/dsh-skills-manager/toggle",
	"/api/dsh-skills-manager/uninstall",
	"/api/dsh-skills-manager/trash/list",
	"/api/dsh-skills-manager/trash/restore",
	"/api/dsh-skills-manager/trash/delete",
	"/api/dsh-skills-manager/trash/empty",
	"/api/dsh-skills-manager/market/sources",
	"/api/dsh-skills-manager/market/list",
	"/api/dsh-skills-manager/market/install",
	"/api/dsh-skills-manager/summary/refresh",
	"/api/dsh-skills-manager/health"
];
const __test = {
	SKILL_NAME: NAME_PATTERN,
	yamlBoolean,
	parseSkillFrontmatter,
	toggleFrontmatter,
	normaliseUrl,
	githubRepoFromUrl,
	deployEnable,
	deployDisable,
	trashRootsOf,
	listTrash,
	restoreTrashEntry,
	deleteTrashEntry,
	emptyTrash,
	toggleModelInvocable,
	validateMarketSource,
	normaliseMarketList,
	loadMarketSources,
	saveMarketSources,
	defaultMarketSources,
	needsSummary,
	hashText,
	charCount,
	cutToChars,
	SUMMARY_MAX_CHARS,
	SUMMARY_CACHE_FMT,
	summarizePrompt,
	parseSummaryBatch,
	pickLlmRoute,
	loadSummaryCache,
	saveSummaryCache
};
//#endregion
export { ROUTES, __test, apply, inject, name };

//# sourceMappingURL=index.mjs.map