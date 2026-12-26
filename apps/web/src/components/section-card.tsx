import { Link } from "react-router-dom"

/** A titled card with an optional link to the page it summarises (the morning brief and Today). */
export function Section({ title, to, linkText, children }: { title: string; to?: string; linkText?: string; children: React.ReactNode }) {
    return (
        <section className="bg-card min-w-0 space-y-3 rounded-xl border p-4">
            <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">{title}</h2>
                {to && <Link to={to} className="text-muted-foreground shrink-0 text-sm hover:underline">{linkText}</Link>}
            </div>
            {children}
        </section>
    )
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-muted-foreground text-sm">{children}</p>
