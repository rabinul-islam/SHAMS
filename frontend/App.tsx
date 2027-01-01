import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppShell, NavItem } from './src/components/layout/AppShell';
import { ChartWrapper } from './src/components/charts/ChartWrapper';
import { apiClient } from './src/services/apiClient';
import { RegisterScreen } from './src/screens/public/RegisterScreen';
import { PatientQueueScreen } from './src/screens/patient/PatientQueueScreen';
import { FindDoctorsScreen } from './src/screens/patient/FindDoctorsScreen';
import { MyAppointmentsScreen } from './src/screens/patient/MyAppointmentsScreen';
import { PatientEmrScreen } from './src/screens/patient/PatientEmrScreen';
import { PatientProfileScreen } from './src/screens/patient/PatientProfileScreen';
import { DoctorProfileScreen } from './src/screens/doctor/DoctorProfileScreen';
import { ClerkProfileScreen } from './src/screens/clerk/ClerkProfileScreen';
import { QrScannerScreen } from './src/screens/clerk/QrScannerScreen';
import { DoctorQueueScreen } from './src/screens/doctor/DoctorQueueScreen';
import { DoctorEmrScreen } from './src/screens/doctor/DoctorEmrScreen';
import { DoctorPrescriptionScreen } from './src/screens/doctor/DoctorPrescriptionScreen';
import { BedManagementScreen } from './src/screens/operational/BedManagementScreen';
import { LaboratoryScreen } from './src/screens/operational/LaboratoryScreen';
import { PharmacyScreen } from './src/screens/operational/PharmacyScreen';
import { BillingScreen } from './src/screens/operational/BillingScreen';
import { NotificationsScreen } from './src/screens/operational/NotificationsScreen';
import { UsersRbacScreen } from './src/screens/admin/UsersRbacScreen';
import { DoctorsDepartmentsScreen } from './src/screens/admin/DoctorsDepartmentsScreen';
import { AuditLogsScreen } from './src/screens/admin/AuditLogsScreen';
import { BackupRecoveryScreen } from './src/screens/admin/BackupRecoveryScreen';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole } from './src/theme/roleThemes';
import { clearSession, loadSession, PersistedSession, saveSession } from './src/utils/storage';

interface AnalyticsSeries {
  appointmentBreakdown: { labels: string[]; values: number[] };
  bedBreakdown: { labels: string[]; values: number[] };
  departmentLoad: { labels: string[]; values: number[] };
}

interface PrescriptionTarget {
  patientId: number;
  patientName: string;
}

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api';

const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  PATIENT: [
    { key: 'queue', label: 'Live Queue', badge: 'A-017' },
    { key: 'doctors', label: 'Doctors' },
    { key: 'appointments', label: 'Appointments' },
    { key: 'emr', label: 'Health EMR' },
    { key: 'profile', label: 'Profile' },
  ],
  DOCTOR: [
    { key: 'prescriptions', label: 'Prescriptions' },
    { key: 'queue', label: 'Queue Console' },
    { key: 'laboratory', label: 'Laboratory' },
    { key: 'pharmacy', label: 'Pharmacy' },
    { key: 'emr', label: 'Patient EMR' },
    { key: 'profile', label: 'Profile' },
  ],
  CLERK: [
    { key: 'qr-checkin', label: 'QR Check-In' },
    { key: 'beds', label: 'Beds / OPD' },
    { key: 'laboratory', label: 'Laboratory' },
    { key: 'pharmacy', label: 'Pharmacy' },
    { key: 'billing', label: 'Billing' },
    { key: 'notifications', label: 'Alerts' },
    { key: 'profile', label: 'Profile' },
  ],
  ADMIN: [
    { key: 'analytics', label: 'Analytics' },
    { key: 'users', label: 'Users & RBAC' },
    { key: 'departments', label: 'Directory' },
    { key: 'audit', label: 'Audit Logs' },
    { key: 'beds', label: 'Beds & Wards' },
    { key: 'laboratory', label: 'Laboratory' },
    { key: 'pharmacy', label: 'Pharmacy' },
    { key: 'billing', label: 'Billing & PDF' },
    { key: 'notifications', label: 'Alerts' },
    { key: 'backup', label: 'Backup' },
  ],
};

const DEMO_ACCOUNTS: Record<UserRole, { email: string; password: string }> = {
  PATIENT: { email: 'patient@shams.local', password: '1234' },
  DOCTOR: { email: 'doctor@shams.local', password: '1234' },
  CLERK: { email: 'clerk@shams.local', password: '1234' },
  ADMIN: { email: 'admin@shams.local', password: '1234' },
};

