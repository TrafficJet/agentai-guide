import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// Links in markdown that point at this site by its full address are treated as internal too.
const SITE_ORIGIN = 'https://agentai-guide.com';

// Blog posts link to pages that were never published (for example /mortgage-pre-approval-checklist), which sends
// visitors and Google to a 404. This plugin fixes the links when the site is built:
// - a link to a page that does not exist loses its address, the text stays;
// - a link to a real page without the closing slash gets it, so there is no extra redirect.
// "Real" is read from the project itself: files and folders in src/pages and public,
// and for /blog/<slug> the posts in src/content/blog.
const fromHere = (p) => new URL(p, import.meta.url);
const names = (dir) => (existsSync(fromHere(dir)) ? readdirSync(fromHere(dir)) : []);
const realRoots = new Set([
  ...names('./src/pages/').filter((n) => !n.startsWith('[')).map((n) => n.replace(/\.(astro|md|mdx|ts|js)$/, '')),
  ...names('./public/'),
]);
const blogSlugs = new Set(
  names('./src/content/blog/').filter((n) => /\.mdx?$/.test(n)).map((n) => {
    const head = readFileSync(fromHere('./src/content/blog/' + n), 'utf8').split(/\n---/)[0];
    const m = /^slug:\s*["']?([^"'\n]+?)["']?\s*$/m.exec(head);
    return (m ? m[1] : n.replace(/\.mdx?$/, '')).trim();
  }),
);
function internalPath(url) {
  if (!url) return null;
  const path = url.startsWith(SITE_ORIGIN) ? url.slice(SITE_ORIGIN.length) || '/' : url;
  return path.startsWith('/') && !path.startsWith('//') ? path : null;
}
function isDeadLink(url) {
  const path = internalPath(url);
  if (!path) return false;
  const parts = path.split(/[?#]/)[0].split('/').filter(Boolean);
  if (parts.length === 0) return false;
  if (!realRoots.has(parts[0])) return true;
  if (parts[0] === 'blog' && parts.length > 1) return !blogSlugs.has(parts[1]);
  return false;
}
function withClosingSlash(url) {
  const path = internalPath(url);
  if (!path) return url;
  const m = /^([^?#]*)(.*)$/.exec(path);
  const last = m[1].split('/').pop();
  if (m[1].endsWith('/') || last.includes('.')) return url;
  return m[1] + '/' + m[2];
}
function remarkFixInternalLinks() {
  const walk = (node) => {
    if (!node || !Array.isArray(node.children)) return;
    const out = [];
    for (const child of node.children) {
      if (child.type === 'link' && isDeadLink(child.url)) {
        out.push(...(child.children || []));
      } else {
        if (child.type === 'link') child.url = withClosingSlash(child.url);
        walk(child);
        out.push(child);
      }
    }
    node.children = out;
  };
  return (tree) => walk(tree);
}

export default defineConfig({
  markdown: { remarkPlugins: [remarkFixInternalLinks] },
  site: 'https://agentai-guide.com',
  integrations: [sitemap(), tailwind()],
  output: 'static',
});
