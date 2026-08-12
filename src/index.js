// EV India Guide - Cloudflare Worker with Full SSR + SEO
// Handles all routes, renders server-side HTML with structured data

const SITE = {
  name: "EV India Guide",
  url: "https://evindiaguide.com",
  description: "India's most trusted electric vehicle resource. Compare costs, charging, subsidies, and reviews for every EV.",
  logo: "https://evindiaguide.com/logo.svg",
  twitter: "@evindiaguide",
  facebook: "evindiaguide",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // API routes
    if (path.startsWith("/api/")) {
      return handleAPI(request, env);
    }

    // Sitemap
    if (path === "/sitemap.xml") {
      return generateSitemap(env);
    }

    // Robots.txt
    if (path === "/robots.txt") {
      return new Response(
        `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE.url}/sitemap.xml`,
        { headers: { "Content-Type": "text/plain" } }
      );
    }

    // Main HTML routes
    return handlePage(request, env);
  },
};

// ==================== API ROUTES ====================

async function handleAPI(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Content-Type": "application/json",
  };

  if (request.method === "OPTIONS")
    return new Response(null, { headers: cors });

  try {
    // GET /api/posts
    if (path === "/api/posts") {
      const page = parseInt(url.searchParams.get("page") || "1");
      const limit = parseInt(url.searchParams.get("limit") || "12");
      const cat = url.searchParams.get("category");
      const offset = (page - 1) * limit;

      let q = "SELECT id,title,slug,excerpt,primary_keyword,category,featured_image,author,views,published_at FROM posts WHERE status='published'";
      let cq = "SELECT COUNT(*) as total FROM posts WHERE status='published'";
      const p = [];

      if (cat) { q += " AND category=?"; cq += " AND category=?"; p.push(cat); }

      const total = (await env.DB.prepare(cq).bind(...p).first())?.total || 0;
      p.push(limit, offset);
      const { results } = await env.DB.prepare(
        q + " ORDER BY featured DESC, published_at DESC LIMIT ? OFFSET ?"
      ).bind(...p).all();

      return Response.json(
        { posts: results, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
        { headers: cors }
      );
    }

    // GET /api/posts/:slug
    if (path.startsWith("/api/posts/")) {
      const slug = path.split("/api/posts/")[1];
      const post = await env.DB.prepare("SELECT * FROM posts WHERE slug=? AND status='published'").bind(slug).first();
      if (!post) return Response.json({ error: "Not found" }, { status: 404, headers: cors });

      const { results: faqs } = await env.DB.prepare("SELECT question,answer FROM faqs WHERE post_id=? ORDER BY sort_order").bind(post.id).all();
      const { results: links } = await env.DB.prepare("SELECT target_slug,anchor_text FROM internal_links WHERE source_post_id=?").bind(post.id).all();

      await env.DB.prepare("UPDATE posts SET views=views+1 WHERE id=?").bind(post.id).run();
      return Response.json({ post, faqs, internal_links: links }, { headers: cors });
    }

    // GET /api/categories
    if (path === "/api/categories") {
      const { results } = await env.DB.prepare(
        `SELECT c.*, COUNT(p.id) as post_count FROM categories c LEFT JOIN posts p ON p.category=c.slug AND p.status='published' GROUP BY c.id ORDER BY c.name`
      ).all();
      return Response.json({ categories: results }, { headers: cors });
    }

    return Response.json({ error: "Not found" }, { status: 404, headers: cors });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500, headers: cors });
  }
}

// ==================== SITEMAP ====================

