// Web edition audit orchestration (edge runtime).
// Reuses audit-core's pure check builders. Differences vs the extension:
//   - JSON-LD blocks are extracted from server HTML via regex (no DOMParser),
//     matching the extension's <script type="application/ld+json"> selector.
//   - The UA probe sets the User-Agent header directly: unlike browsers, the
//     Workers/Node fetch runtimes allow it. Bots run in parallel (server-side
//     tool, the extension's serial+jitter anti-rate-limit pacing is not needed).
//   - CSR content-loss uses a no-renderer estimate: the visible text volume of
//     the server HTML (what non-JS AI crawlers see), reusing the page fetch.

import {
  AI_BOTS,
  aggregateProbeStatus,
  buildCsrEstimate,
  buildLlmsTxtCheck,
  buildRobotsCheck,
  buildSiteAuditSummary,
  buildSitePageSample,
  classifyProbe,
  describeDiff,
  extractInternalLinks,
  extractJsonLdBlocksFromHtml,
  normalizeSampleUrl,
  parseJsonLdBlocks,
  parseRobotsSitemaps,
  parseSitemapLocs,
  pickSamplePages,
  type AuditReport,
  type CsrCheck,
  type JsonLdCheck,
  type LlmsFetchOutcome,
  type ProbeBaseline,
  type ProbeCheck,
  type ProbeResult,
  type RobotsFetchOutcome,
  type SiteAuditResult,
  type SitePageSample,
} from "@geo-auditor/audit-core";

export const FETCH_TIMEOUT_MS = 10_000;

// Server fetches have no browser UA; a Chrome UA is the fair baseline the bot
// probes are compared against.
const BASELINE_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

interface FetchResult {
  httpStatus: number;
  contentType: string;
  finalUrl: string;
  redirected: boolean;
  body: string;
}

function errorText(err: unknown): string {
  if (err instanceof DOMException && err.name === "TimeoutError") {
    return "请求超时";
  }
  return err instanceof Error ? err.message : String(err);
}

async function fetchWithTimeout(url: string, ua: string): Promise<FetchResult> {
  const res = await fetch(url, {
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { "user-agent": ua },
  });
  const finalUrl = res.url || url;
  const redirected = finalUrl.replace(/\/$/, "") !== url.replace(/\/$/, "");
  return {
    httpStatus: res.status,
    contentType: res.headers.get("content-type") ?? "",
    finalUrl,
    redirected,
    body: await res.text(),
  };
}

async function fetchRobotsCheck(url: URL) {
  let outcome: RobotsFetchOutcome;
  try {
    const { httpStatus, contentType, body } = await fetchWithTimeout(
      `${url.origin}/robots.txt`,
      BASELINE_UA,
    );
    outcome = { httpStatus, contentType, body };
  } catch (err) {
    outcome = { fetchError: errorText(err) };
  }
  return buildRobotsCheck(outcome, url.pathname || "/");
}

async function fetchLlmsTxtCheck(url: URL) {
  let outcome: LlmsFetchOutcome;
  try {
    const { httpStatus, contentType, body } = await fetchWithTimeout(
      `${url.origin}/llms.txt`,
      BASELINE_UA,
    );
    outcome = { httpStatus, contentType, body };
  } catch (err) {
    outcome = { fetchError: errorText(err) };
  }
  return buildLlmsTxtCheck(outcome);
}

async function probeCheck(
  target: string,
  page: { httpStatus: number; finalUrl: string; redirected: boolean; body: string } | { fetchError: string },
): Promise<ProbeCheck> {
  let baseline: ProbeBaseline;
  if ("fetchError" in page) {
    baseline = {
      httpStatus: 0,
      finalUrl: target,
      redirected: false,
      bodySnippet: "",
      verdict: "error",
      fetchError: page.fetchError,
    };
  } else {
    const { verdict } = classifyProbe(page.httpStatus, page.body);
    baseline = {
      httpStatus: page.httpStatus,
      finalUrl: page.finalUrl,
      redirected: page.redirected,
      bodySnippet: page.body.slice(0, 200),
      verdict,
    };
  }

  const bots = AI_BOTS.filter((b) => b.ua);
  const results: ProbeResult[] = await Promise.all(
    bots.map(async (bot): Promise<ProbeResult> => {
      try {
        const attempt = await fetchWithTimeout(target, bot.ua as string);
        const { verdict, note } = classifyProbe(attempt.httpStatus, attempt.body);
        return {
          token: bot.token,
          vendor: bot.vendor,
          category: bot.category,
          httpStatus: attempt.httpStatus,
          finalUrl: attempt.finalUrl,
          redirected: attempt.redirected,
          bodySnippet: attempt.body.slice(0, 200),
          verdict,
          note,
          diff: describeDiff(baseline, { verdict, httpStatus: attempt.httpStatus }),
        };
      } catch (err) {
        return {
          token: bot.token,
          vendor: bot.vendor,
          category: bot.category,
          httpStatus: 0,
          finalUrl: target,
          redirected: false,
          bodySnippet: "",
          verdict: "error",
          fetchError: errorText(err),
          diff: "请求失败",
        };
      }
    }),
  );

  return { status: aggregateProbeStatus(results), targetUrl: target, baseline, results };
}

