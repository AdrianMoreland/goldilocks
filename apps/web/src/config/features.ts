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
