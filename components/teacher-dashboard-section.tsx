import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type TeacherUser = {
  id?: number | string;
  name?: string;
  role?: string;
  avatar?: string | null;
};

type TeacherCourse = {
  id: number;
  title: string;
  description?: string | null;
  price?: number | string;
  avatar?: string | null;
  grade_id?: number | null;
  created_at?: string;
};

type TeacherSubject = {
  id: number;
  name: string;
  image?: string | null;
  package_name?: string | null;
  grade_name?: string | null;
  grade_id?: number | null;
  groups_count?: number | null;
  groups?: TeacherGroup[] | null;
};

type TeacherGroup = {
  id: number;
  name: string;
  schedule_days?: string[] | null;
  schedule_time?: string | null;
};

const WEEKDAY_LABELS: Record<string, string> = {
  sat: 'السبت',
  sun: 'الأحد',
  mon: 'الاثنين',
  tue: 'الثلاثاء',
  wed: 'الأربعاء',
  thu: 'الخميس',
  fri: 'الجمعة',
};

const formatDays = (days?: string[] | null) => {
  if (!Array.isArray(days) || days.length === 0) return '';
  return days.map((d) => WEEKDAY_LABELS[d] || d).join(' - ');
};

// Quick Links
const quickLinks = [
  {
    id: 1,
    title: 'بنك الأسئلة',
    description: 'إدارة الأسئلة والامتحانات',
    icon: 'assignment',
    color: '#3B82F6',
  },
  {
    id: 2,
    title: 'سيستم إدارة السنتر',
    description: 'إدارة الطلاب والصفوف',
    icon: 'people',
    color: '#10B981',
  },
  {
    id: 3,
    title: 'الرسائل',
    description: 'التواصل مع الطلاب',
    icon: 'mail',
    color: '#8B5CF6',
  },
  {
    id: 4,
    title: 'EM Social',
    description: 'الشبكة الاجتماعية التعليمية',
    icon: 'trending-up',
    color: '#F59E0B',
  },
];

