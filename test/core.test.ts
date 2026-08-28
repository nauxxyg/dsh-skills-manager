/**
 * Unit tests for the host core logic of dsh-skills-manager.
 *
 * These import the real implementation via `__test` (deliberate internals
 * export) and exercise parsing parity, deploy/undeploy, and the trash
 * lifecycle on temporary directories. No network, no DSH runtime.
 */
import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { __test, ROUTES } from "../src/index";

const {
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
  saveSummaryCache,
} = __test;

const dirs: string[] = [];
async function tmp() {
  const d = await mkdtemp(join(tmpdir(), "skills-mgr-test-"));
  dirs.push(d);
  return d;
}
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

const SKILL = (extra = "") => `---
name: demo-skill
description: A demo skill for tests.
${extra}---
# Body

Some content.
`;

describe("parseSkillFrontmatter (DSH parity)", () => {
  it("parses plain booleans", () => {
    expect(parseSkillFrontmatter(SKILL())?.modelInvocable).toBe(true);
    expect(parseSkillFrontmatter(SKILL("disable-model-invocation: true\n"))?.modelInvocable).toBe(false);
    expect(parseSkillFrontmatter(SKILL("user-invocable: false\n"))?.userInvocable).toBe(false);
  });

  it("parses quoted booleans like the yaml-based DSH parser", () => {
    const fm = parseSkillFrontmatter(SKILL('disable-model-invocation: "true"\n'));
    expect(fm?.modelInvocable).toBe(false);
  });

  it("parses block-scalar and inline-comment values", () => {
    const fm = parseSkillFrontmatter(`---
name: demo-skill
description: |
  First line
  Second line.
whenToUse: when needed # keep comment
---
`);
    expect(fm?.description).toContain("First line");
    expect(fm?.whenToUse).toBe("when needed");
  });

  it("rejects files DSH rejects: missing description, invalid name, broken yaml", () => {
    expect(parseSkillFrontmatter("---\nname: demo-skill\n---\n")).toBeUndefined();
    expect(parseSkillFrontmatter("---\nname: Bad-Name\ndescription: x\n---\n")).toBeUndefined();
    expect(parseSkillFrontmatter("---\nname: demo-skill\ndescription: x\n disable-model-invocation: maybe\n---\n")).toBeUndefined();
    expect(parseSkillFrontmatter("no frontmatter at all")).toBeUndefined();
  });

  it("keeps the skill-name grammar identical to isSkillName", () => {
    expect(yamlBoolean(true)).toBe(true);
    expect(yamlBoolean("off")).toBe(false);
    expect(yamlBoolean("maybe")).toBeUndefined();
    expect(parseSkillFrontmatter(SKILL())?.name).toBe("demo-skill");
  });
});

describe("toggleFrontmatter", () => {
  it("adds, flips, and removes the field while preserving every other line", () => {
    const original = `---
name: demo-skill
description: A demo skill for tests.
# a comment that must survive
disable-model-invocation: true
whenToUse: x
---
Body text
`;
    const enabled = toggleFrontmatter(original);
    expect(enabled).not.toContain("disable-model-invocation");
    expect(enabled).toContain("# a comment that must survive");
    expect(enabled).toContain("whenToUse: x");
    expect(enabled).toContain("Body text");

    const disabled = toggleFrontmatter(enabled);
    expect(disabled).toContain("disable-model-invocation: true");
    expect(disabled).toContain("# a comment that must survive");

    const again = toggleFrontmatter(disabled);
    expect(again).not.toContain("disable-model-invocation");
  });

  it("treats a quoted true as currently-disabled and removes it", () => {
    const out = toggleFrontmatter('---\nname: demo-skill\ndescription: x\ndisable-model-invocation: "true"\n---\n');
    expect(out).not.toContain("disable-model-invocation");
  });

  it("preserves CRLF line endings", () => {
    const out = toggleFrontmatter("---\r\nname: demo-skill\r\ndescription: x\r\n---\r\n");
    expect(out).toContain("---\r\n");
    expect(out).toContain("disable-model-invocation: true");
  });

  it("throws on missing frontmatter", () => {
    expect(() => toggleFrontmatter("plain text")).toThrow();
  });
});

