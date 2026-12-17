import { describe, expect, it } from "vitest";
import {
  buildSiteAuditSummary,
  buildSitePageSample,
  extractInternalLinks,
  normalizeSampleUrl,
  parseRobotsSitemaps,
  parseSitemapLocs,
  pickSamplePages,
} from "@geo-auditor/audit-core";
import type { SitePageSample } from "@geo-auditor/audit-core";

describe("parseRobotsSitemaps", () => {
  it("extracts absolute sitemap lines (case-insensitive) and dedupes", () => {
    const txt = [
      "User-agent: *",
      "Disallow: /admin",
      "Sitemap: https://x.com/sitemap.xml",
      "# comment sitemap: not-a-line",
      "sitemap: https://x.com/sitemap.xml",
      "Sitemap: /relative.xml",
    ].join("\n");
    expect(parseRobotsSitemaps(txt)).toEqual(["https://x.com/sitemap.xml"]);
  });

  it("returns empty for robots without sitemaps", () => {
    expect(parseRobotsSitemaps("User-agent: *\nDisallow: /")).toEqual([]);
  });
});

describe("parseSitemapLocs", () => {
  it("extracts locs from a urlset with namespaces", () => {
    const xml = `<?xml version="1.0"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc> https://x.com/a </loc><lastmod>2026-01-01</lastmod></url>
  <url><loc>https://x.com/b</loc></url>
</urlset>`;
    expect(parseSitemapLocs(xml)).toEqual(["https://x.com/a", "https://x.com/b"]);
  });

  it("passes through sitemap-index child entries and drops relative locs", () => {
    const xml = `<sitemapindex><sitemap><loc>https://x.com/s1.xml</loc></sitemap><sitemap><loc>/s2.xml</loc></sitemap></sitemapindex>`;
    expect(parseSitemapLocs(xml)).toEqual(["https://x.com/s1.xml"]);
  });
});

describe("extractInternalLinks", () => {
  const base = "https://x.com/";

  it("resolves relative hrefs and keeps only same-host http(s) pages", () => {
    const html = `<a href="/a">a</a><a href="b">b</a><a href="https://other.com/c">c</a><a href="mailto:x@y.z">m</a><a href="javascript:void(0)">j</a>`;
    const links = extractInternalLinks(html, base);
    expect(links).toContain("https://x.com/a");
    expect(links).toContain("https://x.com/b");
    expect(links.every((l) => l.startsWith("https://x.com/"))).toBe(true);
  });

  it("strips fragments but keeps the URL (hrefs containing # must not be dropped)", () => {
    const links = extractInternalLinks(`<a href="/one#top">x</a><a href="#section-only">y</a>`, base);
    expect(links).toContain("https://x.com/one");
    expect(links).toHaveLength(1);
  });

  it("filters asset URLs and non-page paths", () => {
    const html = [
      '<a href="/logo.png">',
      '<a href="/style.css">',
      '<a href="/doc.pdf">',
      '<a href="/wp-json/wp/v2/posts">',
      '<a href="/wp-admin">',
      '<a href="/real-page">',
    ].join("");
    expect(extractInternalLinks(html, base)).toEqual(["https://x.com/real-page"]);
  });

  it("dedupes and returns empty for broken base", () => {
    expect(extractInternalLinks('<a href="/a"><a href="/a">', base)).toEqual([
      "https://x.com/a",
    ]);
    expect(extractInternalLinks("<a href='/a'>", "not a url")).toEqual([]);
  });
});

describe("normalizeSampleUrl", () => {
  it("strips fragment, query and trailing slash; keeps root slash", () => {
    expect(normalizeSampleUrl("https://x.com/a/?utm=1#top")).toBe("https://x.com/a");
    expect(normalizeSampleUrl("https://x.com")).toBe("https://x.com/");
    expect(normalizeSampleUrl("ftp://x.com/")).toBeNull();
  });
});

describe("pickSamplePages", () => {
  const home = "https://x.com/";
  const locs = Array.from({ length: 20 }, (_, i) => `https://x.com/p${i}`);
  const links = ["https://x.com/l0", "https://x.com/l1"];

  it("puts homepage first and spreads evenly across candidates", () => {
    const { urls } = pickSamplePages(home, locs, [], 8);
    expect(urls[0]).toBe(home);
    expect(urls).toHaveLength(8);
    // step = 19/7 ≈ 2.71 → indices 0,2,5,8,10,13,16 → never tail-clustered
    expect(urls[1]).toBe("https://x.com/p0");
    expect(urls).not.toContain("https://x.com/p19");
  });

  it("dedupes against homepage and normalizes query/hash variants", () => {
    const { urls } = pickSamplePages(
      home,
      ["https://x.com/?utm=1", "https://x.com/#top", "https://x.com/about/"],
      [],
      8,
    );
    expect(urls).toEqual([home, "https://x.com/about"]);
  });

  it("reports the source: mixed / sitemap / links / homepage-only", () => {
    expect(pickSamplePages(home, locs, links, 8).source).toBe("mixed");
    expect(pickSamplePages(home, locs, [], 8).source).toBe("sitemap");
    expect(pickSamplePages(home, [], links, 8).source).toBe("links");
    expect(pickSamplePages(home, [], [], 8)).toEqual({
      urls: [home],
      source: "homepage-only",
    });
  });
});

