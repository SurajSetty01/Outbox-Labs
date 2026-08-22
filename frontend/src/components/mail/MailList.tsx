'use client';

import { useRouter } from 'next/navigation';
import type { EmailListItem, MailboxTab } from '@/lib/types';
import { MailRow } from './MailRow';
import { MailListSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { ClockIcon, SendIcon, AlertIcon, SearchIcon } from '@/components/ui/Icons';

interface MailListProps {
  items: EmailListItem[];
  loading: boolean;
  error: string | null;
  tab: MailboxTab;
  search: string;
  onRetry: () => void;
}

export function MailList({ items, loading, error, tab, search, onRetry }: MailListProps) {
  const router = useRouter();

  if (loading) return <MailListSkeleton rows={7} />;

  if (error) {
    return (
      <EmptyState
        icon={<AlertIcon size={24} className="text-[#D14C1A]" />}
        title="Could not load your emails"
        description={error}
        action={
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    );
  }

  if (!items.length && search) {
    return (
      <EmptyState
        icon={<SearchIcon size={24} />}
        title="No matches"
        description={`Nothing in ${tab} matches "${search}". Try a different address or subject.`}
      />
    );
  }

  if (!items.length) {
    return tab === 'scheduled' ? (
      <EmptyState
        icon={<ClockIcon size={24} />}
        title="Nothing scheduled yet"
        description="Compose an email, upload a list of leads and pick a send time. Everything you queue will show up here with its exact delivery slot."
        action={<Button onClick={() => router.push('/compose')}>Compose New Email</Button>}
      />
    ) : (
      <EmptyState
        icon={<SendIcon size={24} />}
        title="No sent emails"
        description="Once your scheduled emails go out they will appear here, along with their delivery status and Ethereal preview link."
      />
    );
  }

  return (
    <div>
      {items.map((email) => (
        <MailRow key={email.id} email={email} />
      ))}
    </div>
  );
}
