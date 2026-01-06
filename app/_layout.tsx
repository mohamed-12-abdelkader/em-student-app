import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { I18nManager, Platform, View } from 'react-native';
import 'react-native-reanimated';

import { BottomNavbar } from '@/components/bottom-navbar';
import { Navbar } from '@/components/navbar';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { syncPushTokenWithServer } from '@/services/push-notifications';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/contexts/ThemeContext';
import storage from '@/utils/storage';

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
  const hasCheckedInitialRoute = useRef(false);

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

  // Check initial route and redirect immediately (only once)
  // This is the ONLY place where initial routing should happen
  useEffect(() => {
    const checkAndRedirect = async () => {
      if (hasCheckedInitialRoute.current) return;
      hasCheckedInitialRoute.current = true;
      
      try {
        const user = await storage.getItem('user');
        const token = await storage.getItem('token');
        
        // Determine target route based on auth state
        let targetRoute: string;
        
        if (user && token) {
          try {
            const userData = JSON.parse(user);
            const role = userData?.role;
            
            // Redirect based on role
            if (role === 'teacher' || role === 'admin') {
              targetRoute = '/teacher-home';
            } else {
              // Student or any other role
              targetRoute = '/(tabs)';
            }
          } catch {
            // Parse error - treat as guest
            targetRoute = '/(tabs)';
          }
        } else {
          // No user/token - guest user
          targetRoute = '/(tabs)';
        }
        
        // Perform redirect immediately
        router.replace(targetRoute as any);
      } catch (error) {
        // On error, default to home page
        router.replace('/(tabs)' as any);
      }
    };
    
    checkAndRedirect();
  }, []); // Run only once on mount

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
  }, []); // Remove router from dependencies - router is stable

  return (
    <ThemeProvider>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <NavigationThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <View style={{ flex: 1 }}>
              <Navbar />
              <View style={{ flex: 1 }}>
                {/* Let Expo Router auto-discover all routes; keep header hidden by default */}
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="course/[id]" options={{ headerShown: false }} />
                </Stack>
              </View>
              <BottomNavbar />
            </View>
            <StatusBar style="auto" />
          </NavigationThemeProvider>
        </SafeAreaView>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
