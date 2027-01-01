import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface PatientQueueScreenProps {
  tokenCode: string;
  position: number;
  aheadCount: number;
  estimatedMinutes: number;
  qrDataUrl?: string;
}

/**
 * Displays a patient's live queue token, position KPIs, and QR check-in pass.
 *
 * @param props Queue state and optional base64 QR image.
 */
export function PatientQueueScreen({
  tokenCode,
  position,
  aheadCount,
  estimatedMinutes,
  qrDataUrl,
}: PatientQueueScreenProps) {
  const palette = ROLE_PALETTES.PATIENT;

  return (
    <View style={styles.container}>
      <View style={styles.kpiRow}>
        <KpiBox label="Your Position" value={`#${position}`} accent={palette.accent} />
        <KpiBox label="Ahead of You" value={String(aheadCount)} accent={GLOBAL_TOKENS.foreground} />
        <KpiBox label="Est. Wait" value={`${estimatedMinutes}m`} accent={GLOBAL_TOKENS.warningFg} />
      </View>

      <View style={styles.card}>
        <Text style={styles.muted}>Active Check-In Token</Text>
        <Text style={[styles.token, { color: palette.accent }]}>{tokenCode}</Text>
        {qrDataUrl ? (
          <Image source={{ uri: qrDataUrl }} style={styles.qrImage} resizeMode="contain" />
        ) : (
          <Text style={styles.muted}>QR pass appears after booking confirmation.</Text>
        )}
      </View>
    </View>
  );
}

function KpiBox({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <View style={styles.kpiCard}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={[styles.kpiValue, { color: accent }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpiCard: {
    flex: 1,
    minWidth: 150,
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 16,
    gap: 6,
  },
  kpiValue: { fontSize: 26, fontWeight: '700' },
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  token: { fontSize: 32, fontWeight: '800', fontFamily: 'monospace' },
  qrImage: { width: 196, height: 196 },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
});
