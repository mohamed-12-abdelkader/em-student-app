import { UserSidebar } from '@/components/user-sidebar';
import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import { subscribeScrollProgress } from '@/utils/scroll-progress';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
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

interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  created_at: string;
  is_read: boolean;
  course_id?: number;
  course_title?: string;
  group_name?: string;
  sender_name?: string;
  social_reaction_type?: string;
  metadata?: {
    last_message?: string;
  };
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
  const [scrollProgress, setScrollProgressState] = useState(0);

  useEffect(() => {
    checkUserStatus();
    const interval = setInterval(checkUserStatus, 1000);
    return () => clearInterval(interval);
  }, []);

  const checkUserStatus = async () => {
    try {
      const [userValue, tokenValue] = await Promise.all([
        AsyncStorage.getItem('user'),
        AsyncStorage.getItem('token'),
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

      const response = await baseUrl.get('api/notifications/');
      const list: NotificationItem[] = response.data?.notifications ?? [];
      setNotifications(list);
      const unread = list.filter((notif) => !notif.is_read).length;
      setUnreadCount(unread);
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
          await AsyncStorage.multiRemove(['user', 'token', 'examAnswers', 'examTimeLeft']);
        } catch {}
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
    const unsubscribe = subscribeScrollProgress((value) => setScrollProgressState(value));
    return unsubscribe;
  }, []);

  const isMessageNotification = (type: string): type is typeof MESSAGE_NOTIFICATION_TYPES[number] => {
    return MESSAGE_NOTIFICATION_TYPES.includes(type as typeof MESSAGE_NOTIFICATION_TYPES[number]);
  };

  const getNotificationColor = (notification: NotificationItem) => {
    switch (notification.type) {
      case 'lecture_added':
      case 'video_added':
      case 'file_added':
      case 'exam_added':
      case 'course_added':
        return '#1E88E5';
      case 'chat_message':
      case 'teacher_message':
      case 'student_message':
      case 'group_message':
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
    switch (notification.type) {
      case 'lecture_added':
      case 'course_added':
        return 'book-education-outline';
      case 'video_added':
        return 'play-circle-outline';
      case 'file_added':
        return 'file-document-outline';
      case 'exam_added':
        return 'clipboard-text-outline';
      case 'chat_message':
      case 'group_message':
      case 'teacher_message':
      case 'student_message':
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
    switch (notification.type) {
      case 'lecture_added':
      case 'video_added':
      case 'file_added':
      case 'exam_added':
      case 'course_added':
        return '/courses';
      case 'chat_message':
      case 'teacher_message':
      case 'student_message':
      case 'group_message':
        return '/profile';
      default:
        return '/(tabs)/index';
    }
  };

  const markAsRead = useCallback(async (notificationId: number) => {
    try {
      await baseUrl.put(`api/notifications/${notificationId}/read`);
      setNotifications((prev) =>
        prev.map((notif) =>
          notif.id === notificationId ? { ...notif, is_read: true } : notif
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  }, []);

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
          isUnread && styles.notificationCardUnread,
          index < total - 1 && styles.notificationCardDivider,
        ]}
        activeOpacity={0.85}
        onPress={() => handleNotificationPress(notification, source)}
      >
        <View style={[styles.notificationIcon, { backgroundColor: `${color}11` }]}>
          <MaterialCommunityIcons name={getNotificationIcon(notification)} size={22} color={color} />
        </View>
        <View style={styles.notificationContent}>
          <Text style={styles.notificationTitle}>{notification.title}</Text>
          <Text style={styles.notificationMessage} numberOfLines={3}>
            {notification.message}
          </Text>
          {isMessageNotification(notification.type) && (
            <View style={styles.notificationMeta}>
              {notification.group_name && (
                <View style={[styles.badge, styles.badgeSuccess]}>
                  <Text style={styles.badgeText}>المجموعة: {notification.group_name}</Text>
                </View>
              )}
              {notification.sender_name && (
                <Text style={styles.metaText}>من: {notification.sender_name}</Text>
              )}
              {notification.metadata?.last_message && (
                <Text style={styles.metaQuote}>"{notification.metadata.last_message}"</Text>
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
                  {notification.type === 'lecture_added'
                    ? 'محاضرة'
                    : notification.type === 'video_added'
                    ? 'فيديو'
                    : notification.type === 'file_added'
                    ? 'ملف'
                    : notification.type === 'exam_added'
                    ? 'امتحان'
                    : notification.type === 'course_added'
                    ? 'كورس'
                    : notification.type === 'chat_message'
                    ? 'دردشة'
                    : notification.type === 'teacher_message'
                    ? 'رسالة مدرس'
                    : notification.type === 'student_message'
                    ? 'رسالة طالب'
                    : notification.type === 'group_message'
                    ? 'رسالة مجموعة'
                    : notification.type === 'social_comment'
                    ? 'تعليق'
                    : notification.type === 'social_reply'
                    ? 'رد'
                    : notification.type === 'social_reaction'
                    ? 'تفاعل'
                    : notification.type === 'social_like'
                    ? 'إعجاب'
                    : notification.type === 'social_post'
                    ? 'منشور اجتماعي'
                    : notification.type === 'announcement'
                    ? 'إعلان'
                    : 'إشعار'}
                </Text>
              </View>
              {isUnread && (
                <View style={[styles.badge, styles.badgeDanger]}>
                  <Text style={[styles.badgeText, styles.badgeDangerText]}>جديد</Text>
                </View>
              )}
            </View>
            <Text style={styles.timestamp}>{formatNotificationDate(notification.created_at)}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const messageNotifications = notifications.filter((notif) => isMessageNotification(notif.type));
  const otherNotifications = notifications.filter((notif) => !isMessageNotification(notif.type));
  const messageUnreadCount = messageNotifications.filter((notif) => !notif.is_read).length;
  const otherUnreadCount = Math.max(unreadCount - messageUnreadCount, 0);

  // Hide navbar on support page
  if (pathname === '/support') {
    return null;
  }

  return (
    <View style={styles.container}>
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
              style={styles.loginButton}
              onPress={() => {
                router.push('/login');
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.loginButtonText}>تسجيل الدخول</Text>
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
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => setSidebarVisible(true)}
              activeOpacity={0.8}
            >
              <MaterialIcons name="menu" size={24} color="#1E88E5" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.iconButton}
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
              style={styles.iconButton}
              onPress={() => {
                setMessagesModalVisible(true);
                fetchNotifications(true);
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons name="chat-bubble-outline" size={24} color="#1E88E5" />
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
      <View style={styles.progressBarTrack}>
        <View style={[styles.progressBarFill, { width: `${scrollProgress * 100}%` }]} />
      </View>
      <View style={styles.progressBarTrack}>
        <View style={[styles.progressBarFill, { width: `${scrollProgress * 100}%` }]} />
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
            <View style={styles.popoverCard}>
              <View style={styles.popoverHeader}>
                <View style={[styles.headerIcon, { backgroundColor: '#43A047' }]}>
                  <MaterialIcons name="chat" size={18} color="#FFFFFF" />
                </View>
                <View style={styles.headerTextWrapper}>
                  <Text style={styles.popoverTitle}>الرسائل</Text>
                  <Text style={styles.popoverSubtitle}>
                    {messageUnreadCount > 0
                      ? `${messageUnreadCount} رسالة جديدة`
                      : 'لا توجد رسائل جديدة'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setMessagesModalVisible(false)}>
                  <MaterialIcons name="close" size={20} color="#94A3B8" />
                </TouchableOpacity>
              </View>
              <View style={styles.popoverBody}>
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
                    <View style={[styles.emptyIcon, { backgroundColor: '#E8F5E9' }]}>
                      <MaterialIcons name="chat-bubble" size={28} color="#43A047" />
                    </View>
                    <Text style={styles.emptyTitle}>لا توجد رسائل جديدة</Text>
                    <Text style={styles.emptyText}>ستظهر رسائلك الجديدة هنا عند وصولها</Text>
                  </View>
                )}
                {notificationsError && (
                  <Text style={styles.errorNote}>{notificationsError}</Text>
                )}
              </View>
              <View style={styles.popoverFooter}>
                <TouchableOpacity
                  style={[styles.refreshButton, { backgroundColor: '#43A047' }]}
                  onPress={() => fetchNotifications(true)}
                  disabled={notificationsLoading}
                >
                  {notificationsLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
                  )}
                  <Text style={styles.refreshButtonText}>تحديث الرسائل</Text>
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
            <View style={styles.popoverCard}>
              <View style={styles.popoverHeader}>
                <View style={[styles.headerIcon, { backgroundColor: '#1E88E5' }]}>
                  <MaterialIcons name="notifications" size={18} color="#FFFFFF" />
                </View>
                <View style={styles.headerTextWrapper}>
                  <Text style={styles.popoverTitle}>الإشعارات</Text>
                  <Text style={styles.popoverSubtitle}>
                    {otherUnreadCount > 0
                      ? `${otherUnreadCount} إشعار جديد`
                      : 'لا توجد إشعارات جديدة'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setNotificationsModalVisible(false)}>
                  <MaterialIcons name="close" size={20} color="#94A3B8" />
                </TouchableOpacity>
              </View>
              <View style={styles.popoverBody}>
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
                    <View style={[styles.emptyIcon, { backgroundColor: '#E3F2FD' }]}>
                      <MaterialIcons name="notifications-none" size={28} color="#1E88E5" />
                    </View>
                    <Text style={styles.emptyTitle}>لا توجد إشعارات جديدة</Text>
                    <Text style={styles.emptyText}>ستظهر إشعاراتك المهمة هنا</Text>
                  </View>
                )}
                {notificationsError && (
                  <Text style={styles.errorNote}>{notificationsError}</Text>
                )}
              </View>
              <View style={styles.popoverFooter}>
                <TouchableOpacity
                  style={styles.refreshButton}
                  onPress={() => fetchNotifications(true)}
                  disabled={notificationsLoading}
                >
                  {notificationsLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
                  )}
                  <Text style={styles.refreshButtonText}>تحديث الإشعارات</Text>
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
    backgroundColor: '#FFFFFF',
    elevation: 3,
    zIndex: 1000,
  },
  progressBarTrack: {
    height: 4,
    backgroundColor: '#E3F2FD',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#1E88E5',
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
    borderColor: '#1E88E5',
  },
  loginButtonText: {
    fontSize: 14,
    color: '#1E88E5',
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
    backgroundColor: '#F1F5F9',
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
    backgroundColor: '#FFFFFF',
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
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  popoverSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  popoverBody: {
    maxHeight: 400,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    backgroundColor: '#F8FAFC',
  },
  loadingState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
    gap: 12,
  },
  loadingStateText: {
    fontSize: 14,
    color: '#64748B',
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
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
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
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  notificationCardDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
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
    color: '#0F172A',
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  notificationMessage: {
    fontSize: 13,
    color: '#475569',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    lineHeight: 18,
  },
  notificationMeta: {
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  metaQuote: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#94A3B8',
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
    color: '#94A3B8',
    textAlign: 'left',
    fontFamily: Fonts?.arabic || undefined,
  },
});

