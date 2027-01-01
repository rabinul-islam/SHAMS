import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

interface RegisterScreenProps {
  onRegistered?: (email: string) => void;
  onBackToLogin?: () => void;
}

/**
 * Self-service patient registration screen backed by `POST /api/auth/register`.
 *
 * @param props Optional callbacks after registration or navigation back to login.
 */
export function RegisterScreen({ onRegistered, onBackToLogin }: RegisterScreenProps) {
  const palette = ROLE_PALETTES.PATIENT;
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdMrn, setCreatedMrn] = useState<string | null>(null);

  /**
   * Submits patient registration details and displays the issued MRN.
   */
  async function handleSubmit() {
    if (!fullName.trim() || !email.trim() || password.length < 8) {
      setError('Full name, email, and a password (8+ chars) are required.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await apiClient.request<{ userId: number; mrn: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          password,
        }),
      });
      setCreatedMrn(res.mrn);
      onRegistered?.(email.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Create Patient Account</Text>
      <Text style={styles.muted}>Generates your SHAMS Medical Record Number (MRN).</Text>

      <TextInput
        value={fullName}
        onChangeText={setFullName}
        placeholder="Full name"
        style={styles.input}
      />
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="Email address"
        autoCapitalize="none"
        keyboardType="email-address"
        style={styles.input}
      />
      <TextInput
        value={phone}
        onChangeText={setPhone}
        placeholder="Phone number (optional)"
        keyboardType="phone-pad"
        style={styles.input}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="Password (min 8 characters)"
        secureTextEntry
        style={styles.input}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {createdMrn ? (
        <Text style={styles.success}>Account created — MRN: {createdMrn}</Text>
      ) : null}

      <Pressable
        onPress={handleSubmit}
        disabled={submitting}
        style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
      >
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.primaryBtnText}>Register Patient</Text>
        )}
      </Pressable>

      {onBackToLogin ? (
        <Pressable onPress={onBackToLogin} style={styles.linkBtn}>
          <Text style={[styles.linkText, { color: palette.accent }]}>Back to Sign In</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 20,
    gap: 12,
  },
  title: { fontSize: 18, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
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
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
  success: { color: GLOBAL_TOKENS.successFg, fontSize: 13, fontWeight: '700' },
  primaryBtn: { paddingVertical: 12, borderRadius: GLOBAL_TOKENS.radiusSm, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  linkBtn: { alignItems: 'center', paddingTop: 4 },
  linkText: { fontSize: 13, fontWeight: '600' },
});
