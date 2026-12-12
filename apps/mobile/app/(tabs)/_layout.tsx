import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import { ComponentProps } from 'react';
import { Pressable, ScrollView, Text, View, type ColorValue } from 'react-native';
import { useAdminStats } from '../../src/components/admin';
import { api } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { useTheme } from '../../src/lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;
type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue | null; size: number }) {
    return <Ionicons name={name} size={size} color={typeof color === 'number' ? undefined : (color ?? undefined)} />;
  };

/** Admin sections, in bottom-bar order. */
const ADMIN_TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'admin', title: 'Dashboard', icon: 'grid' },
  { name: 'admin-payments', title: 'Payments', icon: 'card' },
  { name: 'admin-notes', title: 'Notes', icon: 'document-text' },
  { name: 'admin-access', title: 'Access', icon: 'key' },
  { name: 'admin-users', title: 'Users', icon: 'people' },
  { name: 'admin-catalog', title: 'Catalog', icon: 'library' },
  { name: 'admin-settings', title: 'Settings', icon: 'settings' },
  { name: 'notifications', title: 'Alerts', icon: 'notifications' },
  { name: 'profile', title: 'Profile', icon: 'person-circle' },
];
const ADMIN_TAB_NAMES = new Set(ADMIN_TABS.map((t) => t.name));

export default function TabsLayout() {
  const { c } = useTheme();
  const { user } = useAuth();
  const isSeller = user?.role === 'SELLER';
  const isBuyer = user?.role === 'BUYER';
  const isAdmin = user?.role === 'ADMIN';
  const unread = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api<{ unread: number }>('/notifications/unread-count'),
    enabled: !!user,
    refetchInterval: 60_000,
  });
  const stats = useAdminStats(isAdmin);
  const badge = (n?: number) => (n ? (n > 99 ? '99+' : n) : undefined);
  const forAdmin = isAdmin ? undefined : null;

  return (
    <Tabs
      // Lazy tabs: a screen (and its data) only loads the first time it is opened.
      screenOptions={{ headerShown: false, lazy: true, tabBarActiveTintColor: c.primary, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' } }}
      tabBar={isAdmin ? (props) => <AdminTabBar {...props} /> : undefined}
    >
      <Tabs.Screen name="seller" options={{ title: 'Dashboard', tabBarIcon: icon('grid'), href: isSeller ? undefined : null }} />
      <Tabs.Screen name="upload" options={{ title: 'Upload', tabBarIcon: icon('cloud-upload'), href: isSeller ? undefined : null }} />
      <Tabs.Screen name="home" options={{ title: 'Browse', tabBarIcon: icon('search'), href: isAdmin ? null : undefined }} />
      <Tabs.Screen name="purchases" options={{ title: 'My notes', tabBarIcon: icon('library'), href: isBuyer ? undefined : null }} />

      <Tabs.Screen name="admin" options={{ title: 'Dashboard', href: forAdmin }} />
      <Tabs.Screen name="admin-payments" options={{ title: 'Payments', href: forAdmin, tabBarBadge: badge(stats.data?.pendingPayments) }} />
      <Tabs.Screen name="admin-notes" options={{ title: 'Notes', href: forAdmin, tabBarBadge: badge(stats.data?.pendingNotes) }} />
      <Tabs.Screen name="admin-access" options={{ title: 'Access', href: forAdmin }} />
      <Tabs.Screen name="admin-users" options={{ title: 'Users', href: forAdmin }} />
      <Tabs.Screen name="admin-catalog" options={{ title: 'Catalog', href: forAdmin }} />
      <Tabs.Screen name="admin-settings" options={{ title: 'Settings', href: forAdmin }} />

      <Tabs.Screen
        name="notifications"
        options={{ title: 'Alerts', tabBarIcon: icon('notifications'), tabBarBadge: badge(unread.data?.unread) }}
      />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-circle') }} />
    </Tabs>
  );
}

/** Fixed bottom row for admins: every admin section, icon above label; scrolls sideways when it doesn't fit. */
function AdminTabBar({ state, descriptors, navigateToTab, insets }: TabBarProps) {
  const { c } = useTheme();
  const active = state.routes[state.index]?.name;
  const routes = ADMIN_TABS.map((t) => ({ tab: t, route: state.routes.find((r) => r.name === t.name) })).filter(
    (x): x is { tab: (typeof ADMIN_TABS)[number]; route: (typeof state.routes)[number] } => !!x.route && ADMIN_TAB_NAMES.has(x.route.name),
  );

  return (
    <View style={{ backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.line, paddingBottom: Math.max(insets.bottom, 6) }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 6, paddingTop: 6 }}>
        {routes.map(({ tab, route }) => {
          const focused = active === route.name;
          const b = descriptors[route.key]?.options.tabBarBadge;
          const color = focused ? c.primary : c.inkMuted;
          return (
            <Pressable
              key={route.key}
              onPress={() => navigateToTab(route.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.title}
              style={{ flexGrow: 1, minWidth: 68, alignItems: 'center', gap: 3, paddingVertical: 6, paddingHorizontal: 6, borderRadius: 12, backgroundColor: focused ? c.primarySoft : 'transparent' }}
            >
              <View>
                <Ionicons name={focused ? tab.icon : (`${tab.icon}-outline` as IconName)} size={22} color={color} />
                {b !== undefined && (
                  <View
                    style={{
                      position: 'absolute',
                      top: -4,
                      right: -12,
                      minWidth: 18,
                      paddingHorizontal: 4,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: c.accent,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ color: c.onAccent, fontSize: 10, fontWeight: '800' }}>{String(b)}</Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: 11, fontWeight: '600', color }} numberOfLines={1}>
                {tab.title}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
