import {useCallback, useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {RefreshCw, PanelRight, ChevronRight, Monitor} from 'lucide-react';
import {Link} from 'react-router-dom';
import {DataTable} from './components/table/data-table2.tsx';
import {BaseLayout} from '@/components/layouts/base-layout';
import {SectionCards} from './components/section-cards.tsx';
import {ChartAreaInteractive} from './components/chart-area-interactive.tsx';
import {Button} from '@/components/ui/button';
import {cn} from '@/lib/utils';
import {Separator} from '@/components/ui/separator';
import {usePricingWorkbook} from '@/hooks/use-pricing-workbook.hook.ts';
import {useRetryMetalSpot} from '@/hooks/use-market-data.hook';
import {useAssistantDock} from '@/contexts/docks-context';
import {useGlobalShortcuts} from '@/hooks/use-global-shortcuts.hook';
import {useMyPreferences} from '@/api/settings.api';
import {useAuth} from '@/contexts/auth-context';
import {useUserPreference} from '@/hooks/use-user-preference.hook';
import {PricingToolsProvider, usePricingTools} from './context/pricing-tools-context';
import {PricingSettingsProvider} from './context/pricing-settings-context';
import {PricingToolsPanel} from './components/pricing-tools/pricing-tools-panel';
import {AssistantDock, AssistantToggle} from '../knowledge/components/assistant-panel';
import {useMyPermissions} from '@/api/permissions.api';
import {NotebookButton} from '@/components/notebook-button';
import {openNotebook} from '@/lib/open-notebook';
import {KeyboardShortcutsHint} from './components/keyboard-shortcuts-hint';
import {QuoteBar} from './components/quote-bar';
import {DataFreshnessIndicator} from './components/data-freshness-indicator';
import {StalePricesNotice} from './components/stale-prices-notice';
import {summarizeFetchSource} from './utils/fetch-source';
import {MarketModeBanner} from './components/market-mode-banner';
import {SpotPricesProvider} from './context/spot-prices-context';
import {ToolSpotsProvider} from './context/tool-spots-context';
import type {MetalType} from '@/lib/types';
import {features, preview} from '@/config/features';
import {Skeleton} from '@/components/ui/skeleton';
import {toast} from 'sonner';

/** Where an icon button in the header also shows its word. Narrower than that the word would cut the page title off. */
const WORD_FROM_XL = {button: "xl:w-auto xl:gap-1.5 xl:px-2.5", word: "hidden xl:inline"};
const WORD_FROM_1440 = {button: "min-[1440px]:w-auto min-[1440px]:gap-1.5 min-[1440px]:px-2", word: "hidden min-[1440px]:inline"};
const WORD_FROM_1536 = {button: "2xl:w-auto 2xl:gap-1.5 2xl:px-2.5", word: "hidden 2xl:inline"};
/** A thumb needs 44px; desktop sizes stay as they are. */
const PHONE_TAP = "phone:min-h-[44px] phone:min-w-[44px]";

export default function Page() {
    return (
        <PricingSettingsProvider>
            <PricingToolsProvider>
                <DashboardShell/>
            </PricingToolsProvider>
        </PricingSettingsProvider>
    );
}

/**
 * Owns the one usePricingWorkbook() call and the top-level flex row — main
 * content, then the Pricing Tools panel.
 */
function DashboardShell() {
    const workbook = usePricingWorkbook();
    const assistantOpen = useAssistantDock().open;

    const spotPrices = useMemo(
        () => ({
            displayPrices: workbook.displayPrices,
            marketPrices: Object.fromEntries(workbook.prices.map((p) => [p.metalType, p.priceEur])) as Partial<Record<MetalType, number>>,
            overriddenMetals: Object.keys(workbook.spotOverrides) as MetalType[],
            setSpot: workbook.handleSpotOverride,
            clearSpot: workbook.clearSpotOverride,
            freshness: workbook.freshness,
            snapshotAt: workbook.snapshotAt,
        }),
        [workbook.displayPrices, workbook.prices, workbook.spotOverrides, workbook.handleSpotOverride, workbook.clearSpotOverride, workbook.freshness, workbook.snapshotAt],
    );

    return (
        <SpotPricesProvider value={spotPrices}>
            <ToolSpotsProvider>
            <div className="flex h-svh flex-col overflow-hidden">
                <MarketModeBanner/>
                {/* Behind `preview.v12` the layout hosts the assistant, so no gap may be left beside it for the closed tools panel. */}
                <div className={cn("flex min-h-0 flex-1 items-stretch gap-4 overflow-hidden", preview.v12 && assistantOpen && "gap-0")}>
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                        <PricingWorkbookPage workbook={workbook}/>
                    </div>
                    <PricingToolsPanel/>
                    {!preview.v12 && <AssistantDock/>}
                </div>
            </div>
            </ToolSpotsProvider>
        </SpotPricesProvider>
    );
}

function PricingWorkbookPage({workbook}: { workbook: ReturnType<typeof usePricingWorkbook> }) {
    const {
        products,
        historicSpot,
        metalCards,
        isStale,
        freshness,
        snapshotAt,
        lastFetchAt,
        autoRefreshPaused,
        refresh,
        refreshing,
        selectedMetal,
        setSelectedMetal,
        toggleSelectedMetal,
        handleSpotOverride,
        clearSpotOverride,
        clearAllSpotOverrides,
        spotOverrides,
        freezeSpot,
        loading,
        error,
        feedStatus,
        prices,
    } = workbook;
    const { open: toolsOpen, toggleOpen: toggleTools, flipTransactionType, focusTradeQuantity, clearSelection, rowSelection, setRowSelection } = usePricingTools();
    const { isAdmin } = useAuth();
    const { can } = useMyPermissions();
    const canUseNotebook = can('page.notebook');
    const retryMetal = useRetryMetalSpot();
    // Picking a metal clears the table's search (v01), so the table is told of each pick, the current metal included.
    const [metalPicks, setMetalPicks] = useState(0);
    const countPick = () => setMetalPicks((n) => n + 1);
    const assistant = useAssistantDock();
    const navigate = useNavigate();
    const [graphVisible, setGraphVisible] = useUserPreference(
        'chart-visible',
        // v08: closed until asked for. A choice already stored on this browser wins either way.
        !preview.v08 && (!features.redesign || window.innerHeight >= 900),
    );

    // Ctrl+Z: back to a clean slate — every frozen spot resumes live, every ticked row is unticked.
    const resetAll = useCallback(() => {
        if (!features.redesign) {
            clearAllSpotOverrides();
            clearSelection();
            return;
        }
        // The redesign makes the reset reversible: what was held and ticked is kept for the Undo on the toast.
        const heldBefore = { ...spotOverrides };
        const ticksBefore = { ...rowSelection };
        clearAllSpotOverrides();
        clearSelection();
        toast('Session reset: spots resumed, rows cleared', {
            duration: 6000,
            action: {
                label: 'Undo',
                onClick: () => {
                    (Object.entries(heldBefore) as [MetalType, number][]).forEach(([metal, value]) => handleSpotOverride(metal, value));
                    setRowSelection(ticksBefore);
                },
            },
        });
    }, [clearAllSpotOverrides, clearSelection, spotOverrides, rowSelection, handleSpotOverride, setRowSelection]);

    // With the assistant showing in the tools slot, "tools" means "bring the tools back".
    const toggleToolsPanel = () => {
        if (assistant.open) {
            assistant.close();
            if (!toolsOpen) toggleTools();
        } else toggleTools();
    };

    const { prefs, loaded: prefsLoaded, save: savePrefs } = useMyPreferences();
    useGlobalShortcuts({
        onToggleTools: toggleToolsPanel,
        onToggleChart: () => setGraphVisible((v) => !v),
        onOpenAdmin: isAdmin ? () => navigate('/admin') : undefined,
        onOpenNotebook: canUseNotebook ? openNotebook : undefined,
        onSelectMetal: (metal) => {
            countPick();
            setSelectedMetal(metal);
        },
        onFlipTransaction: flipTransactionType,
        onFocusQuantity: focusTradeQuantity,
        onResetAll: resetAll,
        // A person's Settings; true (as before) without the preview flag, where preferences are never loaded.
        singleKeys: prefs.singleKeyShortcuts,
    });

    // A panel beside the table takes the header's room: these words then wait for a wider screen.
    // The shared tools (v12) add two buttons to this header, so each step is one size wider with them.
    const headerWords = toolsOpen || assistant.open ? (preview.v12 ? WORD_FROM_1536 : WORD_FROM_1440) : (preview.v12 ? WORD_FROM_1440 : WORD_FROM_XL);

    const productsArr = Array.isArray(products) ? products : [];

    const fetchSource = summarizeFetchSource(metalCards);
    // Nothing from the service yet: placeholders while it is asked, a plain line once it has not delivered.
    const cardsLoading = loading && prices.length === 0;
    const noSpotPrices = !loading && prices.length === 0;

    return (
        <BaseLayout
            fillViewport
            notebookShortcut
            title="Pricing Workbook"
            showLogo
            headerActions={() => (
                <>
                    {/* One cluster for price status: how fresh, why to worry, and the fix. Day/night, theme editor and sign-out live in the sidebar's user menu; the chart's collapse control lives on the chart. */}
                    <DataFreshnessIndicator
                        freshness={freshness}
                        snapshotAt={snapshotAt}
                        lastFetchAt={lastFetchAt}
                        fetchSource={fetchSource}
                        autoRefreshPaused={autoRefreshPaused}
                        feedStatus={feedStatus}
                    />
                    {isStale && <StalePricesNotice freshness={freshness} snapshotAt={snapshotAt} />}
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={() => refresh()}
                        disabled={refreshing}
                        className={cn("cursor-pointer", PHONE_TAP, headerWords.button)}
                        title="Refresh spot prices"
                        aria-label="Refresh spot prices"
                    >
                        <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}/>
                        <span className={headerWords.word}>Refresh</span>
                    </Button>
                    <Button asChild variant="outline" size="icon" className={cn("cursor-pointer", PHONE_TAP, headerWords.button)} title="Open the price board (full screen, live prices)" aria-label="Open the price board">
                        <Link to="/board"><Monitor className="h-4 w-4"/><span className={headerWords.word}>Price board</span></Link>
                    </Button>
                    {!features.redesign && <Separator orientation="vertical" className="mx-1 hidden data-[orientation=vertical]:h-5 sm:block"/>}
                    {/* Next to the product table so prices can be asked for while looking at them; the assistant quotes the same spot the table does. */}
                    {!preview.v12 && <AssistantToggle/>}
                    {!preview.v12 && <NotebookButton shortcut/>}
                    <Button
                        variant={toolsOpen && !assistant.open ? "default" : "outline"}
                        size="icon"
                        className={cn("cursor-pointer", PHONE_TAP, headerWords.button)}
                        title="Toggle pricing tools panel (t)"
                        aria-label="Toggle pricing tools panel"
                        onClick={toggleToolsPanel}
                    >
                        <PanelRight className="h-4 w-4"/>
                        <span className={headerWords.word}>Tools</span>
                    </Button>
                </>
            )}
        >
            {/* ── Cards + chart — fixed in place, never scroll (on a phone the whole page scrolls instead, see the phone variant). */}
            <div className="bg-background shrink-0 pt-4 pb-4">
                <div className={cn("px-4 lg:px-6", features.redesign && "@container")}>
                    <div className={cn("grid grid-cols-2 gap-3", features.redesign ? "@xl:grid-cols-4" : "lg:grid-cols-4")}>
                        {cardsLoading && (
                            Array.from({length: 4}, (_, i) => (
                                <div key={i} aria-hidden data-card-skeleton className="bg-card-raised border-border flex flex-col gap-2 rounded-xl border-2 px-3 py-3">
                                    <Skeleton className="h-2.5 w-2/5"/>
                                    <Skeleton className="h-4 w-3/5"/>
                                </div>
                            ))
                        )}
                        {!cardsLoading && metalCards.map((card) => (
                            <SectionCards
                                key={card.metal}
                                data={card}
                                active={selectedMetal === card.metal}
                                onClick={() => {
                                    countPick();
                                    toggleSelectedMetal(card.metal);
                                }}
                                onValueChange={(value) => handleSpotOverride(card.metal, value)}
                                onFreeze={() => freezeSpot(card.metal)}
                                onClearOverride={() => clearSpotOverride(card.metal)}
                                onRetry={isAdmin ? () => retryMetal.mutate(card.metal) : undefined}
                                retrying={retryMetal.isPending && retryMetal.variables === card.metal}
                            />
                        ))}
                    </div>
                    {noSpotPrices && (
                        <p role="status" className="text-muted-foreground mt-2 text-sm">
                            No spot prices to show. Click refresh, or type a spot on a card.
                        </p>
                    )}

                    {graphVisible ? (
                        <div className="mt-4 h-[clamp(140px,26vh,320px)]">
                            {historicSpot.length > 0 ? (
                                <ChartAreaInteractive
                                    data={historicSpot}
                                    selectedMetal={selectedMetal}
                                    onCollapse={() => setGraphVisible(false)}
                                />
                            ) : loading ? (
                                <Skeleton aria-hidden data-chart-skeleton className="h-full w-full rounded-xl"/>
                            ) : (
                                <p className="text-muted-foreground text-sm">
                                    {error || feedStatus === 'offline' ? 'Price history could not be loaded' : 'No historic market data available'}
                                </p>
                            )}
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setGraphVisible(true)}
                            title="Show the price chart (g)"
                            className="text-muted-foreground hover:text-foreground hover:bg-muted/50 focus-visible:ring-ring/50 mt-3 flex w-full cursor-pointer items-center gap-1.5 rounded-md border border-dashed px-3 py-1.5 text-sm outline-none focus-visible:ring-[3px]"
                        >
                            <ChevronRight className="size-4"/>
                            Spot price history
                        </button>
                    )}
                </div>
            </div>

            {/* ── Table — the only thing that scrolls; its own column
                header stays pinned to the top of that scroll area. A min
                height keeps it from being fully crushed by the cards/chart
                block above on a very short window. ────────────────────── */}
            <div className="@container/main phone:min-h-0 phone:flex-none phone:overflow-visible flex min-h-[180px] flex-1 flex-col overflow-hidden">
                <DataTable
                    data={productsArr}
                    activeMetal={selectedMetal}
                    metalPicks={metalPicks}
                    onActiveMetalChange={setSelectedMetal}
                    detailLevel={preview.v08 ? { value: prefs.detail, ready: prefsLoaded, onChange: (detail) => savePrefs({ detail }) } : undefined}
                    isLoading={loading}
                    hasError={Boolean(error) || (feedStatus === 'offline' && prices.length === 0)}
                    onRetry={() => refresh()}
                />
            </div>

            <KeyboardShortcutsHint isAdmin={isAdmin} notebook={canUseNotebook}/>
            <QuoteBar/>
        </BaseLayout>
    );
}
