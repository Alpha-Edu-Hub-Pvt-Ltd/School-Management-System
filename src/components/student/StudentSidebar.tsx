'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Library, QrCode, LogOut } from 'lucide-react';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { performSecureLogout } from '@/lib/logout';

export const StudentSidebar: React.FC = () => {
  const pathname = usePathname();
  const { isModuleEnabled } = useRoleAuth();

  const items = [
    { label: 'Dashboard', href: '/student', icon: LayoutDashboard, show: true },
    { label: 'Library Records', href: '/student/library', icon: Library, show: isModuleEnabled('library') },
    { label: 'Digital ID Card', href: '/student/id-card', icon: QrCode, show: isModuleEnabled('smart_id') },
  ].filter((i) => i.show);

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white md:min-h-screen md:w-60 md:border-b-0 md:border-r">
      <div className="border-b border-slate-100 px-5 py-4">
        <div className="text-sm font-bold text-[#185adb]">Alpha Edu Hub</div>
        <div className="text-[11px] font-medium text-slate-500">Student Portal</div>
      </div>
      <nav className="flex gap-1 overflow-x-auto p-3 md:flex-1 md:flex-col">
        {items.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium transition ${
                active ? 'bg-[#185adb] text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="hidden border-t border-slate-100 p-3 md:block">
        <button
          type="button"
          onClick={() => performSecureLogout('/login')}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </aside>
  );
};

export default StudentSidebar;
