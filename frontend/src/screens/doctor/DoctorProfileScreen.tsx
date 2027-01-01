import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChangePasswordCard } from '../../components/profile/ChangePasswordCard';
import { DoctorOpdScheduleCard } from '../../components/profile/DoctorOpdScheduleCard';
import { StatCard, StatusBadge } from '../../components/ui/ShamsPrimitives';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';
import { PersistedSession } from '../../utils/storage';

interface DoctorProfileDto {
  full_name: string;
  email: string;
  phone: string | null;
  department_name?: string | null;
  specialty?: string | null;
  qualifications?: string | null;
  languages?: string | null;
  bio?: string | null;
  consultation_fee?: number | string | null;
  rating?: number | string | null;
  experience_years?: number | null;
  stats?: { queue_count?: number; consultations_count?: number; prescriptions_count?: number };
}

export function DoctorProfileScreen({
  session,
  onLogout,
  onNavigate,
  onSessionNameUpdated,
}: {
  session: PersistedSession;
  onLogout: () => void;
  onNavigate?: (key: string) => void;
  onSessionNameUpdated?: (fullName: string) => void;
}) {
  const palette = ROLE_PALETTES.DOCTOR;
  const [data, setData] = useState<DoctorProfileDto | null>(null);
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(session.fullName);
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [qualifications, setQualifications] = useState('');
  const [languages, setLanguages] = useState('');
  const [consultationFee, setConsultationFee] = useState('');
  const [bio, setBio] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function load() {
    try {
      const res = await apiClient.request<DoctorProfileDto>('/profile/me');
      setData(res);
      setFullName(res.full_name || session.fullName);
      setPhone(res.phone || '');
      setSpecialty(res.specialty || '');
      setQualifications(res.qualifications || '');
      setLanguages(res.languages || '');
      setConsultationFee(res.consultation_fee != null ? String(res.consultation_fee) : '');
      setBio(res.bio || '');
    } catch {
      // Keep fallback session values.
    }
  }

  useEffect(() => {
    void load();
  }, [session.id]);

  async function save() {
    setStatusMsg(null);
    await apiClient.request('/profile/me', {
      method: 'PATCH',
      body: JSON.stringify({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        specialty: specialty.trim() || null,
        qualifications: qualifications.trim() || null,
        languages: languages.trim() || null,
        consultation_fee: consultationFee.trim() || null,
        bio: bio.trim() || null,
      }),
    });
    onSessionNameUpdated?.(fullName.trim());
    setEditing(false);
    setStatusMsg('Doctor profile updated.');
    await load();
  }

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <View style={styles.rowBetween}>
          <View style={{ gap: 3 }}>
            <Text style={styles.heroName}>{data?.full_name || session.fullName}</Text>
            <Text style={styles.heroSub}>
              {data?.specialty || 'Physician'} · {data?.department_name || 'OPD'}
            </Text>
          </View>
          <StatusBadge label="DOCTOR" tone="info" />
        </View>
        {onNavigate ? (
          <View style={styles.rowGap}>
            <Pressable onPress={() => onNavigate('queue')} style={styles.chip}>
              <Text style={styles.chipText}>Queue Console</Text>
            </Pressable>
            <Pressable onPress={() => onNavigate('prescriptions')} style={styles.chip}>
              <Text style={styles.chipText}>Prescriptions</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.kpiRow}>
        <StatCard label="IN QUEUE" value={data?.stats?.queue_count ?? '—'} accentColor={palette.accent} />
        <StatCard label="CONSULTATIONS" value={data?.stats?.consultations_count ?? '—'} tone="success" />
        <StatCard label="RATING" value={data?.rating ?? '4.9'} tone="info" />
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Clinical Credentials</Text>
          <Pressable onPress={() => setEditing((v) => !v)} style={[styles.outlineBtn, { borderColor: palette.accent }]}>
            <Text style={{ color: palette.accent, fontWeight: '700', fontSize: 12 }}>
              {editing ? 'Cancel' : 'Edit Profile'}
            </Text>
          </Pressable>
        </View>
        {statusMsg ? <Text style={styles.ok}>{statusMsg}</Text> : null}

        {!editing ? (
          <>
            <Row label="Full Name" value={data?.full_name || session.fullName} />
            <Row label="Email" value={session.email} />
            <Row label="Phone" value={data?.phone || 'Not recorded'} />
            <Row label="Specialty" value={data?.specialty || 'Not recorded'} />
            <Row label="Qualifications" value={data?.qualifications || 'Not recorded'} />
            <Row label="Languages" value={data?.languages || 'Not recorded'} />
            <Row label="Fee" value={data?.consultation_fee != null ? `$${Number(data.consultation_fee).toFixed(2)}` : '—'} />
            <Row label="Bio" value={data?.bio || 'Not recorded'} />
          </>
        ) : (
          <View style={styles.gap10}>
            <TextInput value={fullName} onChangeText={setFullName} placeholder="Full Name" style={styles.input} />
            <TextInput value={phone} onChangeText={setPhone} placeholder="Phone" style={styles.input} />
            <TextInput value={specialty} onChangeText={setSpecialty} placeholder="Specialty" style={styles.input} />
            <TextInput value={qualifications} onChangeText={setQualifications} placeholder="Qualifications" style={styles.input} />
            <TextInput value={languages} onChangeText={setLanguages} placeholder="Languages" style={styles.input} />
            <TextInput value={consultationFee} onChangeText={setConsultationFee} placeholder="Consultation Fee" style={styles.input} />
            <TextInput value={bio} onChangeText={setBio} placeholder="Bio" style={styles.input} />
            <Pressable onPress={() => void save()} style={[styles.btn, { backgroundColor: palette.accent }]}>
              <Text style={styles.btnText}>Save Credentials</Text>
            </Pressable>
          </View>
        )}
      </View>

      <DoctorOpdScheduleCard />

      <ChangePasswordCard role="DOCTOR" />

      <Pressable onPress={onLogout} style={styles.logoutBtn}>
        <Text style={styles.btnText}>Sign Out</Text>
      </Pressable>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.val}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  hero: { backgroundColor: GLOBAL_TOKENS.foreground, borderRadius: GLOBAL_TOKENS.radiusLg, padding: 20, gap: 12 },
  heroName: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  heroSub: { color: '#CBD5E1', fontSize: 13 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  chipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { backgroundColor: GLOBAL_TOKENS.card, borderWidth: 1, borderColor: GLOBAL_TOKENS.border, borderRadius: GLOBAL_TOKENS.radiusLg, padding: 18, gap: 10 },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  val: { fontSize: 14, fontWeight: '600', color: GLOBAL_TOKENS.foreground },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: GLOBAL_TOKENS.border, paddingTop: 10, gap: 12 },
  input: { borderWidth: 1, borderColor: GLOBAL_TOKENS.border, borderRadius: GLOBAL_TOKENS.radiusSm, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#FFFFFF' },
  btn: { paddingVertical: 11, borderRadius: GLOBAL_TOKENS.radiusSm, alignItems: 'center' },
  outlineBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: GLOBAL_TOKENS.radiusSm, borderWidth: 1 },
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  ok: { color: GLOBAL_TOKENS.successFg, fontSize: 13, fontWeight: '600' },
  logoutBtn: { backgroundColor: GLOBAL_TOKENS.dangerFg, paddingVertical: 12, borderRadius: GLOBAL_TOKENS.radiusSm, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  rowGap: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  gap10: { gap: 10 },
});
