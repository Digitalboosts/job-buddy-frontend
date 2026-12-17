'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import AppLogo from '@/components/ui/AppLogo';
import ThemeToggle from '@/components/ThemeToggle';
import { logout, getSession, type Session } from '@/lib/auth';
import {
  LayoutDashboard,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  Bot,
  Rocket,
  LogOut,
  Search,
  Settings,
  UserRound,
  CreditCard,
} from 'lucide-react';

interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: number;
}

const NAV_ITEMS: NavItem[] = [
  {
    key: 'nav-onboarding',
    label: 'Get Started',
    href: '/onboarding?new=1',
    icon: <Rocket size={18} />,
  },
  {
    key: 'nav-dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    icon: <LayoutDashboard size={18} />,
  },
  {
    key: 'nav-search',
    label: 'Search Jobs',
    href: '/search',
    icon: <Search size={18} />,
  },
  {
    key: 'nav-applied',
    label: 'Applied Jobs',
    href: '/applied-jobs',
    icon: <BriefcaseBusiness size={18} />,
  },
  {
    key: 'nav-profile',
    label: 'Profile',
    href: '/profile',
    icon: <UserRound size={18} />,
  },
  {
    key: 'nav-billing',
    label: 'Billing',
    href: '/billing',
    icon: <CreditCard size={18} />,
  },
  {
    key: 'nav-settings',
    label: 'Settings',
    href: '/settings',
    icon: <Settings size={18} />,
  },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  // Read after mount: localStorage is not available during server render.
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => setSession(getSession()), []);

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  const isActive = (href: string) => {
    return pathname.startsWith(href.split('?')[0]);
  };

  return (
    <aside
      className="sidebar-transition flex flex-col h-screen bg-card border-r border-border fixed left-0 top-0 z-30 overflow-hidden"
      style={{ width: collapsed ? 64 : 240 }}
    >
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-3 py-4 border-b border-border min-h-[60px]">
        <div className="flex-shrink-0">
          <AppLogo size={28} />
        </div>
        {!collapsed && (
          <span className="font-semibold text-foreground text-base tracking-tight truncate">
            JobBuddy
          </span>
        )}
      </div>

      {/* Nav Items */}
      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto scrollbar-thin">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.key}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={`
                flex items-center gap-3 px-2.5 py-2 rounded-md text-sm font-medium
                transition-all duration-150 group relative
                ${
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                }
              `}
            >
              <span className="flex-shrink-0">{item.icon}</span>
              {!collapsed && (
                <>
                  <span className="truncate">{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="ml-auto badge-base bg-warning/15 text-warning border border-warning/30 text-2xs px-1.5">
                      {item.badge}
                    </span>
                  )}
                </>
              )}
              {collapsed && item.badge !== undefined && item.badge > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-warning"></span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-border px-2 py-3 space-y-0.5">
        {!collapsed && (
          <div className="px-2.5 py-2 flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full bg-accent/20 border border-accent/30 flex items-center justify-center flex-shrink-0">
              <Bot size={14} className="text-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground truncate">{session?.name ?? ''}</p>
              <p className="text-2xs text-muted-foreground truncate">{session?.email ?? ''}</p>
            </div>
          </div>
        )}

        <ThemeToggle collapsed={collapsed} />

        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-2.5 py-2 rounded-md text-sm text-muted-foreground hover:text-danger hover:bg-secondary transition-all duration-150"
          title={collapsed ? 'Log out' : undefined}
        >
          <span className="flex-shrink-0">
            <LogOut size={16} />
          </span>
          {!collapsed && <span className="text-xs">Log out</span>}
        </button>

        <button
          onClick={onToggle}
          className="w-full flex items-center gap-3 px-2.5 py-2 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-all duration-150"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <span className="flex-shrink-0">
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </span>
          {!collapsed && <span className="text-xs">Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
