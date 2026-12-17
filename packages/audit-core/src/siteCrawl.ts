// Pure site-crawl helpers for the web edition's site-wide sampled audit.
// No IO here — the edge layer (apps/web/lib/auditServer.ts) does the fetching
// with bounded concurrency (<=2); these functions only parse, choose URLs and
// summarize. Design lessons from the rolled-back inline sampling attempt
// (2026-10-30) are baked in: same-host only, small sample (<=8 pages),
// anchor-only hrefs preserved, non-HTML URLs filtered out.

import { buildCsrEstimate } from "./csr";
import { extractJsonLdBlocksFromHtml, parseJsonLdBlocks } from "./jsonld";
import type {
  CsrEstimate,
  SiteAuditResult,
  SiteAuditSource,
  SitePageSample,
} from "./types";

// ---------- robots.txt Sitemap: lines ----------

export function parseRobotsSitemaps(robotsTxt: string): string[] {
  const out: string[] = [];
  for (const m of robotsTxt.matchAll(/^sitemap:\s*(\S+)\s*$/gim)) {
    if (/^https?:\/\//i.test(m[1])) out.push(m[1]);
  }
  return [...new Set(out)];
}

// ---------- sitemap.xml <loc> entries ----------
// Plain urlsets (and sitemap-index child entries, which are filtered as
// non-page paths downstream).

const SITEMAP_LOC_RE = /<loc>\s*([^<]+?)\s*<\/loc>/gi;

export function parseSitemapLocs(xml: string): string[] {
  const out: string[] = [];
  for (const m of xml.matchAll(SITEMAP_LOC_RE)) {
    const loc = m[1].trim();
    if (/^https?:\/\//i.test(loc)) out.push(loc);
  }
  return out;
}

// ---------- internal <a href> links ----------

// NOTE: the value pattern is [^"']+ — NOT [^"'#]+, which would drop the whole
// href of URLs containing a fragment (e.g. /one#top). The fragment is
// stripped after URL resolution instead.
const HREF_RE = /<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi;

// Asset/query endpoints that are not real content pages.
const NON_PAGE_EXT_RE =
  /\.(png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|json|xml|txt|pdf|zip|gz|mp4|webm|mp3|woff2?|ttf|eot)$/i;
const NON_PAGE_PATH_RE =
  /^\/(wp-admin|wp-json|wp-login\.php|xmlrpc\.php|feed|cart|checkout|my-account|login|signin|register)\b/i;

export function extractInternalLinks(html: string, baseUrl: string): string[] {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    return [];
  }
  const out = new Set<string>();
  for (const m of html.matchAll(HREF_RE)) {
    const raw = m[1].trim();
    if (raw === "" || raw.startsWith("#")) continue;
    if (/^(mailto:|tel:|javascript:|data:)/i.test(raw)) continue;
    let resolved: URL;
    try {
      resolved = new URL(raw, base);
    } catch {
      continue;
    }
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") continue;
    if (resolved.hostname !== base.hostname) continue; // same-host only
    if (NON_PAGE_EXT_RE.test(resolved.pathname) || NON_PAGE_PATH_RE.test(resolved.pathname)) continue;
    resolved.hash = "";
    out.add(resolved.href);
  }
  return [...out];
}

// ---------- sample selection ----------

// Canonical form for sampling: strip fragment + query (query variants are
// the same page for sampling purposes) and trailing slash (except root).
export function normalizeSampleUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    url.search = "";
    let href = url.href;
    if (url.pathname !== "/") href = href.replace(/\/+$/, "");
    return href;
  } catch {
    return null;
  }
}

// Homepage first, then candidates spread evenly across the pool so the
// sample covers different site sections instead of clustering at the top.
export function pickSamplePages(
  homepage: string,
  sitemapLocs: string[],
  internalLinks: string[],
  limit = 8,
): { urls: string[]; source: SiteAuditSource } {
  const home = normalizeSampleUrl(homepage);
  if (!home) return { urls: [], source: "homepage-only" };

  const seen = new Set([home]);
  const rest: string[] = [];
  const push = (raw: string) => {
    const normalized = normalizeSampleUrl(raw);
    if (!normalized || seen.has(normalized)) return;
    let path: string;
    try {
      path = new URL(normalized).pathname;
    } catch {
      return;
    }
    if (NON_PAGE_EXT_RE.test(path) || NON_PAGE_PATH_RE.test(path)) return;
    seen.add(normalized);
    rest.push(normalized);
  };
  for (const loc of sitemapLocs) push(loc);
  for (const link of internalLinks) push(link);

  const picked = [home];
  const need = Math.max(0, limit - 1);
  if (rest.length > need) {
    const step = rest.length / need;
    for (let i = 0; i < need; i++) picked.push(rest[Math.floor(i * step)]);
  } else {
    picked.push(...rest.slice(0, need));
  }

  const source: SiteAuditSource =
    sitemapLocs.length > 0 && internalLinks.length > 0
      ? "mixed"
      : sitemapLocs.length > 0
        ? "sitemap"
        : "links";
  return { urls: picked, source: picked.length === 1 ? "homepage-only" : source };
}

