import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from '../../theme/roleThemes';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_MAP: Record<StatusTone, { bg: string; fg: string }> = {
  success: { bg: GLOBAL_TOKENS.successBg, fg: GLOBAL_TOKENS.successFg },
  warning: { bg: GLOBAL_TOKENS.warningBg, fg: GLOBAL_TOKENS.warningFg },
  danger: { bg: GLOBAL_TOKENS.dangerBg, fg: GLOBAL_TOKENS.dangerFg },
  info: { bg: GLOBAL_TOKENS.infoBg, fg: GLOBAL_TOKENS.infoFg },
  neutral: { bg: GLOBAL_TOKENS.muted, fg: GLOBAL_TOKENS.mutedFg },
};

/**
 * Infers a semantic badge tone from common SHAMS backend statuses.
 */
export function inferStatusTone(status: string): StatusTone {
  const s = status.toUpperCase();
  if (['PAID', 'DISPENSED', 'COMPLETED', 'CONFIRMED', 'AVAILABLE', 'DELIVERED', 'ACTIVE'].includes(s)) {
    return 'success';
  }
  if (['PENDING', 'WAITING', 'PROCESSING', 'MAINTENANCE', 'SCHEDULED'].includes(s)) {
    return 'warning';
  }
  if (['OVERDUE', 'CANCELLED', 'FAILED', 'OCCUPIED', 'URGENT', 'CRITICAL', 'REVOKED'].includes(s)) {
    return 'danger';
  }
  if (['CHECKED_IN', 'IN_PROGRESS', 'CALLED'].includes(s)) {
    return 'info';
  }
  return 'neutral';
}

/**
 * Inline status pill aligned with the SHAMS semantic palette.
 */
export function StatusBadge({ label, tone }: { label: string; tone?: StatusTone }) {
  const resolved = TONE_MAP[tone ?? inferStatusTone(label)];
  return (
    <View style={[styles.badge, { backgroundColor: resolved.bg }]}>
      <Text style={[styles.badgeText, { color: resolved.fg }]}>{label.replace(/_/g, ' ')}</Text>
    </View>
  );
}

interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  tone?: StatusTone;
  accentColor?: string;
  progress?: number; // 0..1
}

/**
 * KPI stat card with hairline border, tabular figures, and optional 8px progress bar.
 */
export function StatCard({
  label,
  value,
  helper,
  tone = 'neutral',
  accentColor,
  progress,
}: StatCardProps) {
  const fillColor = accentColor ?? TONE_MAP[tone].fg;
  const clamped = progress === undefined ? undefined : Math.max(0, Math.min(1, progress));

  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {helper ? <Text style={styles.statHelper}>{helper}</Text> : null}
      {clamped !== undefined ? (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${clamped * 100}%`, backgroundColor: fillColor }]} />
        </View>
      ) : null}
    </View>
  );
}

interface QueueTokenStripProps {
  currentToken: string;
  tokens: string[];
  activeIndex?: number;
  role?: UserRole;
  subtitle?: string;
}

/**
 * Monospace active queue token display + multi-step progression strip.
 */
export function QueueTokenStrip({
  currentToken,
  tokens,
  activeIndex = 0,
  role = 'PATIENT',
  subtitle,
}: QueueTokenStripProps) {
  const palette = ROLE_PALETTES[role];

  return (
    <View style={styles.queueCard}>
      <View style={styles.queueHeader}>
        <View>
          <Text style={styles.statLabel}>NOW SERVING</Text>
          <Text style={[styles.queueToken, { color: palette.accent }]}>{currentToken}</Text>
        </View>
        {subtitle ? <StatusBadge label={subtitle} tone="info" /> : null}
      </View>

      <View style={styles.tokenStrip}>
        {tokens.map((tok, idx) => {
          const isCurrent = idx === activeIndex;
          const isDone = idx < activeIndex;
          return (
            <View
              key={`${tok}-${idx}`}
              style={[
                styles.tokenChip,
                isCurrent && { backgroundColor: palette.tint, borderColor: palette.accent },
                isDone && { backgroundColor: GLOBAL_TOKENS.successBg, borderColor: GLOBAL_TOKENS.successFg },
              ]}
            >
              <Text
                style={[
                  styles.tokenChipText,
                  isCurrent && { color: palette.accent, fontWeight: '800' },
                  isDone && { color: GLOBAL_TOKENS.successFg },
                ]}
              >
                {tok}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Consistent empty/offline state card with optional CTA.
 */
export function EmptyStateCard({
  title,
  description,
  actionLabel,
  onAction,
  role = 'PATIENT',
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  role?: UserRole;
}) {
  const palette = ROLE_PALETTES[role];
  return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDesc}>{description}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} style={[styles.emptyBtn, { backgroundColor: palette.accent }]}>
          <Text style={styles.emptyBtnText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const monoFont = Platform.select({
  web: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace',
  default: 'monospace',
});

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  statCard: {
    flex: 1,
    minWidth: 165,
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 14,
    gap: 4,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: GLOBAL_TOKENS.mutedFg,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    color: GLOBAL_TOKENS.foreground,
    fontVariant: ['tabular-nums'],
  },
  statHelper: {
    fontSize: 12,
    color: GLOBAL_TOKENS.mutedFg,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: GLOBAL_TOKENS.muted,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  queueCard: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 16,
    gap: 12,
  },
  queueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  queueToken: {
    fontSize: 28,
    fontWeight: '800',
    fontFamily: monoFont,
    marginTop: 2,
  },
  tokenStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tokenChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    backgroundColor: GLOBAL_TOKENS.background,
  },
  tokenChipText: {
    fontSize: 12,
    fontFamily: monoFont,
    color: GLOBAL_TOKENS.foreground,
  },
  emptyCard: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  emptyDesc: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg, textAlign: 'center', maxWidth: 420 },
  emptyBtn: { marginTop: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: GLOBAL_TOKENS.radiusSm },
  emptyBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
