import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home, Users, Calendar, FileText, Settings, BookOpen, Building2,
  X, Bug, CreditCard, Layers, TrendingUp, PanelLeftClose, PanelLeftOpen
} from 'lucide-react';
import useAuthStore from '../../store/authStore';
import ReportBugModal from '../modals/ReportBugModal';

const roleNavGroups = {
  SUPER_ADMIN: [
    {
      label: 'Platform',
      items: [
        { icon: Building2, label: 'Dashboard', path: '/super-admin' },
        { icon: Building2, label: 'Schools', path: '/super-admin/schools' },
        { icon: Users, label: 'Administrators', path: '/super-admin/managers' },
      ],
    },
    {
      label: 'Plans & Billing',
      items: [
        { icon: CreditCard, label: 'Plans', path: '/super-admin/plans' },
        { icon: Layers, label: 'Features', path: '/super-admin/features' },
        { icon: BookOpen, label: 'Catalog', path: '/super-admin/catalog' },
        { icon: CreditCard, label: 'Billing', path: '/super-admin/billing' },
      ],
    },
    {
      label: 'Operations',
      items: [
        { icon: Bug, label: 'Bug Reports', path: '/super-admin/bugs' },
        { icon: Settings, label: 'Global Flags', path: '/super-admin/global-flags' },
      ],
    },
  ],
  ADMIN: [
    {
      label: 'Overview',
      items: [
        { icon: Home, label: 'Dashboard', path: '/' },
        { icon: TrendingUp, label: 'Reports', path: '/reports' },
      ],
    },
    {
      label: 'Campus & People',
      items: [
        { icon: Users, label: 'Users', path: '/admin/users' },
        { icon: FileText, label: 'Data Import', path: '/admin/import' },
        { icon: Calendar, label: 'Academic Calendar', path: '/admin/academic-calendar' },
      ],
    },
    {
      label: 'Academics & Finance',
      items: [
        { icon: BookOpen, label: 'Academics', path: '/academics' },
        { icon: Calendar, label: 'Time Table', path: '/timetable' },
        { icon: FileText, label: 'Fees', path: '/fees' },
      ],
    },
  ],
  TEACHER: [
    {
      label: 'Daily Work',
      items: [
        { icon: Home, label: 'Dashboard', path: '/' },
        { icon: Calendar, label: 'Attendance', path: '/attendance' },
        { icon: Calendar, label: 'Time Table', path: '/timetable' },
      ],
    },
    {
      label: 'Classroom',
      items: [
        { icon: BookOpen, label: 'Academics', path: '/academics' },
        { icon: FileText, label: 'Assignments', path: '/assignments' },
      ],
    },
  ],
  ACCOUNTS: [
    {
      label: 'Finance',
      items: [
        { icon: Home, label: 'Dashboard', path: '/' },
        { icon: FileText, label: 'Fees', path: '/fees' },
        { icon: TrendingUp, label: 'Reports', path: '/reports' },
      ],
    },
  ],
  STUDENT: [
    {
      label: 'Campus',
      items: [
        { icon: Home, label: 'Dashboard', path: '/' },
        { icon: BookOpen, label: 'Academics', path: '/academics' },
        { icon: Calendar, label: 'Time Table', path: '/timetable' },
        { icon: FileText, label: 'Assignments', path: '/assignments' },
        { icon: FileText, label: 'Fees', path: '/fees' },
      ],
    },
  ],
};

