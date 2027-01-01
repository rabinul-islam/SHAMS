import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DatePickerField } from '../ui/DatePickerField';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

export interface RangeDoctorItem {
  id: number;
  full_name: string;
  department_id: number | null;
  department_name: string | null;
  specialty: string | null;
  consultation_fee: string | number | null;
  rating: string | number | null;
  open_slot_count: number;
  sample_slots: string[];
}

interface DoctorRangeFilterProps {
  role: 'PATIENT' | 'CLERK';
  onSelectSlot?: (doctor: RangeDoctorItem, slotStart: string) => void;
}

export function DoctorRangeFilter({ role, onSelectSlot }: DoctorRangeFilterProps) {
  const palette = ROLE_PALETTES[role];
  const today = new Date().toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(nextWeek);
  const [search, setSearch] = useState('');
  const [doctors, setDoctors] = useState<RangeDoctorItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runFilter() {
    setLoading(true);
    setError(null);
    try {
      const url =
        `/directory/available-range?fromDate=${encodeURIComponent(fromDate)}` +
        `&toDate=${encodeURIComponent(toDate)}` +
        `&search=${encodeURIComponent(search.trim())}`;
      const res = await apiClient.request<{ doctors: RangeDoctorItem[] }>(url);
      setDoctors(res.doctors || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to filter doctors by date range.');
    } finally {
      setLoading(false);
    }
  }

  function clearFilter() {
    setFromDate(today);
    setToDate(nextWeek);
    setSearch('');
    setDoctors([]);
    setError(null);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        {role === 'CLERK' ? 'Clerk OPD Availability (Date to Date)' : 'Filter Doctors by Date Range'}
      </Text>

      <View style={styles.row}>
        <View style={styles.flex}>
          <DatePickerField label="From Date" value={fromDate} onChange={setFromDate} minDate={today} accentRole={role} />
        </View>
        <View style={styles.flex}>
          <DatePickerField label="To Date" value={toDate} onChange={setToDate} minDate={fromDate || today} accentRole={role} />
        </View>
      </View>

      <View style={styles.row}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search doctor, specialty, or department"
          style={[styles.input, styles.flex]}
        />
        <Pressable onPress={() => void runFilter()} style={[styles.btn, { backgroundColor: palette.accent }]}>
          <Text style={styles.btnText}>Filter</Text>
        </Pressable>
        <Pressable onPress={clearFilter} style={styles.clearBtn}>
          <Text style={styles.clearText}>Clear</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.err}>{error}</Text> : null}
      {loading ? <ActivityIndicator color={palette.accent} /> : null}

      {doctors.map((doc) => (
        <View key={doc.id} style={styles.docCard}>
          <Text style={styles.docName}>{doc.full_name}</Text>
          <Text style={styles.muted}>
            {doc.specialty || 'General'} · {doc.department_name || 'OPD'} · {doc.open_slot_count} open slots
          </Text>
          <View style={styles.slotRow}>
            {(doc.sample_slots || []).map((slot) => (
              <Pressable
                key={slot}
                onPress={() => onSelectSlot?.(doc, slot)}
                style={[styles.slotChip, { borderColor: palette.accent }]}
              >
                <Text style={[styles.slotText, { color: palette.accent }]}>{slot.slice(0, 16)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: GLOBAL_TOKENS.card, borderWidth: 1, borderColor: GLOBAL_TOKENS.border, borderRadius: GLOBAL_TOKENS.radiusLg, padding: 16, gap: 12 },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 160 },
  input: { borderWidth: 1, borderColor: GLOBAL_TOKENS.border, borderRadius: GLOBAL_TOKENS.radiusSm, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#FFFFFF', color: GLOBAL_TOKENS.foreground },
  btn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  clearBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: GLOBAL_TOKENS.radiusSm, borderWidth: 1, borderColor: GLOBAL_TOKENS.border, backgroundColor: '#FFFFFF' },
  clearText: { color: GLOBAL_TOKENS.foreground, fontWeight: '700', fontSize: 13 },
  err: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
  docCard: { borderTopWidth: 1, borderTopColor: GLOBAL_TOKENS.border, paddingTop: 12, gap: 6 },
  docName: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  slotRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  slotChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  slotText: { fontSize: 12, fontWeight: '700' },
});
