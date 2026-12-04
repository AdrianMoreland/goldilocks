import { describe, expect, it } from "vitest";

import { cleanTitle, decodeEntities, makeExcerpt, rewriteHref, sanitiseBody } from "../../../scripts/import-news.mjs";
import { formatPostDate, groupByMonth, neighbours, NEWS_POSTS, NEWS_SUMMARIES, postDescription, postForPath } from "./index";

describe("imported news data", () => {
  it("has the 50 newest posts with unique paths and slugs", () => {
    expect(NEWS_POSTS).toHaveLength(50);
    expect(new Set(NEWS_POSTS.map((p) => p.path)).size).toBe(50);
    expect(new Set(NEWS_POSTS.map((p) => p.slug)).size).toBe(50);
  });

  it("gives every post a title, date, excerpt, body and a path equal to its slug", () => {
    for (const p of NEWS_POSTS) {
      expect(p.title.trim(), p.slug).not.toBe("");
      expect(p.date, p.slug).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(Number.isNaN(Date.parse(p.date)), p.slug).toBe(false);
      expect(p.excerpt.length, p.slug).toBeGreaterThan(20);
      expect(p.body.trim().length, p.slug).toBeGreaterThan(100);
      expect(p.path).toBe(`/${p.slug}/`);
      expect(p.title).not.toMatch(/[:\s]$|&[a-z#0-9]+;/);
    }
  });

  it("is sorted newest first", () => {
    const dates = NEWS_POSTS.map((p) => p.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("matches the summaries used by the index", () => {
    expect(NEWS_SUMMARIES.map((s) => s.path)).toEqual(NEWS_POSTS.map((p) => p.path));
  });

  it("has hero images over https with dimensions", () => {
    for (const p of NEWS_POSTS) {
      expect(p.hero?.src, p.slug).toMatch(/^https:\/\//);
      expect(p.hero?.width).toBeGreaterThan(0);
      expect(p.hero?.height).toBeGreaterThan(0);
    }
  });

  it("contains no scripts, styles, wrappers or tracking in any body", () => {
    for (const p of NEWS_POSTS) {
      expect(p.body, p.slug).not.toMatch(/<(script|style|iframe|form|div|figure|span)\b|\sstyle=|\son\w+=|javascript:|srcset=/i);
    }
  });

  it("keeps links to https, mailto or paths, and images lazy with dimensions and alt", () => {
    for (const p of NEWS_POSTS) {
      for (const m of p.body.matchAll(/<a [^>]*href="([^"]+)"/g)) expect(m[1], p.slug).toMatch(/^(https?:\/\/|mailto:|tel:|#|\/)/);
      for (const m of p.body.matchAll(/<img [^>]*>/g)) {
        expect(m[0], p.slug).toMatch(/loading="lazy"/);
        expect(m[0], p.slug).toMatch(/alt="[^"]+"/);
        expect(m[0], p.slug).toMatch(/width="\d+"/);
      }
    }
  });
});

describe("news helpers", () => {
  it("finds a post by path with or without the trailing slash", () => {
    const first = NEWS_POSTS[0]!;
    expect(postForPath(first.path)?.slug).toBe(first.slug);
    expect(postForPath(`/${first.slug}`)?.slug).toBe(first.slug);
    expect(postForPath("/nope/")).toBeUndefined();
  });

  it("links neighbours: nothing newer before the first, nothing older after the last", () => {
    const first = NEWS_SUMMARIES[0]!;
    const last = NEWS_SUMMARIES[NEWS_SUMMARIES.length - 1]!;
    expect(neighbours(first.slug).newer).toBeNull();
    expect(neighbours(first.slug).older?.slug).toBe(NEWS_SUMMARIES[1]!.slug);
    expect(neighbours(last.slug).older).toBeNull();
    expect(neighbours(last.slug).newer?.slug).toBe(NEWS_SUMMARIES[NEWS_SUMMARIES.length - 2]!.slug);
  });

  it("groups by month in order and formats dates", () => {
    const groups = groupByMonth(NEWS_SUMMARIES);
    expect(groups.flatMap((g) => g.posts)).toHaveLength(50);
    expect(groups[0]!.label).toBe("August 2024");
    expect(formatPostDate("2024-08-16T14:43:04Z")).toBe("16 August 2024");
  });

  it("keeps meta descriptions short", () => {
    for (const p of NEWS_SUMMARIES) expect(postDescription(p).length).toBeLessThanOrEqual(160);
  });
});

describe("import script", () => {
  it("decodes entities and trims trailing colons and spaces from titles", () => {
    expect(decodeEntities("Gold &amp; Silver &#8217;s")).toBe("Gold & Silver ’s");
    expect(cleanTitle("Week Ahead: &#8211; Gold &amp; Silver : ")).toBe("Week Ahead: – Gold & Silver");
  });

  it("rewrites moved internal links and keeps the rest", () => {
    expect(rewriteHref("https://www.merriongold.ie/media/")).toBe("/about/press/");
    expect(rewriteHref("https://www.merriongold.ie/gold-price-chart-ireland/")).toBe("/prices/gold/");
    expect(rewriteHref("/shop")).toBe("/buy/");
    expect(rewriteHref("https://www.merriongold.ie/gold/")).toBe("/buy/gold/");
    expect(rewriteHref("https://www.merriongold.ie/sell-gold/")).toBe("/sell-gold/");
    expect(rewriteHref("https://example.com/x")).toBe("https://example.com/x");
    expect(rewriteHref("javascript:alert(1)")).toBeNull();
  });

  it("strips scripts, styles, event handlers and wrappers but keeps content", () => {
    const html = `<div class="x" style="color:red"><script>alert(1)</script><p onclick="x()">Hi <a href="javascript:x()">bad</a> <a href="https://www.merriongold.ie/shop/">shop</a></p><ul><div><li>One</li></div></ul><img src="https://a.b/c.png" srcset="x"></div>`;
    const out = sanitiseBody(html, "T");
    expect(out).not.toMatch(/script|style=|onclick|javascript|div|srcset/);
    expect(out).toContain('<a href="/buy/">shop</a>');
    expect(out).toContain("<li>One</li>");
    expect(out).toMatch(/<img src="https:\/\/a\.b\/c\.png" alt="[^"]+" loading="lazy"/);
  });

  it("makes a one-line excerpt, skipping short labels", () => {
    const body = `<p><strong>Gold Price</strong><br />${"Gold rose steadily. ".repeat(20)}</p>`;
    const ex = makeExcerpt(body);
    expect(ex.startsWith("Gold rose")).toBe(true);
    expect(ex.length).toBeLessThanOrEqual(172);
    expect(ex.endsWith("…")).toBe(true);
  });
});
