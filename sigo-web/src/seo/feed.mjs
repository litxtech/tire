// RSS 2.0 feed for the Sigo guide library. Used by feed readers, aggregators
// and discovery services; linked from every page <head> and /feed.xml.
import { SITE, absolute, escapeXml } from './config.mjs';
import { BLOG_POSTS } from './blog.mjs';
import { getLanguage, DEFAULT_LANGUAGE } from './languages/index.mjs';

const FEED_LIMIT = 80;

function feedItem(post) {
  const lang = getLanguage(post.language) || DEFAULT_LANGUAGE;
  const path = `/${post.language}/${lang.slugs.blog}/${post.slug}/`;
  const href = absolute(path);
  const date = new Date(`${post.updated || post.date}T12:00:00Z`);
  const pubDate = Number.isNaN(date.getTime())
    ? new Date(`${SITE.lastmod}T12:00:00Z`).toUTCString()
    : date.toUTCString();
  return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(href)}</link>
      <guid isPermaLink="true">${escapeXml(href)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <category>${escapeXml(post.language)}</category>
      <description>${escapeXml(post.description)}</description>
    </item>`;
}

export function feedXml() {
  const en = getLanguage('en') || DEFAULT_LANGUAGE;
  const blogUrl = absolute(`/${en.code}/${en.slugs.blog}/`);
  const posts = [...BLOG_POSTS]
    .sort((a, b) => {
      const da = a.updated || a.date || '';
      const db = b.updated || b.date || '';
      if (da !== db) return db.localeCompare(da);
      return String(a.key).localeCompare(String(b.key));
    })
    .slice(0, FEED_LIMIT);
  const items = posts.map(feedItem).join('\n');
  const build = (() => {
    const dates = BLOG_POSTS.map((post) => post.updated || post.date).filter(Boolean).sort();
    return dates[dates.length - 1] || SITE.lastmod;
  })();
  const lastBuild = new Date(`${build}T12:00:00Z`).toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Sigo guides — private chat, safety and video call advice</title>
    <link>${escapeXml(blogUrl)}</link>
    <atom:link href="${escapeXml(absolute('/feed.xml'))}" rel="self" type="application/rss+xml"/>
    <description>Practical guides for adults 18+ on private chat, consent, safety and video calls, published by Sigo in 17 languages.</description>
    <language>en</language>
    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>
    <ttl>60</ttl>
${items}
  </channel>
</rss>
`;
}
