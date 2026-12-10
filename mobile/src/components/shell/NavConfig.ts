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

export const ROLE_NAV_ITEMS: Record<Role, NavItem[]> = {
  SUPER_ADMIN: [
    { icon: Building2, label: 'Dashboard', path: '/super-admin' },
    { icon: Building2, label: 'Schools', path: '/super-admin/schools' },
    { icon: CreditCard, label: 'Plans', path: '/super-admin/plans' },
    { icon: Layers, label: 'Features', path: '/super-admin/features' },
    { icon: BookOpen, label: 'Catalog', path: '/super-admin/catalog' },
    { icon: CreditCard, label: 'Billing', path: '/super-admin/billing' },
    { icon: Users, label: 'Administrators', path: '/super-admin/managers' },
    { icon: Bug, label: 'Bug Reports', path: '/super-admin/bugs' },
    { icon: Settings, label: 'Global Flags', path: '/super-admin/global-flags' },
  ],
  ADMIN: [
    { icon: Home, label: 'Dashboard', path: '/' },
    { icon: Users, label: 'Users', path: '/admin/users' },
    { icon: FileText, label: 'Data Import', path: '/admin/import' },
    { icon: Calendar, label: 'Academic Calendar', path: '/admin/academic-calendar' },
    { icon: BookOpen, label: 'Academics', path: '/academics' },
    { icon: Calendar, label: 'Time Table', path: '/timetable' },
    { icon: FileText, label: 'Fees', path: '/fees' },
    { icon: TrendingUp, label: 'Reports', path: '/reports' },
  ],
  TEACHER: [
    { icon: Home, label: 'Dashboard', path: '/' },
    { icon: Calendar, label: 'Attendance', path: '/attendance' },
    { icon: Calendar, label: 'Time Table', path: '/timetable' },
    { icon: BookOpen, label: 'Academics', path: '/academics' },
    { icon: FileText, label: 'Assignments', path: '/assignments' },
  ],
  ACCOUNTS: [
    { icon: Home, label: 'Dashboard', path: '/' },
    { icon: FileText, label: 'Fees', path: '/fees' },
    { icon: TrendingUp, label: 'Reports', path: '/reports' },
  ],
  STUDENT: [
    { icon: Home, label: 'Dashboard', path: '/' },
    { icon: BookOpen, label: 'Academics', path: '/academics' },
    { icon: Calendar, label: 'Time Table', path: '/timetable' },
    { icon: FileText, label: 'Assignments', path: '/assignments' },
    { icon: FileText, label: 'Fees', path: '/fees' },
  ],
};
