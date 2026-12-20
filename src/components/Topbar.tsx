import type { ReactNode } from "react";
import { CalendarDays, Menu, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatTopbarDate } from "@/lib/date";
import { metaForPage, type PageId } from "@/lib/navigation";

interface TopbarProps {
  page: PageId;
  onMenu: () => void;
  onAdd: () => void;
  action?: ReactNode;
}

export function Topbar({ page, onMenu, onAdd, action }: TopbarProps) {
  const meta = metaForPage(page);

  return (
    <header className="sticky top-0 z-30 flex h-[60px] shrink-0 items-center justify-between gap-4 border-b border-line bg-white px-4 sm:px-5 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-line bg-white text-ink transition-colors hover:bg-mist focus-visible:ring-[3px] focus-visible:ring-ring/25 focus-visible:outline-none lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="size-[18px]" />
        </button>
        <div className="min-w-0">
          <h1 className="font-display truncate text-[20px] leading-tight tracking-[-0.02em] sm:text-[22px]">{meta.label}</h1>
          <p className="mt-0.5 hidden truncate text-xs text-smoke md:block">{meta.hint}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div className="hidden h-9 items-center gap-2 rounded-md border border-line bg-white px-3 text-[12px] text-smoke xl:flex">
          <CalendarDays className="size-4 text-berry" />
          {formatTopbarDate()}
        </div>
        {action ?? (
          <Button onClick={onAdd} className="h-9 gap-2 rounded-md px-3.5">
            <Plus className="size-4" strokeWidth={2.4} />
            <span className="hidden sm:inline">Add entry</span>
            <span className="sm:hidden">Add</span>
            <kbd className="ml-1 hidden rounded-sm bg-white/15 px-1.5 py-0.5 font-mono text-[10px] text-white/75 md:inline">N</kbd>
          </Button>
        )}
      </div>
    </header>
  );
}
