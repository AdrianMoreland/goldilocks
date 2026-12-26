import { useNavigate } from "react-router-dom"
import type { NotebookTodayTask } from "@goldilocks/shared-types"
import { Section, TaskText } from "@/app/notebook/today-list"
import { groupTasks } from "@/app/notebook/today-model"
import { useDay } from "@/app/notebook/use-day"
import { useTodayQuery } from "@/app/notebook/use-today"
import { Empty, Section as Card } from "@/components/section-card"
import { Skeleton } from "@/components/ui/skeleton"
import { reserveNotebookWindow } from "@/lib/open-notebook"

const SHOWN = 5

/**
 * Callbacks and to-dos due from the person's own notes. Needs `page.notebook`. Read only: ticking stays in the
 * Notebook, where a note that is open saves the tick itself and cannot undo it.
 */
export function NotebookBlock() {
    const today = useTodayQuery()
    const navigate = useNavigate()
    useDay()

    /** The note in the Notebook's own window; here in this tab if the browser blocks that. */
    const open = (noteId: number) => {
        const view = reserveNotebookWindow()
        if (view) view.show(noteId)
        else navigate(`/notebook?note=${noteId}`)
    }

    const groups = groupTasks(today.data?.tasks ?? [])
    const due = groups.carried.length + groups.today.length

    const list = (title: string, tasks: NotebookTodayTask[]) =>
        tasks.length > 0 && (
            <div>
                <Section title={title}>
                    {tasks.slice(0, SHOWN).map((task) => (
                        <li key={task.id} className="hover:bg-muted/50 flex">
                            <TaskText task={task} onOpen={() => open(task.noteId)} className="min-h-[44px] justify-center p-2" />
                        </li>
                    ))}
                </Section>
                {tasks.length > SHOWN && <p className="text-muted-foreground -mt-2 text-xs">{tasks.length - SHOWN} more in the Notebook.</p>}
            </div>
        )

    return (
        <Card title={today.data ? `Your callbacks and to-dos (${due})` : "Your callbacks and to-dos"} to="/notebook" linkText="Notebook">
            {today.isPending ? (
                <Skeleton className="h-24" />
            ) : !today.data ? (
                <p role="alert" className="text-destructive text-sm">Your to-dos could not be loaded.</p>
            ) : (
                <>
                    {today.isError && <p role="alert" className="text-destructive text-xs">Could not refresh, so this list may be out of date.</p>}
                    {due === 0 && <Empty>Nothing due today.</Empty>}
                    {list("Carried over", groups.carried)}
                    {list("Due today or with no time", groups.today)}
                    {groups.later.length > 0 && <p className="text-muted-foreground text-xs">{groups.later.length} due later, in the Notebook.</p>}
                </>
            )}
        </Card>
    )
}
