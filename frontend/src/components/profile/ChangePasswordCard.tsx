import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from '../../theme/roleThemes';

export function ChangePasswordCard({ role }: { role: Extract<UserRole, 'PATIENT' | 'DOCTOR' | 'CLERK'> }) {
  const palette = ROLE_PALETTES[role];
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function handleSubmit() {
    setMessage(null);
    if (!currentPassword || !newPassword) {
      setMessage({ kind: 'err', text: 'Enter your current and new password.' });
      return;
    }
    if (newPassword.length < 4) {
      setMessage({ kind: 'err', text: 'New password must be at least 4 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ kind: 'err', text: 'New passwords do not match.' });
      return;
    }

    setSaving(true);
    try {
      await apiClient.request('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage({ kind: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to update password.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Change Password</Text>
      <Text style={styles.muted}>Rotate your {palette.label.toLowerCase()} account password.</Text>

      <TextInput
        value={currentPassword}
        onChangeText={setCurrentPassword}
        placeholder="Current password"
        secureTextEntry
        style={styles.input}
      />
      <TextInput
        value={newPassword}
        onChangeText={setNewPassword}
        placeholder="New password"
        secureTextEntry
        style={styles.input}
      />
      <TextInput
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        placeholder="Confirm new password"
        secureTextEntry
        style={styles.input}
      />

      {message ? (
        <Text
          style={[
            styles.msg,
            { color: message.kind === 'ok' ? GLOBAL_TOKENS.successFg : GLOBAL_TOKENS.dangerFg },
          ]}
        >
          {message.text}
        </Text>
      ) : null}

      <Pressable
        disabled={saving}
        onPress={() => void handleSubmit()}
        style={[styles.btn, { backgroundColor: palette.accent }]}
      >
        <Text style={styles.btnText}>{saving ? 'Updating…' : 'Update Password'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 18,
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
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
  msg: { fontSize: 13, fontWeight: '600' },
  btn: { paddingVertical: 11, borderRadius: GLOBAL_TOKENS.radiusSm, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
