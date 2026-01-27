import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Animated,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// --- Types ---
type UserRole = 'admin' | 'teacher' | 'student';

interface SidebarLink {
  id: string;
  to: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  gradient: [string, string];
}

// --- Link Configurations ---
// Note: Paths are mapped to known project files where possible.
const adminLinks: SidebarLink[] = [
  { id: 'a1', to: '/stream', icon: 'live-tv', label: 'البث المباشر', gradient: ['#FF512F', '#DD2476'] },
  { id: 'a2', to: '/admin-management', icon: 'dashboard', label: 'لوحة التحكم', gradient: ['#4FACFE', '#00F2FE'] },
  { id: 'a3', to: '/chat/team', icon: 'forum', label: 'دردشة الفريق', gradient: ['#43E97B', '#38F9D7'] }, // Guessed path
  { id: 'a4', to: '/all-students', icon: 'people', label: 'كل الطلاب', gradient: ['#FA709A', '#FEE140'] },
  { id: 'a5', to: '/social', icon: 'public', label: 'EM Social', gradient: ['#30CFD0', '#330867'] },
  { id: 'a6', to: '/admin-packages', icon: 'inventory', label: 'إدارة الباقات', gradient: ['#a18cd1', '#fbc2eb'] },
  { id: 'a7', to: '/assignment', icon: 'assignment', label: 'المهام', gradient: ['#f093fb', '#f5576c'] },
  { id: 'a8', to: '/question-bank', icon: 'library-books', label: 'بنك الأسئلة', gradient: ['#5ee7df', '#b490ca'] },
  { id: 'a9', to: '/competition/create', icon: 'emoji-events', label: 'إنشاء مسابقة', gradient: ['#ff9a9e', '#fecfef'] },
  { id: 'a10', to: '/competition', icon: 'leaderboard', label: 'عرض المسابقات', gradient: ['#ffecd2', '#fcb69f'] },
  { id: 'a11', to: '/exam/create', icon: 'date-range', label: 'إنشاء امتحان', gradient: ['#667eea', '#764ba2'] },
  { id: 'a12', to: '/leagues', icon: 'emoji-events', label: 'إدارة الدوريات', gradient: ['#89f7fe', '#66a6ff'] },
  { id: 'a13', to: '/general-courses', icon: 'menu-book', label: 'الكورسات العامة', gradient: ['#c471f5', '#fa71cd'] },
];

const teacherLinks: SidebarLink[] = [
  { id: 't1', to: '/teacher-home', icon: 'groups', label: 'المدرسين المقترحة', gradient: ['#84fab0', '#8fd3f4'] },
  { id: 't2', to: '/question-bank', icon: 'library-books', label: 'مكتبة الأسئلة', gradient: ['#a1c4fd', '#c2e9fb'] },
  { id: 't3', to: '/subject', icon: 'question-answer', label: 'بنك الاسئلة', gradient: ['#ff9a9e', '#fecfef'] },
  // { id: 't4', to: '/center_groups', icon: 'groups', label: 'إدارة السنتر', gradient: ['#fccb90', '#d57eeb'] },
  { id: 't5', to: '/TeacherChatPage', icon: 'forum', label: 'الرسائل', gradient: ['#e0c3fc', '#8ec5fc'] },
  { id: 't6', to: '/teacher/students', icon: 'people', label: 'طلابي', gradient: ['#f093fb', '#f5576c'] },
  { id: 't7', to: '/social', icon: 'public', label: 'EM Social', gradient: ['#4FACFE', '#00F2FE'] },
];

