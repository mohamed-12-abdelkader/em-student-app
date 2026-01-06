import { Colors, Fonts } from '@/constants/theme';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import storage from '@/utils/storage';
import { useFocusEffect, usePathname, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';

export function BottomNavbar() {
  const router = useRouter();
  const pathname = usePathname();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [supportUnreadCount, setSupportUnreadCount] = useState(0);
  const [supportLastMessageText, setSupportLastMessageText] = useState<string>('');

  useEffect(() => {
    checkUserStatus();
  }, []);

  // Also update status when route changes (covers login/logout navigations)
  useEffect(() => {
    checkUserStatus();
  }, [pathname]);

  const checkUserStatus = useCallback(async () => {
    try {
      const user = await storage.getItem('user');
      const nextIsLoggedIn = !!user;
      setIsLoggedIn((prev) => (prev === nextIsLoggedIn ? prev : nextIsLoggedIn));
      try {
        const parsed = user ? JSON.parse(user) : null;
        const nextRole = parsed?.role ?? null;
        setUserRole((prev) => (prev === nextRole ? prev : nextRole));
      } catch {
        setUserRole((prev) => (prev === null ? prev : null));
      }
    } catch (error) {
      setIsLoggedIn(false);
      setUserRole(null);
    }
  }, []);

  const notificationsFetchedRef = useRef(false);
  const isFetchingRef = useRef(false);
  const lastPathnameRef = useRef<string | null>(null);

  const fetchSupportNotifications = useCallback(async () => {
    if (isFetchingRef.current) return;
    
    try {
      const token = await storage.getItem('token');
      if (!token) {
        setSupportUnreadCount(0);
        setSupportLastMessageText('');
        return;
      }
      
      isFetchingRef.current = true;
      const cleanToken = token.trim().replace(/^["']|["']$/g, '');
      const { data } = await baseUrl.get('/api/support/notifications', {
        headers: { Authorization: `Bearer ${cleanToken}` },
        params: { limit: 20, offset: 0, unread_only: true },
      });
      const list = Array.isArray(data?.notifications) ? data.notifications : [];
      const totalUnread = list.reduce((sum: number, n: any) => sum + (Number(n?.unread_count) || 0), 0);
      const latest = list
        .slice()
        .sort((a: any, b: any) => {
          const ta = new Date(a?.last_message_at || 0).getTime();
          const tb = new Date(b?.last_message_at || 0).getTime();
          return tb - ta;
        })[0];
      const latestText =
        latest?.last_message?.text ||
        (latest?.last_message?.message_type === 'media' ? 'مرفق' : '') ||
        '';
      setSupportUnreadCount(totalUnread);
      setSupportLastMessageText(latestText);
      notificationsFetchedRef.current = true;
    } catch {
      // Silent fail to avoid noisy UX in navbar
      setSupportUnreadCount(0);
      setSupportLastMessageText('');
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  // Fetch notifications only when screen is focused and user is logged in
  useFocusEffect(
    useCallback(() => {
      if (isLoggedIn) {
        // Reset fetched flag when coming back from support page to refresh notifications
        const wasOnSupport = lastPathnameRef.current === '/support';
        const isNowOnSupport = pathname === '/support';
        
        if (wasOnSupport && !isNowOnSupport) {
          // Just left support page, refresh notifications
          notificationsFetchedRef.current = false;
        }
        
        lastPathnameRef.current = pathname || null;
        
        if (!notificationsFetchedRef.current) {
          fetchSupportNotifications();
        }
      } else {
        setSupportUnreadCount(0);
        setSupportLastMessageText('');
        notificationsFetchedRef.current = false;
        lastPathnameRef.current = null;
      }
    }, [isLoggedIn, fetchSupportNotifications, pathname])
  );

  // Reset fetched flag when user logs out
  useEffect(() => {
    if (!isLoggedIn) {
      notificationsFetchedRef.current = false;
      setSupportUnreadCount(0);
      setSupportLastMessageText('');
      lastPathnameRef.current = null;
    }
  }, [isLoggedIn]);

  const hideOnRoutes = ['/messages', '/support', '/video', '/ai-learning', '/stream', '/chat'];

  if (!isLoggedIn || hideOnRoutes.some((path) => pathname?.startsWith(path))) {
    return null;
  }

  const navItems = [
    {
      id: 'home',
      label: 'الصفحة الرئيسية',
      icon: 'home',
      route: userRole === 'teacher' ? '/teacher-home' : '/(tabs)',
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
        const showSupportBadge = item.id === 'support' && supportUnreadCount > 0;
        const showSupportPreview = item.id === 'support' && !!supportLastMessageText && supportUnreadCount > 0;
        return (
          <TouchableOpacity
            key={item.id}
            style={[styles.navItem, active && { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD' }]}
            onPress={() => router.push(item.route as any)}
            activeOpacity={0.7}
          >
            <View style={styles.iconWrap}>
              {showSupportPreview ? (
                <View
                  style={[
                    styles.supportPreviewBubble,
                    {
                      backgroundColor: colorScheme === 'dark' ? '#0B2A22' : '#DCF8C6',
                      borderColor: colorScheme === 'dark' ? colors.cardBorder : '#B7E4A8',
                      shadowColor: '#000',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.supportPreviewPointer,
                      {
                        backgroundColor: colorScheme === 'dark' ? '#0B2A22' : '#DCF8C6',
                        borderColor: colorScheme === 'dark' ? colors.cardBorder : '#B7E4A8',
                      },
                    ]}
                  />
                  <View style={styles.supportPreviewHeader}>
                    <MaterialIcons
                      name="support-agent"
                      size={12}
                      color={active ? colors.primary : colorScheme === 'dark' ? '#9FE2C6' : '#075E54'}
                    />
                    <Text
                      style={[
                        styles.supportPreviewPrefix,
                        { color: colorScheme === 'dark' ? '#E6FFFA' : '#075E54' },
                      ]}
                    >
                      جديد:
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.supportPreviewBubbleText,
                      { color: colorScheme === 'dark' ? '#E6FFFA' : '#0F172A' },
                    ]}
                    numberOfLines={2}
                  >
                    {supportLastMessageText}
                  </Text>
                </View>
              ) : null}
              <MaterialIcons
                name={item.icon as any}
                size={20}
                color={active ? colors.primary : colors.secondary}
              />
              {showSupportBadge ? (
                <View style={[styles.badge, { backgroundColor: colors.error }]}>
                  <Text style={styles.badgeText}>
                    {supportUnreadCount > 99 ? '99+' : supportUnreadCount}
                  </Text>
                </View>
              ) : null}
            </View>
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
    overflow: 'visible',
    zIndex: 50,
    elevation: 20,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 8,
    position: 'relative',
    overflow: 'visible',
  },
  iconWrap: {
    position: 'relative',
    width: 28,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    zIndex: 10,
  },
  badge: {
    position: 'absolute',
    top: -8,
    right: -10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  supportPreviewBubble: {
    position: 'absolute',
    top: -56,
    left: '50%',
    width: 220,
    transform: [{ translateX: -110 }],
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 12,
    zIndex: 999,
  },
  supportPreviewPointer: {
    position: 'absolute',
    bottom: -7,
    left: '50%',
    width: 12,
    height: 12,
    transform: [{ translateX: -6 }, { rotate: '45deg' }],
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  supportPreviewHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
    marginBottom: 4,
  },
  supportPreviewBubbleText: {
    fontSize: 10,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    opacity: 0.9,
    lineHeight: 15,
  },
  supportPreviewPrefix: {
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    opacity: 0.95,
    fontSize: 10,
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



