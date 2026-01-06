import { HeroSection } from '@/components/hero-section';
import { MyCoursesSection } from '@/components/my-courses-section';
import { MyTeachersSection } from '@/components/my-teachers-section';
import { QuickLinksSection } from '@/components/quick-links-section';
import { StudentPointsCard } from '@/components/student-points-card';
import { setScrollProgress } from '@/utils/scroll-progress';
import storage from '@/utils/storage';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function HomeScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null); // null = checking, false = not logged in, true = logged in
  const [isChecking, setIsChecking] = useState(true);

  // Check user status only for UI purposes (not for routing)
  // Routing is handled in _layout.tsx
  useEffect(() => {
    const checkUserStatus = async () => {
      try {
        const user = await storage.getItem('user');
        const token = await storage.getItem('token');
        const hasUser = !!(user && token);
        
        setIsLoggedIn(hasUser);
        setIsChecking(false);
      } catch (error) {
        setIsLoggedIn(false);
        setIsChecking(false);
      }
    };
    
    checkUserStatus();
  }, []); // Run only once on mount

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const totalScrollable = contentSize.height - layoutMeasurement.height;
    const progress =
      totalScrollable <= 0 ? 1 : Math.min(Math.max(contentOffset.y / totalScrollable, 0), 1);
    setScrollProgress(progress);
  };

  useEffect(() => {
    setScrollProgress(0);
  }, []);

  // Show loading while checking user status
  if (isChecking || isLoggedIn === null) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} >
      <ScrollView 
        style={[styles.scrollView, { backgroundColor: colors.background }]}
        contentContainerStyle={[styles.scrollContent, { backgroundColor: colors.background }]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        {!isLoggedIn && <HeroSection />}
        {isLoggedIn && (
          <>
            <StudentPointsCard />
            <QuickLinksSection />
            <MyCoursesSection />
            <MyTeachersSection />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: 8,
  },
});
