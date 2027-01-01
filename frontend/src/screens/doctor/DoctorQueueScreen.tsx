import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface QueueEntryRow {
  id: number;
  appointment_id: number;
  token_code: string;
  queue_number: number;
  state: 'WAITING' | 'CALLED' | 'IN_CONSULTATION' | 'COMPLETED' | 'NO_SHOW';
  patient_id: number;
  patient_name: string;
}

interface DoctorQueueScreenProps {
  onSelectPatientForRx?: (patientId: number, patientName: string, appointmentId: number) => void;
}

/**
 * Doctor OPD queue state-machine console backed by `/api/queues` and `/api/queues/:id/state`.
 *
 * @param props Optional callback to hand off an active patient into the prescription form.
 */
export function DoctorQueueScreen({ onSelectPatientForRx }: DoctorQueueScreenProps) {
  const palette = ROLE_PALETTES.DOCTOR;
  const [entries, setEntries] = useState<QueueEntryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Loads active OPD queue entries.
   */
  async function loadQueue() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.request<QueueEntryRow[]>('/queues');
      setEntries(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load queue.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQueue();
  }, []);

  /**
   * Transitions a queue entry through the backend state machine.
   *
   * @param queueId Queue entry ID.
   * @param nextState Target queue state.
   */
  async function transitionState(queueId: number, nextState: QueueEntryRow['state']) {
    setError(null);
    try {
      await apiClient.request(`/queues/${queueId}/state`, {
        method: 'PATCH',
        body: JSON.stringify({ state: nextState }),
      });
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid state transition.');
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.rowBetween}>
        <Text style={styles.title}>Doctor Queue Console</Text>
        <Pressable onPress={() => void loadQueue()} style={[styles.btn, { backgroundColor: palette.accent }]}>
          <Text style={styles.btnText}>Refresh</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : entries.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No patients currently in queue.</Text>
        </View>
      ) : (
        entries.map((entry) => (
          <View key={entry.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.token}>
                  #{entry.queue_number} · {entry.token_code} — {entry.patient_name}
                </Text>
                <Text style={styles.muted}>State: {entry.state}</Text>
              </View>
              <View style={styles.row}>
                {entry.state === 'WAITING' ? (
                  <Pressable
                    onPress={() => void transitionState(entry.id, 'CALLED')}
                    style={[styles.smallBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={styles.btnText}>Call</Text>
                  </Pressable>
                ) : null}
                {entry.state === 'CALLED' ? (
                  <Pressable
                    onPress={() => void transitionState(entry.id, 'IN_CONSULTATION')}
                    style={[styles.smallBtn, { backgroundColor: GLOBAL_TOKENS.infoFg }]}
                  >
                    <Text style={styles.btnText}>Start</Text>
                  </Pressable>
                ) : null}
                {entry.state === 'IN_CONSULTATION' ? (
                  <>
                    <Pressable
                      onPress={() =>
                        onSelectPatientForRx?.(
                          entry.patient_id,
                          entry.patient_name,
                          entry.appointment_id
                        )
                      }
                      style={[styles.smallBtn, { backgroundColor: palette.accent }]}
                    >
                      <Text style={styles.btnText}>Rx</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void transitionState(entry.id, 'COMPLETED')}
                      style={[styles.smallBtn, { backgroundColor: GLOBAL_TOKENS.successFg }]}
                    >
                      <Text style={styles.btnText}>Complete</Text>
                    </Pressable>
                  </>
                ) : null}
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
    gap: 8,
  },
  title: { fontSize: 17, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  token: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 180 },
  btn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: GLOBAL_TOKENS.radiusSm },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
});
