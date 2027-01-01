import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface DoctorShift {
  id: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  slot_minutes: number;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function DoctorOpdScheduleCard() {
  const accent = ROLE_PALETTES.DOCTOR.accent;
  const [shifts, setShifts] = useState<DoctorShift[]>([]);
  const [dayOfWeek, setDayOfWeek] = useState<number>(1); // Monday
  const [startTime, setStartTime] = useState('09:00:00');
  const [endTime, setEndTime] = useState('13:00:00');
  const [slotMinutes, setSlotMinutes] = useState('15');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadShifts() {
    try {
      const res = await apiClient.request<{ shifts: DoctorShift[] }>('/doctors/me/shifts');
      setShifts(res.shifts || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load OPD shifts.');
    }
  }

  useEffect(() => {
    void loadShifts();
  }, []);

  async function handleAddShift() {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiClient.request('/doctors/me/shifts', {
        method: 'POST',
        body: JSON.stringify({
          day_of_week: dayOfWeek,
          start_time: startTime.trim(),
          end_time: endTime.trim(),
          slot_minutes: Number(slotMinutes) || 15,
        }),
      });
      setStatusMsg(`Saved ${DAYS[dayOfWeek]} OPD window (${startTime} – ${endTime}).`);
      await loadShifts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save OPD shift.');
    }
  }

  async function handleDelete(id: number) {
    await apiClient.request(`/doctors/me/shifts/${id}`, { method: 'DELETE' });
    await loadShifts();
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>OPD Consultation Days & Times</Text>
      <Text style={styles.muted}>
        Choose which days and hours you see OPD patients. Patients and clerks use this for date-to-date filtering.
      </Text>

      <View style={styles.dayRow}>
        {DAYS.map((label, idx) => {
          const active = idx === dayOfWeek;
          return (
            <Pressable
              key={label}
              onPress={() => setDayOfWeek(idx)}
              style={[
                styles.dayChip,
                active && { backgroundColor: accent, borderColor: accent },
              ]}
            >
              <Text style={[styles.dayText, active && { color: '#FFFFFF' }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.row}>
        <TextInput
          value={startTime}
          onChangeText={setStartTime}
          placeholder="Start HH:MM:SS"
          style={[styles.input, styles.flex]}
        />
        <TextInput
          value={endTime}
          onChangeText={setEndTime}
          placeholder="End HH:MM:SS"
          style={[styles.input, styles.flex]}
        />
        <TextInput
          value={slotMinutes}
          onChangeText={setSlotMinutes}
          placeholder="Mins"
          keyboardType="numeric"
          style={[styles.input, { width: 76 }]}
        />
        <Pressable onPress={() => void handleAddShift()} style={[styles.btn, { backgroundColor: accent }]}>
          <Text style={styles.btnText}>Add</Text>
        </Pressable>
      </View>

      {errorMsg ? <Text style={styles.err}>{errorMsg}</Text> : null}
      {statusMsg ? <Text style={styles.ok}>{statusMsg}</Text> : null}

      {shifts.map((s) => (
        <View key={s.id} style={styles.shiftRow}>
          <Text style={styles.shiftText}>
            {DAYS[s.day_of_week]} · {s.start_time} – {s.end_time} ({s.slot_minutes} min slots)
          </Text>
          <Pressable onPress={() => void handleDelete(s.id)}>
            <Text style={styles.removeText}>Remove</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: GLOBAL_TOKENS.card, borderWidth: 1, borderColor: GLOBAL_TOKENS.border, borderRadius: GLOBAL_TOKENS.radiusLg, padding: 18, gap: 12 },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: GLOBAL_TOKENS.border },
  dayText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 110 },
  input: { borderWidth: 1, borderColor: GLOBAL_TOKENS.border, borderRadius: GLOBAL_TOKENS.radiusSm, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: '#FFFFFF', color: GLOBAL_TOKENS.foreground },
  btn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  shiftRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: GLOBAL_TOKENS.border, paddingTop: 10 },
  shiftText: { fontSize: 13, fontWeight: '600', color: GLOBAL_TOKENS.foreground },
  removeText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.dangerFg },
  err: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
  ok: { color: GLOBAL_TOKENS.successFg, fontSize: 13, fontWeight: '600' },
});
