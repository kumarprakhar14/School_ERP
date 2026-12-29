import { BookOpen } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import Button from './Button';

/**
 * Role → user-guide route map. The guides are prerendered at /user-guide/{role}
 * (see scripts/prerender.mjs) and are the product's built-in onboarding asset.
 */
const ROLE_GUIDE_PATHS = {
  ADMIN: '/user-guide/admin',
  TEACHER: '/user-guide/teacher',
  STUDENT: '/user-guide/student',
  ACCOUNTS: '/user-guide/accounts',
};

const ROLE_LABELS = {
  ADMIN: 'Admin',
  TEACHER: 'Teacher',
  STUDENT: 'Student',
  ACCOUNTS: 'Accounts',
};

/**
 * Secondary CTA that opens the current user's role-specific guide.
 * Renders nothing for roles without a guide (e.g. SUPER_ADMIN), so it is
 * safe to drop into any first-use EmptyState `secondaryAction` slot.
 */
export default function RoleGuideButton({ size = 'sm', label }) {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();

  const path = ROLE_GUIDE_PATHS[user?.role];
  if (!path) return null;

  return (
    <Button variant="secondary" size={size} onClick={() => navigate(path)}>
      <BookOpen className="w-3.5 h-3.5" />
      {label || `Open ${ROLE_LABELS[user.role]} Guide`}
    </Button>
  );
}