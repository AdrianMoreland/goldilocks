import { BaseLayout } from '@/components/layouts/base-layout';
import { preview } from '@/config/features';
import { pageName } from '@/config/page-names';
import { useAssistantAccess } from '@/hooks/use-assistant-access.hook';
import { AssistantDock, AssistantToggle } from './assistant-panel';
import { NotebookButton } from '@/components/notebook-button';

/** The frame every Knowledge Center page shares: the app layout plus the "Ask" button that opens the assistant (people who may not ask get neither). */
export function KnowledgeLayout({ children }: { children: React.ReactNode }) {
    const { ask } = useAssistantAccess();

    return (
        <div className="flex">
            <div className="min-w-0 flex-1">
                {/* Behind `preview.v12` the layout brings both buttons and the panel itself. */}
                <BaseLayout title={pageName('Knowledge Center')} headerActions={preview.v12 ? undefined : () => (
                    <>
                        {ask ? <AssistantToggle /> : null}
                        <NotebookButton />
                    </>
                )}>
                    {children}
                </BaseLayout>
            </div>
            {!preview.v12 && ask && <AssistantDock />}
        </div>
    );
}
