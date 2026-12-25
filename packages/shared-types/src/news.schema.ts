import { z } from 'zod';

/** Market news (F-22): headlines read from fixed public RSS feeds. Plain text and a link only. */
export const NEWS_METALS = ['GOLD', 'SILVER', 'PLATINUM', 'PALLADIUM'] as const;
export const NewsMetalSchema = z.enum(NEWS_METALS);
export type NewsMetal = z.infer<typeof NewsMetalSchema>;

export const NEWS_THEMES = ['central-banks', 'inflation', 'currencies', 'geopolitics', 'supply-demand'] as const;
export const NewsThemeSchema = z.enum(NEWS_THEMES);
export type NewsTheme = z.infer<typeof NewsThemeSchema>;
export const NEWS_THEME_LABELS: Record<NewsTheme, string> = {
  'central-banks': 'Central banks',
  inflation: 'Inflation',
  currencies: 'Currencies',
  geopolitics: 'Geopolitics',
  'supply-demand': 'Supply & demand',
};

export const NewsItemSchema = z.object({
  title: z.string(),
  url: z.url({ protocol: /^https?$/ }),
  source: z.string(),
  publishedAt: z.string().nullable(),
  excerpt: z.string(),
  metals: z.array(NewsMetalSchema),
  themes: z.array(NewsThemeSchema),
});
export type NewsItem = z.infer<typeof NewsItemSchema>;

export const NewsListSchema = z.object({
  items: z.array(NewsItemSchema),
  /** When a source last answered; null until one has. */
  fetchedAt: z.string().nullable(),
  /** Sources that did not answer at the last try; their earlier headlines are still listed. */
  unavailable: z.array(z.string()),
});
export type NewsList = z.infer<typeof NewsListSchema>;
