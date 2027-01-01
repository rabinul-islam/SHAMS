import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface AppointmentRow {
  id: number;
  slot_start: string;
  visit_type: 'OPD' | 'IPD' | 'FOLLOW_UP';
  status: 'SCHEDULED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED';
  token_code: string | null;
  doctor_name: string;
  department_name: string | null;
}

interface PatientAppointmentsScreenProps {
  patientId: number;
}

/**
 * Displays a patient's upcoming and past appointments and supports cancellation.
 *
 * @param props Authenticated patient ID.
 */
export function PatientAppointmentsScreen({ patientId }: PatientAppointmentsScreenProps) {
  const palette = ROLE_PALETTES.PATIENT;
  const [rows, setRows] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Fetches appointments belonging to the signed-in patient.
   */
  async function loadAppointments() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.request<AppointmentRow[]>(
        `/appointments?patientId=${patientId}`
      );
      setRows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load appointments.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAppointments();
  }, [patientId]);

  /**
   * Cancels a scheduled appointment.
   *
   * @param appointmentId Target appointment ID.
   */
  async function handleCancel(appointmentId: number) {
    setError(null);
    try {
      await apiClient.request(`/appointments/${appointmentId}/cancel`, { method: 'PATCH' });
      await loadAppointments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel appointment.');
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.rowBetween}>
        <Text style={styles.title}>My Appointments</Text>
        <Pressable
          onPress={() => void loadAppointments()}
          style={[styles.btn, { backgroundColor: palette.accent }]}
        >
          <Text style={styles.btnText}>Refresh</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : rows.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No appointments found.</Text>
        </View>
      ) : (
        rows.map((appt) => (
          <View key={appt.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.apptTitle}>
                  {appt.doctor_name} · {appt.department_name || 'OPD'}
                </Text>
                <Text style={styles.muted}>
                  {appt.slot_start} · {appt.visit_type} · {appt.status}
                </Text>
                {appt.token_code ? (
                  <Text style={[styles.token, { color: palette.accent }]}>
                    Token: {appt.token_code}
                  </Text>
                ) : null}
              </View>
              {appt.status === 'SCHEDULED' ? (
                <Pressable
                  onPress={() => void handleCancel(appt.id)}
                  style={[styles.btn, { backgroundColor: GLOBAL_TOKENS.dangerFg }]}
                >
                  <Text style={styles.btnText}>Cancel</Text>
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
  apptTitle: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  token: { fontSize: 12, fontWeight: '800', fontFamily: 'monospace', marginTop: 2 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  flex: { flex: 1, minWidth: 180 },
  btn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
});
