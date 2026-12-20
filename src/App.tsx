import * as React from "react";
import { Plus, RotateCcw } from "lucide-react";

import { BrandMark } from "@/components/Brand";
import { GoalDialog } from "@/components/GoalDialog";
import { OverviewPage } from "@/components/pages/OverviewPage";
import { PresetDialog } from "@/components/PresetDialog";
import { Sidebar, SidebarContent } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { TransactionDialog } from "@/components/TransactionDialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { pageFromHash, type PageId } from "@/lib/navigation";
import { AppStoreProvider, useApp } from "@/lib/store";
import type { Goal, Preset, Transaction, TransactionInput } from "@/lib/types";

// The overview ships in the initial bundle; every other workspace loads on demand.
const TransactionsPage = React.lazy(() =>
  import("@/components/pages/TransactionsPage").then((module) => ({ default: module.TransactionsPage })),
);
const PresetsPage = React.lazy(() =>
  import("@/components/pages/PresetsPage").then((module) => ({ default: module.PresetsPage })),
);
const GoalsPage = React.lazy(() =>
  import("@/components/pages/GoalsPage").then((module) => ({ default: module.GoalsPage })),
);
const InsightsPage = React.lazy(() =>
  import("@/components/pages/InsightsPage").then((module) => ({ default: module.InsightsPage })),
);
const TaxStudioPage = React.lazy(() =>
  import("@/components/pages/TaxStudioPage").then((module) => ({ default: module.TaxStudioPage })),
);
const ForecastPage = React.lazy(() =>
  import("@/components/pages/ForecastPage").then((module) => ({ default: module.ForecastPage })),
);
const SettingsPage = React.lazy(() =>
  import("@/components/pages/SettingsPage").then((module) => ({ default: module.SettingsPage })),
);

function PageLoading() {
  return (
    <div className="flex min-h-[360px] items-center justify-center" role="status" aria-label="Loading page">
      <div className="size-6 animate-spin rounded-full border-2 border-border border-t-berry" />
    </div>
  );
}

interface TransactionDialogState {
  open: boolean;
  transaction: Transaction | null;
  prefill: Partial<TransactionInput> | null;
}

interface PresetDialogState {
  open: boolean;
  preset: Preset | null;
}

interface GoalDialogState {
  open: boolean;
  goal: Goal | null;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function LoadingView() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink text-white">
      <div className="flex flex-col items-center gap-4">
        <BrandMark className="size-14" />
        <div className="text-center">
          <div className="font-display text-[28px] leading-none font-bold tracking-[-0.04em]">acre</div>
          <div className="mt-2 text-xs text-white/45">Opening your ledger…</div>
        </div>
        <div className="h-1 w-32 overflow-hidden rounded-md bg-white/10">
          <div className="h-full w-1/2 animate-pulse rounded-md bg-sun" />
        </div>
      </div>
    </div>
  );
}

function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink px-6 text-white">
      <div className="flex max-w-md flex-col items-center text-center">
        <BrandMark className="size-14" />
        <h1 className="font-display mt-5 text-2xl font-semibold tracking-[-0.02em]">Acre couldn&apos;t open your ledger</h1>
        <p className="mt-2 text-sm leading-relaxed text-white/55">{message}</p>
        <Button variant="accent" className="mt-6 rounded-md" onClick={onRetry}>
          <RotateCcw className="size-4" />
          Try again
        </Button>
      </div>
    </div>
  );
}

