/** Browser-half API client for the dsh-skills-manager host route family. */
export const API = {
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
  summaryRefresh: "/api/dsh-skills-manager/summary/refresh",
};

export class ApiError extends Error {}

async function request(path: string, options: { method?: string; body?: unknown } = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(path, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "content-type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") throw new ApiError(`request timeout (${timeoutMs}ms): ${path}`);
    throw new ApiError(String(err?.message ?? err));
  } finally {
    clearTimeout(timer);
  }
  let body;
  try { body = await res.json(); } catch { body = undefined; }
  if (!res.ok) throw new ApiError(typeof body === "object" && body !== null && typeof body.error === "string" ? body.error : `HTTP ${res.status}`);
  return body;
}

export const skillsApi = {
  list(cwd) {
    const url = typeof cwd === "string" && cwd.trim() !== "" ? `${API.list}?cwd=${encodeURIComponent(cwd)}` : API.list;
    return request(url);
  },
  toggleAgent(name) {
    return request(API.toggle, { method: "POST", body: { name, target: "agents" } });
  },
  toggleModel(name) {
    return request(API.toggle, { method: "POST", body: { name, target: "model" } });
  },
  uninstall(name) {
    return request(API.uninstall, { method: "POST", body: { name } });
  },
  trashList() {
    return request(API.trashList);
  },
  trashRestore(item) {
    return request(API.trashRestore, { method: "POST", body: { root: item.root, entry: item.entry } });
  },
  trashDelete(item) {
    return request(API.trashDelete, { method: "POST", body: { root: item.root, entry: item.entry } });
  },
  trashEmpty() {
    return request(API.trashEmpty, { method: "POST", body: {} });
  },
  marketSourcesList() {
    return request(API.marketSources);
  },
  marketSourcesSave(sources) {
    return request(API.marketSources, { method: "POST", body: { sources } });
  },
  marketList(source) {
    // first uncached market fetch pulls ~20 SKILL.md files from GitHub; allow 30s
    const url = source ? `${API.marketList}?source=${encodeURIComponent(source)}` : API.marketList;
    return request(url, {}, 30000);
  },
  marketInstall(item) {
    return request(API.marketInstall, { method: "POST", body: { name: item.name, url: item.url } });
  },
  summaryRefresh(payload) {
    return request(API.summaryRefresh, { method: "POST", body: payload ?? {} }, 60000);
  },
};
