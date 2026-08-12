#!/usr/bin/env python3
"""Submit SEO-optimized articles to EV India Guide D1 database."""
import json, os, sys, subprocess

def slugify(text):
    import re
    text = text.lower().strip()
    text = re.sub(r'[^\w\s-]', '', text)
    text = re.sub(r'[\s_]+', '-', text)
    text = re.sub(r'-+', '-', text)
    return text[:80]

def run_wrangler(args, env=None):
    my_env = os.environ.copy()
    if env:
        my_env.update(env)
    result = subprocess.run(['wrangler'] + args, capture_output=True, text=True, env=my_env)
    return result

def submit_article(article):
    slug = article.get('slug') or slugify(article['title'])
    sql = f"""INSERT INTO posts (title, slug, content, excerpt, meta_title, meta_description, primary_keyword, secondary_keywords, category, tags, status, featured, published_at)
VALUES ('{article['title'].replace(chr(39), chr(39)+chr(39))}',
        '{slug}',
        '{article.get('content','').replace(chr(39), chr(39)+chr(39))}',
        '{article.get('excerpt','').replace(chr(39), chr(39)+chr(39))}',
        '{article.get('meta_title', article['title']).replace(chr(39), chr(39)+chr(39))}',
        '{article.get('meta_description','').replace(chr(39), chr(39)+chr(39))}',
        '{article.get('primary_keyword','').replace(chr(39), chr(39)+chr(39))}',
        '{article.get('secondary_keywords','').replace(chr(39), chr(39)+chr(39))}',
        '{article.get('category','').replace(chr(39), chr(39)+chr(39))}',
        '{article.get('tags','').replace(chr(39), chr(39)+chr(39))}',
        '{article.get('status','published')}',
        {1 if article.get('featured') else 0},
        datetime('now'));"""
    
    sql_file = f"temp_{slug}.sql"
    with open(sql_file, 'w', encoding='utf-8') as f:
        f.write(sql)
    
    result = run_wrangler(['d1', 'execute', 'ev-blog-db', '--remote', '--file', sql_file])
    os.remove(sql_file)
    
    if result.returncode != 0:
        print(f"ERROR: {result.stderr}")
        return False
    print(f"OK: /blog/{slug}")
    return True

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Usage: python submit_article.py <article.json>")
        sys.exit(1)
    with open(sys.argv[1], 'r', encoding='utf-8') as f:
        article = json.load(f)
    submit_article(article)
