import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import type { UserProfile } from '../lib/types.ts';

interface AppShellProps {
  user: UserProfile;
  onSignOut: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ user, onSignOut, children }) => {
  const { pathname } = useLocation();

  const navItems = [
    { to: '/', label: 'Dashboard' },
    { to: '/practice', label: 'Quick Practice' },
    { to: '/questions', label: 'Question Bank' },
    ...(user.role === 'admin' ? [{ to: '/admin', label: 'Admin Console' }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
      <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 sticky top-0 z-30">
        <Link
          to="/"
          className="text-[15px] font-bold tracking-tight text-[#1A4F8B] whitespace-nowrap shrink-0"
        >
          GATE CS CBT
        </Link>

        <nav className="flex items-center gap-6 overflow-x-auto">
          {navItems.map((item) => {
            const active =
              item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`text-sm whitespace-nowrap shrink-0 py-4 border-b-2 transition-colors ${
                  active
                    ? 'border-[#1A4F8B] text-[#1A4F8B] font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-4 shrink-0">
          <span className="hidden sm:inline text-xs text-slate-600 whitespace-nowrap truncate max-w-[160px]">
            {user.displayName}
          </span>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-6">
        {children}
      </main>
    </div>
  );
};
