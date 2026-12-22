import { BaseLayout } from '@/components/layouts/base-layout';
import { useAssistantAccess } from '@/hooks/use-assistant-access.hook';
import { AssistantDock, AssistantToggle } from './assistant-panel';
import { NotebookButton } from '@/components/notebook-button';

/** The frame every Knowledge Center page shares: the app layout plus the "Ask" button that opens the assistant (people who may not ask get neither). */
export function KnowledgeLayout({ children }: { children: React.ReactNode }) {
    const { ask } = useAssistantAccess();

    return (
        <div className="flex">
            <div className="min-w-0 flex-1">
                <BaseLayout title="Knowledge Center" headerActions={() => (
                    <>
                        {ask ? <AssistantToggle /> : null}
                        <NotebookButton />
                    </>
                )}>
                    {children}
                </BaseLayout>
            </div>
            {ask && <AssistantDock />}
        </div>
    );
}
