'use client';

import { useEffect, useRef, useState } from 'react';
import { SearchIcon, FilterIcon, RefreshIcon, CheckIcon } from '@/components/ui/Icons';
import { Spinner } from '@/components/ui/Spinner';
import type { EmailStatus, MailboxTab } from '@/lib/types';

export type StatusFilter = 'all' | EmailStatus;

interface MailToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  filter: StatusFilter;
  onFilterChange: (value: StatusFilter) => void;
  tab: MailboxTab;
  refreshing: boolean;
  onRefresh: () => void;
}

const FILTERS: Record<MailboxTab, { value: StatusFilter; label: string }[]> = {
  scheduled: [
    { value: 'all', label: 'All scheduled' },
    { value: 'SCHEDULED', label: 'Waiting' },
    { value: 'QUEUED', label: 'Queued' },
    { value: 'PROCESSING', label: 'Sending now' },
  ],
  sent: [
    { value: 'all', label: 'All sent' },
    { value: 'SENT', label: 'Delivered' },
    { value: 'FAILED', label: 'Failed' },
  ],
};

export function MailToolbar({
  search,
  onSearchChange,
  filter,
  onFilterChange,
  tab,
  refreshing,
  onRefresh,
}: MailToolbarProps) {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!popRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const options = FILTERS[tab];

  return (
    <div className="flex items-center gap-2 pb-[18px] pt-[25px]">
      <div className="relative min-w-0 flex-1">
        <SearchIcon
          size={18}
          className="pointer-events-none absolute left-[21px] top-1/2 -translate-y-1/2 text-muted-3"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search"
          aria-label="Search emails"
          className="h-search w-full rounded-field bg-surface pl-[44px] pr-4 text-15 text-ink outline-none placeholder:text-muted-3"
        />
      </div>

      <div className="relative" ref={popRef}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Filter"
          aria-expanded={open}
          className={`ml-[5px] inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
            filter === 'all' ? 'text-muted hover:bg-surface' : 'bg-brand-tint text-brand'
          }`}
        >
          <FilterIcon size={19} />
        </button>

        {open ? (
          <div className="absolute right-0 top-11 z-30 w-56 animate-fade-in overflow-hidden rounded-card border border-hairline bg-white py-1 shadow-popover">
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onFilterChange(opt.value);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-4 py-2 text-left text-13 text-ink transition-colors hover:bg-surface"
              >
                {opt.label}
                {filter === opt.value ? <CheckIcon size={15} className="text-brand" /> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onRefresh}
        aria-label="Refresh"
        disabled={refreshing}
        className="ml-[5px] inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface disabled:opacity-60"
      >
        {refreshing ? <Spinner size={18} /> : <RefreshIcon size={19} />}
      </button>
    </div>
  );
}
