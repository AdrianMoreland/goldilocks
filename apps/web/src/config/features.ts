/**
 * Switches for work that one deployment shows before the others. The Sonar redesign has been accepted, so it is now
 * on everywhere. Keep this object as the place to gate the next major redesign: read a new `VITE_*` variable when the
 * web app is built, and a deployment that does not set it keeps today's behaviour.
 */
export const features: {
  commandPalette: boolean
  redesign: boolean
  sonarTheme: boolean
  defaultTheme: "sonar" | "merrion-gold"
} = {
  /** The Ctrl+K command palette and its search box in the page header. */
  commandPalette: true,
  /** The redesigned screens (Sonar prototype v8). */
  redesign: true,
  /** The Sonar theme in the theme editor's list. */
  sonarTheme: true,
  /** The theme a user without a saved choice gets. */
  defaultTheme: "sonar",
}

/** Changes that are tried on the test site first. A deployment names the ones it shows, so the staff app shows none. */
export const PREVIEW_CARDS = [
  "v00", "v01", "v02", "v03", "v04", "v05", "v06", "v07", "v08", "v09", "v10",
  "v11", "v12", "v13", "v14", "v15", "v16", "v17", "v18", "v19", "v20",
] as const
export type PreviewCard = (typeof PREVIEW_CARDS)[number]

/** Reads a list such as "v01, v09". Anything that is not a known card is ignored, and nothing set means nothing on. */
export function parsePreviewFeatures(value: string | undefined): Record<PreviewCard, boolean> {
  const named = new Set((value ?? "").split(",").map((name) => name.trim().toLowerCase()))
  return Object.fromEntries(PREVIEW_CARDS.map((card) => [card, named.has(card)])) as Record<PreviewCard, boolean>
}

/**
 * Which cards this build shows, fixed when it is built (`VITE_PREVIEW_FEATURES`). `v00` marks the build as the test
 * site. A switch only hides a screen: what a person may see or do is always decided by the API.
 */
export const preview = parsePreviewFeatures(import.meta.env.VITE_PREVIEW_FEATURES)
