import type { Role } from '@schoolchakra/shared';
import {
  BookOpen,
  Bug,
  Building2,
  Calendar,
  CreditCard,
  FileText,
  Home,
  Layers,
  Settings,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react-native';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const ROLE_NAV_GROUPS: Record<Role, NavGroup[]> = {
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

export const ROLE_NAV_ITEMS: Record<Role, NavItem[]> = {
  SUPER_ADMIN: ROLE_NAV_GROUPS.SUPER_ADMIN.flatMap((g) => g.items),
  ADMIN: ROLE_NAV_GROUPS.ADMIN.flatMap((g) => g.items),
  TEACHER: ROLE_NAV_GROUPS.TEACHER.flatMap((g) => g.items),
  ACCOUNTS: ROLE_NAV_GROUPS.ACCOUNTS.flatMap((g) => g.items),
  STUDENT: ROLE_NAV_GROUPS.STUDENT.flatMap((g) => g.items),
};
