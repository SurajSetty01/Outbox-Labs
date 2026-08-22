'use client';

import { useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { UploadIcon, XIcon } from '@/components/ui/Icons';
import { Spinner } from '@/components/ui/Spinner';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';

export interface Recipient {
  email: string;
  name?: string;
}

interface RecipientInputProps {
  value: Recipient[];
  onChange: (next: Recipient[]) => void;
  visibleLimit?: number;
}

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export function RecipientInput({ value, onChange, visibleLimit = 3 }: RecipientInputProps) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const commitDraft = (raw: string): boolean => {
    const candidates = raw
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!candidates.length) return true;

    const existing = new Set(value.map((r) => r.email));
    const added: Recipient[] = [];
    const rejected: string[] = [];

    for (const candidate of candidates) {
      const email = candidate.toLowerCase();
      if (!EMAIL_RE.test(email)) {
        rejected.push(candidate);
        continue;
      }
      if (existing.has(email)) continue;
      existing.add(email);
      added.push({ email });
    }

    if (added.length) onChange([...value, ...added]);
    if (rejected.length) {
      toast.error(`Not a valid email address: ${rejected.slice(0, 3).join(', ')}`);
      return false;
    }
    return true;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ' || e.key === 'Tab') {
      if (!draft.trim()) return;
      e.preventDefault();
      if (commitDraft(draft)) setDraft('');
      return;
    }
    if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  const onUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // let the same file be picked again
    if (!file) return;

    setUploading(true);
    try {
      const content = await file.text();
      const parsed = await api.parseRecipients(content);

      if (!parsed.count) {
        toast.error(`No email addresses found in ${file.name}`);
        return;
      }

      const existing = new Set(value.map((r) => r.email));
      const merged = [
        ...value,
        ...parsed.recipients.filter((r) => !existing.has(r.email)),
      ];
      onChange(merged);

      toast.success(
        `Detected ${parsed.count.toLocaleString()} email ${
          parsed.count === 1 ? 'address' : 'addresses'
        } in ${file.name}`,
      );
      if (parsed.truncated) {
        toast.info('Only the first 5,000 addresses from that file were loaded.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not read that file');
    } finally {
      setUploading(false);
    }
  };

  const shown = expanded ? value : value.slice(0, visibleLimit);
  const hidden = value.length - shown.length;

  return (
    <div className="flex w-full items-center gap-3 py-1">
      <div className="flex flex-1 flex-wrap items-center gap-1.5">
        {shown.map((r) => (
          <span
            key={r.email}
            className="inline-flex h-[22px] items-center gap-1 rounded-pill border border-brand/45 bg-brand-chip pl-2.5 pr-1.5 text-11 text-ink"
            title={r.name ? `${r.name} <${r.email}>` : r.email}
          >
            <span className="max-w-[180px] truncate">{r.email}</span>
            <button
              type="button"
              aria-label={`Remove ${r.email}`}
              onClick={() => onChange(value.filter((x) => x.email !== r.email))}
              className="rounded-full p-0.5 text-muted-2 transition-colors hover:bg-white/70 hover:text-ink"
            >
              <XIcon size={11} />
            </button>
          </span>
        ))}

        {hidden > 0 ? (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex h-[22px] items-center rounded-pill border border-brand/45 bg-brand-chip px-2.5 text-11 text-ink transition-colors hover:bg-brand-tint"
          >
            +{hidden}
          </button>
        ) : null}

        {expanded && value.length > visibleLimit ? (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="text-11 text-muted underline underline-offset-2 hover:text-slate"
          >
            show less
          </button>
        ) : null}

        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => {
            if (draft.trim() && commitDraft(draft)) setDraft('');
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text');
            if (/[,;\s]/.test(text.trim())) {
              e.preventDefault();
              if (commitDraft(text)) setDraft('');
            }
          }}
          placeholder={value.length ? '' : 'recipient@example.com'}
          aria-label="Recipients"
          className="h-[22px] min-w-[60px] flex-1 basis-0 bg-transparent text-15 text-ink outline-none focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-muted-3"
        />
      </div>

      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="inline-flex shrink-0 items-center gap-1.5 text-13 font-medium text-brand transition-opacity hover:opacity-80 disabled:opacity-60"
      >
        {uploading ? <Spinner size={14} /> : <UploadIcon size={15} />}
        Upload List
      </button>

      <input
        ref={fileRef}
        type="file"
        accept=".csv,.txt,text/csv,text/plain"
        onChange={onUpload}
        className="hidden"
      />
    </div>
  );
}