describe("market url helpers", () => {
  it("normalises github shorthand and parses owner/repo", () => {
    expect(normaliseUrl("anthropics/skills")).toBe("https://github.com/anthropics/skills");
    expect(githubRepoFromUrl("https://github.com/anthropics/skills")).toEqual({ owner: "anthropics", repo: "skills" });
    expect(githubRepoFromUrl("https://github.com/anthropics/skills#skills/pdf")).toEqual({ owner: "anthropics", repo: "skills" });
    expect(githubRepoFromUrl("https://example.com/x/y")).toBeNull();
  });
});

describe("market sources persistence", () => {
  it("falls back to defaults, honours config, validates and round-trips the json file", async () => {
    const base = await tmp();
    const defaults = await loadMarketSources({}, base);
    expect(defaults.length).toBe(2);
    expect(defaultMarketSources().map((s) => s.name)).toContain("Anthropic skills");

    // config override wins over defaults
    const custom = await loadMarketSources(
      { marketSources: [{ name: "X", url: "https://example.com/x", listPath: "skills" }] },
      base,
    );
    expect(custom.map((s) => s.name)).toEqual(["X"]);

    // save validates (drops invalid + duplicates), persists, then file wins on reload
    const saved = await saveMarketSources(base, [
      { name: "A", url: "https://github.com/o/r", listPath: "skills" },
      { name: "Bad", url: "" },
      { name: "A", url: "https://x.y/z" },
    ]);
    expect(saved.map((s) => s.name)).toEqual(["A"]);
    const reloaded = await loadMarketSources({}, base);
    expect(reloaded.map((s) => s.name)).toEqual(["A"]);

    // config is ignored once the persisted file exists
    const afterConfig = await loadMarketSources({ marketSources: [{ name: "X", url: "https://e.com" }] }, base);
    expect(afterConfig.map((s) => s.name)).toEqual(["A"]);
  });
});

describe("deploy (enable/disable)", () => {
  it("copies library -> agents and removes the deployed copy on disable", async () => {
    const base = await tmp();
    const lib = join(base, "lib");
    const agents = join(base, "agents");
    await mkdir(join(lib, "demo-skill"), { recursive: true });
    await writeFile(join(lib, "demo-skill", "SKILL.md"), SKILL());

    await deployEnable(join(lib, "demo-skill"), join(agents, "skills"), "demo-skill", "copy");
    const deployed = join(agents, "skills", "demo-skill", "SKILL.md");
    const content = await readFile(deployed, "utf8");
    expect(content).toContain("demo-skill");

    await deployDisable(join(agents, "skills"), "demo-skill");
    await expect(readFile(deployed, "utf8")).rejects.toThrow();
    // source untouched
    expect((await readFile(join(lib, "demo-skill", "SKILL.md"), "utf8"))).toContain("demo-skill");
  });

  it("rejects a deploy when the source has no SKILL.md", async () => {
    const base = await tmp();
    const empty = join(base, "empty");
    await mkdir(empty, { recursive: true });
    await expect(deployEnable(empty, join(base, "agents", "skills"), "demo-skill", "copy")).rejects.toThrow(/SKILL\.md/);
  });
});

