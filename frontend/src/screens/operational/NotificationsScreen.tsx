import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from '../../theme/roleThemes';

interface NotificationRow {
  id: number;
  email: string;
  subject: string;
  delivery_status: 'PENDING' | 'DELIVERED' | 'FAILED';
  created_at: string;
}

interface NotificationsScreenProps {
  role: Extract<UserRole, 'CLERK' | 'ADMIN'>;
}

/**
 * Notification delivery log and resend console backed by `/api/notifications`.
 *
 * @param props Active clerk or admin role.
 */
export function NotificationsScreen({ role }: NotificationsScreenProps) {
  const palette = ROLE_PALETTES[role];
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(false);

  /**
   * Fetches recent notification records.
   */
  async function loadItems() {
    setLoading(true);
    try {
      const data = await apiClient.request<NotificationRow[]>('/notifications');
      setItems(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadItems();
  }, []);

  /**
   * Re-dispatches a notification email via Nodemailer.
   *
   * @param notificationId Target notification row ID.
   */
  async function handleResend(notificationId: number) {
    await apiClient.request(`/notifications/${notificationId}/resend`, { method: 'POST' });
    await loadItems();
  }

  return (
    <View style={styles.container}>
      <View style={styles.rowBetween}>
        <Text style={styles.title}>Notifications & Alerts</Text>
        <Pressable onPress={() => void loadItems()} style={[styles.btn, { backgroundColor: palette.accent }]}>
          <Text style={styles.btnText}>Refresh</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : (
        items.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.subject}>{item.subject}</Text>
                <Text style={styles.muted}>
                  {item.email} · {item.delivery_status}
                </Text>
              </View>
              <Pressable onPress={() => void handleResend(item.id)} style={[styles.btn, { backgroundColor: palette.accent }]}>
                <Text style={styles.btnText}>Resend</Text>
              </Pressable>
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
  },
  title: { fontSize: 17, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  subject: { fontSize: 14, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  btn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
