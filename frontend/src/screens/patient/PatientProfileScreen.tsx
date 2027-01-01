import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ChangePasswordCard } from '../../components/profile/ChangePasswordCard';
import { StatCard, StatusBadge } from '../../components/ui/ShamsPrimitives';
import { DatePickerField } from '../../components/ui/DatePickerField';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';
import { PersistedSession } from '../../utils/storage';


interface PatientProfileDto {
  full_name?: string;
  email?: string;
  mrn?: string | null;
  blood_group?: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  address?: string | null;
  emergency_contact?: string | null;
  upcoming_appointments?: number;
  active_prescriptions?: number;
  emr_records?: number;
  account_status?: string;
  stats?: {
    upcoming_appointments?: number;
    active_prescriptions?: number;
    emr_records?: number;
  };
}

interface PatientProfileScreenProps {
  session: PersistedSession;
  onLogout: () => void;
  onNavigate?: (key: string) => void;
  onSessionNameUpdated?: (fullName: string) => void;
}

const monoFont = Platform.select({
  web: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace',
  default: 'monospace',
});

/**
 * Context-rich Patient Profile screen with navy/blue SHAMS identity header,
 * clinical summary KPIs, profile editing, password change, and session actions.
 */
export function PatientProfileScreen({
  session,
  onLogout,
  onNavigate,
  onSessionNameUpdated,
}: PatientProfileScreenProps) {
  const palette = ROLE_PALETTES.PATIENT;
  const [profile, setProfile] = useState<PatientProfileDto | null>(null);
  const [loadingExtra, setLoadingExtra] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [fullName, setFullName] = useState(session.fullName);
  const [bloodGroup, setBloodGroup] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');

  const [copiedField, setCopiedField] = useState<'id' | 'token' | null>(null);
  const [showTokenPreview, setShowTokenPreview] = useState(false);

  const displayName = profile?.full_name || session.fullName;
  const displayEmail = profile?.email || session.email;

  const initials = useMemo(() => {
    return (
      displayName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('') || 'PT'
    );
  }, [displayName]);

  async function loadProfile() {
    setLoadingExtra(true);
    setLoadError(null);
    try {
      const data = await apiClient.request<PatientProfileDto>('/profile/me');
      setProfile(data);
      setFullName(data.full_name || session.fullName);
      setBloodGroup(data.blood_group || '');
      setDateOfBirth(data.date_of_birth || '');
      setPhone(data.phone || '');
      setAddress(data.address || '');
      setEmergencyContact(data.emergency_contact || '');
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load patient profile from API.'
      );
    } finally {
      setLoadingExtra(false);
    }
  }

  useEffect(() => {
    void loadProfile();
  }, [session.id]);

  async function handleSaveProfile() {
    setSaveMessage(null);
    if (!fullName.trim()) {
      setSaveMessage({ kind: 'err', text: 'Full name is required.' });
      return;
    }

    setSaving(true);
    try {
      await apiClient.request('/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: fullName.trim(),
          blood_group: bloodGroup.trim() || null,
          date_of_birth: dateOfBirth.trim() || null,
          phone: phone.trim() || null,
          address: address.trim() || null,
          emergency_contact: emergencyContact.trim() || null,
        }),
      });
      onSessionNameUpdated?.(fullName.trim());
      setEditing(false);
      setSaveMessage({ kind: 'ok', text: 'Patient profile updated.' });
      await loadProfile();
    } catch (err) {
      setSaveMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to update patient profile.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function copyValue(value: string, field: 'id' | 'token') {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        setCopiedField(field);
        setTimeout(() => setCopiedField(null), 1800);
      }
    } catch {
      // Ignore clipboard restrictions on non-HTTPS or mobile webviews.
    }
  }

  const maskedToken = session.token
    ? `${session.token.slice(0, 12)}...${session.token.slice(-8)}`
    : 'Unavailable';

  const upcomingVisits =
    profile?.stats?.upcoming_appointments ?? profile?.upcoming_appointments ?? '—';
  const activeRx =
    profile?.stats?.active_prescriptions ?? profile?.active_prescriptions ?? '—';
  const emrRecords = profile?.stats?.emr_records ?? profile?.emr_records ?? '—';

  return (
    <View style={styles.container}>
      {/* Identity Banner */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.heroIdentity}>
            <View style={[styles.avatar, { backgroundColor: palette.accent }]}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={styles.heroMeta}>
              <View style={styles.nameRow}>
                <Text style={styles.heroName}>{displayName}</Text>
                <StatusBadge label={profile?.account_status ?? 'ACTIVE'} tone="success" />
              </View>
              <Text style={styles.heroEmail}>{displayEmail}</Text>
              <Text style={styles.heroSub}>
                MRN / Patient ID <Text style={styles.heroMono}>#{session.id}</Text>
                {profile?.mrn ? ` · ${profile.mrn}` : ''} · {palette.label} Portal
              </Text>
            </View>
          </View>

          <View style={[styles.rolePill, { backgroundColor: palette.tint }]}>
            <Text style={[styles.rolePillText, { color: palette.accent }]}>{session.role}</Text>
          </View>
        </View>

        {onNavigate ? (
          <View style={styles.quickActions}>
            <Pressable
              onPress={() => onNavigate('queue')}
              style={[styles.quickChip, { borderColor: 'rgba(255,255,255,0.22)' }]}
            >
              <Text style={styles.quickChipText}>Live Queue Pass</Text>
            </Pressable>
            <Pressable
              onPress={() => onNavigate('appointments')}
              style={[styles.quickChip, { borderColor: 'rgba(255,255,255,0.22)' }]}
            >
              <Text style={styles.quickChipText}>Appointments</Text>
            </Pressable>
            <Pressable
              onPress={() => onNavigate('emr')}
              style={[styles.quickChip, { borderColor: 'rgba(255,255,255,0.22)' }]}
            >
              <Text style={styles.quickChipText}>Health EMR</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Clinical Snapshot KPIs */}
      <View style={styles.kpiGrid}>
        <StatCard
          label="UPCOMING VISITS"
          value={upcomingVisits}
          helper="Scheduled OPD slots"
          tone="info"
          accentColor={palette.accent}
        />
        <StatCard
          label="ACTIVE RX"
          value={activeRx}
          helper="Pharmacy & PDF ready"
          tone="warning"
        />
        <StatCard
          label="EMR RECORDS"
          value={emrRecords}
          helper="Verified clinical notes"
          tone="success"
        />
      </View>

      {/* Demographics & Clinical Metadata */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Patient & Clinical Details</Text>
            <Text style={styles.muted}>
              Synced with your SHAMS profile{loadingExtra ? ' · refreshing…' : ''}
            </Text>
          </View>
          <View style={styles.rowGap}>
            {loadingExtra ? <ActivityIndicator size="small" color={palette.accent} /> : null}
            <Pressable
              onPress={() => {
                setSaveMessage(null);
                setEditing((prev) => !prev);
              }}
              style={[styles.outlineBtn, { borderColor: palette.accent }]}
            >
              <Text style={{ color: palette.accent, fontWeight: '700', fontSize: 12 }}>
                {editing ? 'Cancel' : 'Edit Info'}
              </Text>
            </Pressable>
          </View>
        </View>

        {loadError ? <Text style={styles.errorText}>{loadError}</Text> : null}
        {saveMessage ? (
          <Text
            style={[
              styles.msgText,
              {
                color:
                  saveMessage.kind === 'ok'
                    ? GLOBAL_TOKENS.successFg
                    : GLOBAL_TOKENS.dangerFg,
              },
            ]}
          >
            {saveMessage.text}
          </Text>
        ) : null}

        {!editing ? (
          <>
            <InfoRow label="Full Name" value={displayName} />
            <InfoRow label="Email Address" value={displayEmail} />
            <InfoRow
              label="Blood Group"
              value={profile?.blood_group || 'Not recorded'}
              mono={Boolean(profile?.blood_group)}
            />
            <InfoRow label="Date of Birth" value={profile?.date_of_birth || 'Not recorded'} />
            <InfoRow label="Phone" value={profile?.phone || 'Not recorded'} />
            <InfoRow label="Address" value={profile?.address || 'Not recorded'} />
            <InfoRow
              label="Emergency Contact"
              value={profile?.emergency_contact || 'Not recorded'}
            />
          </>
        ) : (
          <View style={styles.formGap}>
            <Field label="Full Name" value={fullName} onChangeText={setFullName} />
            <Field
              label="Blood Group"
              value={bloodGroup}
              onChangeText={setBloodGroup}
              placeholder="O+"
            />
            <DatePickerField
              label="Date of Birth"
              value={dateOfBirth}
              onChange={setDateOfBirth}
              minDate="1920-01-01"
              maxDate={new Date().toISOString().slice(0, 10)}
              accentRole="PATIENT"
/>
            <Field
              label="Phone"
              value={phone}
              onChangeText={setPhone}
              placeholder="+88017..."
            />
            <Field label="Address" value={address} onChangeText={setAddress} />
            <Field
              label="Emergency Contact"
              value={emergencyContact}
              onChangeText={setEmergencyContact}
            />
            <Pressable
              disabled={saving}
              onPress={() => void handleSaveProfile()}
              style={[styles.saveBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'Saving…' : 'Save Profile Changes'}
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Change Password */}
      <ChangePasswordCard role="PATIENT" />

      {/* Session & Security Controls */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Session & Security</Text>
        <Text style={styles.muted}>
          JWT bearer token persisted in local storage for API and PDF requests.
        </Text>

        <View style={styles.tokenBox}>
          <View style={styles.tokenTextWrap}>
            <Text style={styles.tokenLabel}>ACTIVE BEARER TOKEN</Text>
            <Text style={styles.tokenValue} numberOfLines={1}>
              {showTokenPreview ? session.token || 'Unavailable' : maskedToken}
            </Text>
          </View>
          <View style={styles.rowGap}>
            <Pressable
              onPress={() => setShowTokenPreview((prev) => !prev)}
              style={styles.ghostBtn}
            >
              <Text style={styles.ghostBtnText}>{showTokenPreview ? 'Hide' : 'Reveal'}</Text>
            </Pressable>
            {session.token ? (
              <Pressable
                onPress={() => void copyValue(session.token, 'token')}
                style={styles.ghostBtn}
              >
                <Text style={styles.ghostBtnText}>
                  {copiedField === 'token' ? 'Copied' : 'Copy'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={() => void copyValue(String(session.id), 'id')}
            style={[styles.outlineBtn, { borderColor: palette.accent }]}
          >
            <Text style={{ color: palette.accent, fontWeight: '700', fontSize: 13 }}>
              {copiedField === 'id' ? 'Copied Patient ID' : 'Copy Patient ID'}
            </Text>
          </Pressable>
          <Pressable
            onPress={onLogout}
            style={[styles.dangerBtn, { backgroundColor: GLOBAL_TOKENS.dangerFg }]}
          >
            <Text style={styles.dangerBtnText}>Sign Out</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function InfoRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, mono && { fontFamily: monoFont }]}>{value}</Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  heroCard: {
    backgroundColor: GLOBAL_TOKENS.foreground,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 20,
    gap: 16,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  heroIdentity: { flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1, minWidth: 240 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  heroMeta: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  heroName: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  heroEmail: { color: '#CBD5E1', fontSize: 13 },
  heroSub: { color: '#94A3B8', fontSize: 12 },
  heroMono: { color: '#E2E8F0', fontFamily: monoFont, fontWeight: '700' },
  rolePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  rolePillText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  quickChipText: { color: '#F8FAFC', fontSize: 12, fontWeight: '600' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 18,
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  errorText: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13, fontWeight: '600' },
  msgText: { fontSize: 13, fontWeight: '600' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: GLOBAL_TOKENS.border,
    paddingTop: 10,
    gap: 12,
    flexWrap: 'wrap',
  },
  infoLabel: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  infoValue: { fontSize: 14, fontWeight: '600', color: GLOBAL_TOKENS.foreground },
  formGap: { gap: 10 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.mutedFg },
  input: {
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: GLOBAL_TOKENS.foreground,
    backgroundColor: '#FFFFFF',
  },
  saveBtn: {
    paddingVertical: 11,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  tokenBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
    backgroundColor: GLOBAL_TOKENS.background,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    padding: 12,
  },
  tokenTextWrap: { flex: 1, minWidth: 180, gap: 2 },
  tokenLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: GLOBAL_TOKENS.mutedFg },
  tokenValue: { fontSize: 12, fontFamily: monoFont, color: GLOBAL_TOKENS.foreground },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  ghostBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
  },
  ghostBtnText: { fontSize: 12, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4, flexWrap: 'wrap' },
  outlineBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    borderWidth: 1,
  },
  dangerBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: GLOBAL_TOKENS.radiusSm,
  },
  dangerBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
