import { Calculator, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { NotebookButton } from "@/components/notebook-button"
import { AssistantToggle } from "@/app/knowledge/components/assistant-panel"
import { features, preview } from "@/config/features"
import { OPEN_CALCULATOR_EVENT, useMayUseCalculators } from "@/lib/calculator-window"
import { OPEN_SEARCH_EVENT, modKeyLabel } from "@/lib/command-search"

/**
 * The tools every page offers in the same place (`preview.v12`). Each one decides for itself who sees it: the
 * assistant through useAssistantAccess(), the Notebook through its page permission.
 */
export function SharedTools({ notebookShortcut }: { notebookShortcut?: boolean }) {
    const search = `Search (${modKeyLabel}+K)`
    return (
        <div role="group" aria-label="Tools" data-tour="tools" className="phone:[&>button]:min-h-[44px] phone:[&>button]:min-w-[44px] flex items-center gap-1 sm:gap-2">
            {/* The older header draws its own search box. */}
            {features.redesign && features.commandPalette && (
                <Button variant="outline" size="icon" title={search} aria-label={search} onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}>
                    <Search aria-hidden />
                </Button>
            )}
            {preview.v04 && features.commandPalette && <CalculatorButton />}
            <AssistantToggle />
            <NotebookButton shortcut={notebookShortcut} />
        </div>
    )
}

function CalculatorButton() {
    if (!useMayUseCalculators()) return null
    return (
        <Button variant="outline" size="icon" title="Calculators" aria-label="Calculators" onClick={() => window.dispatchEvent(new Event(OPEN_CALCULATOR_EVENT))}>
            <Calculator aria-hidden />
        </Button>
    )
}
