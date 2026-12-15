import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { colors } from '@/lib/theme';

export default function RootLayout() {
  const pathname = usePathname();
  useEffect(() => {
    // Guests don't need an account: an anonymous session is created once and kept on the device.
    // (Skipped on the restaurant's one-click page, which is authorised by the link itself.)
    if (!pathname.startsWith('/r/')) api.ensureSession().catch((e) => console.warn(e));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.text,
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
          headerBackTitle: 'Back',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="restaurant/[id]" options={{ title: '' }} />
        <Stack.Screen name="book" options={{ title: 'Your details', presentation: 'modal' }} />
        <Stack.Screen name="r/[token]" options={{ title: 'Booking request' }} />
      </Stack>
    </SafeAreaProvider>
  );
}