async function generateSitemap(env) {
  const { results: posts } = await env.DB.prepare(
    "SELECT slug, published_at FROM posts WHERE status='published' ORDER BY published_at DESC"
  ).all();

  const { results: cats } = await env.DB.prepare("SELECT slug FROM categories").all();

  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE.url}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`;

  for (const c of cats) {
    xml += `\n  <url><loc>${SITE.url}/category/${c.slug}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`;
  }
  for (const p of posts) {
    const date = p.published_at ? p.published_at.split(" ")[0] : new Date().toISOString().split("T")[0];
    xml += `\n  <url><loc>${SITE.url}/blog/${p.slug}</loc><lastmod>${date}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>`;
  }
  xml += "\n</urlset>";

  return new Response(xml, { headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" } });
}

// ==================== PAGE ROUTER ====================

async function handlePage(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === "/") return homePage(env);
  if (path.startsWith("/blog/")) return postPage(env, path.split("/blog/")[1]);
  if (path.startsWith("/category/")) return categoryPage(env, path.split("/category/")[1]);

  return new Response(notFoundHTML(), { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

// ==================== HTML TEMPLATES ====================

function head(title, description, canonical, extra = "") {
  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${canonical}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${SITE.name}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:locale" content="en_IN">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  ${extra}
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Inter',system-ui,-apple-system,sans-serif;line-height:1.7;color:#1a1a2e;background:#f8f9fa}
    .ctn{max-width:1200px;margin:0 auto;padding:0 20px}
    
    /* Header */
    header{background:linear-gradient(135deg,#0f0c29,#302b63,#24243e);color:#fff;padding:0;position:sticky;top:0;z-index:100;box-shadow:0 2px 20px rgba(0,0,0,0.3)}
    .hdr-top{display:flex;align-items:center;justify-content:space-between;padding:12px 0}
    .logo{font-size:1.6rem;font-weight:800;color:#fff;text-decoration:none}
    .logo span{color:#00d4aa}
    nav{display:flex;gap:4px;flex-wrap:wrap}
    nav a{color:#ccc;text-decoration:none;padding:6px 12px;border-radius:6px;font-size:0.85rem;font-weight:500;transition:all 0.2s}
    nav a:hover,nav a.active{color:#00d4aa;background:rgba(0,212,170,0.1)}
    
    /* Hero */
    .hero{background:linear-gradient(135deg,#0f0c29 0%,#302b63 50%,#24243e 100%);color:#fff;padding:80px 0;text-align:center;position:relative;overflow:hidden}
    .hero::before{content:'';position:absolute;top:-50%;right:-20%;width:600px;height:600px;background:radial-gradient(circle,rgba(0,212,170,0.08),transparent);border-radius:50%}
    .hero h1{font-size:3rem;font-weight:800;margin-bottom:16px;line-height:1.2}
    .hero h1 span{color:#00d4aa}
    .hero p{font-size:1.2rem;color:#aaa;max-width:700px;margin:0 auto 30px}
    .hero-btns{display:flex;gap:16px;justify-content:center;flex-wrap:wrap}
    .btn{padding:12px 28px;border-radius:10px;font-weight:600;text-decoration:none;font-size:0.95rem;transition:all 0.2s}
    .btn-primary{background:#00d4aa;color:#0f0c29}
    .btn-primary:hover{background:#00b894;transform:translateY(-2px)}
    .btn-outline{border:2px solid rgba(255,255,255,0.3);color:#fff}
    .btn-outline:hover{border-color:#00d4aa;color:#00d4aa}
    
    /* Section */
    .section{padding:50px 0}
    .section-title{font-size:1.8rem;font-weight:700;color:#0f0c29;margin-bottom:8px}
    .section-title span{color:#00d4aa}
    .section-sub{color:#888;margin-bottom:30px}
    
    /* Cards Grid */
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:24px}
    .card{background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 2px 15px rgba(0,0,0,0.06);transition:all 0.3s;border:1px solid #f0f0f0}
    .card:hover{transform:translateY(-4px);box-shadow:0 8px 30px rgba(0,0,0,0.12)}
    .card-body{padding:24px}
    .card-cat{display:inline-block;padding:4px 10px;border-radius:6px;font-size:0.75rem;font-weight:600;text-transform:uppercase;margin-bottom:10px}
    .cat-cost{background:#e8f5e9;color:#2e7d32}
    .cat-charging{background:#e3f2fd;color:#1565c0}
    .cat-ownership{background:#fff3e0;color:#e65100}
    .cat-comparison{background:#f3e5f5;color:#7b1fa2}
    .cat-scooters{background:#fce4ec;color:#c62828}
    .cat-subsidies{background:#fff8e1;color:#f57f17}
    .cat-safety{background:#e0f2f1;color:#00695c}
    .cat-business{background:#ede7f6;color:#4527a0}
    .cat-technology{background:#e8eaf6;color:#283593}
    .cat-buying{background:#e0f7fa;color:#00838f}
    .card h3{font-size:1.15rem;font-weight:700;margin-bottom:10px;line-height:1.4}
    .card h3 a{color:#1a1a2e;text-decoration:none}
    .card h3 a:hover{color:#00d4aa}
    .card .excerpt{color:#666;font-size:0.9rem;line-height:1.6;margin-bottom:16px}
    .card .meta{display:flex;justify-content:space-between;align-items:center;color:#999;font-size:0.8rem}
    .card .views{display:flex;align-items:center;gap:4px}
    
    /* Category Icons */
    .cat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:16px}
    .cat-icon{text-align:center;padding:20px 10px;border-radius:14px;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,0.05);text-decoration:none;transition:all 0.3s}
    .cat-icon:hover{transform:translateY(-3px);box-shadow:0 6px 20px rgba(0,0,0,0.1)}
    .cat-icon .icon{font-size:2rem;margin-bottom:8px}
    .cat-icon .name{font-size:0.85rem;font-weight:600;color:#1a1a2e}
    
    /* Compare Table */
    .cmp-wrap{overflow-x:auto;margin:20px 0}
    .cmp-wrap table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,0.05)}
    .cmp-wrap th{background:#302b63;color:#fff;padding:14px 16px;text-align:left;font-size:0.85rem;font-weight:600}
    .cmp-wrap td{padding:12px 16px;border-bottom:1px solid #f0f0f0;font-size:0.9rem}
    .cmp-wrap tr:hover{background:#f8f9fa}
    .badge{display:inline-block;padding:3px 10px;border-radius:20px;font-size:0.75rem;font-weight:600}
    .badge-green{background:#e8f5e9;color:#2e7d32}
    .badge-blue{background:#e3f2fd;color:#1565c0}
    .badge-orange{background:#fff3e0;color:#e65100}
    .badge-purple{background:#f3e5f5;color:#7b1fa2}
    
    /* Article Page */
    .article{max-width:800px;margin:0 auto;padding:40px 20px}
    .article .breadcrumb{color:#888;font-size:0.85rem;margin-bottom:20px}
    .article .breadcrumb a{color:#00d4aa;text-decoration:none}
    .article h1{font-size:2.2rem;font-weight:800;color:#0f0c29;margin-bottom:12px;line-height:1.3}
    .article .byline{color:#888;font-size:0.9rem;margin-bottom:30px;display:flex;gap:20px;flex-wrap:wrap}
    .article h2{font-size:1.5rem;font-weight:700;color:#302b63;margin:35px 0 15px;padding-bottom:8px;border-bottom:3px solid #00d4aa}
    .article h3{font-size:1.2rem;font-weight:600;color:#444;margin:25px 0 10px}
    .article p{margin-bottom:16px;color:#333;font-size:1.05rem}
    .article ul,.article ol{margin:16px 0;padding-left:24px}
    .article li{margin-bottom:8px;color:#333}
    .article strong{color:#1a1a2e}
    .article table{width:100%;border-collapse:collapse;margin:20px 0;border-radius:8px;overflow:hidden}
    .article th,.article td{padding:10px 14px;border:1px solid #e0e0e0;text-align:left;font-size:0.9rem}
    .article th{background:#302b63;color:#fff;font-weight:600}
    .article tr:nth-child(even){background:#f8f9fa}
    .faq-box{background:#f0fdf4;border-left:4px solid #00d4aa;padding:20px;margin:20px 0;border-radius:0 10px 10px 0}
    .faq-box h4{color:#0f0c29;margin-bottom:8px;font-size:1rem}
    .faq-box p{color:#555;margin:0;font-size:0.95rem}
    .cta{background:linear-gradient(135deg,#302b63,#24243e);color:#fff;padding:40px;border-radius:16px;margin:40px 0;text-align:center}
    .cta h3{font-size:1.5rem;margin-bottom:10px}
    .cta a{display:inline-block;background:#00d4aa;color:#0f0c29;padding:12px 30px;border-radius:10px;text-decoration:none;font-weight:600;margin-top:15px}
    
    /* TOC */
    .toc{background:#fff;border:1px solid #e0e0e0;border-radius:12px;padding:20px 24px;margin:20px 0}
    .toc h4{font-size:1rem;color:#302b63;margin-bottom:12px}
    .toc ul{list-style:none;padding:0}
    .toc li{margin-bottom:6px}
    .toc a{color:#555;text-decoration:none;font-size:0.9rem}
    .toc a:hover{color:#00d4aa}
    
    /* Footer */
    footer{background:#0f0c29;color:#888;padding:50px 0 30px}
    .ft-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:30px;margin-bottom:30px}
    .ft-col h4{color:#fff;font-size:1rem;margin-bottom:16px}
    .ft-col a{display:block;color:#888;text-decoration:none;font-size:0.9rem;margin-bottom:8px;transition:color 0.2s}
    .ft-col a:hover{color:#00d4aa}
    .ft-bottom{text-align:center;border-top:1px solid rgba(255,255,255,0.1);padding-top:20px;font-size:0.8rem}
    
    /* Responsive */
    @media(max-width:768px){
      .hero h1{font-size:2rem}
      .hero p{font-size:1rem}
      .grid{grid-template-columns:1fr}
      .cat-grid{grid-template-columns:repeat(3,1fr)}
      nav{display:none}
      .article h1{font-size:1.6rem}
    }
  </style>
</head>`;
}

