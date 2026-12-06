import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileText,
  LogOut,
  Menu,
  Scale,
  UserCog,
  X,
} from 'lucide-react';
import { NavTab, UserProfile } from '../types';
import { formatBsDisplay, getTodayBs } from '../utils/nepaliCalendar';
import { NepalEmblem } from './NepalEmblem';

export type { NavTab };

interface NavItem {
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface AppShellProps {
  profile: UserProfile;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onSignOut: () => void;
  isAdmin?: boolean;
  unreadCount?: number;
  onBellClick?: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  profile,
  activeTab,
  onSelectTab,
  onSignOut,
  isAdmin = false,
  unreadCount = 0,
  onBellClick,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const todayBs = formatBsDisplay(getTodayBs(), { includeWeekday: true });

  const navItems: NavItem[] = isAdmin
    ? [
        {
          id: 'admin-overview',
          label: 'समग्र कार्यबोझ विश्लेषण',
          shortLabel: 'समग्र विश्लेषण',
          icon: BarChart3,
        },
      ]
    : profile.role === 'supervisor'
      ? [
          {
            id: 'sup-overview',
            label: 'टोली कार्यबोझ विश्लेषण',
            shortLabel: 'विश्लेषण',
            icon: BarChart3,
          },
          {
            id: 'sup-reviews',
            label: 'प्रतिवेदन समीक्षा र स्वीकृति',
            shortLabel: 'स्वीकृति',
            icon: ClipboardCheck,
          },
          {
            id: 'sup-templates',
            label: 'शाखा मानक कार्य सूची',
            shortLabel: 'मानक कार्य',
            icon: ClipboardList,
          },
          {
            id: 'profile',
            label: 'प्रोफाइल सेटिङ',
            shortLabel: 'प्रोफाइल',
            icon: UserCog,
          },
        ]
      : [
          {
            id: 'emp-dashboard',
            label: 'ड्यासबोर्ड र विश्लेषण',
            shortLabel: 'ड्यासबोर्ड',
            icon: BarChart3,
          },
          {
            id: 'emp-logs',
            label: 'दैनिक कार्य सम्पादन',
            shortLabel: 'कार्य अभिलेख',
            icon: FileText,
          },
          {
            id: 'emp-complaints',
            label: 'उजुरी व्यवस्थापन',
            shortLabel: 'उजुरी',
            icon: Scale,
          },
          {
            id: 'emp-templates',
            label: 'दैनिक कार्य सूची',
            shortLabel: 'कार्य सूची',
            icon: ClipboardList,
          },
          {
            id: 'profile',
            label: 'प्रोफाइल सेटिङ',
            shortLabel: 'प्रोफाइल',
            icon: UserCog,
          },
        ];

  const handleNavClick = (id: NavTab) => {
    onSelectTab(id);
    setMobileDrawerOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#1e3a8a] text-white shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-20' : 'w-68'
        }`}
      >
        <div className="h-1 bg-[#dc2626] w-full" />
        <div className="p-4 flex items-center justify-between gap-2 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <NepalEmblem className="w-9 h-9 shrink-0" />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-[11px] text-blue-200 truncate">नेपाल सरकार</p>
                <p className="text-sm font-bold text-white truncate">
                  राष्ट्रिय सतर्कता केन्द्र
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'साइडबार खोल्नुहोस्' : 'साइडबार संकुचित गर्नुहोस्'}
            className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#1e3a8a] font-semibold'
                    : 'text-blue-100 hover:bg-white/10 hover:text-white'
                } ${collapsed ? 'justify-center' : ''}`}
              >
                <Icon className="w-4.5 h-4.5 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          {!collapsed && (
            <div className="px-3 py-2.5 mb-2 rounded-lg bg-white/10">
              <p className="text-xs font-semibold text-white truncate">{profile.name}</p>
              <p className="text-[11px] text-blue-200 truncate">
                {isAdmin
                  ? 'Admin'
                  : `${profile.designation} · ${
                      profile.role === 'supervisor' ? 'सुपरीवेक्षक' : 'कर्मचारी'
                    }`}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={onSignOut}
            title={collapsed ? 'लग-आउट' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-blue-100 hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>लग-आउट गर्नुहोस्</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Top Header (Compact <= 56px) */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#1e3a8a] text-white border-b border-blue-900">
        <div className="h-1 bg-[#dc2626] w-full" />
        <div className="px-4 h-12 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <NepalEmblem className="w-7 h-7 shrink-0" />
            <span className="text-sm font-bold truncate">राष्ट्रिय सतर्कता केन्द्र</span>
          </div>
          <div className="flex items-center gap-1">
            {onBellClick && (
              <button
                type="button"
                onClick={onBellClick}
                aria-label={`सूचनाहरू${unreadCount > 0 ? ` (${unreadCount} नयाँ)` : ''}`}
                className="relative p-2 rounded-lg hover:bg-white/10"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[14px] h-3.5 flex items-center justify-center rounded-full bg-[#dc2626] text-white text-[9px] font-bold px-0.5">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="मेनु खोल्नुहोस्"
              className="p-2 rounded-lg hover:bg-white/10"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#1e3a8a] text-white flex flex-col h-full z-10">
            <div className="p-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <NepalEmblem className="w-8 h-8" />
                <span className="text-sm font-bold">कार्यबोझ प्रणाली</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="मेनु बन्द"
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-white/10 bg-white/5">
              <p className="text-sm font-semibold">{profile.name}</p>
              <p className="text-xs text-blue-200 mt-0.5">
                {isAdmin ? 'प्रशासन' : `${profile.designation} · ${profile.department}`}
              </p>
              <p className="text-[11px] text-amber-300 mt-1.5">{todayBs}</p>
            </div>

            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active ? 'bg-white text-[#1e3a8a] font-semibold' : 'text-blue-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={onSignOut}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-200 hover:bg-[#dc2626] hover:text-white"
              >
                <LogOut className="w-4 h-4" />
                <span>लग-आउट</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Top Bar */}
        <header className="hidden lg:flex items-center justify-between gap-8 px-8 py-3.5 bg-white border-b border-slate-200">
          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <span className="font-semibold text-[#1e3a8a] whitespace-nowrap">
              कार्यबोझ विश्लेषण प्रणाली
            </span>
            <span aria-hidden="true">/</span>
            <span className="truncate">{profile.department}</span>
          </div>

          <div className="flex items-center gap-6 shrink-0 text-xs text-slate-600">
            <span className="font-medium tabular-nums whitespace-nowrap">{todayBs}</span>
            {onBellClick && (
              <button
                type="button"
                onClick={onBellClick}
                aria-label={`सूचनाहरू${unreadCount > 0 ? ` (${unreadCount} नयाँ)` : ''}`}
                className="relative p-1.5 rounded-lg text-slate-500 hover:text-[#1e3a8a] hover:bg-slate-100 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 flex items-center justify-center rounded-full bg-[#dc2626] text-white text-[10px] font-bold px-0.5">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            )}
            <span className="font-semibold text-slate-900 whitespace-nowrap">
              {profile.name}
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-20 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="मोबाइल नेभिगेसन"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-flow-col auto-cols-fr"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex flex-col items-center justify-center py-2 px-1 text-[11px] font-medium transition-colors ${
                active ? 'text-[#1e3a8a] font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