const studentLinks: SidebarLink[] = [
  { id: 's1', to: '/profile', icon: 'person', label: 'الملف الشخصي', gradient: ['#4FACFE', '#00F2FE'] },

  { id: 's3', to: '/grades', icon: 'grading', label: 'درجات الامتحانات', gradient: ['#FA709A', '#FEE140'] },
  { id: 's4', to: '/lectures_taple', icon: 'schedule', label: 'جدول المحاضرات', gradient: ['#43E97B', '#38F9D7'] },
  { id: 's5', to: '/teacher', icon: 'search', label: 'ابحث عن محاضر', gradient: ['#96deda', '#50c9c3'] },
  { id: 's6', to: '/my-teachers', icon: 'people', label: 'محاضريني', gradient: ['#fbc2eb', '#a6c1ee'] },

  { id: 's8', to: '/courses', icon: 'menu-book', label: 'كورساتي', gradient: ['#84fab0', '#8fd3f4'] },
  { id: 's9', to: '/question-bank', icon: 'question-answer', label: 'بنك الأسئلة', gradient: ['#a18cd1', '#fbc2eb'] },
  // { id: 's10', to: '/results', icon: 'assessment', label: 'نتائج الامتحانات', gradient: ['#e0c3fc', '#8ec5fc'] },

  { id: 's12', to: '/leagues', icon: 'leaderboard', label: 'الدوريات', gradient: ['#ffecd2', '#fcb69f'] },

];

interface UserSidebarProps {
  visible: boolean;
  onClose: () => void;
  userName?: string;
  userAvatar?: string;
  userRole?: UserRole; // Optional prop
}

