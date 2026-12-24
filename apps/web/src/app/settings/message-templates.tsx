import { useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
    MESSAGE_PLACEHOLDERS,
    MessageTemplateInputSchema,
    renderMessageTemplate,
    unknownPlaceholders,
    type MessagePlaceholder,
    type MessageTemplate,
    type MessageTemplateInput,
    type MessageValues,
} from "@goldilocks/shared-types"
import { useSettingsApi } from "@/api/settings.api"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { queryKeys } from "@/lib/query-keys"

const FORMAT_LABEL = { whatsapp: "WhatsApp", email: "Email" } as const

/** Made-up values, only for the preview. */
const SAMPLE: MessageValues = {
    customerName: "Sam Example",
    items: "1 × Example gold coin\n2 × Example silver bar",
    validity: "until 5pm today",
    signature: "Kind regards,\nMerrion Gold",
}

const PLACEHOLDER_LABEL: Record<MessagePlaceholder, string> = {
    customerName: "Customer name",
    items: "Items",
    validity: "Validity",
    signature: "Signature",
}

type Draft = MessageTemplateInput & { id: number | null }

const NEW: Draft = { id: null, name: "", format: "whatsapp", body: "" }

/** The stored message templates: list, editor and a preview filled with made-up values. */
export function MessageTemplates() {
    const api = useSettingsApi()
    const client = useQueryClient()
    const templates = useQuery({ queryKey: queryKeys.settings.messageTemplates, queryFn: api.messageTemplates })
    const [draft, setDraft] = useState<Draft | null>(null)
    const [confirmDelete, setConfirmDelete] = useState(false)
    const bodyRef = useRef<HTMLTextAreaElement>(null)

    const open = (next: Draft | null) => {
        setDraft(next)
        setConfirmDelete(false)
    }
    const done = (message: string) => {
        toast.success(message)
        open(null)
        void client.invalidateQueries({ queryKey: queryKeys.settings.messageTemplates })
    }
    const fail = (fallback: string) => (e: unknown) => toast.error(e instanceof Error ? e.message : fallback)

    const save = useMutation({
        mutationFn: ({ id, ...body }: Draft) => (id === null ? api.createMessageTemplate(body) : api.updateMessageTemplate(id, body)),
        onSuccess: () => done("Template saved"),
        onError: fail("Couldn't save the template."),
    })
    const remove = useMutation({
        mutationFn: api.deleteMessageTemplate,
        onSuccess: () => done("Template deleted"),
        onError: fail("Couldn't delete the template."),
    })
    const busy = save.isPending || remove.isPending

    const insert = (key: MessagePlaceholder) => {
        if (!draft) return
        const token = `{{${key}}}`
        const box = bodyRef.current
        const start = box?.selectionStart ?? draft.body.length
        const end = box?.selectionEnd ?? start
        setDraft({ ...draft, body: draft.body.slice(0, start) + token + draft.body.slice(end) })
        requestAnimationFrame(() => {
            box?.focus()
            box?.setSelectionRange(start + token.length, start + token.length)
        })
    }

    const unknown = draft ? unknownPlaceholders(draft.body) : []
    const valid = draft ? MessageTemplateInputSchema.safeParse(draft).success : false
    const edit = (t: MessageTemplate) => open({ id: t.id, name: t.name, format: t.format, body: t.body })

    return (
        <div className="space-y-3">
            {templates.isError ? (
                <p role="alert" className="text-destructive text-sm">Couldn&apos;t load the templates. Try again in a moment.</p>
            ) : templates.isPending ? (
                <p className="text-muted-foreground text-sm">Loading…</p>
            ) : templates.data.length === 0 ? (
                <p className="text-muted-foreground text-sm">No templates yet.</p>
            ) : (
                <ul className="divide-y text-sm">
                    {templates.data.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                            <span className="flex min-w-0 flex-wrap items-center gap-2">
                                <span className="font-medium break-words">{t.name}</span>
                                <Badge variant="outline">{FORMAT_LABEL[t.format]}</Badge>
                            </span>
                            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => edit(t)} aria-label={`Edit ${t.name}`}>Edit</Button>
                        </li>
                    ))}
                </ul>
            )}

            {!draft ? (
                <Button type="button" size="sm" disabled={!templates.isSuccess} onClick={() => open(NEW)}>New template</Button>
            ) : (
                <div className="space-y-3 rounded-md border p-3">
                    <p className="text-sm font-medium">{draft.id === null ? "New template" : "Edit template"}</p>
                    <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                        <div className="space-y-1.5">
                            <Label htmlFor="mt-name">Name</Label>
                            <Input id="mt-name" maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="mt-format">Format</Label>
                            <Select value={draft.format} onValueChange={(v) => setDraft({ ...draft, format: v as Draft["format"] })}>
                                <SelectTrigger id="mt-format" className="w-full"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="whatsapp">{FORMAT_LABEL.whatsapp}</SelectItem>
                                    <SelectItem value="email">{FORMAT_LABEL.email}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="mt-body">Message</Label>
                        <Textarea id="mt-body" ref={bodyRef} rows={8} maxLength={4000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-muted-foreground text-xs">Insert:</span>
                            {MESSAGE_PLACEHOLDERS.map((key) => (
                                <Button key={key} type="button" variant="outline" size="sm" onClick={() => insert(key)}>{PLACEHOLDER_LABEL[key]}</Button>
                            ))}
                        </div>
                        {unknown.length > 0 && (
                            <p role="alert" className="text-destructive text-xs">
                                Not a placeholder, so it will show as written: {unknown.map((k) => `{{${k}}}`).join(", ")}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1.5">
                        <p className="text-sm font-medium">Preview with made-up details</p>
                        <p className="bg-muted min-h-10 rounded-md p-3 text-sm break-words whitespace-pre-wrap" data-testid="mt-preview">
                            {renderMessageTemplate(draft.body, SAMPLE)}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        {draft.id === null ? <span /> : (
                            <Button type="button" variant={confirmDelete ? "destructive" : "outline"} size="sm" disabled={busy} onClick={() => (confirmDelete ? remove.mutate(draft.id!) : setConfirmDelete(true))}>
                                {confirmDelete ? "Yes, delete it" : "Delete"}
                            </Button>
                        )}
                        <span className="flex gap-2">
                            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => open(null)}>Cancel</Button>
                            <Button type="button" size="sm" disabled={!valid || busy} onClick={() => save.mutate(draft)}>{save.isPending ? "Saving…" : "Save template"}</Button>
                        </span>
                    </div>
                </div>
            )}
        </div>
    )
}