export async function runWebAudit(url: URL): Promise<AuditReport> {
  // One page fetch serves both the JSON-LD extraction and the probe baseline.
  const pagePromise = fetchWithTimeout(url.href, BASELINE_UA).catch(
    (err): { fetchError: string } => ({ fetchError: errorText(err) }),
  );

  const [robots, llmsTxt] = await Promise.all([
    fetchRobotsCheck(url),
    fetchLlmsTxtCheck(url),
  ]);

  const page = await pagePromise;
  let jsonLd: JsonLdCheck;
  if ("fetchError" in page) {
    jsonLd = {
      status: "fail",
      blockCount: 0,
      invalidCount: 0,
      typeCounts: [],
      error: `页面读取失败（${page.fetchError}）`,
    };
  } else {
    jsonLd = parseJsonLdBlocks(extractJsonLdBlocksFromHtml(page.body));
  }

  const probe = await probeCheck(url.href, page);

  // Page fetch failed → nothing to estimate from; otherwise estimate from the
  // server HTML already fetched for JSON-LD/baseline.
  const csr: CsrCheck =
    "fetchError" in page
      ? {
          status: "warn",
          serverChars: 0,
          renderedChars: 0,
          serverLines: 0,
          renderedLines: 0,
          overlapLines: 0,
          overlapRate: 0,
          heavyCsr: false,
          injectedSamples: [],
          skipped: true,
          error: "页面读取失败，内容流失无法估算：建议使用浏览器扩展检测",
        }
      : buildCsrEstimate(page.body);

  return { url: url.href, origin: url.origin, auditedAt: Date.now(), robots, llmsTxt, jsonLd, probe, csr };
}

// ---------- Site-wide sampled audit ----------
//
// Secondary, user-triggered action (POST /api/audit-site): discover candidate
// URLs from robots.txt sitemaps + homepage internal links, sample at most 8
// same-host pages, fetch with bounded concurrency (<=2) to stay polite to WAFs
// (the rolled-back 2026-10-30 inline sampling tripped rate limits at ~14
// parallel requests), and summarize what non-JS AI crawlers would see.

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

const SITE_SAMPLE_LIMIT = 8;
const SITE_FETCH_CONCURRENCY = 2;

export async function runSiteAudit(url: URL): Promise<SiteAuditResult> {
  const homepageUrl = `${url.origin}${url.pathname === "/" ? "/" : url.pathname}`;

  // robots.txt (sitemap discovery) + homepage (internal-link discovery) in
  // parallel; both feed the same candidate pool.
  const [robotsRes, homeRes] = await Promise.all([
    fetchWithTimeout(`${url.origin}/robots.txt`, BASELINE_UA).catch(
      (err): { fetchError: string } => ({ fetchError: errorText(err) }),
    ),
    fetchWithTimeout(homepageUrl, BASELINE_UA).catch(
      (err): { fetchError: string } => ({ fetchError: errorText(err) }),
    ),
  ]);

  const sitemapUrls = "body" in robotsRes ? parseRobotsSitemaps(robotsRes.body) : [];
  let sitemapLocs: string[] = [];
  if (sitemapUrls.length > 0) {
    try {
      const sm = await fetchWithTimeout(sitemapUrls[0], BASELINE_UA);
      if (sm.httpStatus >= 200 && sm.httpStatus < 300) {
        sitemapLocs = parseSitemapLocs(sm.body);
      }
    } catch {
      // Sitemap discovery is best-effort; homepage links remain as fallback.
    }
  }

  const homepageHtml =
    "body" in homeRes && homeRes.httpStatus >= 200 && homeRes.httpStatus < 300 ? homeRes.body : "";
  const internalLinks = homepageHtml !== "" ? extractInternalLinks(homepageHtml, homepageUrl) : [];

  const { urls, source } = pickSamplePages(homepageUrl, sitemapLocs, internalLinks, SITE_SAMPLE_LIMIT);
  const homeKey = normalizeSampleUrl(homepageUrl);

  const pages: SitePageSample[] = await mapLimit(urls, SITE_FETCH_CONCURRENCY, async (candidate) => {
    // Reuse the already-fetched homepage HTML instead of hitting the site again.
    if (candidate === homeKey && homepageHtml !== "" && "body" in homeRes) {
      return buildSitePageSample(candidate, homeRes.httpStatus, homepageHtml);
    }
    try {
      const res = await fetchWithTimeout(candidate, BASELINE_UA);
      return buildSitePageSample(candidate, res.httpStatus, res.body);
    } catch (err) {
      return {
        url: candidate,
        httpStatus: 0,
        visibleChars: 0,
        htmlChars: 0,
        csrLevel: "unknown" as const,
        jsonldTypes: [],
        error: errorText(err),
      };
    }
  });

  return buildSiteAuditSummary(pages, source, Date.now());
}