function footer() {
  return `
  <footer>
    <div class="ctn">
      <div class="ft-grid">
        <div class="ft-col">
          <h4>EV India Guide</h4>
          <p style="font-size:0.9rem;color:#888">India's most trusted platform for electric vehicle reviews, comparisons, and guides.</p>
        </div>
        <div class="ft-col">
          <h4>Categories</h4>
          <a href="/category/ev-cost-analysis">Cost Analysis</a>
          <a href="/category/ev-charging">Charging Guides</a>
          <a href="/category/ev-buying-guide">Buying Guide</a>
          <a href="/category/ev-comparisons">Comparisons</a>
          <a href="/category/ev-policies-subsidies">Subsidies</a>
        </div>
        <div class="ft-col">
          <h4>Popular Guides</h4>
          <a href="/blog/ev-charging-cost-per-km-india">Charging Cost Per Km</a>
          <a href="/blog/ev-battery-replacement-cost-india">Battery Replacement Cost</a>
          <a href="/blog/home-ev-charger-cost-india">Home Charger Cost</a>
        </div>
        <div class="ft-col">
          <h4>Resources</h4>
          <a href="/sitemap.xml">Sitemap</a>
          <a href="/api/posts">API</a>
        </div>
      </div>
      <div class="ft-bottom">
        <p>&copy; 2026 EV India Guide. Data sourced from e-AMRIT, NITI Aayog, official manufacturer sites.</p>
      </div>
    </div>
  </footer>
</body></html>`;
}