export function UserSidebar({ visible, onClose, userName, userAvatar, userRole: propRole }: UserSidebarProps) {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const { width } = useWindowDimensions();
  const drawerWidth = width * 0.80; // Increased to 90%
  const slideAnim = React.useRef(new Animated.Value(drawerWidth)).current;

  // State for role if not passed as prop
  const [currentRole, setCurrentRole] = useState<UserRole>('student');
  const [activeLinks, setActiveLinks] = useState<SidebarLink[]>(studentLinks);

  // Animation Effect
  useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        damping: 25,
        mass: 0.8,
        stiffness: 120,
      }).start();

      // Determine Role
      resolveRole();
    } else {
      Animated.timing(slideAnim, {
        toValue: drawerWidth,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, drawerWidth, propRole]);

  const resolveRole = async () => {
    if (propRole) {
      setCurrentRole(propRole);
      setLinksByRole(propRole);
      return;
    }

    // Fallback: Check storage
    try {
      const userStr = await storage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        // Assuming user object has 'role' or 'type'
        const role = user.role || user.type || 'student';
        setCurrentRole(role as UserRole);
        setLinksByRole(role as UserRole);
      }
    } catch (e) {
      console.log('Error resolving role', e);
    }
  };

  const setLinksByRole = (role: UserRole) => {
    switch (role) {
      case 'admin': setActiveLinks(adminLinks); break;
      case 'teacher': setActiveLinks(teacherLinks); break;
      case 'student':
      default:
        setActiveLinks(studentLinks); break;
    }
  };

  const handleLogout = async () => {
    try {
      await storage.multiRemove(['user', 'token', 'examAnswers', 'examTimeLeft']);
      onClose();
      router.replace('/login');
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const handleLinkPress = (route: string) => {
    onClose();
    setTimeout(() => {
      router.push(route as any);
    }, 150);
  };

  const renderItem = ({ item, index }: { item: SidebarLink, index: number }) => (
    <Animated.View style={{
      transform: [{
        translateX: slideAnim.interpolate({
          inputRange: [0, drawerWidth],
          outputRange: [0, 50 + (index * 20)] // Stagger effect
        })
      }]
    }}>
      <TouchableOpacity
        style={[styles.linkCard, { backgroundColor: colors.cardBackground, shadowColor: colorScheme === 'dark' ? '#000' : '#888' }]}
        onPress={() => handleLinkPress(item.to)}
        activeOpacity={0.7}
      >
        <LinearGradient
          colors={item.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.iconGradient}
        >
          <MaterialIcons name={item.icon} size={22} color="white" />
        </LinearGradient>

        <Text style={[styles.linkLabel, { color: colors.text }]}>{item.label}</Text>

        <MaterialIcons name="chevron-left" size={20} color={colors.secondary} style={{ opacity: 0.5 }} />
      </TouchableOpacity>
    </Animated.View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: colorScheme === 'dark' ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.5)' }]}>
        <TouchableOpacity style={styles.overlayTouchable} activeOpacity={1} onPress={onClose} />

        <Animated.View style={[
          styles.sidebar,
          {
            width: drawerWidth,
            transform: [{ translateX: slideAnim }],
            backgroundColor: colors.background,
            borderTopLeftRadius: 32,
            borderBottomLeftRadius: 32,
          }
        ]}>
          {/* Header */}
          <View style={styles.headerWrapper}>
            <LinearGradient
              colors={['#3B82F6', '#2563EB']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.headerGradient}
            >
              {/* Decorative Circles */}
              <View style={styles.circle1} />
              <View style={styles.circle2} />

              <SafeAreaView edges={['top']} style={{ flex: 1, justifyContent: 'center' }}>
                <View style={styles.headerContent}>
                  <View style={styles.profileRow}>
                    <View style={styles.avatarBorder}>
                      <Image source={{ uri: userAvatar || undefined }} style={styles.avatar} contentFit="cover" transition={200} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.greeting}>مرحباً بك 👋</Text>
                      <Text style={styles.userName} numberOfLines={1}>{userName || 'مستخدم EM'}</Text>
                      <View style={styles.roleBadge}>
                        <Text style={styles.roleText}>
                          {currentRole === 'admin' ? 'أدمن' : currentRole === 'teacher' ? 'مدرس' : 'طالب'}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </SafeAreaView>
            </LinearGradient>

            <TouchableOpacity style={[styles.closeFab, { backgroundColor: colors.cardBackground }]} onPress={onClose}>
              <MaterialIcons name="close" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>

          {/* Content */}
          <View style={styles.content}>
            <FlatList
              data={activeLinks}
              keyExtractor={item => item.id}
              renderItem={renderItem}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              overScrollMode="never"
              ListFooterComponent={<View style={{ height: 20 }} />}
            />
          </View>

          {/* Footer */}
          <SafeAreaView edges={['bottom']} style={styles.footer}>
            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
              <Text style={styles.logoutText}>تسجيل الخروج</Text>
              <MaterialIcons name="logout" size={20} color="white" />
            </TouchableOpacity>
          </SafeAreaView>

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
  },
  sidebar: {
    // flex: 1, // Removed to respect width
    shadowColor: "#000",
    shadowOffset: { width: -5, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 30,
    overflow: 'hidden',
  },
  headerWrapper: {
    height: 150,
    position: 'relative',
  },
  headerGradient: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    borderBottomLeftRadius: 35,
  },
  circle1: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.08)',
    top: -40,
    right: -40,
  },
  circle2: {
    position: 'absolute',
    width: 100,

    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.05)',
    bottom: -20,
    left: 20,
  },
  headerContent: {
    zIndex: 1,
    paddingRight: 10,
  },
  profileRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 16,
  },
  avatarBorder: {
    padding: 3,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 40,
  },
  avatar: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: '#e2e8f0',
  },
  greeting: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    fontFamily: Fonts?.arabic,
    textAlign: 'right',
    marginBottom: 4,
  },
  userName: {
    color: 'white',
    fontSize: 18,
    fontFamily: Fonts?.arabicBold,
    textAlign: 'right',
    marginBottom: 6,
  },
  roleBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-end',
  },
  roleText: {
    color: '#FFF',
    fontSize: 12,
    fontFamily: Fonts?.arabic,
  },
  closeFab: {
    position: 'absolute',
    top: 50,
    left: 20,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  content: {
    flex: 1,
    marginTop: 10,
  },
  listContent: {
    padding: 20,
    paddingTop: 10,
    gap: 14,
  },
  linkCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 12,
    paddingVertical: 14,
    borderRadius: 20,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  iconGradient: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 14,
  },
  linkLabel: {
    flex: 1,
    fontSize: 15,
    fontFamily: Fonts?.arabicSemiBold,
    textAlign: 'right',
  },
  footer: {
    padding: 24,
    paddingBottom: 30,
  },
  logoutBtn: {
    backgroundColor: '#EF4444',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 20,
    gap: 8,
    shadowColor: "#EF4444",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  logoutText: {
    color: 'white',
    fontFamily: Fonts?.arabicBold,
    fontSize: 16,
  },
});
