'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { EmailListItem, MailboxCounts, MailboxTab } from '@/lib/types';

interface UseEmailsResult {
  items: EmailListItem[];
  counts: MailboxCounts;
  total: number;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const EMPTY_COUNTS: MailboxCounts = { scheduled: 0, sent: 0, failed: 0, cancelled: 0 };

export function useEmails(
  tab: MailboxTab,
  search: string,
  pollMs = 5_000,
): UseEmailsResult {
  const [items, setItems] = useState<EmailListItem[]>([]);
  const [counts, setCounts] = useState<MailboxCounts>(EMPTY_COUNTS);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadedKey = useRef<string>('');
  const key = `${tab}|${search}`;

  const load = useCallback(
    // background=true skips the skeleton so polling does not flash the list.
    async (background: boolean) => {
      if (background) setRefreshing(true);
      else setLoading(true);

      try {
        const [list, nextCounts] = await Promise.all([
          api.emails(tab, { search: search || undefined, pageSize: 100 }),
          api.counts(),
        ]);
        setItems(list.items);
        setTotal(list.total);
        setCounts(nextCounts);
        setError(null);
        loadedKey.current = key;
      } catch (err) {
        if (err instanceof ApiError && err.isUnauthorized) return;
        setError(err instanceof Error ? err.message : 'Could not load emails');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tab, search, key],
  );

  useEffect(() => {
    void load(loadedKey.current === key);
  }, [load, key]);

  useEffect(() => {
    if (pollMs <= 0) return;

    const tick = () => {
      if (document.visibilityState === 'visible') void load(true);
    };
    const timer = window.setInterval(tick, pollMs);

    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [load, pollMs]);

  const refresh = useCallback(() => load(true), [load]);

  return { items, counts, total, loading, refreshing, error, refresh };
}
