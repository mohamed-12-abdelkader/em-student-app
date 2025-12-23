import { HeroSection } from '@/components/hero-section';
import { MyCoursesSection } from '@/components/my-courses-section';
import { MyTeachersSection } from '@/components/my-teachers-section';
import { QuickLinksSection } from '@/components/quick-links-section';
import { StudentPointsCard } from '@/components/student-points-card';
import { setScrollProgress } from '@/utils/scroll-progress';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function HomeScreen() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    checkUserStatus();
    // Check user status periodically
    const interval = setInterval(checkUserStatus, 1000);
    return () => clearInterval(interval);
  }, []);

  const checkUserStatus = async () => {
    try {
      const user = await AsyncStorage.getItem('user');
      setIsLoggedIn(!!user);
    } catch (error) {
      setIsLoggedIn(false);
    }
  };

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

  return (
    <SafeAreaView style={styles.container} >
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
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
    backgroundColor: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: 8,
    backgroundColor: '#FFFFFF',
  },
});
