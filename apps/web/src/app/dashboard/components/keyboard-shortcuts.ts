interface ShortcutRow {
    keys: string
    label: string
}

const SHORTCUTS: ShortcutRow[] = [
    { keys: "/", label: "Focus search" },
    { keys: "↑ ↓", label: "Navigate rows" },
    { keys: "Enter / Space", label: "Select focused row" },
    { keys: "1 2 3 4", label: "Gold / Silver / Platinum / Palladium" },
    { keys: "p", label: "Flip Price ⇄ Buyback" },
    { keys: "q", label: "Jump to Trade quantity" },
    { keys: "Ctrl + Z", label: "Unfreeze all spots & clear selected rows" },
    { keys: "Esc", label: "Close dialog / clear search" },
    { keys: "t", label: "Toggle tools panel" },
    { keys: "g", label: "Toggle chart" },
]

const NOTEBOOK_SHORTCUT: ShortcutRow = { keys: "n", label: "Open the Notebook" }

const ADMIN_SHORTCUT: ShortcutRow = { keys: "a", label: "Admin console" }

/** The Pricing screen's shortcuts this person can use: its corner hint and the help page list these. */
export function shortcutRows(isAdmin: boolean, notebook: boolean): ShortcutRow[] {
    return [...SHORTCUTS, ...(notebook ? [NOTEBOOK_SHORTCUT] : []), ...(isAdmin ? [ADMIN_SHORTCUT] : [])]
}
