import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useApiClient } from "@/api/api-client"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { REPLY_STYLE_MAX_LENGTH, ReplyStyleResponseSchema, type ReplyStyle } from "@goldilocks/shared-types"

const QUERY_KEY = ["ai", "reply-style"] as const

function useReplyStyle() {
    const client = useApiClient()
    const queryClient = useQueryClient()
    const query = useQuery({ queryKey: QUERY_KEY, queryFn: () => client.get("/ai/reply-style", ReplyStyleResponseSchema) })
    const save = useMutation({
        mutationFn: (body: ReplyStyle) => client.put("/ai/reply-style", body, ReplyStyleResponseSchema),
        onSuccess: (saved) => {
            toast.success("Reply style saved. New drafts use it straight away.")
            queryClient.setQueryData(QUERY_KEY, saved)
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save the reply style."),
    })
    return { saved: query.data, loading: query.isPending, failed: query.isError, save: save.mutate, saving: save.isPending }
}

/**
 * Admin: the private tone guide and example replies the assistant uses when it drafts an email or WhatsApp reply.
 * It guides wording only, never facts. The text is stored in the database, not in the code.
 */
export function ReplyStyleEditor() {
    const { saved, loading, failed, save, saving } = useReplyStyle()
    // Only what the admin has typed; until then the saved text shows.
    const [typed, setTyped] = useState<Partial<ReplyStyle>>({})
    const guide = typed.guide ?? saved?.guide ?? ""
    const examples = typed.examples ?? saved?.examples ?? ""
    const dirty = guide !== (saved?.guide ?? "") || examples !== (saved?.examples ?? "")
    const tooLong = guide.length > REPLY_STYLE_MAX_LENGTH || examples.length > REPLY_STYLE_MAX_LENGTH

    if (failed) return <p className="text-muted-foreground text-sm">Couldn&apos;t load the reply style. Try again in a moment.</p>

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault()
                if (!tooLong) save({ guide, examples }, { onSuccess: () => setTyped({}) })
            }}
        >
            <div className="space-y-1">
                <h3 className="text-sm font-medium">Reply style</h3>
                <p className="text-muted-foreground max-w-2xl text-sm">How the assistant writes email and WhatsApp drafts: tone, wording and layout. It is never used as a source of facts, and it is kept private in the database.</p>
            </div>
            <label className="block space-y-1 text-xs">
                <span className="text-muted-foreground">Tone guide</span>
                <Textarea value={guide} disabled={loading} rows={10} onChange={(e) => setTyped((t) => ({ ...t, guide: e.target.value }))} />
                <span className={tooLong && guide.length > REPLY_STYLE_MAX_LENGTH ? "text-destructive" : "text-muted-foreground"}>
                    {guide.length.toLocaleString()} / {REPLY_STYLE_MAX_LENGTH.toLocaleString()}
                </span>
            </label>
            <label className="block space-y-1 text-xs">
                <span className="text-muted-foreground">Example replies</span>
                <Textarea value={examples} disabled={loading} rows={10} onChange={(e) => setTyped((t) => ({ ...t, examples: e.target.value }))} />
                <span className={examples.length > REPLY_STYLE_MAX_LENGTH ? "text-destructive" : "text-muted-foreground"}>
                    {examples.length.toLocaleString()} / {REPLY_STYLE_MAX_LENGTH.toLocaleString()}
                </span>
            </label>
            <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" size="sm" className="cursor-pointer" disabled={loading || saving || !dirty || tooLong}>
                    {saving ? "Saving…" : "Save"}
                </Button>
                <span className="text-muted-foreground text-xs">
                    {saved?.updatedAt ? `Last updated ${new Date(saved.updatedAt).toLocaleString("en-IE")} by ${saved.updatedBy ?? "unknown"}` : "Not saved yet: drafts use the built-in style."}
                </span>
            </div>
        </form>
    )
}
