# EV India Guide

India's most trusted electric vehicle resource. Compare costs, charging, subsidies, and reviews for every EV.

## Tech Stack

- **Runtime**: Cloudflare Workers (V8 isolates)
- **Database**: Cloudflare D1 (SQLite)
- **Rendering**: Server-Side Rendering (SSR)
- **Deployment**: Cloudflare Pages via GitHub Actions

## SEO Features

- ✅ Server-side rendered HTML (fastest for Google)
- ✅ JSON-LD structured data (Article, FAQPage, WebSite schemas)
- ✅ Open Graph + Twitter Card meta tags
- ✅ Canonical URLs
- ✅ Auto-generated XML Sitemap
- ✅ robots.txt
- ✅ Semantic HTML5 (article, nav, section)
- ✅ Responsive design (mobile-first)
- ✅ Table of Contents auto-generation
- ✅ Internal linking system
- ✅ FAQ schema markup

## Project Structure

```
ev-blog/
├── src/index.js          # Cloudflare Worker (SSR + API)
├── wrangler.toml         # Cloudflare config
├── public/               # Static assets
├── articles/             # Article SQL files
├── .github/workflows/    # CI/CD
└── submit_article.py     # Article submission tool
```

## API Endpoints

- `GET /api/posts` - List all published posts
- `GET /api/posts/:slug` - Single post with FAQs
- `GET /api/categories` - All categories with counts
- `GET /sitemap.xml` - Auto-generated sitemap
- `GET /robots.txt` - Robots file

## Setup

1. Clone this repo
2. `npm install -g wrangler`
3. `wrangler pages project create ev-india-guide`
4. Set GitHub secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
5. Push to main — auto-deploys!

## License

MIT
