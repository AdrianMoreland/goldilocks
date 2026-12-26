import type { NotebookTodayTask } from "@goldilocks/shared-types"
import { formatDue, isoToDue, TYPE_LABELS } from "./note-model"
import { openClass } from "./use-today"

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="mb-4">
            <h2 className="text-muted-foreground mb-1 text-xs font-semibold">{title}</h2>
            <ul className="border-border divide-border divide-y rounded-md border">{children}</ul>
        </section>
    )
}

/** A to-do's words, when it is due and who it is for; pressing it opens its note. */
export function TaskText({ task, done, onOpen, className }: { task: NotebookTodayTask; done?: boolean; onOpen: () => void; className?: string }) {
    const due = isoToDue(task.dueAt)
    return (
        <button type="button" className={className ? `${openClass} ${className}` : openClass} onClick={onOpen}>
            <span className={done ? "text-muted-foreground text-sm line-through" : "text-sm"}>{task.text || "Untitled to-do"}</span>
            <span className="text-muted-foreground text-xs tabular-nums">
                {[due && formatDue(due), task.noteType !== "task" && TYPE_LABELS[task.noteType], task.contactName].filter(Boolean).join(" · ")}
            </span>
        </button>
    )
}
