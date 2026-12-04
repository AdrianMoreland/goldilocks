// Imports the 50 newest blog posts from merriongold.ie into app/content/news/.
// Run: node scripts/import-news.mjs   (from apps/site; set NODE_USE_ENV_PROXY=1 behind a proxy)
// Output (committed): app/content/news/posts.json (full posts) and app/content/news/summaries.json (for the index).
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sanitizeHtml from "sanitize-html";

const ORIGIN = "https://www.merriongold.ie";
const COUNT = 50;
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "content", "news");

// Internal links to pages that moved in the new site. Anything else internal is kept as a path.
const MOVED = new Map([
  ["/media", "/about/press/"],
  ["/gold-price-chart-ireland", "/prices/gold/"],
  ["/shop", "/buy/"],
  ["/gold", "/buy/gold/"],
]);

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };
export function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}
const stripTags = (html) => decodeEntities(html.replace(/<br\s*\/?>/gi, " ").replace(/<\/(p|li|h\d)>/gi, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
export const cleanTitle = (raw) => decodeEntities(raw.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").replace(/[\s:]+$/, "").trim();

export function rewriteHref(href) {
  if (/^(mailto:|tel:|#)/.test(href)) return href;
  let url;
  try {
    url = new URL(href, ORIGIN);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol)) return null;
  if (/(^|\.)merriongold\.ie$/.test(url.hostname)) {
    const bare = url.pathname.replace(/\/$/, "") || "/";
    return (MOVED.get(bare) ?? (url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`)) + url.hash;
  }
  return url.href;
}

export function sanitiseBody(html, title) {
  const clean = sanitizeHtml(html, {
    allowedTags: ["h2", "h3", "h4", "p", "br", "ul", "ol", "li", "strong", "em", "b", "i", "sup", "sub", "blockquote", "a", "img"],
    allowedAttributes: { a: ["href", "target", "rel"], img: ["src", "alt", "width", "height", "loading", "decoding"] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["https"] },
    // Wrappers (div, figure, span, ...) are dropped and their content kept; scripts, styles and iframes are dropped whole.
    disallowedTagsMode: "discard",
    nonTextTags: ["script", "style", "textarea", "noscript", "iframe", "form", "button", "svg"],
    transformTags: {
      h1: "h2",
      h5: "h4",
      h6: "h4",
      a: (tag, attribs) => {
        const href = attribs.href ? rewriteHref(attribs.href) : null;
        if (!href) return { tagName: "a", attribs: {} }; // unsafe or unparsable link: unwrapped below
        const external = /^https?:/.test(href);
        return { tagName: "a", attribs: { href, ...(external ? { rel: "noopener noreferrer", target: "_blank" } : {}) } };
      },
      img: (tag, attribs) => ({
        tagName: "img",
        attribs: { src: attribs.src, alt: attribs.alt || `Chart or image from “${title}”`, ...(attribs.width && { width: attribs.width }), ...(attribs.height && { height: attribs.height }), loading: "lazy", decoding: "async" },
      }),
    },
    exclusiveFilter: (f) => (f.tag === "img" && !f.attribs.src) || (["p", "li", "h2", "h3", "h4", "strong", "em"].includes(f.tag) && !f.text.trim() && !f.mediaChildren?.length),
  });
  return clean
    .replace(/<a>([\s\S]*?)<\/a>/g, "$1")
    .replace(/(<br\s*\/?>\s*){3,}/g, "<br><br>")
    .replace(/<p>(\s|&nbsp;|<br\s*\/?>)*<\/p>/g, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** A one-line excerpt: the first real sentence-bearing paragraph, cut at a word boundary. */
export function makeExcerpt(bodyHtml, max = 170) {
  const paras = [...bodyHtml.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => stripTags(m[1].replace(/^\s*<strong>[^<]{1,40}<\/strong>\s*<br\s*\/?>/i, "")));
  const text = paras.find((p) => p.length >= 60 && /[a-z]/i.test(p)) ?? paras.find((p) => p.length > 0) ?? "";
  if (text.length <= max) return text;
  const cut = text.slice(0, max).replace(/\s+\S*$/, "").replace(/[\s,;:.–-]+$/, "");
  return `${cut}…`;
}

export const isMarketUpdate = (slug) => /this-week|week-ahead|weekly-market|market-recap|market-outlook/.test(slug);

async function fetchPosts() {
  const url = `${ORIGIN}/wp-json/wp/v2/posts?per_page=${COUNT}&page=1&orderby=date&order=desc&_embed=wp:featuredmedia`;
  const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "site-import/1.0" } });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

export function convert(post) {
  const title = cleanTitle(post.title.rendered);
  const media = post._embedded?.["wp:featuredmedia"]?.[0];
  const size = media?.media_details?.sizes?.large ?? media?.media_details?.sizes?.full;
  const heroSrc = size?.source_url ?? media?.source_url;
  const body = sanitiseBody(post.content.rendered, title);
  const slug = post.slug;
  const hero = heroSrc
    ? { src: heroSrc.replace(/^http:/, "https:"), width: size?.width ?? media.media_details?.width ?? 1024, height: size?.height ?? media.media_details?.height ?? 576, alt: decodeEntities(media.alt_text || "").trim() || title }
    : null;
  return { slug, path: `/${slug}/`, title, date: `${post.date_gmt}Z`, excerpt: makeExcerpt(body), hero, marketUpdate: isMarketUpdate(slug), body };
}

async function main() {
  const posts = (await fetchPosts()).map(convert).sort((a, b) => b.date.localeCompare(a.date)).slice(0, COUNT);
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "posts.json"), `${JSON.stringify(posts, null, 1)}\n`);
  const summaries = posts.map(({ body, ...rest }) => rest);
  await writeFile(join(OUT, "summaries.json"), `${JSON.stringify(summaries, null, 1)}\n`);
  console.log(`Wrote ${posts.length} posts to ${OUT}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
