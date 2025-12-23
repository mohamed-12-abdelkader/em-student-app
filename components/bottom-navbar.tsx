import { Fonts } from '@/constants/theme';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export function BottomNavbar() {
  const router = useRouter();
  const pathname = usePathname();
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    checkUserStatus();
    // Listen for focus events to update login status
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

  const hideOnRoutes = ['/messages'];

  if (!isLoggedIn || hideOnRoutes.some((path) => pathname?.startsWith(path))) {
    return null;
  }

  const navItems = [
    {
      id: 'home',
      label: 'الصفحة الرئيسية',
      icon: 'home',
      route: '/(tabs)',
    },
    {
      id: 'support',
      label: 'الدعم الفني',
      icon: 'support-agent',
      route: '/support',
    },
    {
      id: 'grades',
      label: 'درجاتي',
      icon: 'grade',
      route: '/grades',
    },
    {
      id: 'leagues',
      label: 'الدوري',
      icon: 'emoji-events',
      route: '/leagues',
    },
  ];

  const isActive = (route: string) => {
    return pathname === route || pathname?.includes(route);
  };

  return (
    <View style={styles.container}>
      {navItems.map((item) => (
        <TouchableOpacity
          key={item.id}
          style={[styles.navItem, isActive(item.route) && styles.navItemActive]}
          onPress={() => router.push(item.route as any)}
          activeOpacity={0.7}
        >
          <MaterialIcons
            name={item.icon as any}
            size={20}
            color={isActive(item.route) ? '#1E88E5' : '#999'}
          />
          <Text
            style={[
              styles.navLabel,
              isActive(item.route) && styles.navLabelActive,
            ]}
          >
            {item.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 0,
    paddingHorizontal: 6,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 8,
  },
  navItemActive: {
    backgroundColor: '#E3F2FD',
  },
  navLabel: {
    fontSize: 11,
    color: '#999',
    marginTop: 3,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  navLabelActive: {
    color: '#1E88E5',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
});



