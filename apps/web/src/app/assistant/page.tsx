import { Sparkles } from "lucide-react"
import { BaseLayout } from "@/components/layouts/base-layout"
import { useRedesign } from "@/replica/mode"
import { AssistantRedesign } from "./redesign"

/** Replica: the slot for the Assistant page designed next. */
export default function AssistantPage() {
    const redesign = useRedesign()
    if (redesign) return <AssistantRedesign />
    return (
        <BaseLayout title="Assistant" description="Chat and usage, designed in the next step">
            <div className="px-4 lg:px-6">
                <div className="text-muted-foreground flex min-h-[50vh] flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-8 text-center text-sm">
                    <Sparkles className="size-6" />
                    <p className="text-foreground font-medium">The Assistant page goes here</p>
                    <p className="max-w-sm">Two tabs planned: Chat (full conversation, as in v10) and Usage (the chatbot charts). This slot stays empty until we design it.</p>
                </div>
            </div>
        </BaseLayout>
    )
}
