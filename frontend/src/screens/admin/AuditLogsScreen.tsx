import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface AuditLogRow {
  id: number;
  actor_name: string | null;
  action: string;
  resource: string;
  resource_id: string | null;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  ip_address: string | null;
  created_at: string;
}

const SEVERITIES = ['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const;

/**
 * Admin audit trail viewer backed by `/api/admin/audit-logs`.
 */
export function AuditLogsScreen() {
  const palette = ROLE_PALETTES.ADMIN;
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>('ALL');
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(false);

  /**
   * Fetches audit records filtered by severity.
   *
   * @param level Selected severity filter.
   */
  async function loadLogs(level = severity) {
    setLoading(true);
    try {
      const rows = await apiClient.request<AuditLogRow[]>(
        `/admin/audit-logs?severity=${encodeURIComponent(level)}`
      );
      setLogs(rows);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLogs(severity);
  }, [severity]);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Security & Audit Logs</Text>
        <View style={styles.chips}>
          {SEVERITIES.map((level) => {
            const active = level === severity;
            return (
              <Pressable
                key={level}
                onPress={() => setSeverity(level)}
                style={[
                  styles.chip,
                  active && { borderColor: palette.accent, backgroundColor: palette.tint },
                ]}
              >
                <Text style={[styles.chipText, active && { color: palette.accent }]}>{level}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : (
        <View style={styles.card}>
          {logs.length === 0 ? (
            <Text style={styles.muted}>No audit entries for {severity}.</Text>
          ) : (
            logs.map((row) => (
              <View key={row.id} style={styles.row}>
                <Text style={[styles.sev, { color: palette.accent }]}>{row.severity}</Text>
                <Text style={styles.action}>
                  {row.action} ({row.resource}#{row.resource_id ?? '-'})
                </Text>
                <Text style={styles.muted}>
                  {row.actor_name || 'System'} · {row.ip_address || 'local'}
                </Text>
              </View>
            ))
          )}
        </View>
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
  muted: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
  },
  chipText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  row: { borderTopWidth: 1, borderTopColor: GLOBAL_TOKENS.border, paddingTop: 10, gap: 4 },
  sev: { fontSize: 11, fontWeight: '800' },
  action: { fontSize: 14, fontWeight: '600', color: GLOBAL_TOKENS.foreground },
});
