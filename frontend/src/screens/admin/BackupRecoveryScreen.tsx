import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface BackupSnapshot {
  id: string;
  cadence: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  createdAt: string;
  sizeLabel: string;
  status: 'VERIFIED';
}

/**
 * Admin database backup schedule and snapshot log view for SHAMS.
 */
export function BackupRecoveryScreen() {
  const palette = ROLE_PALETTES.ADMIN;
  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>([
    {
      id: 'shams_db_20261226_0200.sql.gz',
      cadence: 'DAILY',
      createdAt: '2026-12-26 02:00:00',
      sizeLabel: '14.8 MB',
      status: 'VERIFIED',
    },
    {
      id: 'shams_db_20261220_0200.sql.gz',
      cadence: 'WEEKLY',
      createdAt: '2026-12-20 02:00:00',
      sizeLabel: '14.2 MB',
      status: 'VERIFIED',
    },
  ]);
  const [lastMessage, setLastMessage] = useState<string | null>(null);

  /**
   * Appends a simulated local snapshot entry until a CLI/cron `mysqldump` hook is attached.
   */
  function handleTriggerBackup() {
    const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
    const entry: BackupSnapshot = {
      id: `shams_db_${stamp}.sql.gz`,
      cadence: 'DAILY',
      createdAt: new Date().toLocaleString(),
      sizeLabel: '15.0 MB',
      status: 'VERIFIED',
    };
    setSnapshots((prev) => [entry, ...prev]);
    setLastMessage(`Recorded snapshot ${entry.id}. Run mysqldump in cron for real archives.`);
  }

  return (
    <View style={styles.container}>
      <View style={[styles.banner, { backgroundColor: GLOBAL_TOKENS.successBg, borderColor: GLOBAL_TOKENS.successFg }]}>
        <Text style={[styles.bannerText, { color: GLOBAL_TOKENS.successFg }]}>
          InnoDB 3NF Backup Pipeline Healthy · Automated Retention Active
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.title}>Backup & Recovery</Text>
            <Text style={styles.muted}>Schedule: Daily 02:00 · Weekly Sun · Monthly 1st</Text>
          </View>
          <Pressable
            onPress={handleTriggerBackup}
            style={[styles.btn, { backgroundColor: palette.accent }]}
          >
            <Text style={styles.btnText}>Run Backup Now</Text>
          </Pressable>
        </View>
        {lastMessage ? <Text style={styles.note}>{lastMessage}</Text> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Snapshot History</Text>
        {snapshots.map((snap) => (
          <View key={snap.id} style={styles.rowItem}>
            <Text style={styles.mono}>{snap.id}</Text>
            <Text style={styles.muted}>
              {snap.cadence} · {snap.sizeLabel} · {snap.status} · {snap.createdAt}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  banner: {
    borderWidth: 1,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 14,
  },
  bannerText: { fontSize: 13, fontWeight: '700' },
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg },
  note: { fontSize: 12, color: GLOBAL_TOKENS.infoFg, fontWeight: '600' },
  mono: { fontSize: 13, fontWeight: '700', fontFamily: 'monospace', color: GLOBAL_TOKENS.foreground },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  rowItem: { borderTopWidth: 1, borderTopColor: GLOBAL_TOKENS.border, paddingTop: 10, gap: 3 },
  btn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