// ==================== HOME PAGE ====================

async function homePage(env) {
  const { results: posts } = await env.DB.prepare(
    "SELECT id,title,slug,excerpt,primary_keyword,category,author,views,published_at FROM posts WHERE status='published' ORDER BY featured DESC, published_at DESC LIMIT 12"
  ).all();

  const { results: categories } = await env.DB.prepare(
    "SELECT name,slug FROM categories ORDER BY name"
  ).all();

  const catIcons = {
    "ev-buying-guide": { icon: "🚗", name: "Buying Guide" },
    "ev-cost-analysis": { icon: "💰", name: "Cost Analysis" },
    "ev-charging": { icon: "⚡", name: "Charging" },
    "electric-scooters-bikes": { icon: "🛵", name: "Scooters" },
    "ev-comparisons": { icon: "⚖️", name: "Comparisons" },
    "ev-ownership-tips": { icon: "🔧", name: "Ownership Tips" },
    "ev-policies-subsidies": { icon: "🏛️", name: "Subsidies" },
    "ev-business": { icon: "📈", name: "EV Business" },
    "ev-safety-insurance": { icon: "🛡️", name: "Safety & Insurance" },
    "ev-technology": { icon: "🔬", name: "Technology" },
  };

  const catClass = (c) => {
    const map = { "ev-cost-analysis": "cat-cost", "ev-charging": "cat-charging", "ev-ownership-tips": "cat-ownership", "ev-comparisons": "cat-comparison", "electric-scooters-bikes": "cat-scooters", "ev-policies-subsidies": "cat-subsidies", "ev-safety-insurance": "cat-safety", "ev-business": "cat-business", "ev-technology": "cat-technology", "ev-buying-guide": "cat-buying" };
    return map[c] || "cat-cost";
  };

  const postCards = posts.map(p => `
    <div class="card">
      <div class="card-body">
        <span class="card-cat ${catClass(p.category)}">${(catIcons[p.category] || {}).name || p.category}</span>
        <h3><a href="/blog/${p.slug}">${p.title}</a></h3>
        <p class="excerpt">${p.excerpt || ""}</p>
        <div class="meta">
          <span>${p.author || "EV India Team"}</span>
          <span class="views">👁 ${p.views || 0}</span>
        </div>
      </div>
    </div>`).join("");

  const catIconsHTML = Object.entries(catIcons).map(([slug, c]) =>
    `<a href="/category/${slug}" class="cat-icon"><div class="icon">${c.icon}</div><div class="name">${c.name}</div></a>`
  ).join("");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": SITE.name,
    "url": SITE.url,
    "description": SITE.description,
    "potentialAction": {
      "@type": "SearchAction",
      "target": SITE.url + "/api/posts?q={search_term_string}",
      "query-input": "required name=search_term_string",
    },
  };

  const content = `
  ${head(
    "EV India Guide - India's Most Trusted Electric Vehicle Resource | Compare Costs Charging Reviews",
    "Compare EV charging costs, battery prices, subsidies, and reviews for every electric car and scooter in India. Real data, honest reviews.",
    SITE.url,
    `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`
  )}
  <body>
    <header>
      <div class="ctn">
        <div class="hdr-top">
          <a href="/" class="logo">EV <span>India</span> Guide</a>
          <nav>
            <a href="/category/ev-buying-guide">Buying Guide</a>
            <a href="/category/ev-cost-analysis">Cost Analysis</a>
            <a href="/category/ev-charging">Charging</a>
            <a href="/category/electric-scooters-bikes">Scooters</a>
            <a href="/category/ev-comparisons">Comparisons</a>
            <a href="/category/ev-policies-subsidies">Subsidies</a>
            <a href="/category/ev-ownership-tips">Ownership</a>
          </nav>
        </div>
      </div>
    </header>
    
    <section class="hero">
      <div class="ctn">
        <h1>India's <span>EV Future</span> Starts Here</h1>
        <p>Honest reviews, real costs, charging guides, and expert advice for every Indian EV buyer. Data-driven, not hype-driven.</p>
        <div class="hero-btns">
          <a href="/category/ev-buying-guide" class="btn btn-primary">Explore EV Guides →</a>
          <a href="/blog/ev-charging-cost-per-km-india" class="btn btn-outline">Latest: Charging Cost Guide</a>
        </div>
      </div>
    </section>
    
    <section class="section">
      <div class="ctn">
        <h2 class="section-title">Browse by <span>Category</span></h2>
        <p class="section-sub">Find exactly what you need</p>
        <div class="cat-grid">${catIconsHTML}</div>
      </div>
    </section>
    
    <section class="section" style="background:#fff">
      <div class="ctn">
        <h2 class="section-title">Latest <span>Articles</span></h2>
        <p class="section-sub">Expert guides and real-world data</p>
        <div class="grid">${postCards || "<p>No articles yet.</p>"}</div>
      </div>
    </section>
    
    <section class="section">
      <div class="ctn" style="text-align:center">
        <h2 class="section-title">Why <span>EV India Guide?</span></h2>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:24px;margin-top:30px">
          <div style="background:#fff;padding:30px;border-radius:14px;box-shadow:0 2px 10px rgba(0,0,0,0.05)">
            <div style="font-size:2rem;margin-bottom:10px">📊</div>
            <h3 style="margin-bottom:8px">Real Data</h3>
            <p style="color:#666;font-size:0.9rem">Prices, costs, and specs verified from official sources</p>
          </div>
          <div style="background:#fff;padding:30px;border-radius:14px;box-shadow:0 2px 10px rgba(0,0,0,0.05)">
            <div style="font-size:2rem;margin-bottom:10px">🔍</div>
            <h3 style="margin-bottom:8px">Honest Reviews</h3>
            <p style="color:#666;font-size:0.9rem">No paid promotions. Independent, unbiased opinions</p>
          </div>
          <div style="background:#fff;padding:30px;border-radius:14px;box-shadow:0 2px 10px rgba(0,0,0,0.05)">
            <div style="font-size:2rem;margin-bottom:10px">🇮🇳</div>
            <h3 style="margin-bottom:8px">India Focus</h3>
            <p style="color:#666;font-size:0.9rem">Built for Indian roads, climate, and charging infrastructure</p>
          </div>
        </div>
      </div>
    </section>
    
    ${footer()}
  </body>`;

  return new Response(content, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}

