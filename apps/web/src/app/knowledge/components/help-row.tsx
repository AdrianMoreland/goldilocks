import { BookOpenText, Compass, Keyboard, Sparkles } from 'lucide-react';
import { useMyPermissions } from '@/api/permissions.api';
import { shortcutRows } from '@/app/dashboard/components/keyboard-shortcuts';
import { JargonDialog } from '@/components/jargon-help';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { preview } from '@/config/features';
import { useAuth } from '@/contexts/auth-context';
import { useAssistantDock } from '@/contexts/docks-context';
import { useAssistantAccess } from '@/hooks/use-assistant-access.hook';

/** A thumb-sized entry of the row. */
const ENTRY = 'min-h-[44px]';

/** The dialog's own close button is 16px: give it a thumb target. */
const BIG_CLOSE =
    '[&>[data-slot=dialog-close]]:top-2 [&>[data-slot=dialog-close]]:right-2 [&>[data-slot=dialog-close]]:flex [&>[data-slot=dialog-close]]:size-[44px] [&>[data-slot=dialog-close]]:items-center [&>[data-slot=dialog-close]]:justify-center';

/**
 * The ways to get unstuck, above the library (`preview.v18`). Each entry decides for itself who sees it, and a person
 * who can use none of them sees no row at all.
 */
export function HelpRow({ onStartTour }: { onStartTour?: () => void }) {
    const tour = preview.v19 ? onStartTour : undefined;
    // The tour has to be reachable with `preview.v18` off too, on its own.
    if (!preview.v18 && !tour) return null;
    return (
        // Phones hide the shortcuts entry, so a row holding nothing else goes too rather than leave a gap.
        <div role="group" aria-label="Help" className="flex flex-wrap gap-2 empty:hidden phone:has-[>[data-desktop-only]:only-child]:hidden">
            {tour && (
                <Button variant="outline" className={ENTRY} onClick={tour}>
                    <Compass aria-hidden /> Show me around
                </Button>
            )}
            {preview.v18 && (
                <>
                    <AskEntry />
                    <JargonDialog className={BIG_CLOSE}>
                        <Button variant="outline" className={ENTRY}>
                            <BookOpenText aria-hidden /> What the words mean
                        </Button>
                    </JargonDialog>
                    <ShortcutsEntry />
                </>
            )}
        </div>
    );
}

function AskEntry() {
    const { ask } = useAssistantAccess();
    const { open, toggle } = useAssistantDock();
    if (!ask) return null;
    return (
        <Button
            variant="outline"
            className={ENTRY}
            onClick={() => {
                if (!open) toggle();
            }}
        >
            <Sparkles aria-hidden /> Ask the assistant
        </Button>
    );
}

/** The Pricing screen's shortcuts: only for people who can open it, and not on phones, which have no keyboard. */
function ShortcutsEntry() {
    const { isAdmin, capabilities } = useAuth();
    const { can } = useMyPermissions();
    if (!capabilities.pricingWorkbook || !can('page.dashboard')) return null;
    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button variant="outline" data-desktop-only className={`${ENTRY} phone:hidden`}>
                    <Keyboard aria-hidden /> Keyboard shortcuts
                </Button>
            </DialogTrigger>
            <DialogContent className={`${BIG_CLOSE} max-h-[85svh] overflow-y-auto`}>
                <DialogHeader>
                    <DialogTitle>Keyboard shortcuts</DialogTitle>
                    <DialogDescription>These work on the Pricing screen.</DialogDescription>
                </DialogHeader>
                <ul className="flex flex-col gap-2 text-sm">
                    {shortcutRows(isAdmin, can('page.notebook')).map((row) => (
                        <li key={row.keys} className="flex items-center gap-3">
                            <kbd className="bg-muted min-w-24 rounded border px-1.5 py-0.5 text-center font-mono text-xs">{row.keys}</kbd>
                            <span>{row.label}</span>
                        </li>
                    ))}
                </ul>
            </DialogContent>
        </Dialog>
    );
}
