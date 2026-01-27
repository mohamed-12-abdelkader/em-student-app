import { UserSidebar } from '@/components/user-sidebar';
import { Colors, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/ThemeContext';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import { subscribeScrollProgress } from '@/utils/scroll-progress';
import storage from '@/utils/storage';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { usePathname, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { io, Socket } from 'socket.io-client';

interface NotificationItem {
  id: number | string;
  type: string; // "notification"
  notification_type: string;
  title: string;
  message: string;
  description?: string | null;
  created_at: string;
  is_read: boolean;
  course_id?: number;
  course_title?: string;
  lecture_id?: number;
  lecture_title?: string;
  video_id?: number;
  file_id?: number;
  exam_id?: number;
  package_id?: number;
  subject_id?: number;
  lesson_id?: number;
  assignment_id?: number;
  department_id?: number;
  group_name?: string;
  sender_name?: string;
  sender_id?: number;
  post_id?: number;
  comment_id?: number;
  group_id?: number;
  metadata?: {
    last_message?: string;
    message_count?: number;
    last_sender?: string;
    group_name?: string;
  };
  social_reaction_type?: string;
}

const MESSAGE_NOTIFICATION_TYPES = [
  'chat_message',
  'teacher_message',
  'student_message',
  'group_message',
] as const;

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState<string>('');
  const [sidebarVisible, setSidebarVisible] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasFetchedNotifications, setHasFetchedNotifications] = useState(false);
  const [messagesModalVisible, setMessagesModalVisible] = useState(false);
  const [notificationsModalVisible, setNotificationsModalVisible] = useState(false);
  const lastFetchTimeRef = useRef(0);
  const fetchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFetchingRef = useRef(false);
  const socketRef = useRef<Socket | null>(null);
  const [scrollProgress, setScrollProgressState] = useState(0);

  useEffect(() => {
    checkUserStatus();
    const interval = setInterval(checkUserStatus, 1000);
    return () => clearInterval(interval);
  }, []);

  const checkUserStatus = async () => {
    try {
      const [userValue, tokenValue] = await Promise.all([
        storage.getItem('user'),
        storage.getItem('token'),
      ]);

      if (userValue && tokenValue) {
        setIsLoggedIn(true);
        const userData = JSON.parse(userValue);
        setUser(userData);
        setToken(tokenValue);
        setUserName(userData.name || userData.username || 'المستخدم');
      } else {
        setIsLoggedIn(false);
        setUser(null);
        setToken(null);
        setUserName('');
        setNotifications([]);
        setUnreadCount(0);
        setHasFetchedNotifications(false);
        if (socketRef.current) {
          socketRef.current.disconnect();
          socketRef.current = null;
        }
      }
    } catch (error) {
      setIsLoggedIn(false);
      setUser(null);
      setToken(null);
      setUserName('');
    }
  };

  const performFetch = useCallback(async () => {
    if (!user || !token) return;
    try {
      isFetchingRef.current = true;
      setNotificationsLoading(true);
      setNotificationsError(null);

      const [notifResponse, unreadResponse] = await Promise.all([
        baseUrl.get('api/notifications', { params: { limit: 20 } }),
        baseUrl.get('api/notifications/unread-count'),
      ]);

      const list: NotificationItem[] = notifResponse.data?.notifications ?? [];
      setNotifications(list);

      const count = unreadResponse.data?.count ?? 0;
      setUnreadCount(count);
    } catch (error: any) {
      console.error('Error fetching notifications:', error);
      setNotifications([]);
      setUnreadCount(0);
      setNotificationsError('حدث خطأ في تحميل الإشعارات');

      if (
        error?.sessionExpired ||
        error?.response?.data?.message === 'Session expired or replaced'
      ) {
        try {
          await storage.multiRemove(['user', 'token', 'examAnswers', 'examTimeLeft']);
        } catch { }
        router.replace('/login');
      }
    } finally {
      isFetchingRef.current = false;
      setNotificationsLoading(false);
      setHasFetchedNotifications(true);
    }
  }, [router, token, user]);

  const fetchNotifications = useCallback(
    async (forceRefresh = false) => {
      if (!user || !token) return;

      const now = Date.now();
      const timeSinceLastFetch = now - lastFetchTimeRef.current;

      if (!forceRefresh && timeSinceLastFetch < 2000) {
        return;
      }

      if (fetchTimeoutRef.current) {
        clearTimeout(fetchTimeoutRef.current);
        fetchTimeoutRef.current = null;
      }

      if (isFetchingRef.current && !forceRefresh) {
        return;
      }

      const triggerFetch = async () => {
        lastFetchTimeRef.current = Date.now();
        await performFetch();
      };

      if (forceRefresh) {
        await triggerFetch();
      } else {
        fetchTimeoutRef.current = setTimeout(triggerFetch, 120);
      }
    },
    [performFetch, token, user]
  );

  useEffect(() => {
    if (user && token && !hasFetchedNotifications) {
      fetchNotifications();
    }
  }, [user, token, hasFetchedNotifications, fetchNotifications]);

  useEffect(() => {
    return () => {
      if (fetchTimeoutRef.current) {
        clearTimeout(fetchTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    // Setup Socket.IO connection
    if (user && token && !socketRef.current) {
      const socket = io('http://192.168.1.40:8000', {
        auth: { token },
        transports: ['websocket', 'polling'],
      });

      socket.on('connect', () => {
        console.log('Socket connected');
      });

      socket.on('notification:new', (notification: NotificationItem) => {
        console.log('New notification received:', notification);
        setNotifications((prev) => [notification, ...prev]);
        setUnreadCount((prev) => prev + 1);
      });

      socketRef.current = socket;
    }

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [user, token]);

  useEffect(() => {
    const unsubscribe = subscribeScrollProgress((value) => setScrollProgressState(value));
    return unsubscribe;
  }, []);

  const isMessageNotification = (type: string): type is typeof MESSAGE_NOTIFICATION_TYPES[number] => {
    return MESSAGE_NOTIFICATION_TYPES.includes(type as typeof MESSAGE_NOTIFICATION_TYPES[number]);
  };

  const getNotificationColor = (notification: NotificationItem) => {
    const type = notification.notification_type || notification.type;
    switch (type) {
      case 'lecture_added':
      case 'video_added':
      case 'file_added':
      case 'exam_added':
      case 'course_added':
      case 'package_lesson_added':
      case 'package_video_added':
      case 'package_file_added':
      case 'package_exam_added':
      case 'package_assignment_added':
      case 'exam_updated':
      case 'live_stream_started':
      case 'essay_exam_created':
        return '#1E88E5';
      case 'chat_message':
      case 'teacher_message':
      case 'student_message':
      case 'group_message':
      case 'direct_message':
        return '#43A047';
      case 'social_comment':
      case 'social_reply':
        return '#FB8C00';
      case 'social_reaction':
      case 'social_like':
        return '#8E24AA';
      case 'social_post':
        return '#F06292';
      case 'announcement':
        return '#E53935';
      default:
        return '#546E7A';
    }
  };

  const getNotificationIcon = (notification: NotificationItem) => {
    const type = notification.notification_type || notification.type;
    switch (type) {
      case 'lecture_added':
      case 'course_added':
      case 'package_lesson_added':
        return 'book-education-outline';
      case 'video_added':
      case 'package_video_added':
      case 'live_stream_started':
        return 'play-circle-outline';
      case 'file_added':
      case 'package_file_added':
      case 'package_assignment_added':
      case 'essay_exam_created':
        return 'file-document-outline';
      case 'exam_added':
      case 'package_exam_added':
      case 'exam_updated':
        return 'clipboard-text-outline';
      case 'chat_message':
      case 'group_message':
      case 'teacher_message':
      case 'student_message':
      case 'direct_message':
        return 'chat-processing';
      case 'social_comment':
      case 'social_reply':
        return 'comment-text-outline';
      case 'social_reaction':
      case 'social_like':
        return 'thumb-up-outline';
      case 'social_post':
        return 'account-group';
      case 'announcement':
        return 'bullhorn';
      default:
        return 'bell-outline';
    }
  };

  const formatNotificationDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const getNotificationPath = (notification: NotificationItem) => {
    const type = notification.notification_type || notification.type;
    switch (type) {
      case 'lecture_added':
      case 'video_added':
      case 'file_added':
      case 'exam_added':
      case 'course_added':
      case 'exam_updated':
      case 'live_stream_started':
        return '/courses';
      case 'package_lesson_added':
      case 'package_video_added':
      case 'package_file_added':
      case 'package_exam_added':
      case 'package_assignment_added':
        return '/(tabs)/index'; // Or appropriate package route
      case 'chat_message':
      case 'teacher_message':
      case 'student_message':
      case 'group_message':
      case 'direct_message':
        return '/profile';
      default:
        return '/(tabs)/index';
    }
  };

  const markAsRead = useCallback(async (notificationId: number | string) => {
    try {
      if (!user || !token) return;

      const idStr = String(notificationId);
      let endpoint = `api/notifications/${idStr}/read`;

      // If it has 'notification_' prefix, use the specific route or try to extract ID
      // Based on docs: Endpoint 4 expects numeric ID. Endpoint 5 expects notification_ID pattern?
      // Actually doc says Endpoint 5 is /api/notifications/notification_:notificationId/read 
      // which implies the route is literally "notification_:id".
      // If we have "notification_123", we can use that directly if the backend supports it via Endpoint 5.
      // However, to be safe and consistent with "numeric only" constraint of Endpoint 4,
      // if we have "notification_123", we should probably use the route that supports it.

      if (idStr.startsWith('notification_')) {
        // Use endpoint 5 style: /api/notifications/notification_123/read
        endpoint = `api/notifications/${idStr}/read`;
      } else if (!isNaN(Number(idStr))) {
        // Use endpoint 4 style: /api/notifications/123/read
        endpoint = `api/notifications/${idStr}/read`;
      }

      await baseUrl.put(endpoint);

      setNotifications((prev) =>
        prev.map((notif) =>
          notif.id == notificationId ? { ...notif, is_read: true } : notif
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  }, [user, token]);

  const markAllAsRead = useCallback(async () => {
    try {
      if (!user || !token) return;
      await baseUrl.put('api/notifications/read-all');
      setNotifications((prev) =>
        prev.map((notif) => ({ ...notif, is_read: true }))
      );
      setUnreadCount(0);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  }, [user, token]);

  const handleNotificationPress = async (
    notification: NotificationItem,
    source: 'messages' | 'notifications'
  ) => {
    if (!notification.is_read) {
      await markAsRead(notification.id);
    }

    if (source === 'messages') {
      setMessagesModalVisible(false);
    } else {
      setNotificationsModalVisible(false);
    }

    const path = getNotificationPath(notification);
    if (path) {
      router.push(path as any);
    }
  };

  const renderNotification = (
    notification: NotificationItem,
    index: number,
    total: number,
    source: 'messages' | 'notifications'
  ) => {
    const color = getNotificationColor(notification);
    const isUnread = !notification.is_read;
    return (
      <TouchableOpacity
        key={`${source}-${notification.id}`}
        style={[
          styles.notificationCard,
          isUnread && { backgroundColor: colors.cardBackground },
          index < total - 1 && { borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
        ]}
        activeOpacity={0.85}
        onPress={() => handleNotificationPress(notification, source)}
      >
        <View style={[styles.notificationIcon, { backgroundColor: `${color}11` }]}>
          <MaterialCommunityIcons name={getNotificationIcon(notification)} size={22} color={color} />
        </View>
        <View style={styles.notificationContent}>
          <Text style={[styles.notificationTitle, { color: colors.text }]}>{notification.title}</Text>
          <Text style={[styles.notificationMessage, { color: colors.secondary }]} numberOfLines={3}>
            {notification.message}
          </Text>
          {isMessageNotification(notification.notification_type || notification.type) && (
            <View style={styles.notificationMeta}>
              {notification.group_name && (
                <View style={[styles.badge, styles.badgeSuccess]}>
                  <Text style={styles.badgeText}>المجموعة: {notification.group_name}</Text>
                </View>
              )}
              {notification.sender_name && (
                <Text style={[styles.metaText, { color: colors.secondary }]}>من: {notification.sender_name}</Text>
              )}
              {notification.metadata?.last_message && (
                <Text style={[styles.metaQuote, { color: colors.secondary }]}>"{notification.metadata.last_message}"</Text>
              )}
            </View>
          )}
          <View style={styles.notificationFooter}>
            <View style={styles.badgeRow}>
              {notification.course_title && (
                <View style={[styles.badge, { backgroundColor: `${color}22` }]}>
                  <Text style={[styles.badgeText, { color }]}>{notification.course_title}</Text>
                </View>
              )}
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {(notification.notification_type || notification.type) === 'lecture_added'
                    ? 'محاضرة'
                    : (notification.notification_type || notification.type) === 'video_added'
                      ? 'فيديو'
                      : (notification.notification_type || notification.type) === 'file_added'
                        ? 'ملف'
                        : (notification.notification_type || notification.type) === 'exam_added'
                          ? 'امتحان'
                          : (notification.notification_type || notification.type) === 'course_added'
                            ? 'كورس'
                            : (notification.notification_type || notification.type) === 'chat_message'
                              ? 'دردشة'
                              : (notification.notification_type || notification.type) === 'teacher_message'
                                ? 'رسالة مدرس'
                                : (notification.notification_type || notification.type) === 'student_message'
                                  ? 'رسالة طالب'
                                  : (notification.notification_type || notification.type) === 'group_message'
                                    ? 'رسالة مجموعة'
                                    : (notification.notification_type || notification.type) === 'social_comment'
                                      ? 'تعليق'
                                      : (notification.notification_type || notification.type) === 'social_reply'
                                        ? 'رد'
                                        : (notification.notification_type || notification.type) === 'social_reaction'
                                          ? 'تفاعل'
                                          : (notification.notification_type || notification.type) === 'social_like'
                                            ? 'إعجاب'
                                            : (notification.notification_type || notification.type) === 'social_post'
                                              ? 'منشور اجتماعي'
                                              : (notification.notification_type || notification.type) === 'announcement'
                                                ? 'إعلان'
                                                : (notification.notification_type || notification.type) === 'package_lesson_added'
                                                  ? 'درس جديد'
                                                  : (notification.notification_type || notification.type) === 'package_video_added'
                                                    ? 'فيديو باقة'
                                                    : (notification.notification_type || notification.type) === 'package_file_added'
                                                      ? 'ملف باقة'
                                                      : (notification.notification_type || notification.type) === 'package_exam_added'
                                                        ? 'امتحان باقة'
                                                        : (notification.notification_type || notification.type) === 'package_assignment_added'
                                                          ? 'واجب'
                                                          : (notification.notification_type || notification.type) === 'live_stream_started'
                                                            ? 'بث مباشر'
                                                            : (notification.notification_type || notification.type) === 'direct_message'
                                                              ? 'رسالة خاصة'
                                                              : (notification.notification_type || notification.type) === 'essay_exam_created'
                                                                ? 'امتحان مقالي'
                                                                : 'إشعار'}
                </Text>
              </View>
              {isUnread && (
                <View style={[styles.badge, styles.badgeDanger]}>
                  <Text style={[styles.badgeText, styles.badgeDangerText]}>جديد</Text>
                </View>
              )}
            </View>
            <Text style={[styles.timestamp, { color: colors.secondary }]}>{formatNotificationDate(notification.created_at)}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };



  const messageNotifications = notifications.filter((notif) => isMessageNotification(notif.notification_type || notif.type));
  const otherNotifications = notifications.filter((notif) => !isMessageNotification(notif.notification_type || notif.type));
  // Count unread message notifications specifically if needed, but unreadCount from API is global.
  // We can roughly estimate split if we had all notifications, but since we paginate, we only know existing ones.
  // For the badges, we will use the local calculation for messages, and difference for others, 
  // OR we rely on unreadCount being total and attribute it. 
  // Since we only fetch 20, let's just stick to local counts for the badges on the icons IF the unreadCount matches what we see.
  // However, unreadCount from API is the truth source.
  // Let's rely on local unread count for the "messages" vs "notifications" split in the UI for now, 
  // or use the 'unreadCount' for the total bell, and maybe local for messages.
  // Actually, better user experience: use 'unreadCount' for the bell, unless we can distinguish.
  // The API doesn't seem to give separate counts.
  // We'll use the API 'unreadCount' for the bell badge if > 0.

  const messageUnreadCount = messageNotifications.filter((notif) => !notif.is_read).length;
  // If unreadCount (total) is greater than visible unread messages, assign remainder to bell.
  const displayUnreadCount = Math.max(unreadCount, messageUnreadCount + otherNotifications.filter(n => !n.is_read).length);
  const otherUnreadCount = displayUnreadCount - messageUnreadCount;


  // Hide navbar on support, messages, video, ai-learning and stream routes
  const hideOnRoutes = ['/support', '/messages', '/video', '/ai-learning', '/stream'];
  if (hideOnRoutes.some((path) => pathname?.startsWith(path))) {
    return null;
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.cardBackground }]}>
      <View style={styles.content}>
        {/* Logo */}
        <TouchableOpacity
          style={styles.logoContainer}
          activeOpacity={0.8}
          onPress={() => router.push('/(tabs)' as never)}
        >
          <Image
            source={require('@/assets/images/Picsart_25-08-26_23-28-39-014.png')}
            style={styles.logo}
            contentFit="contain"
          />
        </TouchableOpacity>

        {/* Buttons or User Icon */}
        {!isLoggedIn ? (
          <View style={styles.buttonsContainer}>
            <TouchableOpacity
              style={[styles.loginButton, { borderColor: colors.primary }]}
              onPress={() => {
                router.push('/login');
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.loginButtonText, { color: colors.primary }]}>تسجيل الدخول</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.signupButton}
              onPress={() => {
                router.push('/welcome');
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.signupButtonText}>إنشاء الحساب</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.loggedInActions}>
            {/* Theme Toggle Button */}
            <TouchableOpacity
              style={[styles.iconButton, { backgroundColor: colors.inputBackground }]}
              onPress={toggleTheme}
              activeOpacity={0.8}
            >
              <MaterialIcons
                name={theme === 'dark' ? 'light-mode' : 'dark-mode'}
                size={24}
                color={theme === 'dark' ? '#FBBF24' : colors.text}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.iconButton, { backgroundColor: colors.inputBackground }]}
              onPress={() => setSidebarVisible(true)}
              activeOpacity={0.8}
            >
              <MaterialIcons name="menu" size={24} color={colors.primary} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.iconButton, { backgroundColor: colors.inputBackground }]}
              onPress={() => {
                setNotificationsModalVisible(true);
                fetchNotifications(true);
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons name="notifications-active" size={24} color="#FF7043" />
              {otherUnreadCount > 0 && (
                <View style={[styles.unreadBadge, styles.unreadBadgeDanger]}>
                  <Text style={styles.unreadBadgeText}>
                    {otherUnreadCount > 99 ? '99+' : otherUnreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.iconButton, { backgroundColor: colors.inputBackground }]}
              onPress={() => {
                setMessagesModalVisible(true);
                fetchNotifications(true);
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons name="chat-bubble-outline" size={24} color={colors.primary} />
              {messageUnreadCount > 0 && (
                <View style={[styles.unreadBadge, styles.unreadBadgeSuccess]}>
                  <Text style={styles.unreadBadgeText}>
                    {messageUnreadCount > 99 ? '99+' : messageUnreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
      <View style={[styles.progressBarTrack, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD' }]}>
        <View style={[styles.progressBarFill, { width: `${scrollProgress * 100}%`, backgroundColor: colors.primary }]} />
      </View>
      <View style={[styles.progressBarTrack, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD' }]}>
        <View style={[styles.progressBarFill, { width: `${scrollProgress * 100}%`, backgroundColor: colors.primary }]} />
      </View>
      <UserSidebar
        visible={sidebarVisible}
        onClose={() => setSidebarVisible(false)}
        userName={userName}
      />
      <Modal
        visible={messagesModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMessagesModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setMessagesModalVisible(false)}
          />
          <View style={styles.popoverWrapper}>
            <View style={[styles.popoverCard, { backgroundColor: colors.cardBackground }]}>
              <View style={styles.popoverHeader}>
                <View style={[styles.headerIcon, { backgroundColor: '#43A047' }]}>
                  <MaterialIcons name="chat" size={18} color="#FFFFFF" />
                </View>
                <View style={styles.headerTextWrapper}>
                  <Text style={[styles.popoverTitle, { color: colors.text }]}>الرسائل</Text>
                  <Text style={[styles.popoverSubtitle, { color: colors.secondary }]}>
                    {messageUnreadCount > 0
                      ? `${messageUnreadCount} رسالة جديدة`
                      : 'لا توجد رسائل جديدة'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setMessagesModalVisible(false)}>
                  <MaterialIcons name="close" size={20} color={colors.secondary} />
                </TouchableOpacity>
              </View>
              <View style={[styles.popoverBody, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
                {notificationsLoading ? (
                  <View style={styles.loadingState}>
                    <ActivityIndicator size="small" color="#1E88E5" />
                    <Text style={styles.loadingStateText}>جاري تحميل الرسائل...</Text>
                  </View>
                ) : messageNotifications.length > 0 ? (
                  <ScrollView style={styles.notificationsScroll}>
                    {messageNotifications.map((notification, index) =>
                      renderNotification(notification, index, messageNotifications.length, 'messages')
                    )}
                  </ScrollView>
                ) : (
                  <View style={styles.emptyState}>
                    <View style={[styles.emptyIcon, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E8F5E9' }]}>
                      <MaterialIcons name="chat-bubble" size={28} color="#43A047" />
                    </View>
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد رسائل جديدة</Text>
                    <Text style={[styles.emptyText, { color: colors.secondary }]}>ستظهر رسائلك الجديدة هنا عند وصولها</Text>
                  </View>
                )}
                {notificationsError && (
                  <Text style={styles.errorNote}>{notificationsError}</Text>
                )}
              </View>
              <View style={styles.popoverFooter}>
                <TouchableOpacity
                  style={[styles.refreshButton, { backgroundColor: '#43A047', flex: 1, marginRight: 8 }]}
                  onPress={() => fetchNotifications(true)}
                  disabled={notificationsLoading}
                >
                  {notificationsLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
                  )}
                  <Text style={styles.refreshButtonText}>تحديث</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.refreshButton, { backgroundColor: colors.primary, flex: 1 }]}
                  onPress={markAllAsRead}
                  disabled={notificationsLoading}
                >
                  <MaterialIcons name="done-all" size={18} color="#FFFFFF" />
                  <Text style={styles.refreshButtonText}>قراءة الكل</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={notificationsModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNotificationsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setNotificationsModalVisible(false)}
          />
          <View style={styles.popoverWrapper}>
            <View style={[styles.popoverCard, { backgroundColor: colors.cardBackground }]}>
              <View style={styles.popoverHeader}>
                <View style={[styles.headerIcon, { backgroundColor: colors.primary }]}>
                  <MaterialIcons name="notifications" size={18} color="#FFFFFF" />
                </View>
                <View style={styles.headerTextWrapper}>
                  <Text style={[styles.popoverTitle, { color: colors.text }]}>الإشعارات</Text>
                  <Text style={[styles.popoverSubtitle, { color: colors.secondary }]}>
                    {otherUnreadCount > 0
                      ? `${otherUnreadCount} إشعار جديد`
                      : 'لا توجد إشعارات جديدة'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setNotificationsModalVisible(false)}>
                  <MaterialIcons name="close" size={20} color={colors.secondary} />
                </TouchableOpacity>
              </View>
              <View style={[styles.popoverBody, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
                {notificationsLoading ? (
                  <View style={styles.loadingState}>
                    <ActivityIndicator size="small" color="#1E88E5" />
                    <Text style={styles.loadingStateText}>جاري تحميل الإشعارات...</Text>
                  </View>
                ) : otherNotifications.length > 0 ? (
                  <ScrollView style={styles.notificationsScroll}>
                    {otherNotifications.map((notification, index) =>
                      renderNotification(
                        notification,
                        index,
                        otherNotifications.length,
                        'notifications'
                      )
                    )}
                  </ScrollView>
                ) : (
                  <View style={styles.emptyState}>
                    <View style={[styles.emptyIcon, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD' }]}>
                      <MaterialIcons name="notifications-none" size={28} color={colors.primary} />
                    </View>
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد إشعارات جديدة</Text>
                    <Text style={[styles.emptyText, { color: colors.secondary }]}>ستظهر إشعاراتك المهمة هنا</Text>
                  </View>
                )}
                {notificationsError && (
                  <Text style={styles.errorNote}>{notificationsError}</Text>
                )}
              </View>
              <View style={styles.popoverFooter}>
                <TouchableOpacity
                  style={[styles.refreshButton, { flex: 1, marginRight: 8 }]}
                  onPress={() => fetchNotifications(true)}
                  disabled={notificationsLoading}
                >
                  {notificationsLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
                  )}
                  <Text style={styles.refreshButtonText}>تحديث</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.refreshButton, { backgroundColor: colors.primary, flex: 1 }]}
                  onPress={markAllAsRead}
                  disabled={notificationsLoading}
                >
                  <MaterialIcons name="done-all" size={18} color="#FFFFFF" />
                  <Text style={styles.refreshButtonText}>قراءة الكل</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    elevation: 3,
    zIndex: 1000,
  },
  progressBarTrack: {
    height: 4,
  },
  progressBarFill: {
    height: '100%',
  },
  content: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    minHeight: 60,
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logo: {
    width: 40,
    height: 40,
  },
  logoText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E88E5',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  buttonsContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  loggedInActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  loginButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  loginButtonText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  signupButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#FF6B35',
  },
  signupButtonText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  userIconButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#E3F2FD',
  },
  unreadBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  unreadBadgeSuccess: {
    backgroundColor: '#43A047',
  },
  unreadBadgeDanger: {
    backgroundColor: '#E53935',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  popoverWrapper: {
    width: '100%',
    maxWidth: 380,
  },
  popoverCard: {
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
    gap: 16,
  },
  popoverHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrapper: {
    flex: 1,
    alignItems: 'flex-end',
  },
  popoverTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  popoverSubtitle: {
    fontSize: 13,
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  popoverBody: {
    maxHeight: 400,
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
  },
  loadingState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
    gap: 12,
  },
  loadingStateText: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  notificationsScroll: {
    maxHeight: 360,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 12,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorNote: {
    textAlign: 'center',
    color: '#E53935',
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    marginTop: 8,
  },
  popoverFooter: {
    alignItems: 'center',
  },
  refreshButton: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E88E5',
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  refreshButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  notificationCard: {
    flexDirection: 'row-reverse',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 16,
  },
  notificationCardUnread: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  notificationCardDivider: {
    borderBottomWidth: 1,
  },
  notificationIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationContent: {
    flex: 1,
    gap: 6,
  },
  notificationTitle: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  notificationMessage: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    lineHeight: 18,
  },
  notificationMeta: {
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  metaQuote: {
    fontSize: 12,
    fontStyle: 'italic',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  notificationFooter: {
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  badgeText: {
    fontSize: 11,
    color: '#475569',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  badgeSuccess: {
    backgroundColor: '#E8F5E9',
  },
  badgeDanger: {
    backgroundColor: '#FCE4EC',
  },
  badgeDangerText: {
    color: '#E53935',
  },
  timestamp: {
    fontSize: 11,
    textAlign: 'left',
    fontFamily: Fonts?.arabic || undefined,
  },
});

