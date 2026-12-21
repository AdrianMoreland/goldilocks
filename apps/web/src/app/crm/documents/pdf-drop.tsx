import { useRef, useState, type DragEvent } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Takes one or more PDFs, chosen or dropped. Reading them is the caller's job. */
export function PdfDrop({ label, hint, busy, onFiles }: { label: string; hint: string; busy: boolean; onFiles: (files: File[]) => void }) {
    const input = useRef<HTMLInputElement>(null)
    const [dragging, setDragging] = useState(false)

    const take = (list: FileList | null) => {
        const files = [...(list ?? [])].filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name))
        if (files.length && !busy) onFiles(files)
    }
    const onDrop = (e: DragEvent) => {
        e.preventDefault()
        setDragging(false)
        take(e.dataTransfer.files)
    }

    return (
        <div
            onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn("flex flex-col items-center gap-2 rounded-md border border-dashed px-4 py-8 text-center", dragging ? "border-primary bg-primary/5" : "border-border")}
        >
            <input
                ref={input}
                type="file"
                multiple
                accept="application/pdf,.pdf"
                className="hidden"
                aria-label={label}
                onChange={(e) => {
                    take(e.target.files)
                    e.target.value = ""
                }}
            />
            <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
                {busy ? "Reading..." : "Add PDFs"}
            </Button>
            <span className="text-muted-foreground text-xs">{hint}</span>
        </div>
    )
}
