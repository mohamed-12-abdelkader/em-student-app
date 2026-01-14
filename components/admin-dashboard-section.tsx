import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Dimensions,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';

type AdminLink = {
  id: string;
  label: string;
  icon: string;
  route: string;
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const isSmallScreen = SCREEN_WIDTH < 375;

// Admin Links Data
const adminLinks: AdminLink[] = [

  { id: 'management', label: 'لوحة التحكم', icon: 'dashboard', route: '/admin-management' },
 
  { id: 'all_students', label: 'كل الطلاب', icon: 'people', route: '/all-students' },
  { id: 'social', label: 'EM Social', icon: 'public', route: '/social' },
  { id: 'packages-management', label: 'إدارة الباقات', icon: 'inventory-2', route: '/packages-management' },

  { id: 'question-bank-dashboard', label: 'لوحة تحكم بنك الأسئلة', icon: 'library-books', route: '/questionBank' },
 
  { id: 'allComps', label: 'عرض المسابقات', icon: 'leaderboard', route: '/allComps' },
  
  
  { id: 'leagues', label: 'إدارة الدوريات', icon: 'leaderboard', route: '/leagues' },
  { id: 'general-courses', label: 'إدارة الكورسات العامة', icon: 'menu-book', route: '/general-courses' },
  { id: 'support-chat', label: 'شات الدعم الفني', icon: 'support-agent', route: '/admin-support' },
];

// Color schemes for cards - Blue dominant theme
const getColorSchemes = (primaryColor: string) => [
  { bg: [primaryColor, '#2563EB'] as [string, string], icon: '#FFFFFF', glow: 'rgba(37, 99, 235, 0.4)' },
  { bg: ['#3B82F6', '#1D4ED8'] as [string, string], icon: '#FFFFFF', glow: 'rgba(29, 78, 216, 0.4)' },
  { bg: ['#60A5FA', '#3B82F6'] as [string, string], icon: '#FFFFFF', glow: 'rgba(59, 130, 246, 0.4)' },
  { bg: ['#93C5FD', '#60A5FA'] as [string, string], icon: '#1E40AF', glow: 'rgba(96, 165, 250, 0.4)' },
  { bg: ['#DBEAFE', '#93C5FD'] as [string, string], icon: '#1E40AF', glow: 'rgba(147, 197, 253, 0.4)' },
  { bg: ['#2563EB', '#1E40AF'] as [string, string], icon: '#FFFFFF', glow: 'rgba(30, 64, 175, 0.4)' },
  { bg: ['#1E40AF', '#1E3A8A'] as [string, string], icon: '#FFFFFF', glow: 'rgba(30, 58, 138, 0.4)' },
  { bg: ['#3B82F6', '#2563EB'] as [string, string], icon: '#FFFFFF', glow: 'rgba(37, 99, 235, 0.4)' },
  { bg: ['#60A5FA', '#3B82F6'] as [string, string], icon: '#FFFFFF', glow: 'rgba(59, 130, 246, 0.4)' },
  { bg: ['#93C5FD', '#60A5FA'] as [string, string], icon: '#1E40AF', glow: 'rgba(96, 165, 250, 0.4)' },
  { bg: ['#DBEAFE', '#93C5FD'] as [string, string], icon: '#1E40AF', glow: 'rgba(147, 197, 253, 0.4)' },
  { bg: ['#2563EB', '#1E40AF'] as [string, string], icon: '#FFFFFF', glow: 'rgba(30, 64, 175, 0.4)' },
  { bg: ['#1E40AF', '#1E3A8A'] as [string, string], icon: '#FFFFFF', glow: 'rgba(30, 58, 138, 0.4)' },
  { bg: ['#3B82F6', '#2563EB'] as [string, string], icon: '#FFFFFF', glow: 'rgba(37, 99, 235, 0.4)' },
  { bg: ['#60A5FA', '#3B82F6'] as [string, string], icon: '#FFFFFF', glow: 'rgba(59, 130, 246, 0.4)' },
  { bg: ['#93C5FD', '#60A5FA'] as [string, string], icon: '#1E40AF', glow: 'rgba(96, 165, 250, 0.4)' },
  { bg: ['#DBEAFE', '#93C5FD'] as [string, string], icon: '#1E40AF', glow: 'rgba(147, 197, 253, 0.4)' },
  { bg: ['#2563EB', '#1E40AF'] as [string, string], icon: '#FFFFFF', glow: 'rgba(30, 64, 175, 0.4)' },
  { bg: ['#1E40AF', '#1E3A8A'] as [string, string], icon: '#FFFFFF', glow: 'rgba(30, 58, 138, 0.4)' },
];

export function AdminDashboardSection() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [searchQuery, setSearchQuery] = useState('');

  // Get color schemes with blue dominant theme
  const colorSchemes = useMemo(() => getColorSchemes(colors.primary), [colors.primary]);

  // Filter links by search query
  const filteredLinks = useMemo(() => {
    if (!searchQuery) return adminLinks;
    return adminLinks.filter((link) =>
      link.label.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [searchQuery]);

  // Calculate grid columns based on screen width
  const numColumns = useMemo(() => {
    if (SCREEN_WIDTH >= 768) return 4;
    if (SCREEN_WIDTH >= 480) return 3;
    return 2;
  }, []);

  const cardWidth = useMemo(() => {
    const padding = 32;
    const gap = 12;
    const availableWidth = SCREEN_WIDTH - padding;
    return (availableWidth - gap * (numColumns - 1)) / numColumns;
  }, [numColumns]);

  const handleLinkPress = (route: string) => {
    router.push(route as never);
  };

  return (
    <View style={styles.container}>
      {/* Header Section */}
      <View style={styles.headerContainer}>
        <LinearGradient
          colors={[colors.primary, '#2563EB']}
          style={styles.headerGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={styles.headerContent}>
            <View style={styles.headerIconWrapper}>
              <MaterialIcons name="admin-panel-settings" size={32} color="#FFFFFF" />
            </View>
            <View style={styles.headerTextWrapper}>
              <Text style={styles.headerTitle}>
                لوحة تحكم المدير
              </Text>
              <Text style={styles.headerSubtitle}>
                الوصول السريع لجميع أقسام المنصة
              </Text>
            </View>
          </View>
        </LinearGradient>
      </View>

      {/* Search Section */}
      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: colors.cardBackground,
            borderColor: colors.cardBorder,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.05,
            shadowRadius: 8,
            elevation: 3,
          },
        ]}
      >
        <View style={[
          styles.searchInputWrapper,
          {
            backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : 'rgba(0,0,0,0.03)',
          }
        ]}>
          <MaterialIcons
            name="search"
            size={22}
            color={colors.primary}
            style={styles.searchIcon}
          />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="ابحث عن رابط..."
            placeholderTextColor={colors.secondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              style={styles.clearButton}
            >
              <MaterialIcons name="close" size={20} color={colors.secondary} />
            </TouchableOpacity>
          )}
        </View>
        {searchQuery && (
          <View style={styles.searchResults}>
            <View style={[styles.searchResultsBadge, { backgroundColor: colors.primary + '20' }]}>
              <Text style={[styles.searchResultsText, { color: colors.primary }]}>
                {filteredLinks.length} نتيجة
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Links Grid */}
      {filteredLinks.length === 0 ? (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="search-off" size={64} color={colors.secondary} />
          <Text style={[styles.emptyText, { color: colors.secondary }]}>
            لم يتم العثور على نتائج
          </Text>
          <Text style={[styles.emptySubtext, { color: colors.secondary }]}>
            جرب البحث بكلمات مختلفة
          </Text>
        </View>
      ) : (
        <View style={styles.gridContainer}>
          {filteredLinks.map((link, index) => {
            const linkColorScheme = colorSchemes[index % colorSchemes.length];
            return (
              <TouchableOpacity
                key={link.id}
                style={[
                  styles.linkCard,
                  {
                    width: cardWidth,
                    backgroundColor: colors.cardBackground,
                    borderColor: colors.cardBorder,
                  },
                ]}
                activeOpacity={0.8}
                onPress={() => handleLinkPress(link.route)}
              >
                {/* Gradient Background */}
                <LinearGradient
                  colors={linkColorScheme.bg}
                  style={styles.linkCardGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                />

                {/* Decorative Corner Elements */}
                <View
                  style={[
                    styles.linkCardCorner1,
                    {
                      backgroundColor: linkColorScheme.bg[0] + '15',
                    },
                  ]}
                />
                <View
                  style={[
                    styles.linkCardCorner2,
                    {
                      backgroundColor: linkColorScheme.bg[1] + '10',
                    },
                  ]}
                />

                {/* Icon Container */}
                <View style={styles.linkCardIconContainer}>
                  <LinearGradient
                    colors={linkColorScheme.bg}
                    style={styles.linkCardIconWrapper}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    <MaterialIcons
                      name={link.icon as any}
                      size={28}
                      color={linkColorScheme.icon}
                    />
                  </LinearGradient>
                </View>

                {/* Label */}
                <Text
                  style={[styles.linkCardLabel, { color: colors.text }]}
                  numberOfLines={2}
                >
                  {link.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 24,
  },
  headerContainer: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 20,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  headerGradient: {
    padding: 24,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  headerIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  headerTextWrapper: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  headerSubtitle: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    color: 'rgba(255, 255, 255, 0.95)',
  },
  searchContainer: {
    marginHorizontal: 16,
    marginBottom: 24,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 18,
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  searchIcon: {
    marginRight: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  clearButton: {
    padding: 6,
    borderRadius: 12,
  },
  searchResults: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  searchResultsBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  searchResultsText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    fontWeight: '700',
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 12,
    justifyContent: 'flex-start',
  },
  linkCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 18,
    minHeight: 150,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
    position: 'relative',
  },
  linkCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 100,
    opacity: 0.12,
  },
  linkCardCorner1: {
    position: 'absolute',
    bottom: -20,
    right: -20,
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  linkCardCorner2: {
    position: 'absolute',
    top: -10,
    left: -10,
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  linkCardIconContainer: {
    marginBottom: 14,
    zIndex: 2,
  },
  linkCardIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  linkCardLabel: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
    lineHeight: 22,
    zIndex: 2,
    position: 'relative',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
});

