'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { Avatar } from '@/components/ui/Avatar';
import { LogoOnb, ClockIcon, SendIcon, ChevronDownIcon } from '@/components/ui/Icons';
import type { MailboxTab } from '@/lib/types';

interface SidebarProps {
  activeTab: MailboxTab;
  onTabChange: (tab: MailboxTab) => void;
  scheduledCount: number;
  sentCount: number;
}

export function Sidebar({
  activeTab,
  onTabChange,
  scheduledCount,
  sentCount,
}: SidebarProps) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const onPointerDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <aside className="flex w-sidebar shrink-0 flex-col bg-white">
      <div className="px-6 pb-[11px] pt-[25px]">
        <Link href="/" aria-label="ONB home" className="block w-fit">
          <LogoOnb height={34} className="block text-[#1E1E1E]" />
        </Link>
      </div>

      <div className="px-[11px]">
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-16 w-full items-center gap-3 rounded-card bg-surface pl-[11px] pr-3 text-left transition-colors hover:bg-[#eef2f0]"
          >
            <Avatar name={user?.name ?? 'User'} src={user?.avatarUrl} size={40} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-15 font-semibold leading-5 text-ink">
                {user?.name ?? 'Signed out'}
              </span>
              <span className="block truncate text-12 leading-4 text-muted-3">
                {user?.email ?? ''}
              </span>
            </span>
            <ChevronDownIcon
              size={18}
              className={`shrink-0 text-slate transition-transform ${menuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              className="absolute left-0 right-0 top-[68px] z-30 animate-fade-in overflow-hidden rounded-card border border-hairline bg-white py-1 shadow-popover"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  void logout();
                }}
                className="w-full px-4 py-2.5 text-left text-15 text-ink transition-colors hover:bg-surface"
              >
                Logout
              </button>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => router.push('/compose')}
          className="mt-[12px] h-compose w-full rounded-field border border-brand bg-white text-15 font-medium text-brand transition-colors hover:bg-brand-tint/60 active:bg-brand-tint"
        >
          Compose
        </button>

        <p className="mb-1.5 mt-[28px] pl-[18px] text-11 font-medium uppercase tracking-[0.08em] text-muted">
          Core
        </p>

        <nav className="flex flex-col gap-0.5">
          <NavItem
            icon={<ClockIcon size={18} />}
            label="Scheduled"
            count={scheduledCount}
            active={activeTab === 'scheduled'}
            onClick={() => onTabChange('scheduled')}
          />
          <NavItem
            icon={<SendIcon size={18} />}
            label="Sent"
            count={sentCount}
            active={activeTab === 'sent'}
            onClick={() => onTabChange('sent')}
          />
        </nav>
      </div>
    </aside>
  );
}

interface NavItemProps {
  icon: React.ReactNode;
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}

function NavItem({ icon, label, count, active, onClick }: NavItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex h-nav w-full items-center gap-3 rounded-field pl-[19px] pr-4 transition-colors ${
        active ? 'bg-brand-tint' : 'hover:bg-surface'
      }`}
    >
      <span className={active ? 'text-ink-strong' : 'text-slate'}>{icon}</span>
      <span
        className={`flex-1 text-left text-15 ${
          active ? 'font-semibold text-ink-strong' : 'text-ink'
        }`}
      >
        {label}
      </span>
      <span className={`text-13 tabular-nums ${active ? 'text-ink-strong' : 'text-muted'}`}>
        {count > 0 ? count.toLocaleString() : ''}
      </span>
    </button>
  );
}
