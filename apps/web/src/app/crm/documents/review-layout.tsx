import type { ReactNode } from "react"
import { Card, CardContent } from "@/components/ui/card"

/** The fields to check on the left, and what will be made (with its button) kept in view on the right. */
export function ReviewLayout({ aside, children }: { aside: ReactNode; children: ReactNode }) {
    return (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 space-y-4">{children}</div>
            <Card className="lg:sticky lg:top-4">
                <CardContent className="space-y-3 pt-6">{aside}</CardContent>
            </Card>
        </div>
    )
}
