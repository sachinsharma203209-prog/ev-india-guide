#!/usr/bin/env python3
"""Upload images to free hosting services for EV blog."""
import json, os, sys, subprocess, base64, hashlib

# Option 1: ImgBB (free, no card needed - 32MB limit)
# Option 2: Use Cloudflare Pages _headers to serve from /images/
# Option 3: Base64 embed small images in D1

def upload_to_imgbb(image_path, api_key="free"):
    """Upload to ImgBB free API."""
    import urllib.request, urllib.parse

    # For free tier, use their API
    url = "https://api.imgbb.com/1/upload"
    with open(image_path, 'rb') as f:
        img_data = base64.b64encode(f.read()).decode()

    data = urllib.parse.urlencode({
        'key': api_key,
        'image': img_data,
        'name': os.path.basename(image_path)
    }).encode()

    req = urllib.request.Request(url, data=data)
    resp = urllib.request.urlopen(req, timeout=30)
    result = json.loads(resp.read())
    return result['data']['url']


def generate_placeholder_svg(title, category="EV Guide"):
    """Generate a clean SVG placeholder image."""
    colors = {
        'ev-buying-guide': ('#302b63', '#00d4aa'),
        'ev-cost-analysis': ('#1a5276', '#f39c12'),
        'ev-charging': ('#0f0c29', '#00d4aa'),
        'electric-scooters-bikes': ('#2c3e50', '#e74c3c'),
        'ev-comparisons': ('#1a1a2e', '#00d4aa'),
        'ev-ownership-tips': ('#2d3436', '#00b894'),
        'ev-policies-subsidies': ('#0f0c29', '#f39c12'),
        'ev-business': ('#1a1a2e', '#00d4aa'),
        'ev-safety-insurance': ('#2c3e50', '#e74c3c'),
        'ev-technology': ('#302b63', '#00d4aa'),
    }
    bg, accent = colors.get(category, ('#302b63', '#00d4aa'))

    # Truncate title for SVG
    display_title = title[:40] + ('...' if len(title) > 40 else '')

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:{bg};stop-opacity:1"/>
      <stop offset="100%" style="stop-color:#24243e;stop-opacity:1"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="60" y="500" width="200" height="4" fill="{accent}" rx="2"/>
  <text x="60" y="560" font-family="Arial, sans-serif" font-size="16" fill="#aaa">{category.upper()}</text>
  <text x="60" y="120" font-family="Arial, sans-serif" font-size="48" fill="white" font-weight="bold">
    <tspan>{display_title[:25]}</tspan>
  </text>
  <text x="60" y="180" font-family="Arial, sans-serif" font-size="48" fill="white" font-weight="bold">
    <tspan>{display_title[25:50] if len(display_title) > 25 else ''}</tspan>
  </text>
  <text x="60" y="240" font-family="Arial, sans-serif" font-size="20" fill="#888">EV India Guide</text>
  <circle cx="1100" cy="100" r="80" fill="{accent}" opacity="0.15"/>
  <circle cx="1100" cy="100" r="50" fill="{accent}" opacity="0.25"/>
  <text x="1075" y="115" font-family="Arial, sans-serif" font-size="40" fill="{accent}">EV</text>
</svg>'''
    return svg


def save_placeholder(title, slug, category="EV Guide", output_dir="C:/Users/Vivek Sharma/ev-blog/public/images"):
    """Generate and save placeholder SVG for a post."""
    os.makedirs(output_dir, exist_ok=True)
    svg = generate_placeholder_svg(title, category)
    filepath = os.path.join(output_dir, f"{slug}.svg")
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(svg)
    return filepath


if __name__ == '__main__':
    if len(sys.argv) < 3:
        print("Usage: python image_handler.py create <title> <slug> [category]")
        print("       python image_handler.py upload <image_path>")
        sys.exit(1)

    action = sys.argv[1]

    if action == 'create':
        title = sys.argv[2]
        slug = sys.argv[3]
        category = sys.argv[4] if len(sys.argv) > 4 else 'EV Guide'
        path = save_placeholder(title, slug, category)
        print(f"Created: {path}")

    elif action == 'upload':
        path = sys.argv[2]
        url = upload_to_imgbb(path)
        print(f"URL: {url}")