export default function Sidebar({ isOpen, setIsOpen, isCollapsed = false, onToggleCollapse }) {
  const location = useLocation();
  const user = useAuthStore(state => state.user);
  const [isBugModalOpen, setIsBugModalOpen] = React.useState(false);

  const navGroups = user ? (roleNavGroups[user.role] || []) : [];

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 bg-rail border-r border-hairline flex flex-col transition-all duration-200 ease-out md:relative md:h-full md:translate-x-0 ${
        isCollapsed ? 'md:w-[4.75rem] w-64' : 'w-64'
      } ${isOpen ? 'translate-x-0 shadow-elevated' : '-translate-x-full'}`}
    >
      {/* Brand Header */}
      <div className={`h-16 flex items-center border-b border-hairline shrink-0 ${isCollapsed ? 'md:justify-center px-4 md:px-2' : 'justify-between px-4'}`}>
        <div className="flex items-center min-w-0">
          {user?.role === 'SUPER_ADMIN' ? (
            <div className="flex items-center justify-start min-w-0">
              {isCollapsed ? (
                <div className="hidden md:flex w-9 h-9 rounded-xl bg-blue-600 text-white font-heading font-bold text-sm items-center justify-center shrink-0">
                  SC
                </div>
              ) : null}
              <img
                src="/Logo_primary-removebg.png"
                alt="SchoolChakra"
                className={`h-4 w-auto object-contain shrink min-w-0 ${isCollapsed ? 'md:hidden' : ''}`}
              />
            </div>
          ) : (
            <>
              {user?.schoolSettings?.logoUrl ? (
                <img
                  src={user.schoolSettings.logoUrl}
                  alt="Logo"
                  className="w-8 h-8 rounded-lg object-cover border border-hairline bg-surface shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-heading font-bold text-sm shrink-0">
                  {user?.schoolName ? user.schoolName.charAt(0).toUpperCase() : 'S'}
                </div>
              )}
              <span
                className={`ml-3 font-heading font-bold text-ink text-sm tracking-tight truncate max-w-school-name ${
                  isCollapsed ? 'md:hidden' : ''
                }`}
                title={user?.schoolName}
              >
                {user?.schoolName || 'SchoolChakra'}
              </span>
            </>
          )}
        </div>

        {/* Mobile Close */}
        <button
          onClick={() => setIsOpen(false)}
          aria-label="Close navigation menu"
          className="md:hidden p-1.5 text-ink-muted hover:text-ink hover:bg-surface-muted rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Desktop Collapse Toggle */}
        {onToggleCollapse && !isCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="hidden md:inline-flex p-1.5 text-ink-muted hover:text-ink hover:bg-surface-muted rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed on desktop */}
      {onToggleCollapse && isCollapsed && (
        <div className="hidden md:flex justify-center pt-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="p-2 text-ink-muted hover:text-ink hover:bg-surface-muted rounded-xl transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Groups */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto custom-scrollbar">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!isCollapsed && (
              <div className="px-2.5 pb-1 text-2xs font-bold uppercase tracking-wider text-ink-subtle">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                location.pathname === item.path ||
                (item.path !== '/' && item.path !== '/super-admin' && location.pathname.startsWith(item.path));

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setIsOpen(false)}
                  title={isCollapsed ? item.label : undefined}
                  className={`flex items-center rounded-xl transition-colors duration-150 ${
                    isCollapsed ? 'md:justify-center md:px-2 px-3 py-2.5' : 'px-3 py-2'
                  } ${
                    isActive
                      ? 'bg-surface text-blue-700 font-semibold border border-hairline shadow-surface'
                      : 'text-ink-secondary hover:text-ink hover:bg-surface/65 font-medium border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4.5 h-4.5 shrink-0 ${isCollapsed ? 'md:mr-0 mr-3' : 'mr-3'} ${
                      isActive ? 'text-blue-600' : 'text-ink-muted'
                    }`}
                  />
                  <span className={`text-sm truncate ${isCollapsed ? 'md:hidden' : ''}`}>
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Compact Utility Footer */}
      <div className="p-3 border-t border-hairline space-y-1.5 shrink-0">
        <Link
          to="/user-guide/"
          onClick={() => setIsOpen(false)}
          title={isCollapsed ? 'User Guide' : undefined}
          className={`flex items-center rounded-xl text-sm font-medium text-ink-secondary hover:text-ink hover:bg-surface transition-colors ${
            isCollapsed ? 'md:justify-center md:px-2 px-3 py-2' : 'px-3 py-2'
          }`}
        >
          <BookOpen className={`w-4 h-4 shrink-0 text-ink-muted ${isCollapsed ? 'md:mr-0 mr-2.5' : 'mr-2.5'}`} />
          <span className={isCollapsed ? 'md:hidden' : ''}>User Guide</span>
        </Link>

        <button
          type="button"
          onClick={() => setIsBugModalOpen(true)}
          title={isCollapsed ? 'Report an Issue' : undefined}
          className={`w-full flex items-center rounded-xl text-sm font-medium text-ink-secondary hover:text-ink hover:bg-surface transition-colors cursor-pointer bg-transparent border-0 ${
            isCollapsed ? 'md:justify-center md:px-2 px-3 py-2' : 'px-3 py-2'
          }`}
        >
          <Bug className={`w-4 h-4 shrink-0 text-ink-muted ${isCollapsed ? 'md:mr-0 mr-2.5' : 'mr-2.5'}`} />
          <span className={isCollapsed ? 'md:hidden' : ''}>Report an Issue</span>
        </button>
      </div>

      <ReportBugModal
        isOpen={isBugModalOpen}
        onClose={() => setIsBugModalOpen(false)}
      />
    </aside>
  );
}
