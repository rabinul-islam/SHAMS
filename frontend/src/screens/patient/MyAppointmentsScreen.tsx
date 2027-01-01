import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatCard, StatusBadge } from '../../components/ui/ShamsPrimitives';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

type AppointmentStatus =
  | 'SCHEDULED'
  | 'CHECKED_IN'
  | 'IN_CONSULTATION'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

type FilterTab = 'ALL' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED';

export interface AppointmentItem {
  id: number;
  patient_id?: number;
  doctor_id: number;
  doctor_name?: string | null;
  specialty?: string | null;
  department_id?: number | null;
  department_name?: string | null;
  shift_id?: number | null;
  slot_start: string;
  visit_type?: string | null;
  status: AppointmentStatus | string;
  token_code?: string | null;
  tokenCode?: string | null;
  qr_payload?: string | null;
  qr_data_url?: string | null;
  qrDataUrl?: string | null;
  notes?: string | null;
  consultation_fee?: string | number | null;
}

interface MyAppointmentsScreenProps {
  patientId: number;
  refreshTrigger?: number;
  onNavigate?: (routeKey: string) => void;
}

const monoFont = Platform.select({
  web: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace',
  default: 'monospace',
});

/**
 * Parses SQL `YYYY-MM-DD HH:mm:ss` or ISO `...Z` strings without shifting
 * naive DB slot timestamps across timezones unexpectedly.
 */
function parseSlotDate(raw: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const sqlMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (sqlMatch) {
    const [, y, m, d, hh, mm, ss] = sqlMatch;
    return new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      Number(ss || '0')
    );
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatAppointmentSlot(raw: string): {
  dateLabel: string;
  timeLabel: string;
  relativeLabel: string;
} {
  const dt = parseSlotDate(raw);
  if (!dt) {
    return { dateLabel: raw, timeLabel: '', relativeLabel: '' };
  }

  const dateLabel = dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const timeLabel = dt.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfSlot = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const dayDiff = Math.round((startOfSlot - startOfToday) / 86400000);

  let relativeLabel = '';
  if (dayDiff === 0) relativeLabel = 'Today';
  else if (dayDiff === 1) relativeLabel = 'Tomorrow';
  else if (dayDiff > 1) relativeLabel = `In ${dayDiff}d`;
  else if (dayDiff === -1) relativeLabel = 'Yesterday';

  return { dateLabel, timeLabel, relativeLabel };
}

function getStatusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'CHECKED_IN':
    case 'IN_CONSULTATION':
    case 'SCHEDULED':
      return 'warning';
    case 'CANCELLED':
    case 'NO_SHOW':
      return 'danger';
    default:
      return 'neutral';
  }
}

function getInitials(name?: string | null): string {
  if (!name) return 'DR';
  const cleaned = name.replace(/^dr\.?\s+/i, '').trim();
  return (
    cleaned
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'DR'
  );
}

