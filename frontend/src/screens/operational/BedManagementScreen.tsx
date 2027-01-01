import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from '../../theme/roleThemes';

interface BedRow {
  id: number;
  ward_name: string;
  bed_code: string;
  bed_type: string;
  status: 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE';
  patient_id: number | null;
  patient_name: string | null;
}

interface BedManagementScreenProps {
  role: Extract<UserRole, 'CLERK' | 'ADMIN'>;
}

/**
 * Operational ward and bed management console backed by `/api/beds`.
 *
 * @param props Active clerk or admin role for accent styling.
 */
export function BedManagementScreen({ role }: BedManagementScreenProps) {
  const palette = ROLE_PALETTES[role];
  const [beds, setBeds] = useState<BedRow[]>([]);
  const [patientIdInput, setPatientIdInput] = useState('4');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Fetches current ward and bed occupancy rows.
   */
  async function loadBeds() {
    setLoading(true);
    setError(null);
    try {
      const rows = await apiClient.request<BedRow[]>('/beds');
      setBeds(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load beds.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadBeds();
  }, []);

  /**
   * Updates bed assignment status (`ASSIGN`, `DISCHARGE`, or `MAINTENANCE`).
   *
   * @param bedId Target bed ID.
   * @param action Action to apply.
   */
  async function updateBed(bedId: number, action: 'ASSIGN' | 'DISCHARGE' | 'MAINTENANCE') {
    setError(null);
    try {
      await apiClient.request(`/beds/${bedId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          action,
          patientId: action === 'ASSIGN' ? Number(patientIdInput) || null : null,
        }),
      });
      await loadBeds();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update bed.');
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Ward & Bed Allocation</Text>
        <View style={styles.row}>
          <TextInput
            value={patientIdInput}
            onChangeText={setPatientIdInput}
            placeholder="Patient ID for admission"
            keyboardType="numeric"
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable
            onPress={() => void loadBeds()}
            style={[styles.btn, { backgroundColor: palette.accent }]}
          >
            <Text style={styles.btnText}>Refresh</Text>
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : (
        beds.map((bed) => (
          <View key={bed.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.bedCode}>
                  {bed.bed_code} · {bed.ward_name}
                </Text>
                <Text style={styles.muted}>
                  {bed.bed_type} — {bed.status}
                  {bed.patient_name ? ` (${bed.patient_name})` : ''}
                </Text>
              </View>
              <View style={styles.row}>
                {bed.status !== 'OCCUPIED' ? (
                  <Pressable
                    onPress={() => void updateBed(bed.id, 'ASSIGN')}
                    style={[styles.smallBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={styles.btnText}>Assign</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => void updateBed(bed.id, 'DISCHARGE')}
                    style={[styles.smallBtn, { backgroundColor: GLOBAL_TOKENS.successFg }]}
                  >
                    <Text style={styles.btnText}>Discharge</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => void updateBed(bed.id, 'MAINTENANCE')}
                  style={[styles.smallBtn, { backgroundColor: GLOBAL_TOKENS.warningFg }]}
                >
                  <Text style={styles.btnText}>Maint.</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  bedCode: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  input: {
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
  },
  btn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: GLOBAL_TOKENS.radiusSm },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
});
