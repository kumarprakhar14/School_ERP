import React, { useEffect, useState } from 'react';
import {
  Animated,
  BackHandler,
  Image,
  Modal as RNModal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import {
  Bell,
  BookOpen,
  Bug,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  Settings,
  User as UserIcon,
  X,
} from 'lucide-react-native';
import { formatRelativeTime, resolveNotificationRoute } from '@schoolchakra/shared';
import { ConfirmDialog, Modal, Text } from '@/components/primitives';
import { ReportBugModal } from '@/components/modals/ReportBugModal';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { apiClient, useAuthStore } from '@/lib/auth';
import { useNetworkMonitor } from '@/lib/networkStatus';
import { useTheme } from '@/theme/ThemeProvider';
import { colors, layout, overlays, radii, semanticColors, spacing, typography } from '@/theme/tokens';
import { ROLE_NAV_ITEMS } from './NavConfig';

interface NotificationSummary {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  entityType?: string | null;
  entityId?: string | null;
  createdAt: string;
}

interface SearchItem {
  id: string;
  type: string;
  title: string;
  subtitle?: string;
}

function mapSearchRoute(type: string, id: string, role?: string): string {
  switch (type) {
    case 'school':
      return `/super-admin/schools/${id}`;
    case 'student':
    case 'teacher':
    case 'admin':
    case 'accounts':
      return role === 'ADMIN' ? `/admin/users/${id}` : '/';
    case 'notice':
      return '/';
    case 'assignment':
      return '/assignments';
    case 'invoice':
    case 'payment':
      return '/fees';
    default:
      return '/';
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const pathname = usePathname();
  useNetworkMonitor();

  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [bugModalOpen, setBugModalOpen] = useState(false);

  const [notifications, setNotifications] = useState<NotificationSummary[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<Record<string, SearchItem[]> | null>(null);

  const [slideAnim] = useState(() => new Animated.Value(-280));

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: drawerOpen ? 0 : -280,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [drawerOpen, slideAnim]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (drawerOpen) {
        setDrawerOpen(false);
        return true;
      }
      if (notificationsOpen) {
        setNotificationsOpen(false);
        return true;
      }
      if (searchModalOpen) {
        setSearchModalOpen(false);
        return true;
      }
      if (profileMenuOpen) {
        setProfileMenuOpen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [drawerOpen, notificationsOpen, searchModalOpen, profileMenuOpen]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void apiClient
      .get<{ notifications: NotificationSummary[]; unreadCount: number }>('/notifications?limit=5')
      .then((res) => {
        if (!active) return;
        setNotifications(res.data.notifications ?? []);
        setUnreadCount(res.data.unreadCount ?? 0);
      })
      .catch(() => {
        // ignore background badge failure on initial mount
      });
    return () => {
      active = false;
    };
  }, [user]);

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    if (text.trim().length < 3) {
      setSearchResults(null);
      setIsSearching(false);
    }
  };

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await apiClient.get<Record<string, SearchItem[]>>(
          `/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        setSearchResults(res.data);
      } catch {
        if (!controller.signal.aborted) {
          setSearchResults({});
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const handleOpenNotifications = async () => {
    setNotificationsOpen(true);
    if (unreadCount > 0) {
      const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
      if (unreadIds.length > 0) {
        try {
          await apiClient.put('/notifications/read', { ids: unreadIds });
          setUnreadCount((prev) => Math.max(0, prev - unreadIds.length));
          setNotifications((prev) =>
            prev.map((n) => (unreadIds.includes(n.id) ? { ...n, isRead: true } : n))
          );
        } catch {
          // keep UI resilient
        }
      }
    }
  };

  const handleLogout = async () => {
    setLogoutConfirmOpen(false);
    await logout();
    router.replace('/login');
  };

  const navItems = user ? (ROLE_NAV_ITEMS[user.role] ?? []) : [];

  const navigateTo = (path: string) => {
    setDrawerOpen(false);
    setProfileMenuOpen(false);
    setNotificationsOpen(false);
    setSearchModalOpen(false);
    router.push(path as never);
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.semantic.background }]} edges={['top', 'bottom']}>
      {/* Top Navbar */}
      <View
        style={[
          styles.navbar,
          {
            backgroundColor: theme.semantic.surface,
            borderBottomColor: theme.semantic.border,
            paddingHorizontal: theme.spacing[4],
            ...theme.shadows.surface,
          },
        ]}
      >
        <View style={styles.navLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open navigation menu"
            onPress={() => setDrawerOpen(true)}
            hitSlop={8}
            style={({ pressed }) => [
              styles.iconButton,
              { borderRadius: theme.radii.md },
              pressed && { backgroundColor: theme.semantic.surfaceMuted },
            ]}
          >
            <Menu size={22} color={theme.semantic.textSecondary} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open global search"
            onPress={() => setSearchModalOpen(true)}
            style={[
              styles.searchPill,
              {
                backgroundColor: theme.semantic.surfaceSubtle,
                borderColor: theme.semantic.border,
                borderRadius: theme.radii.lg,
                paddingHorizontal: theme.spacing[3],
              },
            ]}
          >
            <Search size={16} color={theme.semantic.textSubtle} />
            <Text variant="caption" color={theme.semantic.textSubtle} numberOfLines={1} style={{ marginLeft: theme.spacing[2], flex: 1 }}>
              Search names, ERP ID...
            </Text>
          </Pressable>
        </View>

        <View style={styles.navRight}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={handleOpenNotifications}
            hitSlop={8}
            style={({ pressed }) => [
              styles.iconButton,
              { borderRadius: theme.radii.full },
              pressed && { backgroundColor: theme.semantic.surfaceMuted },
            ]}
          >
            <Bell size={20} color={theme.semantic.textSecondary} />
            {unreadCount > 0 ? (
              <View style={[styles.unreadBadge, { backgroundColor: theme.colors.red[500] }]}>
                <Text style={styles.unreadText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Account menu"
            onPress={() => setProfileMenuOpen(true)}
            style={({ pressed }) => [
              styles.profileTrigger,
              {
                borderRadius: theme.radii.full,
                backgroundColor: pressed ? theme.semantic.surfaceMuted : theme.colors.transparent,
              },
            ]}
          >
            <View
              style={[
                styles.avatar,
                {
                  backgroundColor: theme.blue[100],
                  borderColor: theme.blue[200],
                },
              ]}
            >
              {user?.profilePicUrl ? (
                <Image source={{ uri: user.profilePicUrl }} style={styles.avatarImage} />
              ) : (
                <UserIcon size={16} color={theme.blue[600]} />
              )}
            </View>
            <ChevronDown size={16} color={theme.semantic.textSubtle} />
          </Pressable>
        </View>
      </View>

      {/* Offline / Server Unreachable Banner */}
      <OfflineBanner />

      {/* Main Content */}
      <View style={styles.content}>{children}</View>

      {/* Slide-out Navigation Drawer */}
      <RNModal
        visible={drawerOpen}
        transparent
        animationType="none"
        onRequestClose={() => setDrawerOpen(false)}
        statusBarTranslucent
      >
        <View style={styles.drawerOverlay}>
          <Pressable style={[StyleSheet.absoluteFill, styles.drawerBackdrop]} onPress={() => setDrawerOpen(false)} />
          <Animated.View
            style={[
              styles.drawerPanel,
              {
                transform: [{ translateX: slideAnim }],
                backgroundColor: theme.semantic.rail,
                borderRightColor: theme.semantic.border,
                paddingTop: Platform.OS === 'android' ? theme.spacing[8] : theme.spacing[4],
              },
            ]}
          >
            {/* Drawer Header */}
            <View
              style={[
                styles.drawerHeader,
                {
                  backgroundColor: theme.blue[50],
                  borderBottomColor: theme.semantic.border,
                },
              ]}
            >
              <View style={styles.drawerBrandRow}>
                {user?.role === 'SUPER_ADMIN' ? (
                  <Image
                    source={require('../../../assets/images/Logo_primary-removebg.png')}
                    style={{ width: 140, height: 22 }}
                    resizeMode="contain"
                  />
                ) : (
                  <>
                    {user?.schoolSettings?.logoUrl ? (
                      <Image
                        source={{ uri: user.schoolSettings.logoUrl }}
                        style={styles.schoolLogo}
                      />
                    ) : (
                      <View
                        style={[
                          styles.schoolInitial,
                          { backgroundColor: theme.blue[600], borderRadius: theme.radii.md },
                        ]}
                      >
                        <Text weight="bold" color={theme.colors.white} style={{ fontSize: theme.typography.sizes.base }}>
                          {user?.schoolName ? user.schoolName.charAt(0).toUpperCase() : 'S'}
                        </Text>
                      </View>
                    )}
                    <Text
                      variant="label"
                      numberOfLines={1}
                      style={{ marginLeft: theme.spacing[2.5], flex: 1 }}
                    >
                      {user?.schoolName || 'SchoolChakra'}
                    </Text>
                  </>
                )}
              </View>
              <Pressable onPress={() => setDrawerOpen(false)} hitSlop={8}>
                <X size={20} color={theme.semantic.textMuted} />
              </Pressable>
            </View>

            {/* Drawer Nav Links */}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: theme.spacing[4], gap: theme.spacing[1.5] }}>
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.path ||
                  (item.path !== '/' &&
                    item.path !== '/super-admin' &&
                    pathname.startsWith(item.path));

                return (
                  <Pressable
                    key={item.path}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected: isActive }}
                    onPress={() => navigateTo(item.path)}
                    style={({ pressed }) => [
                      styles.drawerItem,
                      {
                        borderRadius: theme.radii.lg,
                        backgroundColor: isActive
                          ? theme.semantic.surface
                          : pressed
                            ? theme.semantic.surfaceMuted
                            : theme.colors.transparent,
                        ...(isActive ? theme.shadows.surface : null),
                      },
                    ]}
                  >
                    {isActive ? (
                      <View
                        style={[
                          styles.activeIndicator,
                          { backgroundColor: theme.blue[600] },
                        ]}
                      />
                    ) : null}
                    <Icon
                      size={20}
                      color={isActive ? theme.blue[600] : theme.semantic.textMuted}
                      style={{ marginRight: theme.spacing[3] }}
                    />
                    <Text
                      variant="bodySmall"
                      weight={isActive ? 'semibold' : 'medium'}
                      color={isActive ? theme.blue[700] : theme.semantic.textSecondary}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Drawer Footer */}
            <View
              style={[
                styles.drawerFooter,
                {
                  borderTopColor: theme.semantic.border,
                  padding: theme.spacing[4],
                  gap: theme.spacing[3],
                },
              ]}
            >
              <View
                style={[
                  styles.bugCard,
                  {
                    backgroundColor: theme.blue[50],
                    borderColor: theme.blue[100],
                    borderRadius: theme.radii.xl,
                    padding: theme.spacing[3.5],
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: theme.spacing[1] }}>
                  <Bug size={13} color={theme.blue[800]} />
                  <Text
                    variant="caption"
                    weight="semibold"
                    color={theme.blue[800]}
                    style={{ marginLeft: theme.spacing[1] }}
                  >
                    Found a bug?
                  </Text>
                </View>
                <Text
                  variant="caption"
                  color={theme.blue[600]}
                  style={{ fontSize: theme.typography.sizes['2xs'], marginBottom: theme.spacing[2.5] }}
                >
                  Help us improve the app by reporting any issues.
                </Text>
                <Pressable
                  onPress={() => {
                    setDrawerOpen(false);
                    setBugModalOpen(true);
                  }}
                  style={[
                    styles.bugButton,
                    {
                      backgroundColor: theme.semantic.surface,
                      borderColor: theme.blue[100],
                      borderRadius: theme.radii.md,
                    },
                  ]}
                >
                  <Text variant="caption" weight="semibold" color={theme.blue[700]}>
                    Report an Issue
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => navigateTo('/user-guide')}
                style={[
                  styles.guideButton,
                  {
                    backgroundColor: theme.semantic.surface,
                    borderColor: theme.semantic.border,
                    borderRadius: theme.radii.lg,
                  },
                ]}
              >
                <BookOpen size={16} color={theme.semantic.textMuted} />
                <Text variant="bodySmall" weight="medium" color={theme.semantic.textSecondary} style={{ marginLeft: theme.spacing[2] }}>
                  User Guide
                </Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </RNModal>

      {/* Profile Menu Modal */}
      <Modal visible={profileMenuOpen} onClose={() => setProfileMenuOpen(false)} title={user?.name || 'Account'} maxWidth={340} scrollable={false}>
        <View style={{ gap: theme.spacing[2] }}>
          <Text variant="caption" style={{ marginBottom: theme.spacing[2] }}>
            {user?.role} · ERP ID: {user?.erpId}
          </Text>

          <Pressable
            onPress={() =>
              navigateTo(user?.role === 'SUPER_ADMIN' ? '/super-admin/profile' : '/profile')
            }
            style={styles.menuRow}
          >
            <UserIcon size={18} color={theme.semantic.textMuted} />
            <Text variant="bodySmall" weight="medium" style={{ marginLeft: theme.spacing[3] }}>
              My Profile
            </Text>
          </Pressable>

          {user?.role === 'ADMIN' ? (
            <Pressable
              onPress={() => navigateTo('/admin/settings')}
              style={styles.menuRow}
            >
              <Settings size={18} color={theme.semantic.textMuted} />
              <Text variant="bodySmall" weight="medium" style={{ marginLeft: theme.spacing[3] }}>
                School Settings
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => navigateTo('/notifications')}
            style={styles.menuRow}
          >
            <Bell size={18} color={theme.semantic.textMuted} />
            <Text variant="bodySmall" weight="medium" style={{ marginLeft: theme.spacing[3] }}>
              Notification History
            </Text>
          </Pressable>

          <View style={{ height: 1, backgroundColor: theme.semantic.borderSubtle, marginVertical: theme.spacing[1] }} />

          <Pressable
            onPress={() => {
              setProfileMenuOpen(false);
              setLogoutConfirmOpen(true);
            }}
            style={styles.menuRow}
          >
            <LogOut size={18} color={theme.colors.red[600]} />
            <Text variant="bodySmall" weight="semibold" color={theme.colors.red[600]} style={{ marginLeft: theme.spacing[3] }}>
              Log out
            </Text>
          </Pressable>
        </View>
      </Modal>

      {/* Notifications Popover Modal */}
      <Modal
        visible={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        title="Notifications"
        maxWidth={420}
      >
        {notifications.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: theme.spacing[6] }}>
            <Bell size={32} color={theme.semantic.textSubtle} />
            <Text variant="bodySmall" style={{ marginTop: theme.spacing[2] }}>
              No notifications yet.
            </Text>
          </View>
        ) : (
          <View style={{ gap: theme.spacing[2] }}>
            {notifications.map((n) => (
              <Pressable
                key={n.id}
                onPress={() =>
                  navigateTo(resolveNotificationRoute(n.entityType, n.entityId, user?.role))
                }
                style={[
                  styles.notifRow,
                  {
                    borderColor: theme.semantic.border,
                    borderRadius: theme.radii.lg,
                    backgroundColor: !n.isRead ? theme.blue[50] : theme.semantic.surface,
                    padding: theme.spacing[3],
                  },
                ]}
              >
                <Text variant="label" numberOfLines={1}>
                  {n.title}
                </Text>
                <Text variant="caption" numberOfLines={2} style={{ marginTop: theme.spacing[0.5] }}>
                  {n.body}
                </Text>
                <Text variant="overline" style={{ marginTop: theme.spacing[1.5] }}>
                  {formatRelativeTime(n.createdAt)}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Pressable
          onPress={() => navigateTo('/notifications')}
          style={{ paddingTop: theme.spacing[4], alignItems: 'center' }}
        >
          <Text variant="label" color={theme.blue[600]}>
            View All Notifications →
          </Text>
        </Pressable>
      </Modal>

      {/* Global Search Modal */}
      <Modal
        visible={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        title="Search"
        maxWidth={460}
      >
        <View
          style={[
            styles.searchInputWrap,
            {
              borderColor: theme.blue[300],
              backgroundColor: theme.semantic.surfaceSubtle,
              borderRadius: theme.radii.lg,
              paddingHorizontal: theme.spacing[3],
            },
          ]}
        >
          <Search size={18} color={theme.blue[500]} />
          <TextInput
            autoFocus
            value={searchQuery}
            onChangeText={handleSearchChange}
            placeholder="Type at least 3 characters..."
            placeholderTextColor={theme.semantic.textSubtle}
            style={[styles.searchInput, { color: theme.semantic.textPrimary }]}
          />
          {searchQuery ? (
            <Pressable onPress={() => handleSearchChange('')}>
              <X size={16} color={theme.semantic.textSubtle} />
            </Pressable>
          ) : null}
        </View>

        <View style={{ marginTop: theme.spacing[4] }}>
          {searchQuery.trim().length < 3 ? (
            <Text variant="caption" align="center">
              Search by student/staff name, ERP ID, or notice title.
            </Text>
          ) : isSearching && !searchResults ? (
            <Text variant="bodySmall" align="center">
              Searching...
            </Text>
          ) : !searchResults || Object.values(searchResults).every((arr) => !arr || arr.length === 0) ? (
            <Text variant="bodySmall" align="center">
              No results found for &ldquo;{searchQuery}&rdquo;
            </Text>
          ) : (
            Object.entries(searchResults).map(([category, items]) => {
              if (!items || items.length === 0) return null;
              return (
                <View key={category} style={{ marginBottom: theme.spacing[4] }}>
                  <Text variant="overline" style={{ marginBottom: theme.spacing[1.5] }}>
                    {category}
                  </Text>
                  {items.map((item) => (
                    <Pressable
                      key={`${item.type}-${item.id}`}
                      onPress={() => {
                        setSearchQuery('');
                        navigateTo(mapSearchRoute(item.type, item.id, user?.role));
                      }}
                      style={[
                        styles.searchResultRow,
                        { borderRadius: theme.radii.md, padding: theme.spacing[2.5] },
                      ]}
                    >
                      <Text variant="label">{item.title}</Text>
                      {item.subtitle ? <Text variant="caption">{item.subtitle}</Text> : null}
                    </Pressable>
                  ))}
                </View>
              );
            })
          )}
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={logoutConfirmOpen}
        title="Sign Out"
        message="Are you sure you want to sign out of your account?"
        confirmText="Sign Out"
        cancelText="Cancel"
        onConfirm={handleLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />

      <ReportBugModal visible={bugModalOpen} onClose={() => setBugModalOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  navbar: {
    height: layout.navbarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  navLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2.5],
    marginRight: spacing[3],
  },
  navRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  iconButton: {
    width: spacing[10],
    height: spacing[10],
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPill: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  unreadBadge: {
    position: 'absolute',
    top: spacing[1],
    right: spacing[1],
    minWidth: spacing[4],
    height: spacing[4],
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[0.5],
  },
  unreadText: {
    color: colors.white,
    fontSize: typography.sizes['2xs'],
    fontWeight: typography.weights.bold,
  },
  profileTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[1],
    gap: spacing[1],
  },
  avatar: {
    width: spacing[8],
    height: spacing[8],
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  content: {
    flex: 1,
  },
  drawerOverlay: {
    flex: 1,
    flexDirection: 'row',
  },
  drawerBackdrop: {
    backgroundColor: overlays.drawerBackdrop,
  },
  drawerPanel: {
    width: 280,
    height: '100%',
    borderRightWidth: 1,
  },
  drawerHeader: {
    height: layout.navbarHeight,
    paddingHorizontal: spacing[4.5],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  drawerBrandRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: spacing[2],
  },
  schoolLogo: {
    width: spacing[8],
    height: spacing[8],
    borderRadius: radii.md,
  },
  schoolInitial: {
    width: spacing[8],
    height: spacing[8],
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing[2.5],
    paddingHorizontal: spacing[3.5],
    position: 'relative',
    overflow: 'hidden',
  },
  activeIndicator: {
    position: 'absolute',
    left: 0,
    top: spacing[1],
    bottom: spacing[1],
    width: spacing[1],
    borderTopRightRadius: radii.xs,
    borderBottomRightRadius: radii.xs,
  },
  drawerFooter: {
    borderTopWidth: 1,
  },
  bugCard: {
    borderWidth: 1,
  },
  bugButton: {
    paddingVertical: spacing[1.5],
    alignItems: 'center',
    borderWidth: 1,
  },
  guideButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[2.5],
    borderWidth: 1,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing[2.5],
    paddingHorizontal: spacing[1],
  },
  notifRow: {
    borderWidth: 1,
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    height: spacing[11],
  },
  searchInput: {
    flex: 1,
    marginLeft: spacing[2],
    fontSize: typography.sizes.sm,
  },
  searchResultRow: {
    backgroundColor: semanticColors.surfaceSubtle,
    marginBottom: spacing[1],
  },
});
