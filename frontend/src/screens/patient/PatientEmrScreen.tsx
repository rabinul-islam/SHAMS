import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';
import { openProtectedPdf } from '../../utils/pdfDownload';

interface EncounterRow {
  id: number;
  diagnosis: string;
  consultation_notes: string | null;
  doctor_name: string;
  prescription_id: number | null;
  created_at: string;
}

interface PatientEmrScreenProps {
  apiBaseUrl: string;
  patientId: number;
}

/**
 * Read-only patient clinical record viewer with Puppeteer prescription PDF download.
 *
 * @param props API base URL and authenticated patient ID.
 */
export function PatientEmrScreen({ apiBaseUrl, patientId }: PatientEmrScreenProps) {
  const palette = ROLE_PALETTES.PATIENT;
  const [records, setRecords] = useState<EncounterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Loads EMR encounters for the patient.
   */
  async function loadRecords() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.request<EncounterRow[]>(`/emr/patients/${patientId}`);
      setRecords(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load EMR records.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRecords();
  }, [patientId]);

  /**
   * Opens the generated prescription PDF with JWT authentication.
   *
   * @param prescriptionId Prescription ID.
   */
  async function openPrescriptionPdf(prescriptionId: number) {
    setError(null);
    try {
      await openProtectedPdf(apiBaseUrl, `/emr/prescriptions/${prescriptionId}/pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open prescription PDF.');
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Health EMR & Prescriptions</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : records.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No encounters recorded yet.</Text>
        </View>
      ) : (
        records.map((rec) => (
          <View key={rec.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.diag}>{rec.diagnosis}</Text>
                <Text style={styles.muted}>
                  Dr. {rec.doctor_name} · {rec.created_at}
                </Text>
                {rec.consultation_notes ? (
                  <Text style={styles.notes}>{rec.consultation_notes}</Text>
                ) : null}
              </View>
              {rec.prescription_id ? (
                <Pressable
                  onPress={() => void openPrescriptionPdf(rec.prescription_id!)}
                  style={[styles.btn, { backgroundColor: palette.accent }]}
                >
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
    gap: 6,
  },
  title: { fontSize: 17, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  diag: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg },
  notes: { fontSize: 13, color: GLOBAL_TOKENS.foreground, marginTop: 4 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  btn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
