import React, { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface EncounterRow {
  id: number;
  diagnosis: string;
  consultation_notes: string | null;
  doctor_name: string;
  prescription_id: number | null;
  created_at: string;
}

interface DoctorEmrScreenProps {
  apiBaseUrl: string;
  onWriteRx?: (patientId: number) => void;
}

/**
 * Doctor clinical chart lookup backed by `/api/emr/patients/:patientId`.
 *
 * @param props API base URL and optional handoff into the prescription composer.
 */
export function DoctorEmrScreen({ apiBaseUrl, onWriteRx }: DoctorEmrScreenProps) {
  const palette = ROLE_PALETTES.DOCTOR;
  const [patientId, setPatientId] = useState('4');
  const [records, setRecords] = useState<EncounterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Fetches clinical encounters for the entered patient ID.
   */
  async function handleLookup() {
    const id = Number(patientId);
    if (!id) {
      setError('Enter a valid numeric patient ID.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.request<EncounterRow[]>(`/emr/patients/${id}`);
      setRecords(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load EMR records.');
    } finally {
      setLoading(false);
    }
  }

  /**
   * Opens the Puppeteer prescription PDF for an encounter.
   *
   * @param prescriptionId Prescription primary key.
   */
  async function openPdf(prescriptionId: number) {
    const url = `${apiBaseUrl}/emr/prescriptions/${prescriptionId}/pdf`;
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      await Linking.openURL(url);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Patient EMR Lookup</Text>
        <View style={styles.row}>
          <TextInput
            value={patientId}
            onChangeText={setPatientId}
            placeholder="Patient ID (e.g., 4)"
            keyboardType="numeric"
            style={[styles.input, styles.flex]}
          />
          <Pressable onPress={() => void handleLookup()} style={[styles.btn, { backgroundColor: palette.accent }]}>
            <Text style={styles.btnText}>Load Chart</Text>
          </Pressable>
          {onWriteRx ? (
            <Pressable
              onPress={() => onWriteRx(Number(patientId) || 4)}
              style={[styles.outlineBtn, { borderColor: palette.accent }]}
            >
              <Text style={{ color: palette.accent, fontWeight: '700', fontSize: 13 }}>New Rx</Text>
            </Pressable>
          ) : null}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : (
        records.map((rec) => (
          <View key={rec.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.diag}>{rec.diagnosis}</Text>
                <Text style={styles.muted}>
                  Dr. {rec.doctor_name} · {rec.created_at}
                </Text>
                {rec.consultation_notes ? <Text style={styles.notes}>{rec.consultation_notes}</Text> : null}
              </View>
              {rec.prescription_id ? (
                <Pressable onPress={() => void openPdf(rec.prescription_id!)} style={[styles.btn, { backgroundColor: palette.accent }]}>
                  <Text style={styles.btnText}>Rx PDF</Text>
                </Pressable>
              ) : null}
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
    gap: 8,
  },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  diag: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg },
  notes: { fontSize: 13, color: GLOBAL_TOKENS.foreground, marginTop: 4 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 140 },
  input: {
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
  },
  btn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: GLOBAL_TOKENS.radiusSm },
  outlineBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: GLOBAL_TOKENS.radiusSm, borderWidth: 1 },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
});
