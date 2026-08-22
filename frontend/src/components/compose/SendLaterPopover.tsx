'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarIcon } from '@/components/ui/Icons';
import { toDatetimeLocalValue, fromDatetimeLocalValue, tomorrowAt } from '@/lib/format';

interface SendLaterPopoverProps {
  value: Date | null;
  onApply: (value: Date | null) => void;
  onClose: () => void;
}

export function SendLaterPopover({ value, onApply, onClose }: SendLaterPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Date | null>(value);

  const quickPicks = useMemo(
    () => [
      { label: 'Tomorrow', date: tomorrowAt(9) },
      { label: 'Tomorrow, 10:00 AM', date: tomorrowAt(10) },
      { label: 'Tomorrow, 11:00 AM', date: tomorrowAt(11) },
      { label: 'Tomorrow, 3:00 PM', date: tomorrowAt(15) },
    ],
    [],
  );

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const isSelected = (d: Date) => draft?.getTime() === d.getTime();

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Send later"
      className="absolute right-0 top-[42px] z-40 w-[230px] animate-fade-in rounded-lg border border-hairline bg-white shadow-popover"
    >
      <div className="px-4 pb-3 pt-3.5">
        <p className="text-15 font-semibold text-ink">Send Later</p>
      </div>

      <label className="flex cursor-pointer items-center gap-2 px-4 pb-3">
        <input
          type="datetime-local"
          value={draft ? toDatetimeLocalValue(draft) : ''}
          min={toDatetimeLocalValue(new Date())}
          onChange={(e) => setDraft(fromDatetimeLocalValue(e.target.value))}
          aria-label="Pick date and time"
          className="w-full bg-transparent text-13 text-ink outline-none [color-scheme:light] placeholder:text-muted-3"
        />
        <CalendarIcon size={16} className="shrink-0 text-muted" />
      </label>

      <div className="h-px bg-hairline" />

      <div className="py-1.5">
        {quickPicks.map((pick) => (
          <button
            key={pick.label}
            type="button"
            onClick={() => setDraft(pick.date)}
            className={`block w-full px-4 py-[7px] text-left text-13 transition-colors hover:bg-surface ${
              isSelected(pick.date) ? 'font-medium text-brand' : 'text-ink'
            }`}
          >
            {pick.label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-end gap-2 px-4 pb-3.5 pt-8">
        <button
          type="button"
          onClick={() => {
            onApply(null);
            onClose();
          }}
          className="px-2 py-1 text-13 font-medium text-ink transition-colors hover:text-muted-2"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onApply(draft);
            onClose();
          }}
          className="h-[26px] rounded-pill bg-brand-done px-4 text-13 font-medium text-white transition-colors hover:bg-brand"
        >
          Done
        </button>
      </div>
    </div>
  );
}
