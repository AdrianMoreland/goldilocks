import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"

/** A titled card with an optional link to the page it summarises (the morning brief and Today). */
interface SectionProps {
    title: string
    to?: string
    linkText?: string
    /** Gives the link a 44px target on a phone (Today). */
    touch?: boolean
    children: React.ReactNode
}

export function Section({ title, to, linkText, touch, children }: SectionProps) {
    return (
        <section className="bg-card min-w-0 space-y-3 rounded-xl border p-4">
            <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">{title}</h2>
                {to && (
                    <Link to={to} className={cn("text-muted-foreground shrink-0 text-sm hover:underline", touch && "phone:-my-3 phone:inline-flex phone:min-h-[44px] phone:min-w-[44px] phone:items-center phone:justify-end")}>
                        {linkText}
                    </Link>
                )}
            </div>
            {children}
        </section>
    )
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-muted-foreground text-sm">{children}</p>
