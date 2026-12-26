import type { KeyboardEvent, MouseEvent, ReactNode } from "react"
import { sopScopeFor } from "@goldilocks/shared-types"
import { CircleHelp } from "lucide-react"
import { Link } from "react-router-dom"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { preview } from "@/config/features"
import { useAuth } from "@/contexts/auth-context"
import { useKnowledgeLibrary } from "@/hooks/use-knowledge.hook"
import { cn } from "@/lib/utils"
import { JARGON, JARGON_WORDS, jargonPath, type JargonWord } from "@/lib/jargon"

/** A "?" may sit inside something clickable, such as a sortable heading: using it must not reach that. */
const keepClick = (event: MouseEvent) => event.stopPropagation()
const keepKeys = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") event.stopPropagation()
}

/**
 * The wording states Irish rules (euro, Irish VAT, how Ireland pays), so only Irish users get it: the same region rule
 * as the assistant's procedures, where no branch and admins count as Ireland.
 */
function useIrishUser() {
    const { user } = useAuth()
    return sopScopeFor({ branchRegion: user?.branch?.region ?? null, admin: user?.admin === true }).region === "IE"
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

/** A "?" that opens on click, tap, Enter or Space and closes with Esc. */
function HelpButton({ word, className }: { word: JargonWord; className?: string }) {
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
                    className={cn(
                        "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -my-[4px] inline-flex size-[24px] shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-[3px] max-[900px]:-my-[14px] max-[900px]:size-[44px]",
                        className,
                    )}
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

/** A label sits just above its field, so on phones the target grows upwards only and never covers what is below. */
const ABOVE_THE_LINE = "max-[900px]:-mt-[28px] max-[900px]:mb-0 max-[900px]:items-end max-[900px]:pb-px"

/** With a control above as well, the target takes its full height on phones instead of overlapping anything. */
const OWN_ROOM = "max-[900px]:my-0"

type Labelling = { word: JargonWord; roomy?: boolean; children: ReactNode }

function Labelled({ word, roomy, children }: Labelling) {
    if (!useIrishUser()) return <>{children}</>
    return (
        <span className="inline-flex items-center gap-1">
            {children}
            <HelpButton word={word} className={roomy ? OWN_ROOM : ABOVE_THE_LINE} />
        </span>
    )
}

/** Puts the "?" after a label. Switched off, the label is left exactly as it was. */
export function WithJargon({ children, ...rest }: Labelling) {
    if (!preview.v07) return <>{children}</>
    return <Labelled {...rest}>{children}</Labelled>
}

function WordList() {
    if (!useIrishUser()) return null
    return (
        <section aria-labelledby="desk-words" className="flex flex-col gap-3">
            <h3 id="desk-words" className="type-h4">
                Words used on the desk
            </h3>
            <ul className="flex flex-wrap gap-2 max-[900px]:gap-3">
                {JARGON_WORDS.map((word) => (
                    <li key={word} className="bg-card flex min-h-[32px] items-center gap-1 rounded-full border py-1 pr-1 pl-3 text-sm max-[900px]:min-h-[46px]">
                        {word}
                        <HelpButton word={word} />
                    </li>
                ))}
            </ul>
        </section>
    )
}

/** Every word in one place, for the Knowledge home page. */
export function JargonList() {
    return preview.v07 ? <WordList /> : null
}

/** Every word with its meaning and example, opened from the control passed in. Like the "?", only for Irish users. */
export function JargonDialog({ children, className }: { children: ReactNode; className?: string }) {
    if (!useIrishUser()) return null
    return (
        <Dialog>
            <DialogTrigger asChild>{children}</DialogTrigger>
            <DialogContent className={cn("max-h-[85svh] overflow-y-auto", className)}>
                <DialogHeader>
                    <DialogTitle>What the words mean</DialogTitle>
                    <DialogDescription>Words used on the desk.</DialogDescription>
                </DialogHeader>
                <dl className="flex flex-col gap-4 text-sm">
                    {JARGON_WORDS.map((word) => (
                        <div key={word}>
                            <dt className="font-semibold">{word}</dt>
                            <dd className="mt-1">
                                <p>{JARGON[word].meaning}</p>
                                <p className="text-muted-foreground mt-1">Example: {JARGON[word].example}</p>
                                <ProcedureLink word={word} />
                            </dd>
                        </div>
                    ))}
                </dl>
            </DialogContent>
        </Dialog>
    )
}
