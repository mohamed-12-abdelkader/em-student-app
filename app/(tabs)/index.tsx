import { AdminDashboardSection } from '@/components/admin-dashboard-section';
import { EducationalServices } from '@/components/educational-services';
import { HeroSection } from '@/components/hero-section';
import { MyCoursesSection } from '@/components/my-courses-section';
import { MyTeachersSection } from '@/components/my-teachers-section';
import { QuickLinksSection } from '@/components/quick-links-section';
import { StudentPointsCard } from '@/components/student-points-card';
import { WhyChooseUs } from '@/components/why-choose-us';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { setScrollProgress } from '@/utils/scroll-progress';
import storage from '@/utils/storage';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import TeacherHomeScreen from '../teacher-home';

export default function HomeScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null); // null = checking, false = not logged in, true = logged in
  const [isChecking, setIsChecking] = useState(true);
  const [userRole, setUserRole] = useState<string | null>(null);

  // Check user status and role
  useEffect(() => {
    const checkUserStatus = async () => {
      try {
        const user = await storage.getItem('user');
        const token = await storage.getItem('token');
        const hasUser = !!(user && token);

        setIsLoggedIn(hasUser);

        // Check user role
        if (hasUser && user) {
          try {
            const userData = JSON.parse(user);
            setUserRole(userData?.role || null);
          } catch {
            setUserRole(null);
          }
        } else {
          setUserRole(null);
        }

        setIsChecking(false);
      } catch (error) {
        setIsLoggedIn(false);
        setUserRole(null);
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
        {!isLoggedIn && (
          <>
            <HeroSection />
            <EducationalServices />
            <WhyChooseUs />
          </>
        )}
        {isLoggedIn && userRole === 'admin' && (
          <AdminDashboardSection />
        )}
        {isLoggedIn && userRole === 'teacher' && (
          < TeacherHomeScreen />
        )}
        {isLoggedIn && userRole !== 'admin' && userRole !== 'teacher' && (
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
