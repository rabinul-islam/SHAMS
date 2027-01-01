import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from '../../theme/roleThemes';
import { openProtectedPdf } from '../../utils/pdfDownload';
import { EmptyStateCard, StatCard, StatusBadge } from '../../components/ui/ShamsPrimitives';

interface PrescriptionRow {
  id: number;
  status: 'PENDING' | 'DISPENSED';
  instructions: string | null;
  patient_name: string;
  doctor_name: string;
  item_count: number;
}

interface PharmacyScreenProps {
  apiBaseUrl: string;
  role: Extract<UserRole, 'DOCTOR' | 'CLERK' | 'ADMIN'>;
}

type FilterTab = 'ALL' | 'PENDING' | 'DISPENSED';

export function PharmacyScreen({ apiBaseUrl, role }: PharmacyScreenProps) {
  const palette = ROLE_PALETTES[role];
  const [rows, setRows] = useState<PrescriptionRow[]>([]);
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadPrescriptions() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.request<PrescriptionRow[]>('/pharmacy/prescriptions');
      setRows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load prescriptions.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPrescriptions();
  }, []);

  async function handleDispense(prescriptionId: number) {
    setError(null);
    try {
      await apiClient.request(`/pharmacy/prescriptions/${prescriptionId}/dispense`, {
        method: 'PATCH',
      });
      await loadPrescriptions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dispense prescription.');
    }
  }

  async function handleOpenPdf(prescriptionId: number) {
    setError(null);
    setDownloadingId(prescriptionId);
    try {
      await openProtectedPdf(apiBaseUrl, `/emr/prescriptions/${prescriptionId}/pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download prescription PDF.');
    } finally {
      setDownloadingId(null);
    }
  }

  const stats = useMemo(() => {
    const total = rows.length;
    const pending = rows.filter((r) => r.status === 'PENDING').length;
    const dispensed = rows.filter((r) => r.status === 'DISPENSED').length;
    return { total, pending, dispensed };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((rx) => {
      const matchesTab = filter === 'ALL' || rx.status === filter;
      const matchesQuery =
        !q ||
        String(rx.id).includes(q) ||
        rx.patient_name.toLowerCase().includes(q) ||
        rx.doctor_name.toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [rows, filter, query]);

  return (
    <View style={styles.container}>
      <View style={styles.statsRow}>
        <StatCard label="TOTAL RX" value={stats.total} tone="neutral" />
        <StatCard
          label="PENDING"
          value={stats.pending}
          tone="warning"
          progress={stats.total ? stats.pending / stats.total : 0}
        />
        <StatCard
          label="DISPENSED"
          value={stats.dispensed}
          tone="success"
          progress={stats.total ? stats.dispensed / stats.total : 0}
        />
      </View>

      <View style={styles.toolbar}>
        <View style={styles.tabs}>
          {(['ALL', 'PENDING', 'DISPENSED'] as FilterTab[]).map((tab) => {
            const active = filter === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setFilter(tab)}
                style={[
                  styles.tabChip,
                  active && { backgroundColor: palette.tint, borderColor: palette.accent },
                ]}
              >
                <Text style={[styles.tabText, active && { color: palette.accent, fontWeight: '700' }]}>
                  {tab}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.toolbarRight}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search Rx #, patient, doctor..."
            style={styles.searchInput}
          />
          <Pressable
            onPress={() => void loadPrescriptions()}
            style={[styles.btn, { backgroundColor: palette.accent }]}
          >
            <Text style={styles.btnText}>Refresh</Text>
          </Pressable>
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : filteredRows.length === 0 ? (
        <EmptyStateCard
          title="No matching prescriptions"
          description="Try clearing your search filter or refreshing the dispensing queue."
          actionLabel="Reset Filters"
          onAction={() => {
            setFilter('ALL');
            setQuery('');
          }}
          role={role}
        />
      ) : (
        filteredRows.map((rx) => {
          const isDownloading = downloadingId === rx.id;
          return (
            <View key={rx.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <View style={styles.titleRow}>
                    <Text style={styles.rxTitle}>
                      Rx #{rx.id} · {rx.patient_name} ({rx.item_count} items)
                    </Text>
                    <StatusBadge label={rx.status} />
                  </View>
                  <Text style={styles.muted}>
                    Dr. {rx.doctor_name}
                    {rx.instructions ? ` · ${rx.instructions}` : ''}
                  </Text>
                </View>
                <View style={styles.row}>
                  <Pressable
                    disabled={isDownloading}
                    onPress={() => void handleOpenPdf(rx.id)}
                    style={[
                      styles.outlineBtn,
                      { borderColor: palette.accent, opacity: isDownloading ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={{ color: palette.accent, fontWeight: '700', fontSize: 12 }}>
                      {isDownloading ? 'Opening...' : 'PDF'}
                    </Text>
                  </Pressable>
                  {role !== 'DOCTOR' && rx.status !== 'DISPENSED' ? (
                    <Pressable
                      onPress={() => void handleDispense(rx.id)}
                      style={[styles.btn, { backgroundColor: GLOBAL_TOKENS.successFg }]}
                    >
                      <Text style={styles.btnText}>Dispense</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  tabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tabChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    backgroundColor: GLOBAL_TOKENS.card,
  },
  tabText: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg, fontWeight: '600' },
  toolbarRight: { flexDirection: 'row', gap: 8, alignItems: 'center', flex: 1, justifyContent: 'flex-end', minWidth: 240 },
  searchInput: {
    flex: 1,
    maxWidth: 280,
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: GLOBAL_TOKENS.foreground,
  },
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 16,
    gap: 8,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  rxTitle: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg, marginTop: 2 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 200 },
  btn: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: GLOBAL_TOKENS.radiusSm },
  outlineBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: GLOBAL_TOKENS.radiusSm, borderWidth: 1 },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
});
