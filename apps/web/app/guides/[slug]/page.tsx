import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GUIDES, getGuide } from "../../../lib/guidesContent";
import { SITE_URL } from "../../../lib/siteUrl";

// Guide article — fully static via generateStaticParams + dynamicParams=false
// (unknown slugs 404). No edge runtime export needed; AI crawlers read the
// whole article straight from the server HTML.

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) return {};
  return {
    title: guide.title,
    description: guide.description,
    alternates: { canonical: `/guides/${guide.slug}` },
    openGraph: {
      type: "article",
      title: guide.title,
      description: guide.description,
      url: `/guides/${guide.slug}`,
    },
  };
}

export default async function GuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();

  const related = GUIDES.filter((g) => g.slug !== guide.slug);
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.description,
    dateModified: guide.updatedAt,
    author: { "@type": "Organization", name: "BotGaze" },
    publisher: { "@type": "Organization", name: "BotGaze" },
    mainEntityOfPage: `${SITE_URL}/guides/${guide.slug}`,
  };
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: guide.faq.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <main className="article">
        <h1>{guide.title}</h1>
        <p className="subtitle">
          {guide.description} · 更新于 {guide.updatedAt}
        </p>

        <div className="guide-body">
          <p>
            <b>{guide.intro}</b>
          </p>
          {guide.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.blocks.map((block, i) => {
                if (block.type === "p") return <p key={i}>{block.text}</p>;
                if (block.type === "list") {
                  const List = block.ordered ? "ol" : "ul";
                  return (
                    <List key={i}>
                      {block.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </List>
                  );
                }
                return (
                  <table key={i}>
                    <thead>
                      <tr>
                        {block.head.map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row) => (
                        <tr key={row.join("|")}>
                          {row.map((cell) => (
                            <td key={cell}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })}
            </section>
          ))}
        </div>

        <div className="cta-box">
          实操一步：用 <a href="/">BotGaze 免费检测你的网站</a>
          ，五项 GEO 检测直接给出分数与逐条建议。
        </div>

        <section className="static-content">
          <h2>常见问题</h2>
          {guide.faq.map((item) => (
            <div key={item.q} className="faq-item">
              <h3>{item.q}</h3>
              <p>{item.a}</p>
            </div>
          ))}
        </section>

        <section className="static-content related">
          <h2>延伸阅读</h2>
          <ul>
            {related.map((g) => (
              <li key={g.slug}>
                <Link href={`/guides/${g.slug}`}>{g.title}</Link>
              </li>
            ))}
            <li>
              <Link href="/reports">已收录网站的 GEO 检测报告</Link>
            </li>
          </ul>
        </section>

        <footer>
          指南内容持续更新（本文更新于 {guide.updatedAt}），如有疏漏以官方文档为准。
        </footer>
      </main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
    </>
  );
}