export function MyAppointmentsScreen({
  patientId,
  refreshTrigger = 0,
  onNavigate,
}: MyAppointmentsScreenProps) {
  const palette = ROLE_PALETTES.PATIENT;

  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const [expandedQrId, setExpandedQrId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.request<{
        appointments?: AppointmentItem[];
        items?: AppointmentItem[];
      }>(`/appointments/my?patientId=${encodeURIComponent(String(patientId))}`);
      const list = data.appointments || data.items || (Array.isArray(data) ? data : []);
      setAppointments(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load appointments.');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments, refreshTrigger]);

  const stats = useMemo(() => {
    const total = appointments.length;
    const upcoming = appointments.filter((a) =>
      ['SCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION'].includes(a.status)
    ).length;
    const completed = appointments.filter((a) => a.status === 'COMPLETED').length;
    const cancelled = appointments.filter((a) =>
      ['CANCELLED', 'NO_SHOW'].includes(a.status)
    ).length;
    return { total, upcoming, completed, cancelled };
  }, [appointments]);

  const filtered = useMemo(() => {
    const sorted = [...appointments].sort((a, b) => {
      const da = parseSlotDate(a.slot_start)?.getTime() ?? 0;
      const db = parseSlotDate(b.slot_start)?.getTime() ?? 0;
      return db - da;
    });

    switch (filterTab) {
      case 'UPCOMING':
        return sorted.filter((a) =>
          ['SCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION'].includes(a.status)
        );
      case 'COMPLETED':
        return sorted.filter((a) => a.status === 'COMPLETED');
      case 'CANCELLED':
        return sorted.filter((a) => ['CANCELLED', 'NO_SHOW'].includes(a.status));
      default:
        return sorted;
    }
  }, [appointments, filterTab]);

  async function handleCancel(appt: AppointmentItem) {
    setBusyId(appt.id);
    setError(null);
    try {
      await apiClient.request(`/appointments/${appt.id}/cancel`, {
        method: 'PATCH',
      });
      setAppointments((prev) =>
        prev.map((row) => (row.id === appt.id ? { ...row, status: 'CANCELLED' } : row))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel appointment.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyToken(token: string) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(token);
        setCopiedToken(token);
        setTimeout(() => setCopiedToken(null), 1600);
      }
    } catch {
      // Ignore clipboard permission errors in non-HTTPS contexts.
    }
  }

  return (
    <View style={styles.container}>
      {/* Header Banner */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.flex}>
            <Text style={styles.heroTitle}>My Appointments</Text>
            <Text style={styles.heroSubtitle}>
              Manage OPD consultations, tokens, and QR check-in passes.
            </Text>
          </View>
          <View style={styles.row}>
            <Pressable
              onPress={() => void loadAppointments()}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>Refresh</Text>
            </Pressable>
            {onNavigate ? (
              <Pressable
                onPress={() => onNavigate('find-doctors')}
                style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
              >
                <Text style={styles.primaryBtnText}>+ Book Slot</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.kpiRow}>
          <StatCard label="Total Visits" value={String(stats.total)} accent={palette.accent} />
          <StatCard label="Upcoming" value={String(stats.upcoming)} accent={GLOBAL_TOKENS.warningFg} />
          <StatCard label="Completed" value={String(stats.completed)} accent={GLOBAL_TOKENS.successFg} />
          <StatCard label="Cancelled" value={String(stats.cancelled)} accent={GLOBAL_TOKENS.dangerFg} />
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.tabRow}>
        {(
          [
            ['ALL', `All (${stats.total})`],
            ['UPCOMING', `Upcoming (${stats.upcoming})`],
            ['COMPLETED', `Completed (${stats.completed})`],
            ['CANCELLED', `Cancelled (${stats.cancelled})`],
          ] as [FilterTab, string][]
        ).map(([key, label]) => {
          const active = filterTab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setFilterTab(key)}
              style={[
                styles.tabChip,
                active && { backgroundColor: palette.accent, borderColor: palette.accent },
              ]}
            >
              <Text style={[styles.tabText, active && { color: '#FFFFFF' }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading && appointments.length === 0 ? (
        <ActivityIndicator color={palette.accent} />
      ) : filtered.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No appointments in this view</Text>
          <Text style={styles.muted}>
            Pick an active doctor shift to schedule an OPD consultation.
          </Text>
          {onNavigate ? (
            <Pressable
              onPress={() => onNavigate('find-doctors')}
              style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={styles.primaryBtnText}>Find Doctors</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        filtered.map((appt) => {
          const token = appt.token_code || appt.tokenCode || `APT-${appt.id}`;
          const qrUri = appt.qr_data_url || appt.qrDataUrl || null;
          const { dateLabel, timeLabel, relativeLabel } = formatAppointmentSlot(appt.slot_start);
          const isQrOpen = expandedQrId === appt.id;
          const canCancel = appt.status === 'SCHEDULED';
          const canJoinQueue = ['CHECKED_IN', 'IN_CONSULTATION'].includes(appt.status);

          return (
            <View key={appt.id} style={styles.apptCard}>
              <View style={styles.cardTop}>
                <View style={styles.doctorRow}>
                  <View style={[styles.avatar, { backgroundColor: palette.accent }]}>
                    <Text style={styles.avatarText}>{getInitials(appt.doctor_name)}</Text>
                  </View>
                  <View style={styles.flex}>
                    <View style={styles.nameLine}>
                      <Text style={styles.doctorName}>
                        {appt.doctor_name || `Doctor #${appt.doctor_id}`}
                      </Text>
                      <StatusBadge label={appt.status} tone={getStatusTone(appt.status)} />
                    </View>
                    <Text style={styles.muted}>
                      {appt.specialty || 'General Consultation'} ·{' '}
                      {appt.department_name || 'OPD'}
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => void handleCopyToken(token)}
                  style={[styles.tokenPill, { backgroundColor: palette.tint, borderColor: palette.accent }]}
                >
                  <Text style={[styles.tokenText, { color: palette.accent }]}>
                    {copiedToken === token ? 'Copied' : token}
                  </Text>
                </Pressable>
              </View>

              {/* Context Strip: Date, Time, Visit Type, Fee */}
              <View style={styles.metaStrip}>
                <View style={styles.metaBlock}>
                  <Text style={styles.metaLabel}>Date</Text>
                  <Text style={styles.metaValue}>
                    {dateLabel}
                    {relativeLabel ? ` · ${relativeLabel}` : ''}
                  </Text>
                </View>
                <View style={styles.metaBlock}>
                  <Text style={styles.metaLabel}>Time Slot</Text>
                  <Text style={styles.metaValue}>{timeLabel || appt.slot_start}</Text>
                </View>
                <View style={styles.metaBlock}>
                  <Text style={styles.metaLabel}>Visit Type</Text>
                  <Text style={styles.metaValue}>{appt.visit_type || 'OPD'}</Text>
                </View>
                {appt.consultation_fee != null ? (
                  <View style={styles.metaBlock}>
                    <Text style={styles.metaLabel}>Fee</Text>
                    <Text style={styles.metaValue}>
                      ${Number(appt.consultation_fee).toFixed(2)}
                    </Text>
                  </View>
                ) : null}
              </View>

              {appt.notes ? (
                <Text style={styles.notesText}>Notes: {appt.notes}</Text>
              ) : null}

              {/* Actions */}
              <View style={styles.actionsRow}>
                <Pressable
                  onPress={() => setExpandedQrId(isQrOpen ? null : appt.id)}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>
                    {isQrOpen ? 'Hide Check-In Pass' : 'QR / Check-In Pass'}
                  </Text>
                </Pressable>

                {canJoinQueue && onNavigate ? (
                  <Pressable
                    onPress={() => onNavigate('queue')}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={styles.primaryBtnText}>View Live Queue</Text>
                  </Pressable>
                ) : null}

                {canCancel ? (
                  <Pressable
                    onPress={() => void handleCancel(appt)}
                    disabled={busyId === appt.id}
                    style={styles.dangerBtn}
                  >
                    <Text style={styles.dangerBtnText}>
                      {busyId === appt.id ? 'Cancelling...' : 'Cancel'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {/* Expandable QR Pass */}
              {isQrOpen ? (
                <View style={styles.qrBox}>
                  {qrUri ? (
                    <Image source={{ uri: qrUri }} style={styles.qrImage} resizeMode="contain" />
                  ) : null}
                  <View style={styles.flex}>
                    <Text style={styles.qrTitle}>Reception Check-In Payload</Text>
                    <Text style={styles.qrMono}>
                      {appt.qr_payload ||
                        JSON.stringify({
                          tokenCode: token,
                          doctorId: appt.doctor_id,
                          slotStart: appt.slot_start,
                        })}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  heroCard: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 18,
    gap: 14,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 12,
  },
  heroTitle: { fontSize: 18, fontWeight: '800', color: GLOBAL_TOKENS.foreground },
  heroSubtitle: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg, marginTop: 2 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    backgroundColor: '#FFFFFF',
  },
  tabText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  apptCard: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 16,
    gap: 12,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  doctorRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 220 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  nameLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  doctorName: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  tokenPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  tokenText: { fontSize: 12, fontWeight: '800', fontFamily: monoFont },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    padding: 12,
  },
  metaBlock: { minWidth: 110, gap: 2 },
  metaLabel: { fontSize: 11, fontWeight: '700', color: GLOBAL_TOKENS.mutedFg, textTransform: 'uppercase' },
  metaValue: { fontSize: 13, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  notesText: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg, fontStyle: 'italic' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex: { flex: 1 },
  primaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: GLOBAL_TOKENS.radiusSm,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secondaryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    backgroundColor: '#FFFFFF',
  },
  secondaryBtnText: { color: GLOBAL_TOKENS.foreground, fontWeight: '700', fontSize: 13 },
  dangerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  dangerBtnText: { color: GLOBAL_TOKENS.dangerFg, fontWeight: '700', fontSize: 13 },
  qrBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: 1,
    borderTopColor: GLOBAL_TOKENS.border,
    paddingTop: 12,
  },
  qrImage: { width: 112, height: 112, backgroundColor: '#FFFFFF', borderRadius: 8 },
  qrTitle: { fontSize: 13, fontWeight: '700', color: GLOBAL_TOKENS.foreground, marginBottom: 4 },
  qrMono: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg, fontFamily: monoFont },
  emptyCard: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
});
