import { useWindowDimensions } from 'react-native';

export type UserRole = 'PATIENT' | 'DOCTOR' | 'CLERK' | 'ADMIN';

/**
 * Color and surface palette for a single RBAC role.
 */
export interface RolePalette {
  role: UserRole;
  accent: string;
  tint: string;
  label: string;
}

/**
 * Design tokens aligned with the SHAMS Navy + Role Accent system.
 */
export const GLOBAL_TOKENS = {
  background: '#F5F7FA',
  foreground: '#0F2744',
  card: '#FFFFFF',
  border: '#E5E9F0',
  muted: '#EEF2F6',
  mutedFg: '#5B6B82',
  successBg: '#F0FDF4',
  successFg: '#16A34A',
  warningBg: '#FFF7ED',
  warningFg: '#D97706',
  dangerBg: '#FEF2F2',
  dangerFg: '#DC2626',
  infoBg: '#EFF6FF',
  infoFg: '#2563EB',
  radiusSm: 8,
  radiusLg: 12,
} as const;

export const ROLE_PALETTES: Record<UserRole, RolePalette> = {
  PATIENT: { role: 'PATIENT', accent: '#2563EB', tint: '#EFF6FF', label: 'Patient' },
  DOCTOR: { role: 'DOCTOR', accent: '#0D9488', tint: '#F0FDFA', label: 'Doctor' },
  CLERK: { role: 'CLERK', accent: '#7C3AED', tint: '#F5F3FF', label: 'Clerk' },
  ADMIN: { role: 'ADMIN', accent: '#DC2626', tint: '#FEF2F2', label: 'Admin' },
};

/**
 * Returns viewport flags so desktop sidebars collapse cleanly on ≤768px screens.
 *
 * @returns Responsive layout metrics.
 */
export function useViewport() {
  const { width } = useWindowDimensions();
  const isMobile = width <= 768;
  const isTablet = width > 768 && width < 1180;
  return { width, isMobile, isTablet, isDesktop: width >= 1180 };
}