function Shell() {
  const { snapshot, loading, error, reload } = useApp();
  const [page, setPage] = React.useState<PageId>(() => pageFromHash(window.location.hash));
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [txDialog, setTxDialog] = React.useState<TransactionDialogState>({ open: false, transaction: null, prefill: null });
  const [presetDialog, setPresetDialog] = React.useState<PresetDialogState>({ open: false, preset: null });
  const [goalDialog, setGoalDialog] = React.useState<GoalDialogState>({ open: false, goal: null });
  const mainRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    const onHashChange = () => setPage(pageFromHash(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = React.useCallback((next: PageId) => {
    setPage(next);
    if (window.location.hash !== `#/${next}`) window.location.hash = `#/${next}`;
    mainRef.current?.scrollTo({ top: 0 });
  }, []);

  const openAdd = React.useCallback((prefill?: Partial<TransactionInput>) => {
    setTxDialog({ open: true, transaction: null, prefill: prefill ?? null });
  }, []);

  const openEditTransaction = React.useCallback((transaction: Transaction) => {
    setTxDialog({ open: true, transaction, prefill: null });
  }, []);

  const openAddPreset = React.useCallback(() => {
    setPresetDialog({ open: true, preset: null });
  }, []);

  const openEditPreset = React.useCallback((preset: Preset) => {
    setPresetDialog({ open: true, preset });
  }, []);

  const openAddGoal = React.useCallback(() => {
    setGoalDialog({ open: true, goal: null });
  }, []);

  const openEditGoal = React.useCallback((goal: Goal) => {
    setGoalDialog({ open: true, goal });
  }, []);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() !== "n") return;
      if (isTypingTarget(event.target)) return;
      const openDialog = document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');
      if (openDialog) return;
      event.preventDefault();
      openAdd();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openAdd]);

  if (loading && !snapshot) return <LoadingView />;
  if (error && !snapshot) return <ErrorView message={error} onRetry={() => void reload()} />;
  if (!snapshot) return <LoadingView />;

  const handleNavigateFromSidebar = (next: PageId) => {
    navigate(next);
    setMobileNavOpen(false);
  };

  const handleAddFromSidebar = () => {
    openAdd();
    setMobileNavOpen(false);
  };

  const topbarActionClass = "h-9 gap-2 rounded-md px-3.5";
  let topbarAction: React.ReactNode;
  if (page === "transactions") {
    topbarAction = (
      <Button onClick={() => openAdd()} className={topbarActionClass}>
        <Plus className="size-4" />
        New entry
      </Button>
    );
  } else if (page === "presets") {
    topbarAction = (
      <Button onClick={openAddPreset} className={topbarActionClass}>
        <Plus className="size-4" />
        New preset
      </Button>
    );
  } else if (page === "goals") {
    topbarAction = (
      <Button onClick={openAddGoal} className={topbarActionClass}>
        <Plus className="size-4" />
        New goal
      </Button>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-fog text-foreground">
      <Sidebar snapshot={snapshot} page={page} onNavigate={handleNavigateFromSidebar} onAdd={handleAddFromSidebar} />

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent aria-describedby="mobile-nav-description">
          <SheetTitle className="sr-only">Acre navigation</SheetTitle>
          <SheetDescription id="mobile-nav-description" className="sr-only">
            Move between parts of Acre or add a new entry.
          </SheetDescription>
          <SidebarContent
            snapshot={snapshot}
            page={page}
            onNavigate={handleNavigateFromSidebar}
            onAdd={handleAddFromSidebar}
            onClose={() => setMobileNavOpen(false)}
            mobile
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar page={page} onMenu={() => setMobileNavOpen(true)} onAdd={() => openAdd()} action={topbarAction} />
        <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto">
          <React.Suspense fallback={<PageLoading />}>
            <div key={page} className="page-enter mx-auto w-full max-w-[1440px] px-4 pt-4 pb-10 sm:px-5 lg:px-6 lg:pt-5">
              {page === "overview" && (
                <OverviewPage snapshot={snapshot} onAdd={openAdd} onEditTransaction={openEditTransaction} onNavigate={navigate} />
              )}
              {page === "transactions" && (
                <TransactionsPage snapshot={snapshot} onAdd={openAdd} onEditTransaction={openEditTransaction} />
              )}
              {page === "presets" && (
                <PresetsPage
                  snapshot={snapshot}
                  onAddPreset={openAddPreset}
                  onEditPreset={openEditPreset}
                  onAddTransaction={openAdd}
                />
              )}
              {page === "goals" && <GoalsPage snapshot={snapshot} onAddGoal={openAddGoal} onEditGoal={openEditGoal} />}
              {page === "insights" && <InsightsPage snapshot={snapshot} onAdd={openAdd} />}
              {page === "tax" && <TaxStudioPage snapshot={snapshot} />}
              {page === "forecast" && <ForecastPage snapshot={snapshot} onAdd={openAdd} />}
              {page === "settings" && <SettingsPage snapshot={snapshot} />}
            </div>
          </React.Suspense>
        </main>
      </div>

      <TransactionDialog
        open={txDialog.open}
        onOpenChange={(open) => setTxDialog((current) => ({ ...current, open }))}
        transaction={txDialog.transaction}
        prefill={txDialog.prefill}
        snapshot={snapshot}
      />
      <PresetDialog
        open={presetDialog.open}
        onOpenChange={(open) => setPresetDialog((current) => ({ ...current, open }))}
        preset={presetDialog.preset}
        snapshot={snapshot}
      />
      <GoalDialog
        open={goalDialog.open}
        onOpenChange={(open) => setGoalDialog((current) => ({ ...current, open }))}
        goal={goalDialog.goal}
        snapshot={snapshot}
      />
      <Toaster />
    </div>
  );
}

export default function App() {
  return (
    <AppStoreProvider>
      <Shell />
    </AppStoreProvider>
  );
}
