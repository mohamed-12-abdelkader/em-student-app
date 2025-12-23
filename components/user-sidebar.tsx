import { Fonts } from '@/constants/theme';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Animated,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';

interface SidebarLink {
  to: string;
  icon: string;
  label: string;
  iconColor: string;
  backgroundColor: string;
}

const studentLinks: SidebarLink[] = [
  { to: '/profile', icon: 'person', label: 'الملف الشخصي', iconColor: '#1E88E5', backgroundColor: '#E3F2FD' },
  { to: '/social', icon: 'people', label: 'EM social', iconColor: '#8E24AA', backgroundColor: '#F3E5F5' },
  { to: '/lectures_taple', icon: 'schedule', label: 'جدول المحاضرات', iconColor: '#F59E0B', backgroundColor: '#FEF3C7' },
  { to: '/question_bank', icon: 'quiz', label: 'بنك الأسئلة', iconColor: '#10B981', backgroundColor: '#D1FAE5' },
  { to: '/results', icon: 'assessment', label: 'نتائج الامتحانات', iconColor: '#EF4444', backgroundColor: '#FEE2E2' },
  { to: '/packages', icon: 'inventory-2', label: 'الباقات', iconColor: '#9333EA', backgroundColor: '#F3E5F5' },
  { to: '/general-courses', icon: 'menu-book', label: 'كورسات عامة', iconColor: '#1E88E5', backgroundColor: '#E3F2FD' },
  { to: '/competitions', icon: 'stars', label: 'المسابقات', iconColor: '#F59E0B', backgroundColor: '#FEF3C7' },
  { to: '/leagues', icon: 'emoji-events', label: 'الدوريات', iconColor: '#F59E0B', backgroundColor: '#FEF3C7' },
  { to: '/messages', icon: 'chat', label: 'الرسائل', iconColor: '#43A047', backgroundColor: '#E8F5E9' },
];

interface UserSidebarProps {
  visible: boolean;
  onClose: () => void;
  userName?: string;
}

export function UserSidebar({ visible, onClose, userName }: UserSidebarProps) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(width * 0.88, 420);
  const slideAnim = React.useRef(new Animated.Value(drawerWidth)).current;
  const initials = React.useMemo(() => {
    if (!userName) return '؟';
    const parts = userName.trim().split(' ');
    return `${parts[0]?.[0] || ''}${parts[parts.length - 1]?.[0] || ''}`.toUpperCase();
  }, [userName]);

  React.useEffect(() => {
    if (visible) {
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(slideAnim, {
        toValue: drawerWidth,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, drawerWidth]);

  const handleLogout = async () => {
    try {
      await AsyncStorage.multiRemove(['user', 'token', 'examAnswers', 'examTimeLeft']);
      onClose();
      router.replace('/login');
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const handleLinkPress = (route: string) => {
    onClose();
    router.push(route as any);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={styles.overlayTouchable}
          activeOpacity={1}
          onPress={onClose}
        />
        <Animated.View style={[styles.sidebar, { width: drawerWidth, transform: [{ translateX: slideAnim }] }]}>
        

          <ScrollView
            style={styles.linksContainer}
            contentContainerStyle={styles.linksContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.sectionHeader}>
              <MaterialIcons name="dashboard" size={18} color="#64748B" />
              <Text style={styles.sectionLabel}>قائمة الطالب</Text>
            </View>
            <View style={styles.linksGrid}>
            {studentLinks.map((link, index) => (
              <TouchableOpacity
                key={index}
                style={styles.linkItem}
                onPress={() => handleLinkPress(link.to)}
                activeOpacity={0.7}
              >
                <View style={[styles.linkIconWrapper, { backgroundColor: link.backgroundColor, borderColor: link.iconColor + '30' }]}>
                  <MaterialIcons name={link.icon as any} size={24} color={link.iconColor} />
                </View>
                <View style={styles.linkTextContainer}>
                  <Text style={styles.linkText}>{link.label}</Text>
                </View>
                <View style={styles.chevronContainer}>
                  <MaterialIcons name="chevron-left" size={20} color="#CBD5E1" />
                </View>
              </TouchableOpacity>
            ))}
            </View>
          </ScrollView>

          <View style={styles.logoutSection}>
            <TouchableOpacity
              style={styles.logoutLink}
              onPress={handleLogout}
              activeOpacity={0.7}
            >
              <View style={styles.logoutIconWrapper}>
                <MaterialIcons name="logout" size={22} color="#FFFFFF" />
              </View>
              <Text style={styles.logoutText}>تسجيل الخروج</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row-reverse',
  },
  overlayTouchable: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  sidebar: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: -2, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 15,
  },
  header: {
    paddingTop: Platform.select({ ios: 20, default: 16 }),
    paddingHorizontal: 20,
    paddingBottom: 24,
    backgroundColor: '#F8FAFF',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTop: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerTitleContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E88E5',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  userCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: '#1E88E5',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  userInfo: {
    flex: 1,
  },
  userNameText: {
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonInner: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  linksContainer: {
    flex: 1,
  },
  linksContent: {
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  sectionHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  sectionLabel: {
    fontSize: 15,
    color: '#64748B',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  linksGrid: {
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  linkItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 14,
    backgroundColor: '#FFFFFF',
  },
  linkTextContainer: {
    flex: 1,
  },
  linkText: {
    fontSize: 16,
    color: '#0F172A',
    textAlign: 'right',
    fontWeight: '500',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  linkIconWrapper: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  chevronContainer: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutSection: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  logoutLink: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 12,
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  logoutIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    flex: 1,
    color: '#DC2626',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
});

