//#region src/index.d.ts
declare function yamlBoolean(value: any): boolean | undefined;
declare function parseSkillFrontmatter(content: any): {
  name: any;
  description: any;
  whenToUse: any;
  modelInvocable: boolean;
  userInvocable: boolean;
} | undefined;
declare function toggleFrontmatter(content: any): string;
declare function toggleModelInvocable(file: any): Promise<void>;
declare function deployEnable(srcDir: any, agentsDir: any, name: any, mode: any): Promise<string>;
declare function deployDisable(agentsDir: any, name: any): Promise<string>;
declare function normaliseUrl(url: any): any;
declare function githubRepoFromUrl(url: any): {
  owner: string;
  repo: string;
} | null;
declare function trashRootsOf(opts: any): Promise<{
  root: string;
  source: string;
}[]>;
declare function listTrash(opts: any): Promise<any[]>;
declare function restoreTrashEntry(root: any, entry: any): Promise<string>;
declare function deleteTrashEntry(root: any, entry: any): Promise<string>;
declare function emptyTrash(opts: any): Promise<number>;
/** Every skill gets a concise zh summary (user preference: all skills, ≤40 chars). */
declare function needsSummary(skill: any): boolean;
declare function charCount(text: any): number;
declare function cutToChars(text: any, max: any): any;
declare function hashText(text: any): string;
declare function loadSummaryCache(dshHome: any): Promise<any>;
declare function saveSummaryCache(dshHome: any, cache: any): Promise<void>;
declare function summarizePrompt(items: any, mode?: string): string;
declare function parseSummaryBatch(text: any): Record<string, string> | null;
declare function pickLlmRoute(ctx: any, config: any, dshHome: any): Promise<{
  provider: any;
  model: any;
} | undefined>;
declare const name = "skills-manager";
declare const inject: string[];
declare function apply(ctx: any, config?: any): void;
declare function defaultMarketSources(): {
  name: string;
  description: string;
  url: string;
  listPath: string;
  listName: string;
}[];
declare function validateMarketSource(s: any): {
  listName?: any;
  listPath?: any;
  name: any;
  description: any;
  url: any;
} | undefined;
declare function normaliseMarketList(list: any): any[];
declare function loadMarketSources(config: any, dshHome: any): Promise<any[]>;
declare function saveMarketSources(dshHome: any, sources: any): Promise<any[]>;
declare const ROUTES: string[];
declare const __test: {
  SKILL_NAME: RegExp;
  yamlBoolean: typeof yamlBoolean;
  parseSkillFrontmatter: typeof parseSkillFrontmatter;
  toggleFrontmatter: typeof toggleFrontmatter;
  normaliseUrl: typeof normaliseUrl;
  githubRepoFromUrl: typeof githubRepoFromUrl;
  deployEnable: typeof deployEnable;
  deployDisable: typeof deployDisable;
  trashRootsOf: typeof trashRootsOf;
  listTrash: typeof listTrash;
  restoreTrashEntry: typeof restoreTrashEntry;
  deleteTrashEntry: typeof deleteTrashEntry;
  emptyTrash: typeof emptyTrash;
  toggleModelInvocable: typeof toggleModelInvocable;
  validateMarketSource: typeof validateMarketSource;
  normaliseMarketList: typeof normaliseMarketList;
  loadMarketSources: typeof loadMarketSources;
  saveMarketSources: typeof saveMarketSources;
  defaultMarketSources: typeof defaultMarketSources;
  needsSummary: typeof needsSummary;
  hashText: typeof hashText;
  charCount: typeof charCount;
  cutToChars: typeof cutToChars;
  SUMMARY_MAX_CHARS: number;
  SUMMARY_CACHE_FMT: number;
  summarizePrompt: typeof summarizePrompt;
  parseSummaryBatch: typeof parseSummaryBatch;
  pickLlmRoute: typeof pickLlmRoute;
  loadSummaryCache: typeof loadSummaryCache;
  saveSummaryCache: typeof saveSummaryCache;
};
//#endregion
export { ROUTES, __test, apply, inject, name };
//# sourceMappingURL=index.d.mts.map