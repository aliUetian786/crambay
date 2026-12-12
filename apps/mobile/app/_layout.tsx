import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, ThemeProvider as NavThemeProvider, Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Loader } from '../src/components/ui';
import { ApiError } from '../src/lib/api';
import { AuthProvider, homeFor, useAuth } from '../src/lib/auth';
import { ThemeProvider, useTheme } from '../src/lib/theme';

/** Sends people to login / complete-profile / the app depending on their session. */
function AuthGate() {
  const { user, loading } = useAuth();
  const { c, name } = useTheme();
  const segments = useSegments() as string[];
  const router = useRouter();

  // Navigation chrome (headers, tab bar, screen background) uses the same three-colour palette.
  const navTheme = useMemo(() => {
    const base = name === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: { ...base.colors, primary: c.primary, background: c.canvas, card: c.surface, text: c.ink, border: c.line, notification: c.accent },
    };
  }, [c, name]);

  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === '(auth)';
    const onComplete = segments[1] === 'complete-profile';
    if (!user && !inAuth) router.replace('/login');
    else if (user && !user.profileCompleted && !onComplete) router.replace('/complete-profile');
    else if (user && user.profileCompleted && inAuth) router.replace(homeFor(user.role));
  }, [user, loading, segments, router]);

  if (loading) return <Loader />;
  return (
    <NavThemeProvider value={navTheme}>
      <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShadowVisible: false, headerTintColor: c.primary, headerTitleStyle: { color: c.ink }, contentStyle: { backgroundColor: c.canvas } }}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="note/[id]/index" options={{ title: 'Note' }} />
        <Stack.Screen name="note/[id]/buy" options={{ title: 'Buy note' }} />
        <Stack.Screen name="viewer/[id]" options={{ title: 'Reader' }} />
        <Stack.Screen name="seller-note/[id]" options={{ title: 'Edit note' }} />
        <Stack.Screen name="admin-note/[id]" options={{ title: 'Review note' }} />
      </Stack>
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: (n, e) => !(e instanceof ApiError && e.status > 0 && e.status < 500) && n < 2 },
        },
      }),
  );
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryClientProvider client={qc}>
          <AuthProvider>
            <AuthGate />
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
