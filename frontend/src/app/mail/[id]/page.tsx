'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AuthGate } from '@/components/layout/AuthGate';
import { Avatar } from '@/components/ui/Avatar';
import { StatusChip } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthProvider';
import {
  ArrowLeftIcon,
  StarIcon,
  ArchiveIcon,
  TrashIcon,
  AlertIcon,
  ChevronDownIcon,
} from '@/components/ui/Icons';
import { api, ApiError } from '@/lib/api';
import type { EmailDetail } from '@/lib/types';
import { formatMailTimestamp, formatRelativeToNow, formatDuration } from '@/lib/format';

export default function MailPage() {
  return (
    <AuthGate>
      <MailDetail />
    </AuthGate>
  );
}

function MailDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();

  const [email, setEmail] = useState<EmailDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [starred, setStarred] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    try {
      const { email: found } = await api.email(id);
      setEmail(found);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.isUnauthorized) return;
      setError(err instanceof Error ? err.message : 'Could not load this email');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const cancel = async () => {
    if (!email) return;
    setCancelling(true);
    try {
      await api.cancelEmail(email.id);
      toast.success('Email cancelled — it will not be sent.');
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not cancel that email');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <DetailSkeleton onBack={() => router.push('/')} />;

  if (error || !email) {
    return (
      <div className="min-h-screen bg-white">
        <DetailHeader title="Email" onBack={() => router.push('/')} />
        <EmptyState
          icon={<AlertIcon size={24} className="text-[#D14C1A]" />}
          title="Could not open this email"
          description={error ?? 'It may have been removed.'}
          action={
            <Button variant="outline" onClick={() => router.push('/')}>
              Back to dashboard
            </Button>
          }
        />
      </div>
    );
  }

  const isPending = ['SCHEDULED', 'QUEUED', 'PROCESSING'].includes(email.status);
  const timestamp = email.sentAt ?? email.scheduledAt;

  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex w-full max-w-[1600px] items-center gap-3 px-6 lg:px-10 pb-3 pt-5">
        <button
          type="button"
          onClick={() => router.push('/')}
          aria-label="Back to dashboard"
          className="rounded-lg p-1 text-ink transition-colors hover:bg-surface"
        >
          <ArrowLeftIcon size={20} />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-22 text-ink">{email.subject}</h1>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label={starred ? 'Unstar' : 'Star'}
            onClick={() => setStarred((v) => !v)}
            className={`rounded-lg p-2 transition-colors hover:bg-surface ${
              starred ? 'text-[#F0B429]' : 'text-muted'
            }`}
          >
            <StarIcon size={19} filled={starred} />
          </button>
          <button
            type="button"
            aria-label="Archive"
            onClick={() => toast.info('Archiving is not part of this build.')}
            className="rounded-lg p-2 text-muted transition-colors hover:bg-surface"
          >
            <ArchiveIcon size={19} />
          </button>
          <button
            type="button"
            aria-label={isPending ? 'Cancel this scheduled email' : 'Delete'}
            disabled={cancelling || !isPending}
            onClick={() => void cancel()}
            title={isPending ? 'Cancel this scheduled email' : 'Already sent'}
            className="rounded-lg p-2 text-muted transition-colors hover:bg-surface disabled:opacity-40"
          >
            <TrashIcon size={19} />
          </button>
          <span className="mx-2 h-6 w-px bg-hairline" />
          <Avatar name={user?.name ?? 'You'} src={user?.avatarUrl} size={32} />
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1600px] px-6 lg:px-10 pb-16 pt-4">
        <div className="flex items-start gap-4">
          <Avatar name={email.fromName} size={40} />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-15 font-bold text-ink">{email.fromName}</span>
              <span className="text-13 text-muted-2">&lt;{email.fromEmail}&gt;</span>
              <span className="ml-auto shrink-0 text-13 text-muted-2">
                {formatMailTimestamp(timestamp)}
              </span>
            </div>

            <div className="mt-1 flex items-center gap-1.5 text-13 text-muted-2">
              to {email.recipientName?.trim() || email.recipientEmail}
              <ChevronDownIcon size={14} className="text-muted" />
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <StatusChip status={email.status} scheduledAt={email.scheduledAt} />

          {isPending ? (
            <span className="text-13 text-muted-2">
              Sending {formatRelativeToNow(email.scheduledAt)} · one email every{' '}
              {formatDuration(email.delayBetweenMs)} · {email.hourlyLimit.toLocaleString()}/hour
            </span>
          ) : null}

          {email.rescheduleCount > 0 ? (
            <span className="rounded-pill bg-warn-bg px-2.5 py-1 text-11 font-medium text-warn-fg">
              Deferred {email.rescheduleCount}× by the hourly limit
            </span>
          ) : null}

          {email.previewUrl ? (
            <a
              href={email.previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-13 font-medium text-brand underline underline-offset-2 hover:opacity-80"
            >
              View on Ethereal
            </a>
          ) : null}
        </div>

        {email.status === 'FAILED' && email.lastError ? (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#FEC6C0] bg-[#FEF3F2] px-4 py-3 text-13 text-[#B42318]">
            <AlertIcon size={16} className="mt-0.5 shrink-0" />
            <span>
              Delivery failed after {email.attempts} attempt{email.attempts === 1 ? '' : 's'}:{' '}
              {email.lastError}
            </span>
          </div>
        ) : null}

        <article
          className="email-body mt-6"
          dangerouslySetInnerHTML={{ __html: email.bodyHtml }}
        />
      </div>
    </div>
  );
}

function DetailHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="flex items-center gap-3 px-5 pb-3 pt-5">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to dashboard"
        className="rounded-lg p-1 text-ink transition-colors hover:bg-surface"
      >
        <ArrowLeftIcon size={20} />
      </button>
      <h1 className="text-22 text-ink">{title}</h1>
    </header>
  );
}

function DetailSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex w-full max-w-[1600px] items-center gap-3 px-6 lg:px-10 pb-3 pt-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to dashboard"
          className="rounded-lg p-1 text-ink"
        >
          <ArrowLeftIcon size={20} />
        </button>
        <Skeleton className="h-6 w-[380px] max-w-[60%]" />
      </header>

      <div className="mx-auto max-w-[1130px] px-5 pt-4" aria-busy="true">
        <div className="flex items-start gap-4">
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-72" />
            <Skeleton className="h-3.5 w-40" />
          </div>
        </div>
        <div className="mt-8 space-y-3">
          <Skeleton className="h-4 w-[42%]" />
          <Skeleton className="h-4 w-[68%]" />
          <Skeleton className="h-4 w-[55%]" />
          <Skeleton className="h-4 w-[30%]" />
        </div>
      </div>
    </div>
  );
}
