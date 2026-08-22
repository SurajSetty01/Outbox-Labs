'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthGate } from '@/components/layout/AuthGate';
import { RecipientInput, type Recipient } from '@/components/compose/RecipientInput';
import { SendLaterPopover } from '@/components/compose/SendLaterPopover';
import { RichTextEditor } from '@/components/compose/RichTextEditor';
import { useToast } from '@/components/ui/Toast';
import { Spinner } from '@/components/ui/Spinner';
import {
  ArrowLeftIcon,
  ClockIcon,
  PaperclipIcon,
  ChevronDownIcon,
} from '@/components/ui/Icons';
import { api, ApiError } from '@/lib/api';
import type { Sender, SenderDefaults } from '@/lib/types';
import { formatMailTimestamp, pluralise } from '@/lib/format';

export default function ComposePage() {
  return (
    <AuthGate>
      <Compose />
    </AuthGate>
  );
}

function Compose() {
  const router = useRouter();
  const toast = useToast();

  const [senders, setSenders] = useState<Sender[]>([]);
  const [defaults, setDefaults] = useState<SenderDefaults | null>(null);
  const [senderId, setSenderId] = useState('');

  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [subject, setSubject] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [bodyText, setBodyText] = useState('');

  const [delaySeconds, setDelaySeconds] = useState('');
  const [hourlyLimit, setHourlyLimit] = useState('');

  const [startAt, setStartAt] = useState<Date | null>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .senders()
      .then(({ items, defaults: d }) => {
        setSenders(items);
        setDefaults(d);
        setSenderId((current) => current || items[0]?.id || '');
        setDelaySeconds((current) => current || String(Math.round(d.minDelayBetweenEmailsMs / 1000)));
        setHourlyLimit((current) => current || String(d.perSenderHourlyLimit));
      })
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : 'Could not load senders'),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeSender = useMemo(
    () => senders.find((s) => s.id === senderId) ?? senders[0],
    [senders, senderId],
  );

  const canSubmit =
    recipients.length > 0 && subject.trim().length > 0 && bodyText.trim().length > 0;

  const schedule = async () => {
    if (!canSubmit) {
      if (!recipients.length) toast.error('Add at least one recipient.');
      else if (!subject.trim()) toast.error('Add a subject.');
      else toast.error('Write the email body before scheduling.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.schedule(
        {
          senderId: senderId || undefined,
          subject: subject.trim(),
          bodyHtml,
          bodyText,
          recipients,
          startAt: (startAt ?? new Date()).toISOString(),
          delayBetweenSeconds: Number(delaySeconds) || 0,
          hourlyLimit: Number(hourlyLimit) || undefined,
        },
        `compose-${crypto.randomUUID()}`,
      );

      const { totalRecipients } = result.campaign;
      const windows = result.schedule.hourWindows;

      toast.success(
        `Scheduled ${pluralise(totalRecipients, 'email')} starting ${formatMailTimestamp(
          result.schedule.firstScheduledAt,
        )}${windows > 1 ? `, spread across ${windows} hourly windows` : ''}.`,
      );

      router.push('/');
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not schedule those emails.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="w-full">
        <div className="mx-auto flex h-[62px] w-full max-w-[1600px] items-center gap-3 px-6 lg:px-10 pb-2 pt-4">
        <button
          type="button"
          onClick={() => router.push('/')}
          aria-label="Back to dashboard"
          className="rounded-lg p-1 text-ink transition-colors hover:bg-surface"
        >
          <ArrowLeftIcon size={20} />
        </button>
        <h1 className="text-17 text-ink">Compose New Email</h1>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            aria-label="Attach a file"
            title="Attachments are not supported in this build"
            disabled
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg text-brand disabled:opacity-45"
          >
            <PaperclipIcon size={18} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setPopoverOpen((v) => !v)}
              aria-label="Schedule send time"
              aria-expanded={popoverOpen}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                startAt ? 'bg-brand-tint text-brand' : 'text-brand hover:bg-surface'
              }`}
            >
              <ClockIcon size={18} />
            </button>

            {popoverOpen ? (
              <SendLaterPopover
                value={startAt}
                onApply={(next) => {
                  setStartAt(next);
                  if (next) toast.info(`Sending will start ${formatMailTimestamp(next.toISOString())}`);
                }}
                onClose={() => setPopoverOpen(false)}
              />
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => void schedule()}
            disabled={submitting}
            className="ml-1.5 inline-flex h-[30px] items-center gap-2 rounded-pill border border-brand bg-white px-5 text-13 font-medium text-brand transition-colors hover:bg-brand-tint/60 disabled:opacity-60"
          >
            {submitting ? <Spinner size={14} /> : null}
            {startAt ? 'Send Later' : 'Send'}
          </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-6 lg:px-10 pb-8">
        <Row label="From">
          <div className="relative inline-flex">
            <select
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
              aria-label="Send from"
              className="h-[27px] w-full appearance-none rounded-md bg-surface-alt pl-3 pr-8 text-13 text-ink outline-none"
            >
              {senders.length === 0 ? <option value="">Loading senders…</option> : null}
              {senders.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fromEmail}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              size={14}
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate"
            />
          </div>
        </Row>

        <Row label="To" bordered height={37}>
          <RecipientInput value={recipients} onChange={setRecipients} />
        </Row>

        <Row label="Subject" bordered height={39}>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            aria-label="Subject"
            className="h-8 w-full bg-transparent text-15 text-ink outline-none placeholder:text-muted-3"
          />
        </Row>

        <div className="flex h-[44px] flex-wrap items-center gap-x-3 gap-y-2">
          <label className="flex items-center gap-2.5 text-13 text-ink">
            Delay between 2 emails
            <input
              type="number"
              min={0}
              value={delaySeconds}
              onChange={(e) => setDelaySeconds(e.target.value)}
              placeholder="00"
              aria-label="Delay between two emails, in seconds"
              className="h-7 w-12 rounded-md border border-hairline bg-white px-2 text-center text-13 text-ink outline-none placeholder:text-muted-3"
            />
          </label>

          <label className="ml-2 flex items-center gap-2.5 text-13 text-ink">
            Hourly Limit
            <input
              type="number"
              min={1}
              value={hourlyLimit}
              onChange={(e) => setHourlyLimit(e.target.value)}
              placeholder="00"
              aria-label="Maximum emails per hour"
              className="h-7 w-12 rounded-md border border-hairline bg-white px-2 text-center text-13 text-ink outline-none placeholder:text-muted-3"
            />
          </label>
        </div>

        <div className="flex min-h-0 flex-1 flex-col pt-[8px]">
          <RichTextEditor
            html={bodyHtml}
            onChange={(html, text) => {
              setBodyHtml(html);
              setBodyText(text);
            }}
          />
        </div>

        <ScheduleSummary
          recipientCount={recipients.length}
          delaySeconds={Number(delaySeconds) || 0}
          hourlyLimit={Number(hourlyLimit) || defaults?.perSenderHourlyLimit || 0}
          startAt={startAt}
          senderEmail={activeSender?.fromEmail}
        />
      </div>
    </div>
  );
}

function Row({
  label,
  children,
  bordered = false,
  height = 40,
}: {
  label: string;
  children: React.ReactNode;
  bordered?: boolean;
  height?: number;
}) {
  return (
    <div
      style={{ minHeight: height }}
      className={`flex items-center gap-4 ${bordered ? 'border-b border-hairline' : ''}`}
    >
      <span className="w-[52px] shrink-0 text-13 font-medium text-ink">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function ScheduleSummary({
  recipientCount,
  delaySeconds,
  hourlyLimit,
  startAt,
  senderEmail,
}: {
  recipientCount: number;
  delaySeconds: number;
  hourlyLimit: number;
  startAt: Date | null;
  senderEmail?: string;
}) {
  if (!recipientCount) return null;

  const start = startAt ?? new Date();
  const perHourCap = hourlyLimit > 0 ? hourlyLimit : recipientCount;
  const hoursNeeded = Math.max(1, Math.ceil(recipientCount / perHourCap));
  const spanMs = Math.max((recipientCount - 1) * delaySeconds * 1000, 0);
  const finish = new Date(
    start.getTime() + Math.max(spanMs, (hoursNeeded - 1) * 3_600_000),
  );

  return (
    <div className="mt-4 rounded-lg bg-surface px-4 py-3 text-13 leading-[20px] text-muted-2">
      <span className="font-medium text-ink">{pluralise(recipientCount, 'recipient')}</span>{' '}
      queued from <span className="font-medium text-ink">{senderEmail ?? 'your sender'}</span>,
      one every {delaySeconds || 0}s, capped at {perHourCap.toLocaleString()}/hour.
      <br />
      First send {formatMailTimestamp(start.toISOString())} · last send around{' '}
      {formatMailTimestamp(finish.toISOString())}
      {hoursNeeded > 1 ? ` (${hoursNeeded} hourly windows)` : ''}.
    </div>
  );
}
