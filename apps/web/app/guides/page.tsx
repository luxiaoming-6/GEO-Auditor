import type { Metadata } from "next";
import Link from "next/link";
import { GUIDES } from "../../lib/guidesContent";

// Guides index — fully static (no edge runtime), server-rendered HTML.

export const metadata: Metadata = {
  title: "GEO 优化指南",
  description:
    "面向站长与内容团队的 GEO 实操指南：llms.txt 编写规范、AI 爬虫 robots.txt 放行策略、CSR 空壳的 SSR/SSG 修复方案。",
  alternates: { canonical: "/guides" },
};

export default function GuidesPage() {
  return (
    <main className="article">
      <h1>GEO 优化指南</h1>
      <p className="subtitle">
        让 AI 搜索引擎读懂并引用你的网站：从 robots.txt 爬虫规则到渲染架构的实操手册。
      </p>
      <div className="guides-list">
        {GUIDES.map((g) => (
          <section key={g.slug} className="guide-card">
            <h2>
              <Link href={`/guides/${g.slug}`}>{g.title}</Link>
            </h2>
            <p>{g.description}</p>
          </section>
        ))}
      </div>
      <footer>
        想检测某个网站？<a href="/">用 BotGaze 免费检测</a>
        ，或浏览<a href="/reports">已收录的 GEO 检测报告</a>。
      </footer>
    </main>
  );
}
