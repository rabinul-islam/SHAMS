import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from '../../theme/roleThemes';

interface LabOrderRow {
  id: number;
  test_name: string;
  priority: 'NORMAL' | 'URGENT';
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED';
  result_summary: string | null;
  patient_name: string;
  ordered_by_name: string | null;
}

interface LaboratoryScreenProps {
  role: Extract<UserRole, 'DOCTOR' | 'CLERK' | 'ADMIN'>;
}

/**
 * Laboratory order intake and result-completion screen backed by `/api/laboratory`.
 *
 * @param props Active role for accent styling.
 */
export function LaboratoryScreen({ role }: LaboratoryScreenProps) {
  const palette = ROLE_PALETTES[role];
  const [orders, setOrders] = useState<LabOrderRow[]>([]);
  const [patientId, setPatientId] = useState('4');
  const [testName, setTestName] = useState('');
  const [priority, setPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Loads laboratory orders from the backend.
   */
  async function loadOrders() {
    setLoading(true);
    setError(null);
    try {
      const rows = await apiClient.request<LabOrderRow[]>('/laboratory');
      setOrders(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load lab orders.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrders();
  }, []);

  /**
   * Creates a new laboratory order for the specified patient.
   */
  async function handleCreate() {
    if (!testName.trim()) {
      setError('Enter a test name (e.g., CBC, Lipid Panel).');
      return;
    }
    setError(null);
    try {
      await apiClient.request('/laboratory', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(patientId) || 4,
          testName: testName.trim(),
          priority,
        }),
      });
      setTestName('');
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create lab order.');
    }
  }

  /**
   * Transitions a lab order to `PROCESSING` or `COMPLETED`.
   *
   * @param orderId Target order ID.
   * @param status Next order status.
   */
  async function handleStatus(orderId: number, status: 'PROCESSING' | 'COMPLETED') {
    setError(null);
    try {
      await apiClient.request(`/laboratory/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          resultSummary: status === 'COMPLETED' ? 'Within normal reference range.' : null,
        }),
      });
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update lab order.');
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>New Laboratory Order</Text>
        <View style={styles.row}>
          <TextInput
            value={patientId}
            onChangeText={setPatientId}
            placeholder="Patient ID"
            keyboardType="numeric"
            style={[styles.input, { width: 110 }]}
          />
          <TextInput
            value={testName}
            onChangeText={setTestName}
            placeholder="Test name (e.g., CBC)"
            style={[styles.input, styles.flex]}
          />
          <Pressable
            onPress={() => setPriority((p) => (p === 'NORMAL' ? 'URGENT' : 'NORMAL'))}
            style={[
              styles.chip,
              priority === 'URGENT' && { borderColor: GLOBAL_TOKENS.dangerFg, backgroundColor: GLOBAL_TOKENS.dangerBg },
            ]}
          >
            <Text style={[styles.chipText, priority === 'URGENT' && { color: GLOBAL_TOKENS.dangerFg }]}>
              {priority}
            </Text>
          </Pressable>
          <Pressable onPress={() => void handleCreate()} style={[styles.btn, { backgroundColor: palette.accent }]}>
            <Text style={styles.btnText}>Order</Text>
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : (
        orders.map((order) => (
          <View key={order.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.orderTitle}>
                  #{order.id} · {order.test_name} ({order.priority})
                </Text>
                <Text style={styles.muted}>
                  Patient: {order.patient_name} · Status: {order.status}
                </Text>
                {order.result_summary ? <Text style={styles.result}>Result: {order.result_summary}</Text> : null}
              </View>
              {role !== 'DOCTOR' && order.status !== 'COMPLETED' ? (
                <View style={styles.row}>
                  {order.status === 'PENDING' ? (
                    <Pressable
                      onPress={() => void handleStatus(order.id, 'PROCESSING')}
                      style={[styles.smallBtn, { backgroundColor: GLOBAL_TOKENS.warningFg }]}
                    >
                      <Text style={styles.btnText}>Start</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => void handleStatus(order.id, 'COMPLETED')}
                    style={[styles.smallBtn, { backgroundColor: GLOBAL_TOKENS.successFg }]}
                  >
                    <Text style={styles.btnText}>Complete</Text>
                  </Pressable>
                </View>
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
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  orderTitle: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  result: { fontSize: 13, color: GLOBAL_TOKENS.successFg, marginTop: 4 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 160 },
  input: {
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
  },
  chip: { paddingHorizontal: 10, paddingVertical: 9, borderRadius: GLOBAL_TOKENS.radiusSm, borderWidth: 1, borderColor: GLOBAL_TOKENS.border },
  chipText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  btn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: GLOBAL_TOKENS.radiusSm },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
});