describe("trash lifecycle", () => {
  const opts = (base: string) => ({
    cwd: base,
    projectRoots: [],
    customSkillDirs: [],
    dshHome: join(base, "dsh"),
    agentsHome: join(base, "agents"),
  });

  it("lists, restores, deletes and empties trash entries", async () => {
    const base = await tmp();
    const skillsRoot = join(opts(base).dshHome, "skills");
    const trash = join(skillsRoot, ".trash");
    await mkdir(skillsRoot, { recursive: true });
    await mkdir(join(trash, "1111-demo-skill"), { recursive: true });
    await writeFile(join(trash, "1111-demo-skill", "SKILL.md"), SKILL());
    await mkdir(join(trash, "2222-other-skill"), { recursive: true });
    await writeFile(join(trash, "2222-other-skill", "SKILL.md"), SKILL("name: other-skill\n").replace("name: demo-skill", "name: other-skill"));

    const roots = await trashRootsOf(opts(base));
    expect(roots.map((r) => r.root.toLowerCase())).toContain(trash.toLowerCase());

    const items = await listTrash(opts(base));
    expect(items.length).toBe(2);
    // newest first (2222 > 1111), frontmatter name preferred for display
    expect(items[0].name).toBe("other-skill");
    expect(items[0].originalName).toBe("other-skill");
    expect(items[1].name).toBe("demo-skill");

    const restored = await restoreTrashEntry(trash, "1111-demo-skill");
    expect(restored).toBe(join(skillsRoot, "demo-skill"));
    expect((await readFile(join(skillsRoot, "demo-skill", "SKILL.md"), "utf8"))).toContain("demo-skill");

    await deleteTrashEntry(trash, "2222-other-skill");
    expect((await listTrash(opts(base))).length).toBe(0);

    // empty is idempotent with nothing left
    expect(await emptyTrash(opts(base))).toBe(0);
  });

  it("restores a conflicted name as <name>-restored", async () => {
    const base = await tmp();
    const skillsRoot = join(opts(base).dshHome, "skills");
    const trash = join(skillsRoot, ".trash");
    await mkdir(skillsRoot, { recursive: true });
    await mkdir(join(trash, "1234-demo-skill"), { recursive: true });
    await writeFile(join(trash, "1234-demo-skill", "SKILL.md"), SKILL());
    await mkdir(join(skillsRoot, "demo-skill"), { recursive: true });

    const restored = await restoreTrashEntry(trash, "1234-demo-skill");
    expect(restored).toBe(join(skillsRoot, "demo-skill-restored"));
  });

  it("skips non-matching trash entries", async () => {
    const base = await tmp();
    const skillsRoot = join(opts(base).dshHome, "skills");
    const trash = join(skillsRoot, ".trash");
    await mkdir(trash, { recursive: true });
    await writeFile(join(trash, "note.txt"), "not a trash entry");
    expect((await listTrash(opts(base))).length).toBe(0);
  });
});

describe("toggleModelInvocable (file round-trip)", () => {
  it("flips the field on disk for real", async () => {
    const base = await tmp();
    const file = join(base, "SKILL.md");
    await writeFile(file, SKILL("disable-model-invocation: true\n"));

    await toggleModelInvocable(file);
    const after = await readFile(file, "utf8");
    expect(after).not.toContain("disable-model-invocation");
    expect(parseSkillFrontmatter(after)?.modelInvocable).toBe(true);

    await toggleModelInvocable(file);
    const back = await readFile(file, "utf8");
    expect(parseSkillFrontmatter(back)?.modelInvocable).toBe(false);
  });
});

