import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DatePickerField } from '../../components/ui/DatePickerField';
import { DateTimePickerField } from '../../components/ui/DateTimePickerField';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface DoctorItem {
  id: number;
  full_name: string;
  department_id: number | null;
  department_name: string | null;
  specialty: string | null;
  qualifications?: string | null;
  languages?: string | null;
  bio?: string | null;
  experience_years?: number | null;
  consultation_fee: string | number | null;
  rating: string | number | null;
}

interface DoctorSlot {
  shift_id: number;
  date: string;
  day_of_week: number;
  slot_start: string;
  booked_count: number;
  max_capacity: number;
  remaining: number;
  is_available: boolean;
}

interface FindDoctorsScreenProps {
  patientId: number;
  onBooked?: (tokenCode: string) => void;
}

const DEFAULT_SLOT = '2026-12-28 11:00:00';

const TIME_PRESETS = [
  { label: 'All Day', from: '00:00', to: '23:59' },
  { label: 'Morning', from: '08:00', to: '12:59' },
  { label: 'Afternoon', from: '13:00', to: '17:59' },
  { label: 'Evening', from: '18:00', to: '23:59' },
] as const;

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeSlotStart(raw: string): string {
  const trimmed = raw.trim().replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  return trimmed;
}

function normalizeHhMm(raw: string, fallback: string): string {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function getInitials(name: string): string {
  const cleaned = name.replace(/^dr\.?\s+/i, '').trim();
  return (
    cleaned
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'DR'
  );
}

export function FindDoctorsScreen({ patientId, onBooked }: FindDoctorsScreenProps) {
  const palette = ROLE_PALETTES.PATIENT;
  const today = useMemo(() => toLocalIsoDate(new Date()), []);

  const [search, setSearch] = useState('');
  const [slotStart, setSlotStart] = useState(DEFAULT_SLOT);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [doctors, setDoctors] = useState<DoctorItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [bookingId, setBookingId] = useState<number | null>(null);
  const [bookedDoctorId, setBookedDoctorId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Single scheduling date + OPD time schedule state for the expanded doctor
  const [scheduleDate, setScheduleDate] = useState(today);
  const [timeFrom, setTimeFrom] = useState('00:00');
  const [timeTo, setTimeTo] = useState('23:59');
  const [activeDoctorId, setActiveDoctorId] = useState<number | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [doctorSlots, setDoctorSlots] = useState<DoctorSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<DoctorSlot | null>(null);

  async function loadDoctors(
    query = search,
    atSlot = slotStart,
    onlyAvailable = availableOnly
  ) {
    setLoading(true);
    setError(null);
    try {
      const encodedQuery = encodeURIComponent(query.trim());
      const normalizedSlot = normalizeSlotStart(atSlot);
      const path =
        onlyAvailable && normalizedSlot
          ? `/directory/available?slotStart=${encodeURIComponent(normalizedSlot)}&search=${encodedQuery}`
          : `/directory?search=${encodedQuery}`;
      const data = await apiClient.request<{ doctors: DoctorItem[] }>(path);
      setDoctors(data.doctors || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load doctors.');
    } finally {
      setLoading(false);
    }
  }

  async function loadDoctorSlotsForDate(doctorId: number, targetDate = scheduleDate) {
    setSlotsLoading(true);
    setError(null);
    setSelectedSlot(null);
    try {
      const query =
        `/doctors/${doctorId}/slots?fromDate=${encodeURIComponent(targetDate)}` +
        `&toDate=${encodeURIComponent(targetDate)}`;
      const data = await apiClient.request<{ slots: DoctorSlot[] }>(query);
      const nextSlots = (data.slots || []).filter((s) => s.date === targetDate);
      setDoctorSlots(nextSlots);
    } catch (err) {
      setDoctorSlots([]);
      setSelectedSlot(null);
      setError(err instanceof Error ? err.message : 'Unable to load OPD slots.');
    } finally {
      setSlotsLoading(false);
    }
  }

  useEffect(() => {
    void loadDoctors('', DEFAULT_SLOT, false);
  }, []);

  const filteredDoctors = useMemo(() => {
    const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return doctors;

    return doctors.filter((doc) => {
      const haystack = [
        doc.full_name,
        doc.specialty,
        doc.department_name,
        doc.qualifications,
        doc.languages,
        doc.bio,
        doc.experience_years != null ? `${doc.experience_years} yrs` : '',
        doc.consultation_fee != null ? `$${doc.consultation_fee}` : '',
        doc.rating != null ? `${doc.rating}` : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return terms.every((term) => haystack.includes(term));
    });
  }, [doctors, search]);

  const effectiveTimeFrom = normalizeHhMm(timeFrom, '00:00');
  const effectiveTimeTo = normalizeHhMm(timeTo, '23:59');

  const matchingSlots = useMemo(() => {
    const minBound = effectiveTimeFrom <= effectiveTimeTo ? effectiveTimeFrom : '00:00';
    const maxBound = effectiveTimeFrom <= effectiveTimeTo ? effectiveTimeTo : '23:59';

    return doctorSlots.filter((slot) => {
      if (slot.date !== scheduleDate) return false;
      const hhmm = slot.slot_start.slice(11, 16);
      return hhmm >= minBound && hhmm <= maxBound;
    });
  }, [doctorSlots, scheduleDate, effectiveTimeFrom, effectiveTimeTo]);

  useEffect(() => {
    if (!selectedSlot) return;
    const stillMatches = matchingSlots.some(
      (s) => s.slot_start === selectedSlot.slot_start && s.is_available
    );
    if (!stillMatches) {
      setSelectedSlot(null);
    }
  }, [matchingSlots, selectedSlot]);

  function handleClearFilters() {
    setSearch('');
    setSlotStart(DEFAULT_SLOT);
    setAvailableOnly(false);
    setScheduleDate(today);
    setTimeFrom('00:00');
    setTimeTo('23:59');
    setActiveDoctorId(null);
    setBookedDoctorId(null);
    setDoctorSlots([]);
    setSelectedSlot(null);
    setMessage(null);
    setError(null);
    void loadDoctors('', DEFAULT_SLOT, false);
  }

  async function handleToggleDoctorSlots(doc: DoctorItem) {
    if (activeDoctorId === doc.id) {
      setActiveDoctorId(null);
      setSelectedSlot(null);
      return;
    }
    setActiveDoctorId(doc.id);
    setBookedDoctorId(null);
    await loadDoctorSlotsForDate(doc.id, scheduleDate);
  }

  async function handleBook(doc: DoctorItem) {
    const isScheduleMatch =
      activeDoctorId === doc.id &&
      Boolean(selectedSlot) &&
      selectedSlot?.date === scheduleDate &&
      Boolean(selectedSlot?.is_available) &&
      matchingSlots.some((s) => s.slot_start === selectedSlot?.slot_start);

    if (!isScheduleMatch || !selectedSlot) {
      setError('Select a scheduling date and time slot matching the doctor OPD schedule.');
      return;
    }

    setBookingId(doc.id);
    setMessage(null);
    setError(null);
    try {
      const res = await apiClient.request<{ tokenCode: string }>('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          doctorId: doc.id,
          departmentId: doc.department_id || 1,
          shiftId: selectedSlot.shift_id,
          slotStart: selectedSlot.slot_start,
          visitType: 'OPD',
        }),
      });
      setMessage(
        `Booked with ${doc.full_name} (${selectedSlot.slot_start.slice(0, 16)}) — Token ${res.tokenCode}`
      );
      setBookedDoctorId(doc.id);
      onBooked?.(res.tokenCode);
      await loadDoctorSlotsForDate(doc.id, scheduleDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking conflict or error.');
      await loadDoctorSlotsForDate(doc.id, scheduleDate);
    } finally {
      setBookingId(null);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Find Doctors & Book OPD Slot</Text>
        <View style={styles.row}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Name, specialty, department, FCPS, Bengali, fee..."
            style={[styles.input, styles.flex]}
          />
          <Pressable
            onPress={() => void loadDoctors(search, slotStart, availableOnly)}
            style={[styles.btn, { backgroundColor: palette.accent }]}
          >
            <Text style={styles.btnText}>Search</Text>
          </Pressable>
          <Pressable onPress={handleClearFilters} style={styles.clearBtn}>
            <Text style={styles.clearBtnText}>Clear</Text>
          </Pressable>
        </View>

        <DateTimePickerField
          label="Filter by Date & Time"
          value={slotStart}
          onChange={(next) => {
            const normalized = normalizeSlotStart(next);
            setSlotStart(normalized);
            setAvailableOnly(true);
            void loadDoctors(search, normalized, true);
          }}
          minDate={today}
          accentRole="PATIENT"
        />

        <View style={styles.row}>
          <Pressable
            onPress={() => {
              const next = !availableOnly;
              setAvailableOnly(next);
              void loadDoctors(search, slotStart, next);
            }}
            style={[
              styles.toggleChip,
              availableOnly && { borderColor: palette.accent, backgroundColor: palette.tint },
            ]}
          >
            <Text style={[styles.toggleText, availableOnly && { color: palette.accent }]}>
              {availableOnly
                ? `Available at ${normalizeSlotStart(slotStart).slice(0, 16)}`
                : 'Showing all active doctors'}
            </Text>
          </Pressable>

          {availableOnly ? (
            <Pressable
              onPress={() => {
                setAvailableOnly(false);
                void loadDoctors(search, slotStart, false);
              }}
              style={styles.clearBtn}
            >
              <Text style={styles.clearBtnText}>Show All</Text>
            </Pressable>
          ) : null}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.success}>{message}</Text> : null}
      </View>

      {loading ? (
        <ActivityIndicator color={palette.accent} />
      ) : filteredDoctors.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No doctors match your current search or time filter.</Text>
        </View>
      ) : (
        filteredDoctors.map((doc) => {
          const isExpanded = activeDoctorId === doc.id;
          const bookingEnabled =
            isExpanded &&
            Boolean(selectedSlot) &&
            selectedSlot?.date === scheduleDate &&
            Boolean(selectedSlot?.is_available) &&
            matchingSlots.some((s) => s.slot_start === selectedSlot?.slot_start);
          const justBooked = bookedDoctorId === doc.id && Boolean(message);

          return (
            <View key={doc.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.doctorLeft}>
                  <View style={[styles.avatarBadge, { backgroundColor: palette.accent }]}>
                    <Text style={styles.avatarText}>{getInitials(doc.full_name)}</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.docName}>{doc.full_name}</Text>
                    <Text style={styles.muted}>
                      {doc.specialty || 'General'} · {doc.department_name || 'OPD'}
                    </Text>
                    {doc.qualifications || doc.languages ? (
                      <Text style={styles.metaSmall}>
                        {[doc.qualifications, doc.languages].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null}
                    <Text style={styles.muted}>
                      Fee: ${Number(doc.consultation_fee || 0).toFixed(2)} · Rating:{' '}
                      {doc.rating ?? 'N/A'}
                      {doc.experience_years != null ? ` · ${doc.experience_years} yrs exp` : ''}
                    </Text>
                  </View>
                </View>

                <View style={styles.actionStack}>
                  <Pressable
                    onPress={() => void handleToggleDoctorSlots(doc)}
                    style={styles.clearBtn}
                  >
                    <Text style={styles.clearBtnText}>
                      {isExpanded ? 'Hide Slots' : 'OPD Slots'}
                    </Text>
                  </Pressable>

                  {bookingEnabled ? (
                    <Pressable
                      onPress={() => void handleBook(doc)}
                      disabled={bookingId === doc.id}
                      style={[styles.btn, { backgroundColor: palette.accent }]}
                    >
                      <Text style={styles.btnText}>
                        {bookingId === doc.id ? 'Booking...' : 'Confirm Slot'}
                      </Text>
                    </Pressable>
                  ) : justBooked ? (
                    <View style={styles.bookedBadge}>
                      <Text style={styles.bookedBadgeText}>Booked</Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {isExpanded ? (
                <View style={styles.slotPanel}>
                  <DatePickerField
                    label="Scheduling Date"
                    value={scheduleDate}
                    onChange={(next) => {
                      setScheduleDate(next);
                      setBookedDoctorId(null);
                      if (next) void loadDoctorSlotsForDate(doc.id, next);
                    }}
                    minDate={today}
                    accentRole="PATIENT"
                  />

                  <View style={styles.row}>
                    <View style={styles.flex}>
                      <Text style={styles.metaSmall}>OPD Start Time (HH:MM)</Text>
                      <TextInput
                        value={timeFrom}
                        onChangeText={setTimeFrom}
                        placeholder="09:00"
                        style={styles.input}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.metaSmall}>OPD End Time (HH:MM)</Text>
                      <TextInput
                        value={timeTo}
                        onChangeText={setTimeTo}
                        placeholder="18:00"
                        style={styles.input}
                      />
                    </View>
                  </View>

                  <View style={styles.chipWrap}>
                    {TIME_PRESETS.map((preset) => {
                      const active =
                        effectiveTimeFrom === preset.from && effectiveTimeTo === preset.to;
                      return (
                        <Pressable
                          key={preset.label}
                          onPress={() => {
                            setTimeFrom(preset.from);
                            setTimeTo(preset.to);
                          }}
                          style={[
                            styles.presetChip,
                            active && {
                              backgroundColor: palette.tint,
                              borderColor: palette.accent,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.presetChipText,
                              active && { color: palette.accent },
                            ]}
                          >
                            {preset.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {slotsLoading ? (
                    <ActivityIndicator color={palette.accent} />
                  ) : matchingSlots.length === 0 ? (
                    <Text style={styles.muted}>
                      No OPD schedule match for {scheduleDate} ({effectiveTimeFrom}–{effectiveTimeTo}).
                      Booking stays disabled.
                    </Text>
                  ) : (
                    <View style={styles.chipWrap}>
                      {matchingSlots.map((slot) => {
                        const isSelected = selectedSlot?.slot_start === slot.slot_start;
                        const full = !slot.is_available;
                        return (
                          <Pressable
                            key={slot.slot_start}
                            disabled={full}
                            onPress={() => {
                              setSelectedSlot(slot);
                              setSlotStart(slot.slot_start);
                              setBookedDoctorId(null);
                            }}
                            style={[
                              styles.slotChip,
                              full && styles.slotChipFull,
                              isSelected && {
                                backgroundColor: palette.accent,
                                borderColor: palette.accent,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.slotChipText,
                                full && styles.slotChipTextFull,
                                isSelected && { color: '#FFFFFF' },
                              ]}
                            >
                              {slot.slot_start.slice(11, 16)}
                              {full ? ' · Full' : slot.max_capacity > 1 ? ` · ${slot.remaining}/${slot.max_capacity} left` : ''}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              ) : null}
            </View>
          );
        })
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
  doctorLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatarBadge: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  docName: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  metaSmall: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg },
  row: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  actionStack: { gap: 6, alignItems: 'flex-end' },
  flex: { flex: 1, minWidth: 140 },
  input: {
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: GLOBAL_TOKENS.foreground,
    backgroundColor: '#FFFFFF',
  },
  toggleChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    backgroundColor: '#FFFFFF',
  },
  toggleText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  btn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: GLOBAL_TOKENS.radiusSm },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  clearBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    backgroundColor: '#FFFFFF',
  },
  clearBtnText: { color: GLOBAL_TOKENS.foreground, fontWeight: '700', fontSize: 13 },
  bookedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
  },
  bookedBadgeText: { color: '#166534', fontSize: 12, fontWeight: '700' },
  slotPanel: {
    borderTopWidth: 1,
    borderTopColor: GLOBAL_TOKENS.border,
    paddingTop: 12,
    gap: 10,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    backgroundColor: '#FFFFFF',
  },
  presetChipText: { fontSize: 12, fontWeight: '600', color: GLOBAL_TOKENS.foreground },
  slotChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    backgroundColor: '#FFFFFF',
  },
  slotChipFull: { backgroundColor: '#F1F5F9', opacity: 0.65 },
  slotChipText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  slotChipTextFull: { color: GLOBAL_TOKENS.mutedFg },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
  success: { color: GLOBAL_TOKENS.successFg, fontSize: 13, fontWeight: '600' },
});