/**
 * Root SHAMS React Native (Expo Web, iOS, Android) application component.
 * Restores persisted JWT sessions from storage, syncs `apiClient`,
 * enforces role navigation, and binds role screens to the Node.js REST API.
 */
export default function App() {
  const [hydrating, setHydrating] = useState<boolean>(true);
  const [session, setSession] = useState<PersistedSession | null>(null);
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [activeKey, setActiveKey] = useState<string>('queue');
  const [email, setEmail] = useState<string>('patient@shams.local');
  const [password, setPassword] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('PATIENT');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSeries | null>(null);
  const [unreadAlerts, setUnreadAlerts] = useState<number>(0);
  const [appointmentsRefreshKey, setAppointmentsRefreshKey] = useState<number>(0);
  const [rxTarget, setRxTarget] = useState<PrescriptionTarget>({
    patientId: 4,
    patientName: 'Tariq Hasan',
  });

  const navItems = useMemo(
    () => (session ? ROLE_NAV_ITEMS[session.role] : []),
    [session]
  );

  // Keep apiClient bearer token synchronized with session state.
  useEffect(() => {
    apiClient.setToken(session?.token ?? null);
  }, [session]);

  // Restore persisted session on mount.
  useEffect(() => {
    let mounted = true;
    (async () => {
      const saved = await loadSession();
      if (!mounted) return;
      if (saved) {
        apiClient.setToken(saved.token);
        setSession(saved);
        setActiveKey(ROLE_NAV_ITEMS[saved.role][0].key);
      }
      setHydrating(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Fetch live Chart.js series when Admin opens Analytics.
  useEffect(() => {
    if (!session || session.role !== 'ADMIN' || activeKey !== 'analytics') return;
    let cancelled = false;
    (async () => {
      try {
        const data = await apiClient.request<AnalyticsSeries>('/analytics/admin');
        if (!cancelled) setAnalytics(data);
      } catch {
        // Keep fallback series if offline.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, activeKey]);

  // Lightweight unread notification count for mobile bell indicator.
  useEffect(() => {
    if (!session || (session.role !== 'CLERK' && session.role !== 'ADMIN')) {
      setUnreadAlerts(0);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const items = await apiClient.request<Array<{ read?: boolean; status?: string }>>(
          '/notifications'
        );
        if (!cancelled && Array.isArray(items)) {
          const count = items.filter((n) => !n.read && n.status !== 'READ').length;
          setUnreadAlerts(count);
        }
      } catch {
        // Optional badge sync.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, activeKey]);

  /**
   * Authenticates against the SHAMS Node.js API, persists the session,
   * and routes to the user's primary workspace.
   */
  async function handleLogin() {
    setErrorMsg(null);
    setLoading(true);
    try {
      const data = await apiClient.request<{
        token: string;
        user: { id: number; fullName: string; email: string; role: UserRole };
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      const role: UserRole = data.user.role;
      const nextSession: PersistedSession = {
        id: data.user.id,
        fullName: data.user.fullName,
        email: data.user.email,
        role,
        token: data.token,
      };

      await saveSession(nextSession);
      apiClient.setToken(nextSession.token);
      setSession(nextSession);
      setActiveKey(ROLE_NAV_ITEMS[role][0].key);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach SHAMS API.');
    } finally {
      setLoading(false);
    }
  }

  /**
   * Clears persisted session, resets apiClient token, and returns to login.
   */
  async function handleLogout() {
    await clearSession();
    apiClient.setToken(null);
    setSession(null);
    setAnalytics(null);
    setUnreadAlerts(0);
    setPassword('');
    setErrorMsg(null);
    setAuthMode('LOGIN');
  }

  function handleSelectDemoRole(roleKey: UserRole) {
    setSelectedRole(roleKey);
    if (process.env.NODE_ENV !== 'production') {
      setEmail(DEMO_ACCOUNTS[roleKey].email);
      setPassword(DEMO_ACCOUNTS[roleKey].password);
    }
  }

  async function handleSessionNameUpdated(fullName: string) {
    if (!session) return;
    const updated: PersistedSession = { ...session, fullName };
    setSession(updated);
    await saveSession(updated);
  }

  if (hydrating) {
    return (
      <SafeAreaView style={styles.authRoot}>
        <ActivityIndicator size="large" color={GLOBAL_TOKENS.foreground} />
      </SafeAreaView>
    );
  }

  if (!session) {
    const palette = ROLE_PALETTES[selectedRole];
    return (
      <SafeAreaView style={styles.authRoot}>
        <View style={styles.authWrap}>
          {authMode === 'REGISTER' ? (
            <RegisterScreen
              onRegistered={(registeredEmail) => {
                setEmail(registeredEmail);
                setSelectedRole('PATIENT');
              }}
              onBackToLogin={() => setAuthMode('LOGIN')}
            />
          ) : (
            <View style={styles.authCard}>
              <Text style={styles.authBrand}>SHAMS</Text>
              <Text style={styles.authSubtitle}>
                Smart Healthcare Appointment Management System
              </Text>

              <View style={styles.rolePicker}>
                {(Object.keys(ROLE_PALETTES) as UserRole[]).map((roleKey) => {
                  const item = ROLE_PALETTES[roleKey];
                  const active = roleKey === selectedRole;
                  return (
                    <Pressable
                      key={roleKey}
                      onPress={() => handleSelectDemoRole(roleKey)}
                      style={[
                        styles.roleChip,
                        active && { borderColor: item.accent, backgroundColor: item.tint },
                      ]}
                    >
                      <Text style={[styles.roleChipText, active && { color: item.accent }]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email address"
                autoCapitalize="none"
                keyboardType="email-address"
                style={styles.input}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                secureTextEntry
                style={styles.input}
              />

              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

              <Pressable
                onPress={() => void handleLogin()}
                disabled={loading}
                style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Sign In as {palette.label}</Text>
                )}
              </Pressable>

              <Pressable onPress={() => setAuthMode('REGISTER')} style={styles.linkBtn}>
                <Text style={[styles.linkText, { color: ROLE_PALETTES.PATIENT.accent }]}>
                  New patient? Create an account
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const activeSession = session;
  const currentNav = navItems.find((n) => n.key === activeKey) ?? navItems[0];
  const palette = ROLE_PALETTES[activeSession.role];

  const deptLoad = analytics?.departmentLoad ?? {
    labels: ['General OPD', 'Cardiology', 'Orthopedics', 'Pediatrics'],
    values: [41, 28, 19, 24],
  };
  const bedBreakdown = analytics?.bedBreakdown ?? {
    labels: ['AVAILABLE', 'OCCUPIED', 'MAINTENANCE'],
    values: [2, 1, 1],
  };

  function openPrescriptionFor(patientId: number, patientName?: string) {
    setRxTarget({
      patientId,
      patientName: patientName || `Patient #${patientId}`,
    });
    setActiveKey('prescriptions');
  }

  function renderWorkspace() {
    if (activeSession.role === 'PATIENT') {
      if (activeKey === 'queue') {
        return (
          <PatientQueueScreen
            tokenCode="OPD-104"
            position={3}
            aheadCount={2}
            estimatedMinutes={24}
          />
        );
      }
      if (activeKey === 'doctors') {
        return (
          <FindDoctorsScreen
            patientId={activeSession.id}
            onBooked={() => {
              setAppointmentsRefreshKey((k) => k + 1);
              setActiveKey('appointments');
            }}
          />
        );
      }
      if (activeKey === 'appointments') {
        return (
          <MyAppointmentsScreen
            patientId={activeSession.id}
            refreshTrigger={appointmentsRefreshKey}
            onNavigate={setActiveKey}
          />
        );
      }
      if (activeKey === 'emr') {
        return <PatientEmrScreen apiBaseUrl={API_BASE_URL} patientId={activeSession.id} />;
      }
      if (activeKey === 'profile') {
        return (
          <PatientProfileScreen
            session={activeSession}
            onLogout={handleLogout}
            onNavigate={setActiveKey}
          />
        );
      }
    }

    if (activeSession.role === 'DOCTOR') {
      if (activeKey === 'prescriptions') {
        return (
          <DoctorPrescriptionScreen
            apiBaseUrl={API_BASE_URL}
            authToken={activeSession.token}
            patientId={rxTarget.patientId}
            patientName={rxTarget.patientName}
          />
        );
      }
      if (activeKey === 'queue') {
        return (
          <DoctorQueueScreen
            onSelectPatientForRx={(patientId, patientName) =>
              openPrescriptionFor(patientId, patientName)
            }
          />
        );
      }
      if (activeKey === 'laboratory') {
        return <LaboratoryScreen role="DOCTOR" />;
      }
      if (activeKey === 'pharmacy') {
        return <PharmacyScreen apiBaseUrl={API_BASE_URL} role="DOCTOR" />;
      }
      if (activeKey === 'emr') {
        return (
          <DoctorEmrScreen
            apiBaseUrl={API_BASE_URL}
            onWriteRx={(patientId) => openPrescriptionFor(patientId)}
          />
        );
      }
      if (activeKey === 'profile') {
        return (
          <DoctorProfileScreen
            session={activeSession}
            onLogout={handleLogout}
            onNavigate={setActiveKey}
            onSessionNameUpdated={handleSessionNameUpdated}
          />
        );
      }
    }

    if (activeSession.role === 'CLERK') {
      if (activeKey === 'qr-checkin') {
        return <QrScannerScreen apiBaseUrl={API_BASE_URL} authToken={activeSession.token} />;
      }
      if (activeKey === 'beds') {
        return <BedManagementScreen role="CLERK" />;
      }
      if (activeKey === 'laboratory') {
        return <LaboratoryScreen role="CLERK" />;
      }
      if (activeKey === 'pharmacy') {
        return <PharmacyScreen apiBaseUrl={API_BASE_URL} role="CLERK" />;
      }
      if (activeKey === 'billing') {
        return <BillingScreen apiBaseUrl={API_BASE_URL} role="CLERK" />;
      }
      if (activeKey === 'notifications') {
        return <NotificationsScreen role="CLERK" />;
      }
      if (activeKey === 'profile') {
        return (
          <ClerkProfileScreen
            session={activeSession}
            onLogout={handleLogout}
            onNavigate={setActiveKey}
            onSessionNameUpdated={handleSessionNameUpdated}
          />
        );
      }
    }

    if (activeSession.role === 'ADMIN') {
      if (activeKey === 'analytics') {
        return (
          <View style={{ gap: 16 }}>
            <ChartWrapper
              title="Department Load Distribution"
              type="bar"
              labels={deptLoad.labels}
              values={deptLoad.values}
              accentColor={palette.accent}
            />
            <ChartWrapper
              title="Bed & Ward Utilization"
              type="doughnut"
              labels={bedBreakdown.labels}
              values={bedBreakdown.values}
              accentColor={palette.accent}
            />
          </View>
        );
      }
      if (activeKey === 'users') {
        return <UsersRbacScreen />;
      }
      if (activeKey === 'departments') {
        return <DoctorsDepartmentsScreen />;
      }
      if (activeKey === 'audit') {
        return <AuditLogsScreen />;
      }
      if (activeKey === 'beds') {
        return <BedManagementScreen role="ADMIN" />;
      }
      if (activeKey === 'laboratory') {
        return <LaboratoryScreen role="ADMIN" />;
      }
      if (activeKey === 'pharmacy') {
        return <PharmacyScreen apiBaseUrl={API_BASE_URL} role="ADMIN" />;
      }
      if (activeKey === 'billing') {
        return <BillingScreen apiBaseUrl={API_BASE_URL} role="ADMIN" />;
      }
      if (activeKey === 'notifications') {
        return <NotificationsScreen role="ADMIN" />;
      }
      if (activeKey === 'backup') {
        return <BackupRecoveryScreen />;
      }
    }

    return (
      <View style={styles.placeholderCard}>
        <Text style={styles.placeholderTitle}>{currentNav.label}</Text>
        <Text style={styles.placeholderBody}>
          Connected as {activeSession.fullName} ({activeSession.role}). Ready to bind the{' '}
          {currentNav.key} service endpoint.
        </Text>
      </View>
    );
  }

  const canOpenNotifications =
    activeSession.role === 'CLERK' || activeSession.role === 'ADMIN';

  return (
    <AppShell
      role={activeSession.role}
      userName={activeSession.fullName}
      pageTitle={currentNav.label}
      unreadCount={unreadAlerts}
      onOpenNotifications={
        canOpenNotifications ? () => setActiveKey('notifications') : undefined
      }
      navItems={navItems}
      activeKey={activeKey}
      onSelectNav={setActiveKey}
      onLogout={handleLogout}
    >
      {renderWorkspace()}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  authRoot: {
    flex: 1,
    backgroundColor: GLOBAL_TOKENS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  authWrap: {
    width: '100%',
    maxWidth: 440,
  },
  authCard: {
    width: '100%',
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 24,
    gap: 14,
  },
  authBrand: { fontSize: 26, fontWeight: '800', color: GLOBAL_TOKENS.foreground },
  authSubtitle: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  rolePicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  roleChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
  },
  roleChipText: { fontSize: 13, fontWeight: '600', color: GLOBAL_TOKENS.foreground },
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
  errorText: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
  primaryBtn: {
    paddingVertical: 12,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  linkBtn: { alignItems: 'center', paddingTop: 4 },
  linkText: { fontSize: 13, fontWeight: '600' },
  placeholderCard: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 20,
    gap: 8,
  },
  placeholderTitle: { fontSize: 17, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  placeholderBody: { fontSize: 14, color: GLOBAL_TOKENS.mutedFg },
});
