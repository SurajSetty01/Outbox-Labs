'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { EmailListItem } from '@/lib/types';
import { StatusChip } from '@/components/ui/StatusChip';
import { StarIcon } from '@/components/ui/Icons';

export function MailRow({ email }: { email: EmailListItem }) {
  const router = useRouter();
  const [starred, setStarred] = useState(false);

  const recipient = email.recipientName?.trim() || email.recipientEmail;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => router.push(`/mail/${email.id}`)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          router.push(`/mail/${email.id}`);
        }
      }}
      className="group flex h-[65px] cursor-pointer items-center border-b border-divider pl-[26px] pr-[27px] transition-colors hover:bg-[#fbfcfc]"
    >
      <span className="w-[243px] shrink-0 truncate pr-4 text-15 font-semibold text-ink">
        To: {recipient}
      </span>

      <StatusChip status={email.status} scheduledAt={email.scheduledAt} />

      <span className="ml-2 min-w-0 flex-1 truncate">
        <span className="text-15 font-semibold text-ink">{email.subject}</span>
        {email.preview ? (
          <span className="text-15 text-muted"> - {email.preview}</span>
        ) : null}
      </span>

      <button
        type="button"
        aria-label={starred ? 'Unstar' : 'Star'}
        aria-pressed={starred}
        onClick={(e) => {
          e.stopPropagation();
          setStarred((v) => !v);
        }}
        className={`ml-4 shrink-0 rounded p-1 transition-colors ${
          starred ? 'text-[#F0B429]' : 'text-[#D5D9DF] hover:text-slate'
        }`}
      >
        <StarIcon size={19} filled={starred} />
      </button>
    </div>
  );
}