// ---------- per-page sample ----------

const TITLE_RE = /<title[^>]*>([\s\S]*?)<\/title>/i;

export function extractPageTitle(html: string): string {
  const m = TITLE_RE.exec(html);
  return m ? m[1].replace(/\s+/g, " ").trim() : "";
}

const JSONLD_TYPE_LIMIT = 6;

// Build one sample from already-fetched HTML. Non-2xx / empty bodies become
// "unknown" samples with an error note (csr stats skip them later).
export function buildSitePageSample(url: string, httpStatus: number, html: string): SitePageSample {
  if (httpStatus < 200 || httpStatus >= 300 || html === "") {
    return {
      url,
      httpStatus,
      visibleChars: 0,
      htmlChars: html.length,
      csrLevel: "unknown",
      jsonldTypes: [],
      error: httpStatus === 0 ? "请求失败" : `HTTP ${httpStatus}`,
    };
  }
  const estimate: CsrEstimate = buildCsrEstimate(html).estimate!;
  const jsonldTypes = parseJsonLdBlocks(extractJsonLdBlocksFromHtml(html))
    .typeCounts.map((t) => t.type)
    .slice(0, JSONLD_TYPE_LIMIT);
  return {
    url,
    httpStatus,
    title: extractPageTitle(html) || undefined,
    visibleChars: estimate.visibleChars,
    htmlChars: estimate.htmlChars,
    csrLevel: estimate.level,
    jsonldTypes,
  };
}

// ---------- aggregation ----------

const WORST_URL_LIMIT = 3;

function isOk(p: SitePageSample): boolean {
  return p.error === undefined && p.httpStatus >= 200 && p.httpStatus < 300;
}

export function buildSiteAuditSummary(
  pages: SitePageSample[],
  source: SiteAuditSource,
  auditedAt: number,
): SiteAuditResult {
  const okPages = pages.filter(isOk);
  const failed = pages.length - okPages.length;

  const csr = { low: 0, medium: 0, high: 0 };
  for (const p of okPages) {
    if (p.csrLevel !== "unknown") csr[p.csrLevel] += 1;
  }

  const withJsonLd = okPages.filter((p) => p.jsonldTypes.length > 0).length;
  const coverage = okPages.length === 0 ? 0 : Math.round((withJsonLd / okPages.length) * 100);
  const avg =
    okPages.length === 0
      ? 0
      : Math.round(okPages.reduce((sum, p) => sum + p.visibleChars, 0) / okPages.length);

  const suggestions: string[] = [];
  if (okPages.length === 0) {
    suggestions.push("没有成功抓取的页面，结果不可用：站点可能整站反爬或全部超时");
  } else {
    if (failed > 0) {
      suggestions.push(`${failed}/${pages.length} 个抽检页面抓取失败（反爬或超时），统计仅基于成功页面`);
    }
    if (csr.high > 0) {
      const shellUrls = okPages
        .filter((p) => p.csrLevel === "high")
        .slice(0, WORST_URL_LIMIT)
        .map((p) => p.url);
      suggestions.push(
        `${csr.high} 个抽检页面疑似 CSR 空壳（AI 爬虫几乎读不到正文），优先改为服务端渲染：${shellUrls.join("、")}`,
      );
    }
    if (csr.medium > 0) {
      suggestions.push(
        `${csr.medium} 个抽检页面服务端正文偏少（200–1000 字符），建议将核心正文纳入服务端渲染`,
      );
    }
    if (coverage < 50) {
      suggestions.push(
        `仅 ${coverage}% 的抽检页面带 JSON-LD 结构化数据，建议为文章/产品/FAQ 页添加（Article/Product/FAQPage）`,
      );
    }
    if (csr.high === 0 && csr.medium === 0 && coverage >= 50) {
      suggestions.push("抽检页面服务端正文充足、结构化数据覆盖良好，整站对 AI 爬虫友好");
    }
  }

  return {
    auditedAt,
    source,
    pages,
    stats: {
      sampled: pages.length,
      ok: okPages.length,
      csr,
      jsonldCoverage: coverage,
      avgVisibleChars: avg,
    },
    suggestions,
  };
}