describe("chinese summaries (every skill → ≤40-char zh summary → cache)", () => {
  it("every skill with a name needs a summary (english, chinese, short — all)", () => {
    expect(needsSummary({ name: "a", description: "This is a very long English description for a skill. ".repeat(6) })).toBe(true);
    expect(needsSummary({ name: "b", description: "这是一段很长的中文描述，同样需要总结。".repeat(6) })).toBe(true);
    expect(needsSummary({ name: "c", description: "short english" })).toBe(true);
    expect(needsSummary({ name: "", description: "x" })).toBe(false);
    expect(needsSummary({ description: "x" })).toBe(false);
  });

  it("counts and caps characters as the user asked (≤40, incl. punctuation)", () => {
    expect(charCount("中文")).toBe(2);
    expect(charCount("a🎉b")).toBe(3);
    expect(charCount("一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十")).toBe(40);
    expect(charCount("一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一")).toBe(41);
    expect(cutToChars("一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一", SUMMARY_MAX_CHARS).length).toBe(SUMMARY_MAX_CHARS);
    expect(cutToChars("短", SUMMARY_MAX_CHARS)).toBe("短");
    expect(SUMMARY_MAX_CHARS).toBe(40);
  });

  it("builds a JSON-requesting prompt that asks for ≤40-char summaries, not translation", () => {
    const p = summarizePrompt([
      { name: "alpha", description: "d1", whenToUse: "w1" },
      { name: "beta", description: "d2", whenToUse: "" },
    ]);
    expect(p).toContain("alpha");
    expect(p).toContain("beta");
    expect(p).toContain("JSON");
    expect(p).toContain("40 字");
    expect(p).toContain("不要逐句翻译");
  });

  it("parses a summary batch leniently", () => {
    expect(parseSummaryBatch('extra text [{"name":"alpha","summary":"用于A"}] tail')).toEqual({ alpha: "用于A" });
    expect(parseSummaryBatch("no json here")).toBeNull();
    expect(parseSummaryBatch('[{"name":"alpha","summary":""}]')).toBeNull();
    // truncated output: strict JSON fails, pair-scan salvage works
    expect(parseSummaryBatch('[{"name":"alpha","summary":"用于A"},{"name":"bet')).toEqual({ alpha: "用于A" });
    expect(parseSummaryBatch('no json here')).toBeNull();
  });

  it("hashes stably and caches round-trip", async () => {
    const base = await tmp();
    expect(hashText("same")).toBe(hashText("same"));
    expect(hashText("a")).not.toBe(hashText("b"));
    const cache = await loadSummaryCache(base);
    expect(Object.keys(cache)).toHaveLength(0);
    cache["skills:x"] = { fmt: SUMMARY_CACHE_FMT, hash: hashText("d"), summary: "概括", at: 1 };
    await saveSummaryCache(base, cache);
    const reloaded = await loadSummaryCache(base);
    expect(reloaded["skills:x"].summary).toBe("概括");
    // pre-fmt entries (v0.2.0/0.2.1) must not be reused
    cache["skills:old"] = { hash: hashText("e"), summary: "旧的翻译式摘要", at: 1 };
    await saveSummaryCache(base, cache);
    const reloaded2 = await loadSummaryCache(base);
    expect(reloaded2["skills:old"].fmt === SUMMARY_CACHE_FMT).toBe(false);
  });

  it("picks a route: config wins, then session header, then settings default, then first provider", async () => {
    const config = { summaryProvider: "p-cfg", summaryModel: "m-cfg" };
    expect(await pickLlmRoute({}, config, (await tmp()))).toEqual({ provider: "p-cfg", model: "m-cfg" });

    const fakeLlm = {
      listProviders: () => [{ id: "deepseek-ai" }],
      listModels: () => [{ id: "deepseek-chat" }],
    };
    // no settings file -> provider fallback
    expect((await pickLlmRoute({ llm: fakeLlm, sessions: undefined }, {}, await tmp()))).toEqual({ provider: "deepseek-ai", model: "deepseek-chat" });

    // settings default wins over provider fallback
    const base = await tmp();
    await writeFile(join(base, "settings.yaml"), "agent-default-model:\n  provider: a\n  model: deepseek-v4-pro-0813\n", "utf8");
    expect((await pickLlmRoute({ llm: fakeLlm, sessions: undefined }, {}, base))).toEqual({ provider: "a", model: "deepseek-v4-pro-0813" });

    // session route still wins over settings
    const ctx = {
      llm: fakeLlm,
      sessions: {
        list: () => [{ requestHeader: () => ({ config: { provider: "sp", model: "sm" } }) }],
      },
    };
    expect((await pickLlmRoute(ctx, {}, base))).toEqual({ provider: "sp", model: "sm" });
  });
});

describe("route surface", () => {
  it("exports every documented route", () => {
    expect(ROUTES).toContain("/api/dsh-skills-manager/list");
    expect(ROUTES).toContain("/api/dsh-skills-manager/trash/restore");
    expect(ROUTES).toContain("/api/dsh-skills-manager/market/list");
    expect(ROUTES).toContain("/api/dsh-skills-manager/health");
  });
});
