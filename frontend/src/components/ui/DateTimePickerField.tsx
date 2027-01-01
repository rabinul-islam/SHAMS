import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from '../../theme/roleThemes';

interface DateTimePickerFieldProps {
  label: string;
  value: string; // 'YYYY-MM-DD HH:mm:ss' or ''
  onChange: (nextSqlDateTime: string) => void;
  placeholder?: string;
  minDate?: string; // 'YYYY-MM-DD'
  accentRole?: Extract<UserRole, 'PATIENT' | 'DOCTOR' | 'CLERK' | 'ADMIN'>;
  minuteStep?: number; // e.g., 15
  disabled?: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function parseSqlDateTime(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
  };
}

function toInputLocal(value: string): string {
  const p = parseSqlDateTime(value);
  if (!p) return '';
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

export function DateTimePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select date & time',
  minDate,
  accentRole = 'PATIENT',
  minuteStep = 15,
  disabled = false,
}: DateTimePickerFieldProps) {
  const accent = ROLE_PALETTES[accentRole].accent;
  const [open, setOpen] = useState(false);

  const initial = useMemo(() => {
    const p = parseSqlDateTime(value);
    if (p) return p;
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      hour: 10,
      minute: 0,
    };
  }, [value]);

  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [day, setDay] = useState(initial.day);
  const [hour, setHour] = useState(initial.hour);
  const [minute, setMinute] = useState(initial.minute);

  useEffect(() => {
    setYear(initial.year);
    setMonth(initial.month);
    setDay(initial.day);
    setHour(initial.hour);
    setMinute(initial.minute);
  }, [initial.year, initial.month, initial.day, initial.hour, initial.minute]);

  const years = useMemo(() => {
    const nowY = new Date().getFullYear();
    return [nowY, nowY + 1, nowY + 2];
  }, []);

  const maxDay = daysInMonth(year, month - 1);
  const days = useMemo(() => Array.from({ length: maxDay }, (_, i) => i + 1), [maxDay]);
  const hours = useMemo(() => Array.from({ length: 24 }, (_, i) => i), []);
  const minutes = useMemo(() => {
    const list: number[] = [];
    for (let m = 0; m < 60; m += minuteStep) list.push(m);
    return list;
  }, [minuteStep]);

  function applySelection(y = year, mo = month, d = day, h = hour, mi = minute) {
    const safeDay = Math.min(d, daysInMonth(y, mo - 1));
    onChange(`${y}-${pad2(mo)}-${pad2(safeDay)} ${pad2(h)}:${pad2(mi)}:00`);
    setOpen(false);
  }

  if (Platform.OS === 'web') {
    const minAttr = minDate ? `${minDate}T00:00` : undefined;
    return (
      <View style={styles.wrap}>
        <Text style={styles.label}>{label}</Text>
        <input
          type="datetime-local"
          value={toInputLocal(value)}
          min={minAttr}
          step={minuteStep * 60}
          disabled={disabled}
          onChange={(e) => {
            const raw = e.target.value;
            onChange(raw ? `${raw.replace('T', ' ')}:00` : '');
          }}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            borderWidth: 1,
            borderStyle: 'solid',
            borderColor: GLOBAL_TOKENS.border,
            borderRadius: GLOBAL_TOKENS.radiusSm,
            paddingLeft: 12,
            paddingRight: 12,
            paddingTop: 9,
            paddingBottom: 9,
            fontSize: 14,
            color: GLOBAL_TOKENS.foreground,
            backgroundColor: disabled ? '#F1F5F9' : '#FFFFFF',
            fontFamily: 'inherit',
          }}
        />
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[styles.trigger, disabled && styles.triggerDisabled]}
      >
        <Text style={[styles.triggerText, !value && styles.placeholderText]}>
          {value || placeholder}
        </Text>
        <Text style={{ color: accent, fontSize: 15 }}>🕒</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{label}</Text>
            <Text style={styles.preview}>
              {year}-{pad2(month)}-{pad2(Math.min(day, maxDay))} {pad2(hour)}:{pad2(minute)}
            </Text>

            <View style={styles.cols}>
              <ScrollView style={styles.col}>
                {years.map((y) => (
                  <Pressable
                    key={y}
                    onPress={() => setYear(y)}
                    style={[styles.opt, y === year && { backgroundColor: accent }]}
                  >
                    <Text style={[styles.optText, y === year && styles.optActive]}>{y}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView style={styles.col}>
                {MONTHS.map((m, i) => (
                  <Pressable
                    key={m}
                    onPress={() => setMonth(i + 1)}
                    style={[styles.opt, i + 1 === month && { backgroundColor: accent }]}
                  >
                    <Text style={[styles.optText, i + 1 === month && styles.optActive]}>{m}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView style={styles.col}>
                {days.map((d) => (
                  <Pressable
                    key={d}
                    onPress={() => setDay(d)}
                    style={[styles.opt, d === Math.min(day, maxDay) && { backgroundColor: accent }]}
                  >
                    <Text style={[styles.optText, d === Math.min(day, maxDay) && styles.optActive]}>
                      {pad2(d)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView style={styles.col}>
                {hours.map((h) => (
                  <Pressable
                    key={h}
                    onPress={() => setHour(h)}
                    style={[styles.opt, h === hour && { backgroundColor: accent }]}
                  >
                    <Text style={[styles.optText, h === hour && styles.optActive]}>{pad2(h)}h</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView style={styles.col}>
                {minutes.map((mi) => (
                  <Pressable
                    key={mi}
                    onPress={() => setMinute(mi)}
                    style={[styles.opt, mi === minute && { backgroundColor: accent }]}
                  >
                    <Text style={[styles.optText, mi === minute && styles.optActive]}>
                      {pad2(mi)}m
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            <View style={styles.actions}>
              <Pressable onPress={() => onChange('')} style={styles.secBtn}>
                <Text style={styles.secText}>Clear</Text>
              </Pressable>
              <Pressable onPress={() => setOpen(false)} style={styles.secBtn}>
                <Text style={styles.secText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => applySelection()}
                style={[styles.priBtn, { backgroundColor: accent }]}
              >
                <Text style={styles.priText}>Apply</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  label: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.mutedFg },
  trigger: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  triggerDisabled: { backgroundColor: '#F1F5F9' },
  triggerText: { fontSize: 14, color: GLOBAL_TOKENS.foreground },
  placeholderText: { color: GLOBAL_TOKENS.mutedFg },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: GLOBAL_TOKENS.card, borderRadius: GLOBAL_TOKENS.radiusLg, padding: 18, gap: 12 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  preview: { fontSize: 14, fontWeight: '700', color: GLOBAL_TOKENS.mutedFg },
  cols: { flexDirection: 'row', gap: 6, height: 210 },
  col: { flex: 1, borderWidth: 1, borderColor: GLOBAL_TOKENS.border, borderRadius: GLOBAL_TOKENS.radiusSm },
  opt: { paddingVertical: 7, alignItems: 'center', borderRadius: 6 },
  optText: { fontSize: 12, fontWeight: '600', color: GLOBAL_TOKENS.foreground },
  optActive: { color: '#FFFFFF' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  secBtn: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: GLOBAL_TOKENS.radiusSm, borderWidth: 1, borderColor: GLOBAL_TOKENS.border },
  secText: { fontSize: 13, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  priBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: GLOBAL_TOKENS.radiusSm },
  priText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
