import { createContext, useContext } from "react"

/**
 * How the section cards behave. The default is the editable roadmap. The scope-file roadmap is read only: ticks,
 * edits and deletes are hidden, and `onNote` adds a box that queues a note about the item instead.
 */
export interface SectionMode {
    readOnly: boolean
    onNote?: (id: string, text: string) => void
}

export const SectionModeContext = createContext<SectionMode>({
    readOnly: false,
})

export const useSectionMode = () => useContext(SectionModeContext)
