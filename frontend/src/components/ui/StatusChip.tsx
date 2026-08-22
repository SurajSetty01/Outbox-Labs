import type { EmailStatus } from '@/lib/types';
import { formatScheduleChip } from '@/lib/format';
import { ClockIcon, AlertIcon } from './Icons';

export function StatusChip({
  status,
  scheduledAt,
}: {
  status: EmailStatus;
  scheduledAt: string;
}) {
  const base =
    'inline-flex h-chip shrink-0 items-center gap-1.5 rounded-pill px-3 text-13 font-medium';

  if (status === 'SENT') {
    return <span className={`${base} bg-chip-neutral text-muted-2`}>Sent</span>;
  }

  if (status === 'FAILED') {
    return (
      <span className={`${base} bg-[#FEE4E2] text-[#B42318]`}>
        <AlertIcon size={14} />
        Failed
      </span>
    );
  }

  if (status === 'CANCELLED') {
    return <span className={`${base} bg-chip-neutral text-muted-2`}>Cancelled</span>;
  }

  return (
    <span className={`${base} bg-warn-bg text-warn-fg`}>
      <ClockIcon size={14} />
      {formatScheduleChip(scheduledAt)}
    </span>
  );
}
