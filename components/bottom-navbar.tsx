import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export function BottomNavbar() {
  const router = useRouter();
  const pathname = usePathname();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    checkUserStatus();
    // Listen for focus events to update login status
    const interval = setInterval(checkUserStatus, 1000);
    return () => clearInterval(interval);
  }, []);

  const checkUserStatus = async () => {
    try {
      const user = await storage.getItem('user');
      setIsLoggedIn(!!user);
    } catch (error) {
      setIsLoggedIn(false);
    }
  };

  const hideOnRoutes = ['/messages', '/support', '/video', '/ai-learning', '/stream'];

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
    {
      id: 'support',
      label: 'الدعم الفني',
      icon: 'support-agent',
      route: '/support',
    },
  ];

  const isActive = (route: string) => {
    return pathname === route || pathname?.includes(route);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.cardBackground, borderTopColor: colors.cardBorder }]}>
      {navItems.map((item) => {
        const active = isActive(item.route);
        return (
          <TouchableOpacity
            key={item.id}
            style={[styles.navItem, active && { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD' }]}
            onPress={() => router.push(item.route as any)}
            activeOpacity={0.7}
          >
            <MaterialIcons
              name={item.icon as any}
              size={20}
              color={active ? colors.primary : colors.secondary}
            />
            <Text
              style={[
                styles.navLabel,
                { color: active ? colors.primary : colors.secondary },
                active && styles.navLabelActive,
              ]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderTopWidth: 1,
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
  navLabel: {
    fontSize: 11,
    marginTop: 3,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  navLabelActive: {
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
});



