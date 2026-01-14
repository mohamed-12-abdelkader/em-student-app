import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React from 'react';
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

interface SidebarLink {
  id: string;
  to: string;
  icon: string;
  label: string;
  gradient: [string, string];
}

const studentLinks: SidebarLink[] = [
  { id: '1', to: '/profile', icon: 'person', label: 'الملف الشخصي', gradient: ['#4FACFE', '#00F2FE'] },
  { id: '2', to: '/social', icon: 'public', label: 'مجتمع EM', gradient: ['#F093FB', '#F5576C'] },
  { id: '3', to: '/lectures_taple', icon: 'schedule', label: 'جدول الحصص', gradient: ['#FA709A', '#FEE140'] },
  { id: '4', to: '/question_bank', icon: 'quiz', label: 'بنك الأسئلة', gradient: ['#43E97B', '#38F9D7'] },
  { id: '5', to: '/results', icon: 'assessment', label: 'نتائجي', gradient: ['#FF9A9E', '#FECFEF'] },
  { id: '6', to: '/packages', icon: 'inventory', label: 'اشتراكاتي', gradient: ['#84FAB0', '#8FD3F4'] },
  { id: '7', to: '/general-courses', icon: 'menu-book', label: 'كورسات عامة', gradient: ['#A1C4FD', '#C2E9FB'] },
  { id: '8', to: '/competitions', icon: 'emoji-events', label: 'المسابقات', gradient: ['#FFECD2', '#FCB69F'] }, // Subtle gold
  { id: '9', to: '/leagues', icon: 'leaderboard', label: 'الدوريات', gradient: ['#ff9a9e', '#fecfef'] },
  { id: '10', to: '/messages', icon: 'chat', label: 'الرسائل', gradient: ['#667eea', '#764ba2'] },
];

interface UserSidebarProps {
  visible: boolean;
  onClose: () => void;
  userName?: string;
  userAvatar?: string;
}

export function UserSidebar({ visible, onClose, userName, userAvatar }: UserSidebarProps) {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const { width, height } = useWindowDimensions();
  // User requested exactly 70% width.
  const drawerWidth = width * 0.70;
  const slideAnim = React.useRef(new Animated.Value(drawerWidth)).current;

  React.useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        damping: 25,
        mass: 0.8,
        stiffness: 120,
      }).start();
    } else {
      Animated.timing(slideAnim, {
        toValue: drawerWidth,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, drawerWidth]);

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
    }, 100);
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
        activeOpacity={0.8}
      >
        <LinearGradient
          colors={item.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.iconGradient}
        >
          <MaterialIcons name={item.icon as any} size={20} color="white" />
        </LinearGradient>

        <Text style={[styles.linkLabel, { color: colors.text }]}>{item.label}</Text>

        <MaterialIcons name="chevron-left" size={20} color={colors.secondary} style={{ opacity: 0.6 }} />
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
      <View style={[styles.overlay, { backgroundColor: colorScheme === 'dark' ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.4)' }]}>
        <TouchableOpacity style={styles.overlayTouchable} activeOpacity={1} onPress={onClose} />

        <Animated.View style={[
          styles.sidebar,
          {
            width: drawerWidth,
            transform: [{ translateX: slideAnim }],
            backgroundColor: colors.background,
            borderTopLeftRadius: 30, // Sheet look
            borderBottomLeftRadius: 30,
          }
        ]}>
          {/* Header */}
          <View style={styles.headerWrapper}>
            <LinearGradient
              colors={colorScheme === 'dark' ? ['#1e3a8a', '#1e40af'] : ['#2563EB', '#3B82F6']}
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
                      <Text style={styles.userName} numberOfLines={1}>{userName || 'طالبنا العزيز'}</Text>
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
              data={studentLinks}
              keyExtractor={item => item.id}
              renderItem={renderItem}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              overScrollMode="never"
            />
          </View>

          {/* Footer */}
          <SafeAreaView edges={['bottom']} style={styles.footer}>
            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
              <Text style={styles.logoutText}>تسجيل الخروج</Text>
              <MaterialIcons name="logout" size={18} color="white" />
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
    flex: 1,
    shadowColor: "#000",
    shadowOffset: { width: -5, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 15,
    elevation: 25,
    overflow: 'hidden', // clips the border radius content
  },
  headerWrapper: {
    height: 180,
    position: 'relative',
  },
  headerGradient: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    borderBottomLeftRadius: 30, // Curve the header bottom
  },
  circle1: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.1)',
    top: -40,
    right: -40,
  },
  circle2: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.05)',
    bottom: -20,
    left: 20,
  },
  headerContent: {
    zIndex: 1,
  },
  profileRow: {
    flexDirection: 'row', // RTL handled by container
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 16,
  },
  avatarBorder: {
    padding: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 35,
  },
  avatar: {
    width: 70, // Increased from 60
    height: 70,
    borderRadius: 35,
    backgroundColor: '#f0f0f0',
  },
  greeting: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'right',
    marginBottom: 4,
  },
  userName: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'right',
  },
  closeFab: {
    position: 'absolute',
    top: 50,
    left: 20, // Since RTL, left is visually correct for "back"
    width: 36,
    height: 36,
    borderRadius: 18,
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
    borderRadius: 16,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  iconGradient: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 14,
  },
  linkLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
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
    gap: 10,
    shadowColor: "#EF4444",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  logoutText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
