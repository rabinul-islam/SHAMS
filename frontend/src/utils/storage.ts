import AsyncStorage from '@react-native-async-storage/async-storage';

const SESSION_KEY = '@shams/session_v1';

export interface PersistedSession {
  id: number;
  fullName: string;
  email: string;
  role: 'PATIENT' | 'DOCTOR' | 'CLERK' | 'ADMIN';
  token: string;
}

/**
 * Persists the authenticated SHAMS session in AsyncStorage.
 *
 * @param session Session object including JWT token and role.
 */
export async function saveSession(session: PersistedSession): Promise<void> {
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

/**
 * Loads the persisted SHAMS session from AsyncStorage, if present.
 *
 * @returns Stored session or null.
 */
export async function loadSession(): Promise<PersistedSession | null> {
  const raw = await AsyncStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PersistedSession;
  } catch {
    return null;
  }
}

/**
 * Clears the stored SHAMS session on sign-out.
 */
export async function clearSession(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
}
