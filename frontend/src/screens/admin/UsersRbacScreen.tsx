import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from '../../theme/roleThemes';

interface UserRow {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: number | boolean;
  last_login_at: string | null;
  role: UserRole;
  department_name: string | null;
}

const ROLE_FILTERS: Array<'ALL' | UserRole> = ['ALL', 'PATIENT', 'DOCTOR', 'CLERK', 'ADMIN'];

/**
 * Admin user directory and RBAC status console backed by `/api/admin/users`.
 */
export function UsersRbacScreen() {
  const palette = ROLE_PALETTES.ADMIN;
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  /**
   * Fetches all SHAMS accounts and role assignments.
   */
  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const rows = await apiClient.request<UserRow[]>('/admin/users');
      setUsers(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  /**
   * Toggles a user's active status and records an audit entry on the backend.
   *
   * @param user Target user record.
   */
  async function handleToggleActive(user: UserRow) {
    const nextActive = !Boolean(user.is_active);
    setBusyId(user.id);
    setError(null);
    try {
      await apiClient.request(`/admin/users/${user.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      setUsers((prev) =>
        prev.map((row) => (row.id === user.id ? { ...row, is_active: nextActive ? 1 : 0 } : row))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    } finally {
      setBusyId(null);
    }
  }

  const filteredUsers = useMemo(
    () => (roleFilter === 'ALL' ? users : users.filter((u) => u.role === roleFilter)),
    [users, roleFilter]
  );

  const activeCount = useMemo(
    () => users.filter((u) => Boolean(u.is_active)).length,
    [users]
  );

  return (
    <View style={styles.container}>
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.muted}>Total Users</Text>
          <Text style={[styles.kpiValue, { color: GLOBAL_TOKENS.foreground }]}>{users.length}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.muted}>Active</Text>
          <Text style={[styles.kpiValue, { color: GLOBAL_TOKENS.successFg }]}>{activeCount}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.muted}>Inactive</Text>
          <Text style={[styles.kpiValue, { color: palette.accent }]}>
            {users.length - activeCount}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Users & RBAC</Text>
          <Pressable
            onPress={() => void loadUsers()}
            style={[styles.btn, { backgroundColor: palette.accent }]}
          >
            <Text style={styles.btnText}>Refresh</Text>
          </Pressable>
        </View>

        <View style={styles.chips}>
          {ROLE_FILTERS.map((filter) => {
            const active = filter === roleFilter;
            return (
              <Pressable
                key={filter}
                onPress={() => setRoleFilter(filter)}
                style={[
                  styles.chip,
                  active && { borderColor: palette.accent, backgroundColor: palette.tint },
                ]}
              >
                <Text style={[styles.chipText, active && { color: palette.accent }]}>{filter}</Text>
              </Pressable>
            );
          })}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : (
        filteredUsers.map((user) => {
          const isActive = Boolean(user.is_active);
          return (
            <View key={user.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.userName}>
                    {user.full_name} · <Text style={{ color: palette.accent }}>{user.role}</Text>
                  </Text>
                  <Text style={styles.muted}>
                    {user.email}
                    {user.department_name ? ` · ${user.department_name}` : ''}
                  </Text>
                  <Text style={styles.muted}>
                    Status: {isActive ? 'ACTIVE' : 'INACTIVE'}
                    {user.last_login_at ? ` · Last login: ${user.last_login_at}` : ''}
                  </Text>
                </View>

                <Pressable
                  disabled={busyId === user.id}
                  onPress={() => void handleToggleActive(user)}
                  style={[
                    styles.btn,
                    { backgroundColor: isActive ? GLOBAL_TOKENS.dangerFg : GLOBAL_TOKENS.successFg },
                  ]}
                >
                  <Text style={styles.btnText}>
                    {busyId === user.id ? '...' : isActive ? 'Deactivate' : 'Activate'}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpiCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 14,
    gap: 4,
  },
  kpiValue: { fontSize: 22, fontWeight: '800' },
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  userName: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  flex: { flex: 1, minWidth: 200 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
  },
  chipText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  btn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
});
