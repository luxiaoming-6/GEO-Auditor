// Evergreen guide content (GEO 优化指南). Pure data — rendered server-side by
// /guides/[slug] into static HTML that both search engines and AI crawlers can
// read and cite. Keep URLs absolute-free: the renderer prefixes them with the
// site origin where needed.

export interface GuideBlockText {
  type: "p";
  text: string;
}
export interface GuideBlockList {
  type: "list";
  ordered?: boolean;
  items: string[];
}
export interface GuideBlockTable {
  type: "table";
  head: string[];
  rows: string[][];
}
export type GuideBlock = GuideBlockText | GuideBlockList | GuideBlockTable;

export interface GuideSection {
  heading: string;
  blocks: GuideBlock[];
}

export interface Guide {
  slug: string;
  title: string;
  description: string;
  updatedAt: string;
  intro: string;
  sections: GuideSection[];
  faq: { q: string; a: string }[];
}

export const GUIDES: Guide[] = [
  {
    slug: "llms-txt",
    title: "llms.txt 是什么、怎么写：给 AI 的站点说明书",
    description:
      "llms.txt 的格式规范、可直接套用的示例与部署方法：一份放在站点根路径、帮助 ChatGPT 等 AI 理解你网站的 Markdown 文件。",
    updatedAt: "2026-11-06",
    intro:
      "llms.txt 是一份放在网站根路径（/llms.txt）的 Markdown 说明文件，用 AI 最容易消化的格式告诉大语言模型：这个网站是做什么的、核心页面在哪、应该引用哪些内容。它和 robots.txt 的分工不同——robots.txt 管能不能抓，llms.txt 管抓到后怎么理解。",
    sections: [
      {
        heading: "为什么需要 llms.txt",
        blocks: [
          {
            type: "p",
            text: "AI 搜索引擎（ChatGPT、Perplexity、Claude 等）在回答用户问题时引用你的网站，前提是它们能快速、准确地理解页面内容。传统网页 HTML 里混杂导航、广告、脚本和弹窗，AI 爬虫需要在有限的上下文窗口里把这些噪音剥掉。llms.txt 把「这个网站的核心价值是什么、哪些链接值得读」浓缩成一个纯文本入口，相当于给 AI 配了一份导览图。",
          },
          {
            type: "list",
            items: [
              "上下文效率：AI 爬虫抓取首页时先读 llms.txt，避免在整站 HTML 里大海捞针",
              "引用引导：把最有引用价值的页面（文档、定价、FAQ）主动推给 AI",
              "品牌口径：用你自己的一句话介绍代替 AI 对页面的自由发挥",
            ],
          },
        ],
      },
      {
        heading: "文件格式规范",
        blocks: [
          {
            type: "p",
            text: "llms.txt 是 Markdown 的子集，规范由 community 项目（llmstxt.org）定义，核心结构是四层：",
          },
          {
            type: "list",
            ordered: true,
            items: [
              "一个 H1 标题（#）：网站/产品名，必须有且只有一个",
              "一个 blockquote 摘要（>）：一两句话说明网站是什么，AI 引用时最常直接采用",
              "若干 H2 分区（##）：按主题组织（如 Tools、Guides、Docs）",
              "每个分区下是 Markdown 链接列表：[标题](URL)：一句话说明——说明文字用冒号分隔，紧跟在链接后",
            ],
          },
          {
            type: "p",
            text: "可选的 .md 后缀变体（/llms-full.txt）可以放全文，但对大多数站点，一个几十行以内的 llms.txt 已经足够。",
          },
        ],
      },
      {
        heading: "可直接套用的示例",
        blocks: [
          {
            type: "p",
            text: "下面是一个最小可用模板（把域名和内容换成你的）：",
          },
          {
            type: "list",
            items: [
              "# 你的产品名",
              "> 一句话：为谁解决什么问题（这是 AI 最常引用的一段）",
              "## Docs",
              "- [功能总览](https://example.com/docs)：核心功能与适用场景说明",
              "- [定价](https://example.com/pricing)：套餐与价格说明",
              "## FAQ",
              "- [常见问题](https://example.com/faq)：购买与使用的高频问题解答",
            ],
          },
        ],
      },
      {
        heading: "部署方法",
        blocks: [
          {
            type: "list",
            items: [
              "静态站点：把 llms.txt 放进 public/ 或站点根目录，随构建发布",
              "Next.js：放 public/llms.txt 即可，构建时原样伺服在根路径",
              "WordPress：用文件管理器或 FTP 上传到网站根目录（与 wp-config.php 同级）",
              "验证：浏览器直接访问 https://你的域名/llms.txt，看到纯文本即部署成功",
            ],
          },
          {
            type: "p",
            text: "注意必须是站点根路径，子路径（如 /blog/llms.txt）不会被 AI 爬虫按约定发现。",
          },
        ],
      },
      {
        heading: "常见错误",
        blocks: [
          {
            type: "list",
            items: [
              "写成 HTML 页面而不是纯 Markdown 文本",
              "把整篇文章塞进 llms.txt——它是目录不是内容，正文留在详情页",
              "链接说明缺失：只给 [标题](URL) 不写冒号后的一句话，AI 需要逐个抓取才能理解",
              "放了文件却忘记在 robots.txt 放行 AI 爬虫，导致根本抓不到",
            ],
          },
        ],
      },
    ],
    faq: [
      {
        q: "llms.txt 是官方标准吗？",
        a: "不是 W3C 标准，而是一个社区规范（llmstxt.org 提出），采用率在快速上升。它成本极低（一个静态文件），即使 AI 爬虫暂时不读也没有任何副作用——所以建议尽早部署。",
      },
      {
        q: "llms.txt 放在哪个路径？",
        a: "站点根路径：https://你的域名/llms.txt。浏览器能直接打开看到纯文本就说明部署成功。",
      },
      {
        q: "llms.txt 应该多大？",
        a: "建议几 KB 以内、几十行。它是给 AI 的目录页，不是内容本身；大段正文应放在链接指向的详情页里。",
      },
      {
        q: "怎么检查我的 llms.txt 是否生效？",
        a: "用 BotGaze（geo.botgaze.top）输入网址即可，报告中的 llms.txt 检测项会显示文件是否存在、大小与摘要。",
      },
    ],
  },
  {
    slug: "ai-crawlers-robots",
    title: "AI 爬虫 robots.txt 完全指南：放行谁、屏蔽谁",
    description:
      "GPTBot、ClaudeBot、PerplexityBot、Bytespider 等主流 AI 爬虫的分类、robots.txt 写法与放行策略，附可直接复制的配置示例。",
    updatedAt: "2026-11-06",
    intro:
      "AI 时代的 robots.txt 多了一个维度：同一个公司往往有多个爬虫，分别用于搜索引用、模型训练和用户代答。放行策略取决于你想要什么——想被 AI 搜索引用，就放行搜索类爬虫；不想喂训练数据，可以单独屏蔽训练类爬虫，两者并不冲突。",
    sections: [
      {
        heading: "先分清三类 AI 爬虫",
        blocks: [
          {
            type: "table",
            head: ["类别", "代表爬虫", "用途", "放行建议"],
            rows: [
              ["搜索引用", "OAI-SearchBot、ChatGPT-User、Claude-SearchBot、PerplexityBot", "为 AI 搜索/对话实时抓取并引用网页", "想获得 AI 流量就放行（推荐）"],
              ["模型训练", "GPTBot、CCBot、ClaudeBot、Applebot-Extended、Google-Extended", "抓取内容用于训练下一代模型", "可自行决定，屏蔽不影响被搜索引用"],
              ["区域/综合", "Bytespider（字节）、Amazonbot、Meta-ExternalAgent", "训练与业务抓取混合", "按内容保护需求决定"],
            ],
          },
          {
            type: "p",
            text: "关键认知：GPTBot（训练）和 OAI-SearchBot（搜索）是两个独立 UA。屏蔽 GPTBot 不影响 ChatGPT 搜索引用你；反之放行 GPTBot 也不代表 ChatGPT 搜索能看到你。",
          },
        ],
      },
      {
        heading: "可直接复制的 robots.txt 示例",
        blocks: [
          {
            type: "p",
            text: "策略一：全面放行（最有利于被 AI 引用）：",
          },
          {
            type: "list",
            items: [
              "User-agent: GPTBot",
              "Allow: /",
              "User-agent: OAI-SearchBot",
              "Allow: /",
              "User-agent: ClaudeBot",
              "Allow: /",
              "User-agent: PerplexityBot",
              "Allow: /",
              "User-agent: Bytespider",
              "Allow: /",
              "（其余 AI 爬虫同理，逐个列 User-agent 并 Allow）",
            ],
          },
          {
            type: "p",
            text: "策略二：允许搜索引用、禁止训练：把训练类（GPTBot、CCBot、Google-Extended）设为 Disallow: /，搜索类保持 Allow: /。",
          },
        ],
      },
      {
        heading: "robots.txt 是君子协定，要实测",
        blocks: [
          {
            type: "p",
            text: "robots.txt 只对声明遵守的爬虫有效。主流 AI 爬虫基本遵守，但防火墙/WAF 层面的 UA 拦截是另一回事：你的服务器或 CDN 可能按 User-Agent 静默拦截 AI 爬虫（返回 403 或挑战页），robots.txt 上写得再开放也没用。所以完整评估 = 解析 robots.txt 规则 + 用真实 AI 爬虫 UA 实测访问，BotGaze 的「AI 爬虫 UA 可达性」检测做的正是后者。",
          },
        ],
      },
      {
        heading: "修改与验证步骤",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "编辑站点根路径的 robots.txt（UTF-8，纯文本）",
              "每个爬虫一组：User-agent 行 + Allow/Disallow 行；通配 * 组不影响具名爬虫",
              "上传后浏览器访问 https://你的域名/robots.txt 确认生效",
              "用 BotGaze 复测，确认每个爬虫的判定与预期一致",
              "注意爬虫有抓取缓存，规则变更可能数天后才在对方系统生效",
            ],
          },
        ],
      },
    ],
    faq: [
      {
        q: "屏蔽了训练爬虫，AI 搜索还会引用我吗？",
        a: "会。搜索类（OAI-SearchBot、PerplexityBot 等）与训练类（GPTBot、CCBot 等）是独立 UA，各管各的。只想退出训练、保留 AI 搜索流量，屏蔽训练类即可。",
      },
      {
        q: "Google-Extended 是什么？要放行吗？",
        a: "它控制 Google 内容是否用于 Gemini 训练，不影响 Googlebot 搜索排名，也不直接等于 Gemini 实时引用。重视 Google 生态的站点建议保持放行，避免误伤。",
      },
      {
        q: "robots.txt 和 WAF 拦截有什么区别？",
        a: "robots.txt 是站点「声明」的抓取规则，靠爬虫自觉遵守；WAF/防火墙按 User-Agent 或行为特征实际拦截请求。两者可能不一致——robots.txt 放行但 WAF 拦截的站点，AI 爬虫依然抓不到内容，必须实测才能发现。",
      },
    ],
  },
  {
    slug: "csr-vs-ssr",
    title: "CSR 空壳：为什么 AI 搜索引擎看不到你的内容",
    description:
      "AI 爬虫不执行 JavaScript：CSR 页面在它们眼里只有一个空挂载点。本文解释原理、自查方法与按框架的 SSR/SSG 修复方案。",
    updatedAt: "2026-11-06",
    intro:
      "如果你的网站用 React/Vue 等框架在浏览器里渲染正文（CSR，客户端渲染），那么对大多数 AI 爬虫来说，你的页面几乎是一个空壳——它们抓到的服务端 HTML 里只有 <div id=\"root\"></div> 这样的挂载点和一堆 <script> 标签，正文一行都没有。这是网站在 AI 搜索里「隐身」的最常见技术原因。",
    sections: [
      {
        heading: "原理：AI 爬虫基本不执行 JavaScript",
        blocks: [
          {
            type: "p",
            text: "执行 JS 的抓取渲染成本高、速度慢，主流 AI 爬虫（GPTBot、ClaudeBot、PerplexityBot 等）目前以抓取原始服务端 HTML 为主。Googlebot 有完整渲染队列，但 AI 搜索产品大多没有。也就是说：传统 SEO 里「Google 能渲染所以没事」的经验，在 GEO 里不成立。",
          },
          {
            type: "table",
            head: ["渲染方式", "正文在哪", "AI 爬虫可见性"],
            rows: [
              ["SSR / SSG（服务端渲染/静态生成）", "直接在服务端 HTML 里", "高：抓到即读到"],
              ["CSR（客户端渲染）", "浏览器执行 JS 后生成", "低：服务端 HTML 近乎空白"],
              ["混合（框架水合）", "服务端出首屏 + JS 接管", "取决于首屏正文的服务端含量"],
            ],
          },
        ],
      },
      {
        heading: "两分钟自查：AI 眼里你的页面长什么样",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "打开页面 → 右键「查看网页源代码」（不是 F12 检查器，是 view-source）",
              "Ctrl+F 搜索正文里的一句关键文案",
              "搜得到 → 服务端 HTML 有正文，基本安全",
              "搜不到 → 正文全靠 JS 注入，AI 爬虫大概率读不到，需要修复",
              "用 BotGaze 复测：「内容流失（CSR 盲区）」给出量化分数与档位",
            ],
          },
        ],
      },
      {
        heading: "修复方案（按框架）",
        blocks: [
          {
            type: "list",
            items: [
              "Next.js：把数据获取从 useEffect 搬进 Server Components（默认服务端渲染）；内容型页面用 SSG（generateStaticParams）预先生成完整 HTML",
              "WordPress：主题模板本身是服务端输出，一般安全；避免「整站 JS 渲染」类主题与全站缓存插件误配",
              "React/Vue SPA：迁移成本高时先上预渲染（prerender）——构建期产出完整 HTML（vite-plugin-prerender、react-snap、prerender 服务等），逐步向 SSR 框架迁移",
              "Nuxt/Remix/SvelteKit 等元框架：默认 SSR/SSG，检查部署配置没有被改成 SPA 模式（如 Nuxt ssr: false）",
            ],
          },
          {
            type: "p",
            text: "修复的判断标准只有一个：不执行 JS 的情况下，页面核心正文出现在服务端 HTML 里。",
          },
        ],
      },
      {
        heading: "不要踩的坑",
        blocks: [
          {
            type: "list",
            items: [
              "UA 判爬虫返回另一套内容（对 AI 特供）——这是 cloaking，搜索引擎会惩罚；正确做法是所有人看到的 HTML 本身就带正文",
              "只优化 meta description 而正文仍是空壳——描述无法替代正文被引用",
              "用 JS 在前端动态塞结构化数据（JSON-LD）——部分爬虫读不到，结构化数据应出现在服务端 HTML",
            ],
          },
        ],
      },
    ],
    faq: [
      {
        q: "哪些 AI 爬虫会执行 JavaScript？",
        a: "目前主流 AI 爬虫（GPTBot、ClaudeBot、PerplexityBot、Bytespider 等）基本不执行 JS 或渲染页面，Googlebot 是少数有完整渲染能力的。安全假设：AI 爬虫读到的 = 服务端原始 HTML。",
      },
      {
        q: "CSR 网站是不是没救了？",
        a: "不是。最低成本路径是预渲染（构建期产出静态 HTML），内容型站点可逐步迁移到 Next.js/Nuxt 等支持 SSR/SSG 的框架。核心是让正文回到服务端 HTML。",
      },
      {
        q: "怎么验证修好了？",
        a: "view-source 搜正文 + BotGaze 复测。「内容流失」检测项分数恢复、档位回到「充足」即修复成功。",
      },
    ],
  },
];

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
