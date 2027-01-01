import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GLOBAL_TOKENS, ROLE_PALETTES, UserRole, useViewport } from '../../theme/roleThemes';

export interface NavItem {
  key: string;
  label: string;
  badge?: string;
}

interface AppShellProps {
  role: UserRole;
  userName: string;
  pageTitle: string;
  subtitle?: string;
  unreadCount?: number;
  onOpenNotifications?: () => void;
  navItems: NavItem[];
  activeKey: string;
  onSelectNav: (key: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

/**
 * Responsive SHAMS layout shell with dark navy sidebar on desktop and
 * fixed top bar, bottom nav, and slide-over drawer on mobile viewports.
 */
export function AppShell({
  role,
  userName,
  pageTitle,
  subtitle,
  unreadCount = 0,
  onOpenNotifications,
  navItems,
  activeKey,
  onSelectNav,
  onLogout,
  children,
}: AppShellProps) {
  const { isMobile } = useViewport();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const palette = ROLE_PALETTES[role];

  const renderNavList = (closeAfter?: () => void) => (
    <View style={styles.navList}>
      {navItems.map((item) => {
        const active = item.key === activeKey;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              onSelectNav(item.key);
              closeAfter?.();
            }}
            style={[
              styles.navItem,
              active && { backgroundColor: 'rgba(255,255,255,0.09)', borderLeftColor: palette.accent },
            ]}
          >
            <Text style={[styles.navText, active && styles.navTextActive]}>{item.label}</Text>
            {item.badge ? (
              <View style={[styles.navPill, { backgroundColor: palette.tint }]}>
                <Text style={[styles.navPillText, { color: palette.accent }]}>{item.badge}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );

  if (!isMobile) {
    return (
      <View style={styles.desktopRoot}>
        <View style={styles.sidebar}>
          <View style={styles.brandBox}>
            <Text style={styles.brandTitle}>SHAMS</Text>
            <View style={[styles.roleBadge, { backgroundColor: palette.tint }]}>
              <Text style={[styles.roleBadgeText, { color: palette.accent }]}>{palette.label}</Text>
            </View>
          </View>
          <ScrollView style={{ flex: 1 }}>{renderNavList()}</ScrollView>
          <View style={styles.sidebarFooter}>
            <View style={styles.avatarRow}>
              <View style={[styles.avatarDot, { backgroundColor: palette.accent }]}>
                <Text style={styles.avatarInitials}>
                  {userName
                    .split(' ')
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </Text>
              </View>
              <Text style={styles.footerName} numberOfLines={1}>
                {userName}
              </Text>
            </View>
            <Pressable onPress={onLogout} style={styles.logoutBtn}>
              <Text style={styles.logoutText}>Sign Out</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.mainColumn}>
          <View style={styles.desktopHeader}>
            <View>
              <Text style={styles.headerTitle}>{pageTitle}</Text>
              <Text style={styles.headerSubtitle}>
                {subtitle ?? `${palette.label} Workspace · SHAMS Clinical Operations`}
              </Text>
            </View>
            <View style={[styles.contextPill, { backgroundColor: palette.tint, borderColor: palette.accent }]}>
              <Text style={[styles.contextPillText, { color: palette.accent }]}>{role}</Text>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.contentPad}>
            <View style={styles.contentInner}>{children}</View>
          </ScrollView>
        </View>
      </View>
    );
  }

  const bottomItems = navItems.slice(0, 4);

  return (
    <SafeAreaView style={styles.mobileRoot}>
      <View style={styles.mobTopBar}>
        <Pressable onPress={() => setDrawerOpen(true)} style={styles.iconBtn}>
          <Text style={styles.mobTopText}>☰</Text>
        </Pressable>
        <Text style={styles.mobTitle} numberOfLines={1}>
          {pageTitle}
        </Text>
        <View style={styles.mobRightGroup}>
          {onOpenNotifications ? (
            <Pressable onPress={onOpenNotifications} style={styles.bellBtn}>
              <Text style={styles.mobTopText}>🔔</Text>
              {unreadCount > 0 ? <View style={styles.unreadDot} /> : null}
            </Pressable>
          ) : null}
          <View style={[styles.roleBadge, { backgroundColor: palette.tint }]}>
            <Text style={[styles.roleBadgeText, { color: palette.accent }]}>{palette.label}</Text>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.contentPad}>{children}</ScrollView>

      <View style={styles.mobBottomNav}>
        {bottomItems.map((item) => {
          const active = item.key === activeKey;
          return (
            <Pressable key={item.key} onPress={() => onSelectNav(item.key)} style={styles.bottomTab}>
              <Text
                numberOfLines={1}
                style={[styles.bottomLabel, active && { color: palette.accent, fontWeight: '700' }]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
        <Pressable onPress={() => setDrawerOpen(true)} style={styles.bottomTab}>
          <Text style={styles.bottomLabel}>More</Text>
        </Pressable>
      </View>

      <Modal visible={drawerOpen} transparent animationType="fade" onRequestClose={() => setDrawerOpen(false)}>
        <View style={styles.drawerBackdrop}>
          <View style={styles.drawerPanel}>
            <View style={styles.drawerHeader}>
              <Text style={styles.brandTitle}>SHAMS</Text>
              <Pressable onPress={() => setDrawerOpen(false)}>
                <Text style={styles.mobTopText}>✕</Text>
              </Pressable>
            </View>
            <ScrollView style={{ flex: 1 }}>{renderNavList(() => setDrawerOpen(false))}</ScrollView>
            <Pressable onPress={onLogout} style={styles.logoutBtn}>
              <Text style={styles.logoutText}>Sign Out</Text>
            </Pressable>
          </View>
          <Pressable style={{ flex: 1 }} onPress={() => setDrawerOpen(false)} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  desktopRoot: { flex: 1, flexDirection: 'row', backgroundColor: GLOBAL_TOKENS.background },
  sidebar: { width: 256, backgroundColor: GLOBAL_TOKENS.foreground, paddingVertical: 20 },
  brandBox: { paddingHorizontal: 18, paddingBottom: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', letterSpacing: 0.6 },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  roleBadgeText: { fontSize: 11, fontWeight: '700' },
  navList: { gap: 4, paddingHorizontal: 10 },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  navText: { color: '#CBD5E1', fontSize: 14, fontWeight: '500' },
  navTextActive: { color: '#FFFFFF', fontWeight: '700' },
  navPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  navPillText: { fontSize: 11, fontWeight: '700' },
  sidebarFooter: { padding: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', gap: 10 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarDot: { width: 30, height: 30, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  footerName: { color: '#E2E8F0', fontSize: 13, flex: 1 },
  logoutBtn: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.08)' },
  logoutText: { color: '#FFFFFF', fontSize: 13, textAlign: 'center', fontWeight: '600' },
  mainColumn: { flex: 1 },
  desktopHeader: {
    minHeight: 68,
    backgroundColor: GLOBAL_TOKENS.card,
    borderBottomWidth: 1,
    borderBottomColor: GLOBAL_TOKENS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  headerTitle: { fontSize: 20, fontWeight: '800', color: GLOBAL_TOKENS.foreground },
  headerSubtitle: { fontSize: 12, color: GLOBAL_TOKENS.mutedFg, marginTop: 2 },
  contextPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  contextPillText: { fontSize: 11, fontWeight: '700' },
  contentPad: { padding: 18, gap: 16 },
  contentInner: { width: '100%', maxWidth: 1280, alignSelf: 'center', gap: 16 },
  mobileRoot: { flex: 1, backgroundColor: GLOBAL_TOKENS.background },
  mobTopBar: {
    height: 56,
    backgroundColor: GLOBAL_TOKENS.foreground,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  mobRightGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bellBtn: { position: 'relative', padding: 4 },
  unreadDot: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: GLOBAL_TOKENS.dangerFg,
  },
  iconBtn: { padding: 6 },
  mobTopText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  mobTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', flex: 1, marginHorizontal: 10 },
  mobBottomNav: {
    height: 64,
    backgroundColor: GLOBAL_TOKENS.card,
    borderTopWidth: 1,
    borderTopColor: GLOBAL_TOKENS.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  bottomTab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  bottomLabel: { fontSize: 11, color: GLOBAL_TOKENS.mutedFg, fontWeight: '500' },
  drawerBackdrop: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(15,39,68,0.55)' },
  drawerPanel: { width: 280, backgroundColor: GLOBAL_TOKENS.foreground, paddingVertical: 18, paddingHorizontal: 8 },
  drawerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, marginBottom: 14 },
});