// ==================== POST PAGE ====================

async function postPage(env, slug) {
  const post = await env.DB.prepare("SELECT * FROM posts WHERE slug=? AND status='published'").bind(slug).first();
  if (!post) return new Response(notFoundHTML(), { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });

  const { results: faqs } = await env.DB.prepare("SELECT question,answer FROM faqs WHERE post_id=? ORDER BY sort_order").bind(post.id).all();
  const { results: links } = await env.DB.prepare("SELECT target_slug,anchor_text FROM internal_links WHERE source_post_id=?").bind(post.id).all();

  // Generate TOC from content
  const headings = [];
  const re = /<h([23])[^>]*>(.*?)<\/h\1>/g;
  let m;
  while ((m = re.exec(post.content)) !== null) {
    const level = m[1];
    const text = m[2].replace(/<[^>]+>/g, "");
    const id = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    headings.push({ level, text, id });
  }

  // Add IDs to headings in content
  let processedContent = post.content;
  headings.forEach(h => {
    const old = `<h${h.level}`;
    processedContent = processedContent.replace(old, `<h${h.level} id="${h.id}"`);
  });

  const tocHTML = headings.length > 2 ? `
    <div class="toc">
      <h4>📑 Table of Contents</h4>
      <ul>${headings.map(h => `<li${h.level === "3" ? ' style="padding-left:16px"' : ""}><a href="#${h.id}">${h.text}</a></li>`).join("")}</ul>
    </div>` : "";

  const faqHTML = faqs.length > 0 ? `
    <h2 id="faq">Frequently Asked Questions</h2>
    ${faqs.map(f => `<div class="faq-box"><h4>Q: ${f.question}</h4><p>${f.answer}</p></div>`).join("")}` : "";

  const linksHTML = links.length > 0 ? `
    <div style="background:#f0f4ff;border-radius:12px;padding:24px;margin:30px 0">
      <h4 style="margin-bottom:12px;color:#302b63">📖 Related Reading</h4>
      ${links.map(l => `<p style="margin-bottom:6px">→ <a href="/blog/${l.target_slug}" style="color:#00d4aa;text-decoration:none">${l.anchor_text}</a></p>`).join("")}
    </div>` : "";

  // JSON-LD Article schema
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": post.title,
    "description": post.meta_description || post.excerpt,
    "author": { "@type": "Organization", "name": "EV India Guide" },
    "publisher": { "@type": "Organization", "name": "EV India Guide", "logo": { "@type": "ImageObject", "url": SITE.logo } },
    "datePublished": post.published_at,
    "mainEntityOfPage": SITE.url + "/blog/" + post.slug,
  };

  // FAQ schema
  const faqSchema = faqs.length > 0 ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqs.map(f => ({
      "@type": "Question",
      "name": f.question,
      "acceptedAnswer": { "@type": "Answer", "text": f.answer },
    })),
  } : null;

  const schemas = [JSON.stringify(jsonLd)];
  if (faqSchema) schemas.push(JSON.stringify(faqSchema));

  const content = `
  ${head(
    post.meta_title || post.title,
    post.meta_description || post.excerpt || "",
    SITE.url + "/blog/" + post.slug,
    schemas.map(s => `<script type="application/ld+json">${s}</script>`).join("\n")
  )}
  <body>
    <header>
      <div class="ctn">
        <div class="hdr-top">
          <a href="/" class="logo">EV <span>India</span> Guide</a>
          <nav>
            <a href="/category/ev-buying-guide">Buying Guide</a>
            <a href="/category/ev-cost-analysis">Cost Analysis</a>
            <a href="/category/ev-charging">Charging</a>
            <a href="/category/electric-scooters-bikes">Scooters</a>
            <a href="/category/ev-comparisons">Comparisons</a>
          </nav>
        </div>
      </div>
    </header>
    
    <div class="article">
      <div class="breadcrumb">
        <a href="/">Home</a> › <a href="/category/${post.category}">${post.category?.replace(/-/g, " ") || ""}</a> › ${post.title}
      </div>
      <h1>${post.title}</h1>
      <div class="byline">
        <span>✍️ ${post.author || "EV India Team"}</span>
        <span>📅 ${post.published_at ? new Date(post.published_at).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }) : ""}</span>
        <span>👁 ${post.views || 0} views</span>
        ${post.primary_keyword ? `<span>🔑 ${post.primary_keyword}</span>` : ""}
      </div>
      ${tocHTML}
      <div>${processedContent}</div>
      ${faqHTML}
      ${linksHTML}
      <div class="cta">
        <h3>Found This Helpful?</h3>
        <p>Share it with other Indian EV buyers who need this information</p>
        <a href="/">Read More Guides →</a>
      </div>
    </div>
    ${footer()}
  </body>`;

  return new Response(content, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// ==================== CATEGORY PAGE ====================

async function categoryPage(env, slug) {
  const cat = await env.DB.prepare("SELECT * FROM categories WHERE slug=?").bind(slug).first();

  const { results: posts } = await env.DB.prepare(
    "SELECT id,title,slug,excerpt,primary_keyword,category,author,views,published_at FROM posts WHERE status='published' AND category=? ORDER BY published_at DESC"
  ).bind(slug).all();

  const catIcons = { "ev-buying-guide": "🚗", "ev-cost-analysis": "💰", "ev-charging": "⚡", "electric-scooters-bikes": "🛵", "ev-comparisons": "⚖️", "ev-ownership-tips": "🔧", "ev-policies-subsidies": "🏛️", "ev-business": "📈", "ev-safety-insurance": "🛡️", "ev-technology": "🔬" };

  const catClass = (c) => {
    const map = { "ev-cost-analysis": "cat-cost", "ev-charging": "cat-charging", "ev-ownership-tips": "cat-ownership", "ev-comparisons": "cat-comparison", "electric-scooters-bikes": "cat-scooters", "ev-policies-subsidies": "cat-subsidies", "ev-safety-insurance": "cat-safety", "ev-business": "cat-business", "ev-technology": "cat-technology", "ev-buying-guide": "cat-buying" };
    return map[c] || "cat-cost";
  };

  const postCards = posts.map(p => `
    <div class="card">
      <div class="card-body">
        <h3><a href="/blog/${p.slug}">${p.title}</a></h3>
        <p class="excerpt">${p.excerpt || ""}</p>
        <div class="meta">
          <span>${p.author || "EV India Team"}</span>
          <span class="views">👁 ${p.views || 0}</span>
        </div>
      </div>
    </div>`).join("");

  const content = `
  ${head(
    `${cat?.name || slug} - EV India Guide`,
    cat?.description || `Browse all articles about ${cat?.name || slug}`,
    SITE.url + "/category/" + slug
  )}
  <body>
    <header>
      <div class="ctn">
        <div class="hdr-top">
          <a href="/" class="logo">EV <span>India</span> Guide</a>
          <nav>
            <a href="/category/ev-buying-guide">Buying Guide</a>
            <a href="/category/ev-cost-analysis">Cost Analysis</a>
            <a href="/category/ev-charging">Charging</a>
            <a href="/category/electric-scooters-bikes">Scooters</a>
            <a href="/category/ev-comparisons">Comparisons</a>
          </nav>
        </div>
      </div>
    </header>
    
    <section class="hero" style="padding:50px 0">
      <div class="ctn">
        <h1>${catIcons[slug] || "📖"} ${cat?.name || slug}</h1>
        <p>${cat?.description || ""}</p>
      </div>
    </section>
    
    <section class="section">
      <div class="ctn">
        <div class="grid">${postCards || "<p>No articles in this category yet.</p>"}</div>
      </div>
    </section>
    ${footer()}
  </body>`;

  return new Response(content, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=600" } });
}

// ==================== 404 PAGE ====================

function notFoundHTML() {
  return `<!DOCTYPE html><html lang="en-IN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Page Not Found - EV India Guide</title><style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:Inter,system-ui,sans-serif;background:#f8f9fa;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center}.box h1{font-size:6rem;color:#302b63}.box p{color:#888;margin:16px 0}.box a{color:#00d4aa;text-decoration:none;font-weight:600}</style></head><body><div class="box"><h1>404</h1><p>Page not found</p><a href="/">← Go Home</a></div></body></html>`;
}
