import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface CheckInRecord {
  appointmentId: number;
  tokenCode: string;
  queueState: string;
  checkedInAt: string;
}

interface QrScannerScreenProps {
  apiBaseUrl: string;
  authToken: string;
}

/**
 * Software-only clerk check-in screen supporting QR payload paste or manual token lookup
 * against `/api/appointments/check-in` without requiring dedicated kiosk hardware.
 *
 * @param props API base URL and JWT bearer token.
 */
export function QrScannerScreen({ apiBaseUrl, authToken }: QrScannerScreenProps) {
  const palette = ROLE_PALETTES.CLERK;
  const [payload, setPayload] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<CheckInRecord[]>([]);

  /**
   * Submits a QR JSON string or token code to enqueue the patient.
   */
  async function handleCheckIn() {
    if (!payload.trim()) {
      setError('Enter or paste a QR payload or token code (e.g., OPD-104).');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/appointments/check-in`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ payload: payload.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || 'Check-in failed.');
      }

      setHistory((prev) => [
        {
          appointmentId: data.appointmentId,
          tokenCode: data.tokenCode,
          queueState: data.queueState,
          checkedInAt: new Date().toLocaleTimeString(),
        },
        ...prev,
      ]);
      setPayload('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error during check-in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>QR & Token Check-In</Text>
        <Text style={styles.subtitle}>
          Paste a scanned QR JSON payload or appointment token to move the patient into the live queue.
        </Text>

        <TextInput
          value={payload}
          onChangeText={setPayload}
          placeholder='{"tokenCode":"OPD-104"} or OPD-104'
          autoCapitalize="characters"
          style={styles.input}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          onPress={handleCheckIn}
          disabled={loading}
          style={[styles.button, { backgroundColor: palette.accent }]}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>Check In & Enqueue</Text>
          )}
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Recent Check-Ins ({history.length})</Text>
        {history.length === 0 ? (
          <Text style={styles.subtitle}>No patients checked in during this session.</Text>
        ) : (
          history.map((item) => (
            <View key={`${item.appointmentId}-${item.checkedInAt}`} style={styles.row}>
              <Text style={[styles.token, { color: palette.accent }]}>{item.tokenCode}</Text>
              <Text style={styles.meta}>Appt #{item.appointmentId} · {item.queueState}</Text>
              <Text style={styles.meta}>{item.checkedInAt}</Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 18,
    gap: 12,
  },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  subtitle: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  input: {
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: GLOBAL_TOKENS.foreground,
    backgroundColor: '#FFFFFF',
  },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
  button: {
    paddingVertical: 12,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    alignItems: 'center',
  },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: GLOBAL_TOKENS.border,
    gap: 8,
  },
  token: { fontWeight: '800', fontFamily: 'monospace' },
  meta: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
});
