import { Colors, Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import storage from '@/utils/storage';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useColorScheme } from '@/hooks/use-color-scheme';
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { TeacherSearchModal } from '@/components/teacher-search-modal';

interface Teacher {
  id: number;
  name: string;
  avatar?: string;
  subject: string;
  description?: string;
}

export function MyTeachersSection() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);
  
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenWidth(window.width);
    });
    return () => subscription?.remove();
  }, []);
  
  const getCardWidth = () => {
    if (teachers.length === 1) {
      return screenWidth * 0.9;
    }
    return 250;
  };

  const fetchTeachers = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await baseUrl.get('api/student/my-teachers');

      if (response.data && response.data.teachers) {
        setTeachers(response.data.teachers);
      } else if (response.data && Array.isArray(response.data)) {
        setTeachers(response.data);
      } else {
        setTeachers([]);
      }
    } catch (err: any) {
      console.error('Error fetching teachers:', err);
      const apiMessage = err?.response?.data?.message;

      if (
        err.sessionExpired ||
        apiMessage === 'Session expired or replaced' ||
        err?.response?.status === 401 ||
        apiMessage?.includes('expired') ||
        apiMessage?.includes('انتهت') ||
        apiMessage?.includes('غير صالح')
      ) {
        // Session expired - clear storage and redirect
        try {
          await storage.multiRemove(['user', 'token', 'examAnswers', 'examTimeLeft']);
          router.replace('/login');
        } catch (e) {
          console.error('Error clearing storage:', e);
        }
        setTeachers([]);
      } else {
        setError(apiMessage || 'حدث خطأ في تحميل المدرسين');
        setTeachers([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeachers();
  }, []);

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.secondary }]}>جاري تحميل المدرسين...</Text>
      </View>
    );
  }

  if (error && teachers.length === 0) {
    return (
      <View style={[styles.errorContainer, { backgroundColor: colors.background }]}>
        <MaterialIcons name="error-outline" size={48} color={colors.error} />
        <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
        <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={fetchTeachers}>
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.headerContainer}>
        <View style={styles.header}>
        <View style={styles.headerContent}>
          <View style={styles.titleContainer}>
            <MaterialIcons name="school" size={32} color={colors.primary} style={styles.titleIcon} />
            <Text style={[styles.title, { color: colors.primary }]}>محاضريني</Text>
          </View>
          <Text style={[styles.subtitle, { color: colors.secondary }]}>جميع المدرسين المشترك معهم</Text>
        </View>
        <TouchableOpacity
          style={[styles.searchButton, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
          activeOpacity={0.85}
          onPress={() => setSearchVisible(true)}
        >
          <MaterialIcons name="search" size={20} color="#FFFFFF" />
          <Text style={styles.searchButtonText}>
            {teachers.length ? 'ابحث عن محاضر ' : 'ابحث عن محاضرك'}
          </Text>
        </TouchableOpacity>
      </View>
      </View>

      {/* Teachers ScrollView */}
      {Array.isArray(teachers) && teachers.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.teachersScrollContent}
          style={styles.teachersScrollView}
        >
          {teachers.map((teacher) => (
            <TouchableOpacity
              key={teacher.id}
              style={[styles.teacherCard, { width: getCardWidth(), backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}
              activeOpacity={0.8}
              onPress={() => router.push(`/teacher/${teacher.id}` as never)}
            >
              {/* Image Section */}
              <View style={styles.imageContainer}>
                <Image
                  source={{
                    uri:
                      teacher.avatar ||
                      'https://via.placeholder.com/400x300/4fd1c5/ffffff?text=صورة+المدرس',
                  }}
                  style={styles.teacherImage}
                  contentFit="cover"
                />
                {/* Gradient Overlay */}
                <View style={styles.gradientOverlay} />
                {/* Subject Badge */}
                <View style={[styles.subjectBadge, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
                  <Text style={[styles.subjectBadgeText, { color: colors.primary }]}>📚 {teacher.subject}</Text>
                </View>
                {/* Online Status */}
                <View style={styles.onlineStatus} />
              </View>

              {/* Content Section */}
              <View style={styles.cardContent}>
                <Text style={[styles.teacherName, { color: colors.text }]} numberOfLines={1}>
                  {teacher.name}
                </Text>

                {teacher.description ? (
                  <Text style={[styles.teacherDescription, { color: colors.secondary }]} numberOfLines={2}>
                    {teacher.description}
                  </Text>
                ) : (
                  <Text style={[styles.teacherDescription, { color: colors.secondary }]}>
                    محاضر متخصص في {teacher.subject}
                  </Text>
                )}

                {/* Action Button */}
                <TouchableOpacity style={[styles.actionButton, { backgroundColor: colors.primary, shadowColor: colors.primary }]} activeOpacity={0.8}>
                  <MaterialIcons name="video-library" size={18} color="#FFFFFF" />
                  <Text style={styles.actionButtonText}>عرض الكورسات</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : (
        <View style={styles.emptyState}>
          <View style={[styles.emptyIconContainer, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD' }]}>
            <MaterialIcons name="person-off" size={64} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>أنت لست مشترك مع محاضرين</Text>
          <Text style={[styles.emptyText, { color: colors.secondary }]}>
            ابدأ رحلتك التعليمية الآن! قم بالاشتراك مع محاضرين لبدء التعلم
          </Text>
        </View>
      )}
      <TeacherSearchModal visible={searchVisible} onClose={() => setSearchVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 24,
    paddingHorizontal: 0,
    direction: 'ltr',
  },
  headerContainer: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  errorContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  header: {
    marginBottom: 24,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  headerContent: {
    alignItems: 'flex-end',
  },
  titleContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  titleIcon: {
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  searchButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 6,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  teachersScrollView: {
    flexGrow: 0,
  },
  teachersScrollContent: {
    paddingHorizontal: 20,
    gap: 16,
    flexDirection: 'row-reverse',direction:'rtl'
  },
  teacherCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    marginRight: 0,
    direction: 'ltr',
  },
  imageContainer: {
    width: '100%',
    height: 250,
    position: 'relative',
  },
  teacherImage: {
    width: '100%',
    height: '100%',
  },
  gradientOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
  },
  subjectBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  subjectBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  onlineStatus: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#4CAF50',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  cardContent: {
    padding: 16,
  },
  teacherName: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  teacherDescription: {
    fontSize: 13,
    textAlign: 'right',
    lineHeight: 18,
    marginBottom: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  actionButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyState: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 300,
    fontFamily: Fonts?.arabic || undefined,
  },
});

