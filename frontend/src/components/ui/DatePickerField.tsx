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

interface DatePickerFieldProps {
  label: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (nextIsoDate: string) => void;
  placeholder?: string;
  minDate?: string; // YYYY-MM-DD
  maxDate?: string; // YYYY-MM-DD
  accentRole?: Extract<UserRole, 'PATIENT' | 'DOCTOR' | 'CLERK' | 'ADMIN'>;
  disabled?: boolean;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * Cross-platform date picker: uses native HTML5 <input type="date"> on Web
 * and a modal Year/Month/Day selector on iOS/Android.
 */
export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select date',
  minDate,
  maxDate,
  accentRole = 'PATIENT',
  disabled = false,
}: DatePickerFieldProps) {
  const accent = ROLE_PALETTES[accentRole].accent;
  const [open, setOpen] = useState(false);

  const initial = useMemo(() => {
    const parsed = parseIsoDate(value);
    if (parsed) return parsed;
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  }, [value]);

  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [day, setDay] = useState(initial.day);

  useEffect(() => {
    setYear(initial.year);
    setMonth(initial.month);
    setDay(initial.day);
  }, [initial.year, initial.month, initial.day]);

  const years = useMemo(() => {
    const minY = parseIsoDate(minDate || '')?.year ?? 1920;
    const maxY = parseIsoDate(maxDate || '')?.year ?? new Date().getFullYear() + 2;
    const list: number[] = [];
    for (let y = maxY; y >= minY; y -= 1) {
      list.push(y);
    }
    return list;
  }, [minDate, maxDate]);

  const maxDay = daysInMonth(year, month - 1);
  const days = useMemo(
    () => Array.from({ length: maxDay }, (_, idx) => idx + 1),
    [maxDay]
  );

  function clampAndConfirm(nextYear: number, nextMonth: number, nextDay: number) {
    const safeDay = Math.min(nextDay, daysInMonth(nextYear, nextMonth - 1));
    let iso = `${nextYear}-${pad2(nextMonth)}-${pad2(safeDay)}`;
    if (minDate && iso < minDate) iso = minDate;
    if (maxDate && iso > maxDate) iso = maxDate;
    onChange(iso);
    setOpen(false);
  }

  if (Platform.OS === 'web') {
    return (
      <View style={styles.wrap}>
        <Text style={styles.label}>{label}</Text>
        <input
          type="date"
          value={parseIsoDate(value) ? value : ''}
          min={minDate}
          max={maxDate}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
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
        <Text style={[styles.calendarIcon, { color: accent }]}>📅</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{label}</Text>
            <Text style={styles.modalPreview}>
              {year}-{pad2(month)}-{pad2(Math.min(day, maxDay))}
            </Text>

            <View style={styles.columns}>
              <ScrollView style={styles.col} contentContainerStyle={styles.colPad}>
                {years.map((y) => (
                  <Pressable
                    key={y}
                    onPress={() => setYear(y)}
                    style={[styles.option, y === year && { backgroundColor: accent }]}
                  >
                    <Text style={[styles.optionText, y === year && styles.optionTextActive]}>
                      {y}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <ScrollView style={styles.col} contentContainerStyle={styles.colPad}>
                {MONTHS.map((mLabel, idx) => {
                  const mNum = idx + 1;
                  const active = mNum === month;
                  return (
                    <Pressable
                      key={mLabel}
                      onPress={() => setMonth(mNum)}
                      style={[styles.option, active && { backgroundColor: accent }]}
                    >
                      <Text style={[styles.optionText, active && styles.optionTextActive]}>
                        {mLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <ScrollView style={styles.col} contentContainerStyle={styles.colPad}>
                {days.map((d) => {
                  const active = d === Math.min(day, maxDay);
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setDay(d)}
                      style={[styles.option, active && { backgroundColor: accent }]}
                    >
                      <Text style={[styles.optionText, active && styles.optionTextActive]}>
                        {pad2(d)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.actions}>
              <Pressable onPress={() => onChange('')} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Clear</Text>
              </Pressable>
              <Pressable onPress={() => setOpen(false)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => clampAndConfirm(year, month, day)}
                style={[styles.primaryBtn, { backgroundColor: accent }]}
              >
                <Text style={styles.primaryBtnText}>Apply</Text>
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
    alignItems: 'center',
    justifyContent: 'space-between',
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
  calendarIcon: { fontSize: 15 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 18,
    gap: 12,
    maxHeight: '80%',
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  modalPreview: { fontSize: 14, fontWeight: '700', color: GLOBAL_TOKENS.mutedFg },
  columns: { flexDirection: 'row', gap: 8, height: 220 },
  col: {
    flex: 1,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
  },
  colPad: { padding: 4, gap: 2 },
  option: { paddingVertical: 7, paddingHorizontal: 8, borderRadius: 6, alignItems: 'center' },
  optionText: { fontSize: 13, color: GLOBAL_TOKENS.foreground, fontWeight: '600' },
  optionTextActive: { color: '#FFFFFF' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  primaryBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: GLOBAL_TOKENS.radiusSm },
  primaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
