import { Linking, Platform } from 'react-native';
import { apiClient } from '../services/apiClient';
import { loadSession } from './storage';

/**
 * Downloads or opens a protected PDF endpoint using the active JWT token.
 *
 * @param apiBaseUrl Base API URL (e.g., http://localhost:4000/api).
 * @param path Relative PDF route starting with '/'.
 */
export async function openProtectedPdf(apiBaseUrl: string, path: string): Promise<void> {
  const base = (apiBaseUrl || apiClient.getBaseUrl()).replace(/\/+$/, '');
  const url = `${base}${path}`;

  if (Platform.OS !== 'web') {
    await Linking.openURL(url);
    return;
  }

  const token = apiClient.getToken() ?? (await loadSession())?.token ?? null;
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    throw new Error(`PDF download failed (${res.status}).`);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  window.open(objectUrl, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}
