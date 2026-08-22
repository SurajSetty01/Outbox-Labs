'use client';

import { useMemo, useState } from 'react';
import { AuthGate } from '@/components/layout/AuthGate';
import { Sidebar } from '@/components/layout/Sidebar';
import { MailToolbar, type StatusFilter } from '@/components/mail/MailToolbar';
import { MailList } from '@/components/mail/MailList';
import { useEmails } from '@/hooks/useEmails';
import { useDebounced } from '@/hooks/useDebounced';
import type { MailboxTab } from '@/lib/types';

export default function DashboardPage() {
  return (
    <AuthGate>
      <Dashboard />
    </AuthGate>
  );
}

function Dashboard() {
  const [tab, setTab] = useState<MailboxTab>('scheduled');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');

  const debouncedSearch = useDebounced(search, 300);
  const { items, counts, loading, refreshing, error, refresh } = useEmails(
    tab,
    debouncedSearch,
  );

  const visible = useMemo(
    () => (filter === 'all' ? items : items.filter((i) => i.status === filter)),
    [items, filter],
  );

  const changeTab = (next: MailboxTab) => {
    setTab(next);
    setFilter('all'); // filter options differ per tab
  };

  return (
    <div className="flex h-screen overflow-hidden bg-white">
      <Sidebar
        activeTab={tab}
        onTabChange={changeTab}
        scheduledCount={counts.scheduled}
        sentCount={counts.sent}
      />

      <main className="flex min-w-0 flex-1 flex-col pl-[26px] pr-[19px]">
        <MailToolbar
          search={search}
          onSearchChange={setSearch}
          filter={filter}
          onFilterChange={setFilter}
          tab={tab}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
        />

        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          <MailList
            items={visible}
            loading={loading}
            error={error}
            tab={tab}
            search={debouncedSearch}
            onRetry={() => void refresh()}
          />
        </div>
      </main>
    </div>
  );
}
