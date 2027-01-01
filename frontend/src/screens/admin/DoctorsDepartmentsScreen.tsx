import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface DepartmentRow {
  id: number;
  name: string;
  code: string;
  is_active: number | boolean;
}

interface DoctorRow {
  id: number;
  full_name: string;
  department_name: string | null;
  specialty: string | null;
  consultation_fee: string | number | null;
  rating: string | number | null;
  experience_years: number | null;
}

/**
 * Admin directory screen displaying hospital departments and doctor profiles via `/api/directory`.
 */
export function DoctorsDepartmentsScreen() {
  const palette = ROLE_PALETTES.ADMIN;
  const [tab, setTab] = useState<'DOCTORS' | 'DEPARTMENTS'>('DOCTORS');
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [doctors, setDoctors] = useState<DoctorRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Loads department and doctor records from the backend directory endpoint.
   */
  async function loadDirectory() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.request<{
        departments: DepartmentRow[];
        doctors: DoctorRow[];
      }>('/directory');
      setDepartments(data.departments || []);
      setDoctors(data.doctors || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load directory.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDirectory();
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            {(['DOCTORS', 'DEPARTMENTS'] as const).map((key) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setTab(key)}
                  style={[
                    styles.chip,
                    active && { borderColor: palette.accent, backgroundColor: palette.tint },
                  ]}
                >
                  <Text style={[styles.chipText, active && { color: palette.accent }]}>
                    {key === 'DOCTORS' ? `Doctors (${doctors.length})` : `Departments (${departments.length})`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            onPress={() => void loadDirectory()}
            style={[styles.btn, { backgroundColor: palette.accent }]}
          >
            <Text style={styles.btnText}>Refresh</Text>
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : tab === 'DOCTORS' ? (
        doctors.map((doc) => (
          <View key={doc.id} style={styles.card}>
            <Text style={styles.title}>{doc.full_name}</Text>
            <Text style={styles.muted}>
              {doc.specialty || 'General'} · {doc.department_name || 'Unassigned'}
            </Text>
            <Text style={styles.muted}>
              Fee: ${Number(doc.consultation_fee || 0).toFixed(2)} · Exp: {doc.experience_years ?? 0} yrs ·
              Rating: {doc.rating ?? 'N/A'}
            </Text>
          </View>
        ))
      ) : (
        departments.map((dept) => (
          <View key={dept.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{dept.name}</Text>
              <Text style={[styles.code, { color: palette.accent }]}>{dept.code}</Text>
            </View>
            <Text style={styles.muted}>
              Status: {Boolean(dept.is_active) ? 'ACTIVE' : 'INACTIVE'}
            </Text>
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
  title: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  code: { fontSize: 13, fontWeight: '800', fontFamily: 'monospace' },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
  },
  chipText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  btn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
});
