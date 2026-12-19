import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAssistantDock } from '@/contexts/docks-context';
import { useAssistantAccess } from '@/hooks/use-assistant-access.hook';

/** Opens the assistant already pointed at this procedure. Shown only to people who may ask the assistant. */
export function AskCard({ slug, title }: { slug: string; title: string }) {
    const { ask } = useAssistantAccess();
    const { askAbout } = useAssistantDock();
    if (!ask) return null;

    return (
        <div className="rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles className="size-4" aria-hidden /> Ask about this procedure
            </p>
            <p className="mt-1 text-sm text-muted-foreground">Answers come only from approved SOPs, with the section cited.</p>
            <Button type="button" variant="outline" size="sm" className="mt-2 w-full bg-card" onClick={() => askAbout({ slug, title })}>
                Ask a question
            </Button>
        </div>
    );
}
