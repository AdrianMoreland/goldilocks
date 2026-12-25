import type { KeyboardEvent, MouseEvent, ReactNode } from "react"
import { CircleHelp } from "lucide-react"
import { Link } from "react-router-dom"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { preview } from "@/config/features"
import { useKnowledgeLibrary } from "@/hooks/use-knowledge.hook"
import { JARGON, JARGON_WORDS, jargonPath, type JargonWord } from "@/lib/jargon"

/** A "?" may sit inside something clickable, such as a sortable heading: using it must not reach that. */
const keepClick = (event: MouseEvent) => event.stopPropagation()
const keepKeys = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") event.stopPropagation()
}

/** The link is only offered for a procedure this person may read. */
function ProcedureLink({ word }: { word: JargonWord }) {
    const { library } = useKnowledgeLibrary()
    const { target } = JARGON[word]
    if (!target || !library.bySlug.has(target.slug)) return null
    return (
        <Link to={jargonPath(target)} className="mt-1 inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4">
            Read the procedure
        </Link>
    )
}

/** A "?" that opens on click, tap, Enter or Space and closes with Esc. Nothing at all unless the card is switched on. */
export function JargonHelp({ word }: { word: JargonWord }) {
    if (!preview.v07) return null
    const { meaning, example } = JARGON[word]
    return (
        <Popover>
            <PopoverTrigger asChild>
                {/* A 44px target on phones; the negative margin keeps the line it sits on the same height. */}
                <button
                    type="button"
                    aria-label={`What does ${word} mean?`}
                    onClick={keepClick}
                    onKeyDown={keepKeys}
                    className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -my-[4px] inline-flex size-[24px] shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-[3px] max-[900px]:-my-[14px] max-[900px]:size-[44px]"
                >
                    <CircleHelp className="size-[14px]" aria-hidden />
                </button>
            </PopoverTrigger>
            <PopoverContent collisionPadding={12} aria-label={word} onClick={keepClick} onKeyDown={keepKeys} className="max-w-[calc(100vw-24px)] text-left text-sm font-normal">
                <p className="font-semibold">{word}</p>
                <p className="mt-1">{meaning}</p>
                <p className="text-muted-foreground mt-2">Example: {example}</p>
                <ProcedureLink word={word} />
            </PopoverContent>
        </Popover>
    )
}

/** Puts the "?" after a label. Switched off, the label is left exactly as it was. */
export function WithJargon({ word, children }: { word: JargonWord; children: ReactNode }) {
    if (!preview.v07) return <>{children}</>
    return (
        <span className="inline-flex items-center gap-1">
            {children}
            <JargonHelp word={word} />
        </span>
    )
}

/** Every word in one place, for the Knowledge home page. */
export function JargonList() {
    if (!preview.v07) return null
    return (
        <section aria-labelledby="desk-words" className="flex flex-col gap-3">
            <h3 id="desk-words" className="type-h4">
                Words used on the desk
            </h3>
            <ul className="flex flex-wrap gap-2 max-[900px]:gap-3">
                {JARGON_WORDS.map((word) => (
                    <li key={word} className="bg-card flex min-h-[32px] items-center rounded-full border py-1 pr-1 pl-3 text-sm max-[900px]:min-h-[46px]">
                        <WithJargon word={word}>{word}</WithJargon>
                    </li>
                ))}
            </ul>
        </section>
    )
}