function page(overrides: Partial<SitePageSample>): SitePageSample {
  return {
    url: "https://x.com/a",
    httpStatus: 200,
    visibleChars: 3000,
    htmlChars: 30000,
    csrLevel: "low",
    jsonldTypes: ["Article"],
    ...overrides,
  };
}

describe("buildSitePageSample", () => {
  it("extracts title, visible chars and JSON-LD types from HTML", () => {
    const html = `<html><head><title>  Page A
  </title><script type="application/ld+json">{"@type":"Article"}</script></head>
  <body><main>${"正文 ".repeat(400)}</main></body></html>`;
    const sample = buildSitePageSample("https://x.com/a", 200, html);
    expect(sample.title).toBe("Page A");
    expect(sample.csrLevel).toBe("low");
    expect(sample.visibleChars).toBeGreaterThan(1000);
    expect(sample.jsonldTypes).toEqual(["Article"]);
  });

  it("marks non-2xx as unknown with an HTTP error note", () => {
    const sample = buildSitePageSample("https://x.com/a", 530, "<html></html>");
    expect(sample.csrLevel).toBe("unknown");
    expect(sample.error).toBe("HTTP 530");
    expect(sample.jsonldTypes).toEqual([]);
  });
});

describe("buildSiteAuditSummary", () => {
  it("computes counts, coverage, average and the all-good suggestion", () => {
    const pages = [
      page({ url: "https://x.com/a" }),
      page({ url: "https://x.com/b", jsonldTypes: [] }),
      page({ url: "https://x.com/c", visibleChars: 5000 }),
    ];
    const result = buildSiteAuditSummary(pages, "sitemap", 123);
    expect(result.stats).toEqual({
      sampled: 3,
      ok: 3,
      csr: { low: 3, medium: 0, high: 0 },
      jsonldCoverage: 67,
      avgVisibleChars: 3667,
    });
    expect(result.suggestions).toEqual([
      "抽检页面服务端正文充足、结构化数据覆盖良好，整站对 AI 爬虫友好",
    ]);
  });

  it("flags shell pages with up to 3 example URLs", () => {
    const pages = [
      page({ url: "https://x.com/s1", csrLevel: "high", visibleChars: 50 }),
      page({ url: "https://x.com/s2", csrLevel: "high", visibleChars: 80, jsonldTypes: [] }),
      page({ url: "https://x.com/s3", csrLevel: "high", visibleChars: 90, jsonldTypes: [] }),
      page({ url: "https://x.com/s4", csrLevel: "high", visibleChars: 40, jsonldTypes: [] }),
    ];
    const result = buildSiteAuditSummary(pages, "links", 123);
    expect(result.stats.csr.high).toBe(4);
    expect(result.stats.jsonldCoverage).toBe(25);
    expect(result.suggestions[0]).toContain("4 个抽检页面疑似 CSR 空壳");
    expect(result.suggestions[0]).toContain("https://x.com/s1");
    expect(result.suggestions[0]).not.toContain("https://x.com/s4");
  });

  it("counts failed pages and skips them from csr stats", () => {
    const pages = [
      page({ url: "https://x.com/a" }),
      page({ url: "https://x.com/dead", httpStatus: 403, csrLevel: "unknown", jsonldTypes: [], error: "HTTP 403", visibleChars: 0 }),
    ];
    const result = buildSiteAuditSummary(pages, "mixed", 123);
    expect(result.stats.ok).toBe(1);
    expect(result.stats.csr.low).toBe(1);
    expect(result.suggestions[0]).toContain("1/2 个抽检页面抓取失败");
  });

  it("handles the nothing-succeeded case", () => {
    const pages = [
      page({ url: "https://x.com/dead", httpStatus: 0, csrLevel: "unknown", jsonldTypes: [], error: "请求失败", visibleChars: 0 }),
    ];
    const result = buildSiteAuditSummary(pages, "homepage-only", 123);
    expect(result.stats.ok).toBe(0);
    expect(result.stats.jsonldCoverage).toBe(0);
    expect(result.suggestions).toEqual([
      "没有成功抓取的页面，结果不可用：站点可能整站反爬或全部超时",
    ]);
  });
});
