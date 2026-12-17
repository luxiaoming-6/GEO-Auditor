// POST /api/audit-site — sample up to 8 same-host pages (sitemap + homepage
// links, fetch concurrency <= 2) and estimate what non-JS AI crawlers would
// see across the site. Edge runtime (required by @cloudflare/next-on-pages).

import { parseAuditUrl } from "../../../lib/ssrf";
import { runSiteAudit } from "../../../lib/auditServer";

export const runtime = "edge";

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function POST(req: Request): Promise<Response> {
  let body: { url?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const parsed = parseAuditUrl(body.url);
  if ("error" in parsed) {
    return Response.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  try {
    const site = await runSiteAudit(parsed.url);
    return Response.json({ ok: true, site });
  } catch (err) {
    return Response.json({ ok: false, error: `全站抽检失败：${errorText(err)}` }, { status: 500 });
  }
}
