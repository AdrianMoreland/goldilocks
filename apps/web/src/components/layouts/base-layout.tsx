"use client"

import * as React from "react"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { ThemeEditorDock } from "@/components/theme-customizer"
import { useUserPreference } from "@/hooks/use-user-preference.hook"
import { useThemeEditorDock } from "@/contexts/docks-context"
import { useSidebarConfig } from "@/hooks/use-sidebar-config"
import { cn } from "@/lib/utils"
import { features, preview } from "@/config/features"
import { SharedTools } from "@/components/shared-tools"
import { NotebookDock } from "@/components/notebook-dock"
import { AssistantDock } from "@/app/knowledge/components/assistant-panel"
import { applyDensity, readDensity } from "@/lib/density"
import { useAuth } from "@/contexts/auth-context"
import {
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar"

interface BaseLayoutProps {
  children: React.ReactNode
  title?: string
  /** Shows the Merrion Gold mark beside the title. */
  showLogo?: boolean
  description?: string
  headerActions?: () => React.ReactNode
  /**
   * Pins the whole layout to exactly the viewport height (header + whatever
   * `children` render above the fold never scroll) instead of the normal
   * page-level scroll. `children` is responsible for its own internal
   * scrolling in this mode — it's handed a bounded, overflow-hidden flex
   * column, not a naturally-growing one.
   */
  fillViewport?: boolean
  /** The page binds N to the Notebook, so the shared button says so (`preview.v12`). */
  notebookShortcut?: boolean
}

export function BaseLayout({ children, title, showLogo, description, headerActions, fillViewport, notebookShortcut }: BaseLayoutProps) {
  const { config } = useSidebarConfig()
  // A branch with a single page has no menu to offer; the API doesn't depend on this.
  const { capabilities } = useAuth()
  const hasSidebar = capabilities.sidebar
  // Remembered, so the sidebar stays as it was left when moving between pages (each page mounts its own layout).
  const [sidebarOpen, setSidebarOpen] = useUserPreference("sidebar-open", features.redesign)
  React.useEffect(() => {
    if (features.redesign) applyDensity(readDensity())
  }, [])
  // The theme editor takes the sidebar's slot while it is open, rather than sitting beside it. The
  // remembered sidebar choice is untouched, so closing the editor brings the sidebar back as it was.
  const themeEditor = useThemeEditorDock()
  const handleSidebarOpenChange = (open: boolean) => {
    // Opening the sidebar (its trigger, Ctrl+B) while the editor is showing means "go back to the menu".
    if (themeEditor.open) themeEditor.close()
    setSidebarOpen(open)
  }

  // Where the skip link lands. Only the redesign adds it; other builds render exactly as before.
  const mainTarget = features.redesign ? { id: "main-content", tabIndex: -1 } : {}

  const content = fillViewport ? (
    <div className="phone:overflow-y-auto flex min-h-0 flex-1 flex-col overflow-hidden focus:outline-none" {...mainTarget}>{children}</div>
  ) : (
    <div className="flex flex-1 flex-col focus:outline-none" {...mainTarget}>
      <div className="@container/main flex flex-1 justify-center">
        <div className="w-full max-w-[1600px] flex flex-col gap-4 py-4 md:gap-6 md:py-6">
          {description && !features.redesign && (
              <div className="px-4 lg:px-6">
                <p className="text-muted-foreground">{description}</p>
              </div>
          )}
          {children}
        </div>
      </div>
    </div>
  )

  // Behind `preview.v12` every page has the same tools after its own buttons, and the assistant panel beside it.
  const actions = () =>
    preview.v12 ? (
      <>
        {headerActions?.()}
        <SharedTools notebookShortcut={notebookShortcut} />
      </>
    ) : (
      headerActions?.()
    )

  // With the assistant beside it, the page has to be able to get narrower, or the panel is pushed off the screen.
  const insetClassName = cn(fillViewport && "overflow-hidden", (preview.v12 || preview.v13) && "min-w-0") || undefined

  return (
    <>
      {features.redesign && (
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
      )}
      <SidebarProvider
        open={sidebarOpen && !themeEditor.open}
        onOpenChange={handleSidebarOpenChange}
        style={
          {
            "--sidebar-width": features.redesign ? "9.5rem" : "16rem",
            "--sidebar-width-icon": "3rem",
            "--header-height": features.redesign ? "3.5rem" : "calc(var(--spacing) * 14)",
          } as React.CSSProperties
        }
        className={cn(config.collapsible === "none" && "sidebar-none-mode", fillViewport && "h-full min-h-0 overflow-hidden")}
      >
        {config.side === "left" ? (
          <>
            {hasSidebar && (
              <AppSidebar
                variant={features.redesign ? "sidebar" : config.variant}
                collapsible={config.collapsible}
                side={config.side}
              />
            )}
            <ThemeEditorDock />
            <SidebarInset className={insetClassName}>
              <SiteHeader title={title} description={features.redesign ? description : undefined} showLogo={showLogo} actions={actions()} showSidebarTrigger={hasSidebar} showSearch={features.commandPalette} />
              {content}
              {!fillViewport && <SiteFooter/>}
            </SidebarInset>
            {preview.v12 && <AssistantDock />}
            {preview.v13 && <NotebookDock />}
          </>
        ) : (
            <>
              <ThemeEditorDock />
              <SidebarInset className={insetClassName}>
                <SiteHeader title={title} description={features.redesign ? description : undefined} showLogo={showLogo} actions={actions()} showSidebarTrigger={hasSidebar} showSearch={features.commandPalette} />
                {content}
                {!fillViewport && <SiteFooter />}
            </SidebarInset>
            {preview.v12 && <AssistantDock />}
            {preview.v13 && <NotebookDock />}
            {hasSidebar && (
              <AppSidebar
                variant={features.redesign ? "sidebar" : config.variant}
                collapsible={config.collapsible}
                side={config.side}
              />
            )}
          </>
        )}

      </SidebarProvider>
    </>
  )
}
