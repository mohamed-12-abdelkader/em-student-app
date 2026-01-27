import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { I18nManager, Platform, View } from 'react-native';
import 'react-native-reanimated';

import { BottomNavbar } from '@/components/bottom-navbar';
import { Navbar } from '@/components/navbar';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { syncPushTokenWithServer } from '@/services/push-notifications';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

// Enable RTL (Right-to-Left) for Arabic
if (!I18nManager.isRTL) {
  I18nManager.forceRTL(true);
  I18nManager.allowRTL(true);
  // On Android, we need to restart the app for RTL to take effect
  if (Platform.OS === 'android') {
    // Note: This requires app restart on Android
  }
}

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const notificationResponseListener = useRef<Notifications.Subscription | null>(null);

  useEffect(() => {
    // Force RTL on mount
    if (!I18nManager.isRTL) {
      I18nManager.forceRTL(true);
      I18nManager.allowRTL(true);
      // Note: On Android, you may need to restart the app for RTL to take effect
    }
  }, []);

  useEffect(() => {
    syncPushTokenWithServer();
  }, []);

  const segments = useSegments();
  const hideNavbars = (segments as string[]).includes('admin-support');

  useEffect(() => {
    notificationResponseListener.current = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const route = response.notification.request.content.data?.route as string | undefined;
        if (route) {
          router.push(route as any);
        }
      }
    );

    return () => {
      notificationResponseListener.current?.remove();
    };
  }, [router]);

  return (
    <ThemeProvider>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <NavigationThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <View style={{ flex: 1 }}>
              {!hideNavbars && <Navbar />}
              <View style={{ flex: 1 }}>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                  <Stack.Screen name="course/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="stream/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="video/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="discussion/[lectureId]" options={{ headerShown: false }} />
                  <Stack.Screen name="teacher/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="exam/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="assignment/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="grades" options={{ headerShown: false }} />
                  <Stack.Screen name="courses" options={{ headerShown: false }} />
                  <Stack.Screen name="general-courses" options={{ headerShown: false }} />
                  <Stack.Screen name="general-course/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="packages" options={{ headerShown: false }} />
                  <Stack.Screen name="package/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="package/subject/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="package/assignment/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="lectures_taple" options={{ headerShown: false }} />
                  <Stack.Screen name="social" options={{ headerShown: false }} />
                  <Stack.Screen name="messages" options={{ headerShown: false }} />
                  <Stack.Screen name="support" options={{ headerShown: false }} />
                  <Stack.Screen name="competitions" options={{ headerShown: false }} />
                  <Stack.Screen name="competition/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="leagues" options={{ headerShown: false }} />
                  <Stack.Screen name="league/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="profile" options={{ headerShown: false }} />
                  <Stack.Screen name="league/[id]/leaderboard" options={{ headerShown: false }} />
                  <Stack.Screen name="match/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="ai-learning" options={{ headerShown: false }} />
                  <Stack.Screen name="login" options={{ headerShown: false }} />
                  <Stack.Screen name="signup" options={{ headerShown: false }} />
                  <Stack.Screen name="welcome" options={{ headerShown: false }} />
                  <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
                  <Stack.Screen name="admin-support" options={{ headerShown: false }} />
                </Stack>
              </View>
              {!hideNavbars && <BottomNavbar />}
            </View>
            <StatusBar style="auto" />
          </NavigationThemeProvider>
        </SafeAreaView>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