export function TeacherDashboardSection() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const [user, setUser] = useState<TeacherUser | null>(null);
  const [courses, setCourses] = useState<TeacherCourse[]>([]);
  const [subjects, setSubjects] = useState<TeacherSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [subjectsLoading, setSubjectsLoading] = useState(true);

  const loadUser = useCallback(async () => {
    try {
      const raw = await storage.getItem('user');
      if (raw) {
        const parsed = JSON.parse(raw);
        setUser(parsed);
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  }, []);

  const fetchCourses = useCallback(async () => {
    try {
      const res = await baseUrl.get<{ courses?: TeacherCourse[] }>('api/course/my-courses');
      const list = Array.isArray(res.data?.courses) ? res.data.courses : [];
      setCourses(list);
    } catch (e) {
      console.error('Error fetching courses:', e);
      setCourses([]);
    }
  }, []);

  const fetchSubjects = useCallback(async () => {
    try {
      setSubjectsLoading(true);
      const res = await baseUrl.get<{ subjects?: TeacherSubject[] }>('/api/teacher/package-subjects/groups');
      const list = Array.isArray(res.data?.subjects) ? res.data.subjects : [];
      setSubjects(list);
    } catch (error) {
      console.error('Error fetching subjects:', error);
      setSubjects([]);
    } finally {
      setSubjectsLoading(false);
    }
  }, []);

  const fetchDashboard = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (mode === 'initial') {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        await Promise.all([loadUser(), fetchCourses(), fetchSubjects()]);
      } catch (error) {
        console.error('Error fetching dashboard:', error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [loadUser, fetchCourses, fetchSubjects]
  );

  useEffect(() => {
    fetchDashboard('initial');
  }, [fetchDashboard]);

  const onRefresh = useCallback(() => {
    fetchDashboard('refresh');
  }, [fetchDashboard]);

  const handleQuickLinkPress = (linkId: number) => {
    switch (linkId) {
      case 1:
        router.push('/questionBank' as never);
        break;
      case 2:
        router.push('/center_groups' as never);
        break;
      case 3:
        router.push('/TeacherChat' as never);
        break;
      case 4:
        router.push('/social' as never);
        break;
    }
  };

  const handleSubjectPress = (subjectId: number) => {
    router.push(`/subject/${subjectId}` as never);
  };

  const handleCoursePress = (courseId: number) => {
    router.push(`/CourseDetailsPage/${courseId}` as never);
  };

  // Calculate grid columns
  const numColumns = useMemo(() => {
    if (SCREEN_WIDTH >= 768) return 3;
    if (SCREEN_WIDTH >= 480) return 2;
    return 1;
  }, []);

  const cardWidth = useMemo(() => {
    const padding = 32;
    const gap = 12;
    const availableWidth = SCREEN_WIDTH - padding;
    return (availableWidth - gap * (numColumns - 1)) / numColumns;
  }, [numColumns]);

  // Quick links card width - always 2 columns
  const quickLinkCardWidth = useMemo(() => {
    const padding = 32;
    const gap = 12;
    const availableWidth = SCREEN_WIDTH - padding;
    return (availableWidth - gap) / 2;
  }, []);

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.loadingCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
          <View style={[styles.loadingIconContainer, { backgroundColor: colors.primary + '20' }]}>
            <MaterialIcons name="school" size={48} color={colors.primary} />
          </View>
          <ActivityIndicator size="large" color={colors.primary} style={styles.loadingSpinner} />
          <Text style={[styles.loadingTitle, { color: colors.text }]}>جاري التحميل</Text>
          <Text style={[styles.loadingSubtitle, { color: colors.secondary }]}>يرجى الانتظار...</Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Welcome Section */}
      <View
        style={[
          styles.welcomeCard,
          {
            backgroundColor: colors.primary,
          },
        ]}
      >
        <LinearGradient
          colors={['#3B82F6', '#2563EB']}
          style={styles.welcomeGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={styles.welcomeContent}>
            <View style={styles.welcomeAvatarContainer}>
              {user?.avatar ? (
                <Image source={{ uri: user.avatar }} style={styles.welcomeAvatar} contentFit="cover" />
              ) : (
                <View style={styles.welcomeAvatarPlaceholder}>
                  <MaterialIcons name="person" size={40} color="#FFFFFF" />
                </View>
              )}
              <View style={styles.welcomeAvatarBadge} />
            </View>
            <View style={styles.welcomeTextContainer}>
              <Text style={styles.welcomeTitle}>
                مرحباً بك، {user?.name || 'المدرس'}! 👋
              </Text>
              <Text style={styles.welcomeSubtitle}>
                أهلاً وسهلاً بك في لوحة تحكم المدرس
              </Text>
              <View style={styles.welcomeBadges}>
                <View style={styles.welcomeBadge}>
                  <MaterialIcons name="person" size={14} color="#FFFFFF" />
                  <Text style={styles.welcomeBadgeText}>{user?.role || 'مدرس'}</Text>
                </View>
                <View style={styles.welcomeBadge}>
                  <MaterialIcons name="calendar-today" size={14} color="#FFFFFF" />
                  <Text style={styles.welcomeBadgeText}>عضو منذ 2024</Text>
                </View>
              </View>
            </View>
          </View>
        </LinearGradient>
      </View>

      {/* Quick Links Section */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>روابط سريعة</Text>
        <View style={styles.quickLinksGrid}>
          {quickLinks.map((link) => (
            <TouchableOpacity
              key={link.id}
              style={[
                styles.quickLinkCard,
                {
                  width: quickLinkCardWidth,
                  backgroundColor: colors.cardBackground,
                  borderColor: colors.cardBorder,
                },
              ]}
              activeOpacity={0.8}
              onPress={() => handleQuickLinkPress(link.id)}
            >
              <View
                style={[
                  styles.quickLinkIconContainer,
                  {
                    backgroundColor: link.color + '20',
                  },
                ]}
              >
                <MaterialIcons name={link.icon as any} size={24} color={link.color} />
              </View>
              <Text style={[styles.quickLinkTitle, { color: colors.primary }]} numberOfLines={2}>
                {link.title}
              </Text>
              <Text style={[styles.quickLinkDescription, { color: colors.secondary }]} numberOfLines={2}>
                {link.description}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Subjects Section */}
      {(subjectsLoading || subjects.length > 0) && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>
            موادي
          </Text>
          {subjectsLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.loadingText, { color: colors.text }]}>جاري تحميل المواد...</Text>
            </View>
          ) : subjects.length === 0 ? (
            <View style={styles.emptyContainer}>
              <MaterialIcons name="menu-book" size={48} color={colors.secondary} />
              <Text style={[styles.emptyText, { color: colors.secondary }]}>
                لا توجد مواد مرتبطة بمجموعات حالياً
              </Text>
            </View>
          ) : (
            <View style={styles.subjectsGrid}>
              {subjects.map((subject) => (
                <TouchableOpacity
                  key={subject.id}
                  style={[
                    styles.subjectCard,
                    {
                      width: cardWidth,
                      backgroundColor: colors.cardBackground,
                      borderColor: colors.cardBorder,
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => handleSubjectPress(subject.id)}
                >
                  {subject.image && (
                    <View style={styles.subjectImageContainer}>
                      <Image source={{ uri: subject.image }} style={styles.subjectImage} contentFit="cover" />
                      <View style={styles.subjectBadge}>
                        <Text style={styles.subjectBadgeText}>مادة دراسية</Text>
                      </View>
                    </View>
                  )}
                  <View style={styles.subjectContent}>
                    <Text style={[styles.subjectTitle, { color: colors.primary }]} numberOfLines={2}>
                      {subject.name}
                    </Text>
                    <Text style={[styles.subjectMeta, { color: colors.secondary }]} numberOfLines={1}>
                      {subject.package_name || '—'}
                    </Text>
                    <Text style={[styles.subjectGrade, { color: colors.primary }]} numberOfLines={1}>
                      الصف: {subject.grade_name || subject.grade_id || '—'}
                    </Text>
                    <View style={styles.subjectGroupsInfo}>
                      <MaterialIcons name="people" size={16} color={colors.primary} />
                      <Text style={[styles.subjectGroupsText, { color: colors.text }]}>
                        {subject.groups_count || 0} مجموعة
                      </Text>
                    </View>
                    {subject.groups && subject.groups.length > 0 && (
                      <View style={styles.subjectGroupsList}>
                        {subject.groups.slice(0, 3).map((group) => (
                          <View key={group.id} style={[styles.subjectGroupItem, { backgroundColor: colors.surfaceVariant }]}>
                            <Text style={[styles.subjectGroupName, { color: colors.text }]} numberOfLines={1}>
                              {group.name}
                            </Text>
                            <Text style={[styles.subjectGroupSchedule, { color: colors.primary }]} numberOfLines={1}>
                              {(group.schedule_days?.length ? `${formatDays(group.schedule_days)} • ` : '') +
                                (group.schedule_time || '—')}
                            </Text>
                          </View>
                        ))}
                        {subject.groups.length > 3 && (
                          <Text style={[styles.subjectGroupsMore, { color: colors.primary }]}>
                            +{subject.groups.length - 3} مجموعة أخرى
                          </Text>
                        )}
                      </View>
                    )}
                    <TouchableOpacity
                      style={[styles.subjectButton, { backgroundColor: colors.primary }]}
                      activeOpacity={0.8}
                      onPress={() => handleSubjectPress(subject.id)}
                    >
                      <Text style={styles.subjectButtonText}>عرض المادة</Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Courses Section */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>كورساتي</Text>
        {courses.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="menu-book" size={48} color={colors.secondary} />
            <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد كورسات متاحة</Text>
          </View>
        ) : (
          <View style={styles.coursesGrid}>
            {courses.map((course) => (
              <TouchableOpacity
                key={course.id}
                style={[
                  styles.courseCard,
                  {
                    width: cardWidth,
                    backgroundColor: colors.cardBackground,
                    borderColor: colors.cardBorder,
                  },
                ]}
                activeOpacity={0.8}
                onPress={() => handleCoursePress(course.id)}
              >
                {course.avatar && (
                  <View style={styles.courseImageContainer}>
                    <Image source={{ uri: course.avatar }} style={styles.courseImage} contentFit="cover" />
                    <View style={styles.courseBadge}>
                      <Text style={styles.courseBadgeText}>كورس تعليمي</Text>
                    </View>
                  </View>
                )}
                <View style={styles.courseContent}>
                  <Text style={[styles.courseTitle, { color: colors.primary }]} numberOfLines={2}>
                    {course.title}
                  </Text>
                  <Text style={[styles.courseDescription, { color: colors.secondary }]} numberOfLines={2}>
                    {course.description || '—'}
                  </Text>
                  <View style={styles.courseMeta}>
                    <MaterialIcons name="calendar-today" size={16} color={colors.primary} />
                    <Text style={[styles.courseDate, { color: colors.text }]}>
                      {course.created_at
                        ? new Date(course.created_at).toLocaleDateString('ar-EG')
                        : '—'}
                    </Text>
                    <View style={[styles.coursePriceBadge, { backgroundColor: colors.primary + '20' }]}>
                      <Text style={[styles.coursePrice, { color: colors.primary }]}>
                        {course.price || 0} ج.م
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={[styles.courseButton, { backgroundColor: colors.primary }]}
                    activeOpacity={0.8}
                    onPress={() => handleCoursePress(course.id)}
                  >
                    <Text style={styles.courseButtonText}>إدارة الكورس</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
    minHeight: 400,
  },
  loadingCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
    width: '100%',
    maxWidth: 320,
    gap: 20,
  },
  loadingIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  loadingSpinner: {
    marginVertical: 8,
  },
  loadingTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginTop: 8,
  },
  loadingSubtitle: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  loadingText: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  welcomeCard: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 24,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  welcomeGradient: {
    padding: 20,
  },
  welcomeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  welcomeAvatarContainer: {
    position: 'relative',
  },
  welcomeAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  welcomeAvatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  welcomeAvatarBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#10B981',
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  welcomeTextContainer: {
    flex: 1,
    gap: 8,
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  welcomeSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    fontFamily: Fonts?.arabic || undefined,
  },
  welcomeBadges: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  welcomeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  welcomeBadgeText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontFamily: Fonts?.arabic || undefined,
    fontWeight: '600',
  },
  section: {
    marginHorizontal: 16,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 16,
    textAlign: 'center',
  },
  quickLinksGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'flex-start',
  },
  quickLinkCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 20,
    alignItems: 'center',
    minHeight: 140,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  quickLinkIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  quickLinkTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
    textAlign: 'center',
  },
  quickLinkDescription: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    lineHeight: 18,
  },
  subjectsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'flex-start',
  },
  subjectCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  subjectImageContainer: {
    position: 'relative',
    height: 180,
  },
  subjectImage: {
    width: '100%',
    height: '100%',
  },
  subjectBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#8B5CF6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  subjectBadgeText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontFamily: Fonts?.arabic || undefined,
    fontWeight: '600',
  },
  subjectContent: {
    padding: 16,
    gap: 8,
  },
  subjectTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  subjectMeta: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectGrade: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    fontWeight: '600',
  },
  subjectGroupsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subjectGroupsText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectGroupsList: {
    gap: 8,
    marginTop: 8,
  },
  subjectGroupItem: {
    padding: 12,
    borderRadius: 12,
  },
  subjectGroupName: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    fontWeight: '600',
    marginBottom: 4,
  },
  subjectGroupSchedule: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectGroupsMore: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
  },
  subjectButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  subjectButtonText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
    fontWeight: '700',
  },
  coursesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'flex-start',
  },
  courseCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  courseImageContainer: {
    position: 'relative',
    height: 180,
  },
  courseImage: {
    width: '100%',
    height: '100%',
  },
  courseBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#3B82F6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  courseBadgeText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontFamily: Fonts?.arabic || undefined,
    fontWeight: '600',
  },
  courseContent: {
    padding: 16,
    gap: 8,
  },
  courseTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  courseDescription: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  courseMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  courseDate: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    flex: 1,
  },
  coursePriceBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  coursePrice: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    fontWeight: '600',
  },
  courseButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  courseButtonText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
});

