import React, { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from '../../theme/roleThemes';

interface BillingScreenProps {
  apiBaseUrl: string;
  role: Extract<UserRole, 'CLERK' | 'ADMIN'>;
}

/**
 * Invoice settlement and Puppeteer PDF export screen.
 *
 * @param props API base URL and active role.
 */
export function BillingScreen({ apiBaseUrl, role }: BillingScreenProps) {
  const palette = ROLE_PALETTES[role];
  const [invoiceId, setInvoiceId] = useState('1');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /**
   * Marks the target invoice as paid via `/api/billing/invoices/:id/pay`.
   */
  async function handleMarkPaid() {
    setError(null);
    setStatus(null);
    try {
      const res = await apiClient.request<{ invoiceId: number; status: string }>(
        `/billing/invoices/${Number(invoiceId)}/pay`,
        { method: 'PATCH' }
      );
      setStatus(`Invoice #${res.invoiceId} updated to ${res.status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark invoice paid.');
    }
  }

  /**
   * Downloads or opens the Puppeteer invoice PDF.
   */
  async function handleDownloadPdf() {
    const url = `${apiBaseUrl}/billing/invoices/${Number(invoiceId)}/pdf`;
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      await Linking.openURL(url);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Billing & Invoice PDF Export</Text>
      <Text style={styles.muted}>Settle pending invoices and generate A4 PDF receipts via Puppeteer.</Text>

      <TextInput
        value={invoiceId}
        onChangeText={setInvoiceId}
        placeholder="Invoice ID (e.g., 1)"
        keyboardType="numeric"
        style={styles.input}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {status ? <Text style={styles.success}>{status}</Text> : null}

      <View style={styles.row}>
        <Pressable onPress={() => void handleMarkPaid()} style={[styles.btn, { backgroundColor: palette.accent }]}>
          <Text style={styles.btnText}>Mark Paid</Text>
        </Pressable>
        <Pressable onPress={() => void handleDownloadPdf()} style={[styles.outlineBtn, { borderColor: palette.accent }]}>
          <Text style={{ color: palette.accent, fontWeight: '700', fontSize: 13 }}>Download PDF</Text>
        </Pressable>
      </View>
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
    gap: 12,
  },
  title: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  input: {
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
  },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  btn: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: GLOBAL_TOKENS.radiusSm },
  outlineBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: GLOBAL_TOKENS.radiusSm, borderWidth: 1 },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
  success: { color: GLOBAL_TOKENS.successFg, fontSize: 13, fontWeight: '600' },
});
