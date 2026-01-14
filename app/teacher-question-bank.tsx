import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ==================== Types ====================
interface Lesson {
  id: number;
  name: string;
  description?: string | null;
  chapter_id: number;
  order_num?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

interface Chapter {
  id: number;
  name: string;
  description?: string | null;
  subject_id: number;
  lessons?: Lesson[];
  created_at?: string;
  updated_at?: string;
}

interface Subject {
  id: number;
  name: string;
  description: string | null;
  image: string | null;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  question_bank_id: number;
  created_by: number;
  is_active: boolean;
  color: string | null;
  chapters?: Chapter[];
}

interface SubjectsResponse {
  success: boolean;
  data: Subject[];
}

// ==================== Helper Functions ====================
const formatDate = (dateString?: string): string => {
  if (!dateString) return 'غير محدد';
  try {
    const date = new Date(dateString);
    const options: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    };
    return date.toLocaleDateString('ar-EG', options);
  } catch {
    return 'غير محدد';
  }
};

// ==================== Main Component ====================
export default function TeacherQuestionBankScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  // State
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedSubjects, setExpandedSubjects] = useState<Record<number, boolean>>({});
  const [expandedChapters, setExpandedChapters] = useState<Record<number, boolean>>({});
  const subjectAnimations = useRef<Record<number, Animated.Value>>({});
  const chapterAnimations = useRef<Record<number, Animated.Value>>({});

  // Fetch subjects
  const fetchSubjects = useCallback(async (showSpinner: boolean = true) => {
    try {
      if (showSpinner) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      const token = await storage.getItem('token');
      if (!token) {
        setError('يرجى تسجيل الدخول أولاً');
        return;
      }

      const response = await baseUrl.get<SubjectsResponse>('/api/teacher/subjects', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data?.success && Array.isArray(response.data.data)) {
        setSubjects(response.data.data || []);
      } else {
        setError('فشل في تحميل البيانات');
      }
    } catch (err: any) {
      console.error('Error fetching subjects:', err);
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل المواد';
      setError(errorMessage);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Refresh handler
  const onRefresh = useCallback(() => {
    fetchSubjects(false);
  }, [fetchSubjects]);

  // Initial fetch
  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects]);

  // Toggle subject expansion
  const toggleSubject = useCallback((subjectId: number) => {
    const isExpanded = expandedSubjects[subjectId] || false;
    setExpandedSubjects((prev) => ({
      ...prev,
      [subjectId]: !isExpanded,
    }));

    // Initialize animation if not exists
    if (!subjectAnimations.current[subjectId]) {
      subjectAnimations.current[subjectId] = new Animated.Value(0);
    }

    // Animate
    Animated.timing(subjectAnimations.current[subjectId], {
      toValue: isExpanded ? 0 : 1,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [expandedSubjects]);

  // Toggle chapter expansion
  const toggleChapter = useCallback((chapterId: number) => {
    const isExpanded = expandedChapters[chapterId] || false;
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterId]: !isExpanded,
    }));

    // Initialize animation if not exists
    if (!chapterAnimations.current[chapterId]) {
      chapterAnimations.current[chapterId] = new Animated.Value(0);
    }

    // Animate
    Animated.timing(chapterAnimations.current[chapterId], {
      toValue: isExpanded ? 0 : 1,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [expandedChapters]);

  // Get total counts
  const totalChapters = subjects.reduce((sum, subject) => sum + (subject.chapters?.length || 0), 0);
  const totalLessons = subjects.reduce((sum, subject) => {
    const chaptersLessons = subject.chapters?.reduce((chSum, chapter) =>
      chSum + (chapter.lessons?.length || 0), 0) || 0;
    return sum + chaptersLessons;
  }, 0);

  // Loading screen
  if (loading && subjects.length === 0) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.loadingScreen}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <SafeAreaView style={styles.loadingContainer} edges={['top']}>
          <View style={[styles.loadingBlob, styles.loadingBlob1, { backgroundColor: colorScheme === 'dark' ? colors.primary + '15' : 'rgba(59,130,246,0.1)' }]} />
          <View style={[styles.loadingBlob, styles.loadingBlob2, { backgroundColor: colorScheme === 'dark' ? '#8B5CF6' + '15' : 'rgba(139,92,246,0.1)' }]} />

          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.loadingCard, { borderColor: colors.cardBorder }]}
          >
            <LinearGradient
              colors={[colors.primary + '20', colors.primary + '10']}
              style={styles.loadingIconWrapper}
            >
              <MaterialIcons name="book" size={64} color={colors.primary} />
            </LinearGradient>
            <Text style={[styles.loadingTitle, { color: colors.text }]}>جاري التحميل...</Text>
            <Text style={[styles.loadingSubtitle, { color: colors.secondary }]}>جاري تحميل المواد المتاحة</Text>
            <View style={styles.loadingSpinnerContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          </LinearGradient>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
      style={styles.container}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Header */}


        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Decorative Blobs */}
          <View style={[styles.blob, styles.blobTop, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(59,130,246,0.08)' }]} />
          <View style={[styles.blob, styles.blobBottom, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(168,85,247,0.08)' }]} />

          {/* Error State */}
          {error && subjects.length === 0 && (
            <View style={styles.errorContainer}>
              <LinearGradient
                colors={[colors.error + '20', colors.error + '10']}
                style={styles.errorIconWrapper}
              >
                <MaterialIcons name="error-outline" size={48} color={colors.error} />
              </LinearGradient>
              <Text style={[styles.errorText, { color: colors.text }]}>{error}</Text>
              <TouchableOpacity
                style={[styles.retryButton, { backgroundColor: colors.primary }]}
                onPress={() => fetchSubjects()}
                activeOpacity={0.8}
              >
                <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Empty State */}
          {!error && subjects.length === 0 && !loading && (
            <View style={styles.emptyContainer}>
              <LinearGradient
                colors={[colors.secondary + '20', colors.secondary + '10']}
                style={styles.emptyIconWrapper}
              >
                <MaterialIcons name="book" size={64} color={colors.secondary} />
              </LinearGradient>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد مواد متاحة</Text>
              <Text style={[styles.emptySubtitle, { color: colors.secondary }]}>
                لم يتم تعيين أي مواد دراسية لك بعد
              </Text>
            </View>
          )}

          {/* Header Section */}
          {subjects.length > 0 && (
            <View style={styles.headerSection}>
              <LinearGradient
                colors={[colors.primary + '20', colors.primary + '10']}
                style={styles.headerIconWrapper}
              >
                <MaterialIcons name="menu-book" size={28} color={colors.primary} />
              </LinearGradient>
              <View style={styles.headerTextContainer}>
                <Text style={[styles.headerTitle, { color: colors.text }]}>المواد المتاحة</Text>
                <Text style={[styles.headerSubtitle, { color: colors.secondary }]}>
                  {subjects.length} {subjects.length === 1 ? 'مادة' : 'مادة'} • {totalChapters} {totalChapters === 1 ? 'فصل' : 'فصل'} • {totalLessons} {totalLessons === 1 ? 'درس' : 'درس'}
                </Text>
              </View>
            </View>
          )}

          {/* Subjects List */}
          {subjects.length > 0 && (
            <View style={styles.subjectsList}>
              {subjects.map((subject) => {
                const isExpanded = expandedSubjects[subject.id] || false;
                const chaptersCount = subject.chapters?.length || 0;
                const lessonsCount = subject.chapters?.reduce((sum, ch) => sum + (ch.lessons?.length || 0), 0) || 0;

                // Initialize animation if not exists
                if (!subjectAnimations.current[subject.id]) {
                  subjectAnimations.current[subject.id] = new Animated.Value(isExpanded ? 1 : 0);
                }

                const rotateIcon = subjectAnimations.current[subject.id].interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '180deg'],
                });

                return (
                  <View
                    key={subject.id}
                    style={[
                      styles.subjectCollapsibleCard,
                      {
                        backgroundColor: colors.cardBackground,
                        borderColor: colors.cardBorder,
                      },
                    ]}
                  >
                    <LinearGradient
                      colors={colorScheme === 'dark' ? ['transparent', 'transparent'] : ['rgba(59,130,246,0.02)', 'rgba(139,92,246,0.02)']}
                      style={styles.subjectCardGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    />

                    {/* Subject Header */}
                    <TouchableOpacity
                      style={styles.subjectHeader}
                      onPress={() => toggleSubject(subject.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.subjectHeaderLeft}>
                        {/* Subject Image */}
                        <View style={styles.subjectHeaderImageContainer}>
                          {subject.image_url ? (
                            <Image source={{ uri: subject.image_url }} style={styles.subjectHeaderImage} contentFit="cover" />
                          ) : (
                            <LinearGradient
                              colors={subject.color
                                ? [`${subject.color}40`, `${subject.color}20`]
                                : [colors.primary + '25', colors.primary + '15']
                              }
                              style={styles.subjectHeaderImagePlaceholder}
                            >
                              <MaterialIcons
                                name="book"
                                size={24}
                                color={subject.color || colors.primary}
                              />
                            </LinearGradient>
                          )}
                          {subject.is_active && (
                            <View style={[styles.subjectHeaderActiveBadge, { backgroundColor: colors.success }]}>
                              <MaterialIcons name="check-circle" size={12} color="#FFFFFF" />
                            </View>
                          )}
                        </View>

                        {/* Subject Info */}
                        <View style={styles.subjectHeaderInfo}>
                          <Text style={[styles.subjectHeaderName, { color: colors.text }]} numberOfLines={1}>
                            {subject.name}
                          </Text>
                          <View style={styles.subjectHeaderMeta}>

                            <View style={[styles.subjectHeaderMetaItem, { backgroundColor: colors.surfaceVariant + '40' }]}>
                              <MaterialIcons name="menu-book" size={12} color={colors.secondary} />
                              <Text style={[styles.subjectHeaderMetaText, { color: colors.secondary }]}>
                                {chaptersCount} {chaptersCount === 1 ? 'فصل' : 'فصول'}
                              </Text>
                            </View>
                            <View style={[styles.subjectHeaderMetaItem, { backgroundColor: colors.surfaceVariant + '40' }]}>
                              <MaterialIcons name="article" size={12} color={colors.secondary} />
                              <Text style={[styles.subjectHeaderMetaText, { color: colors.secondary }]}>
                                {lessonsCount} {lessonsCount === 1 ? 'درس' : 'درس'}
                              </Text>
                            </View>
                          </View>
                        </View>
                      </View>

                      <View style={styles.subjectHeaderRight}>
                        <Animated.View style={{ transform: [{ rotate: rotateIcon }] }}>
                          <MaterialIcons name="keyboard-arrow-down" size={28} color={colors.primary} />
                        </Animated.View>
                      </View>
                    </TouchableOpacity>

                    {/* Collapsible Content */}
                    {isExpanded && chaptersCount > 0 && (
                      <Animated.View
                        style={[
                          styles.subjectContent,
                          {
                            opacity: subjectAnimations.current[subject.id],
                          },
                        ]}
                      >
                        <View style={styles.chaptersList}>
                          {subject.chapters?.map((chapter) => {
                            const isChapterExpanded = expandedChapters[chapter.id] || false;
                            const lessons = chapter.lessons || [];

                            // Initialize animation if not exists
                            if (!chapterAnimations.current[chapter.id]) {
                              chapterAnimations.current[chapter.id] = new Animated.Value(isChapterExpanded ? 1 : 0);
                            }

                            const chapterRotateIcon = chapterAnimations.current[chapter.id].interpolate({
                              inputRange: [0, 1],
                              outputRange: ['0deg', '180deg'],
                            });

                            return (
                              <View
                                key={chapter.id}
                                style={[
                                  styles.chapterCard,
                                  {
                                    backgroundColor: colors.surfaceVariant + '20',
                                    borderColor: colors.cardBorder,
                                  },
                                ]}
                              >
                                {/* Chapter Header */}
                                <TouchableOpacity
                                  style={styles.chapterHeader}
                                  onPress={() => toggleChapter(chapter.id)}
                                  activeOpacity={0.7}
                                >
                                  <View style={styles.chapterHeaderLeft}>
                                    <View style={[styles.chapterIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                                      <MaterialIcons name="menu-book" size={20} color={colors.primary} />
                                    </View>
                                    <View style={styles.chapterHeaderInfo}>
                                      <Text style={[styles.chapterName, { color: colors.text }]} numberOfLines={1}>
                                        {chapter.name}
                                      </Text>
                                      {chapter.description && (
                                        <Text style={[styles.chapterDescription, { color: colors.secondary }]} numberOfLines={1}>
                                          {chapter.description}
                                        </Text>
                                      )}
                                    </View>
                                  </View>
                                  <View style={styles.chapterHeaderRight}>
                                    <View style={[styles.chapterBadge, { backgroundColor: colors.primary + '15' }]}>
                                      <Text style={[styles.chapterBadgeText, { color: colors.primary }]}>
                                        {lessons.length} {lessons.length === 1 ? 'درس' : 'درس'}
                                      </Text>
                                    </View>
                                    <Animated.View style={{ transform: [{ rotate: chapterRotateIcon }] }}>
                                      <MaterialIcons name="keyboard-arrow-down" size={24} color={colors.secondary} />
                                    </Animated.View>
                                  </View>
                                </TouchableOpacity>

                                {/* Chapter Content (Lessons) */}
                                {isChapterExpanded && lessons.length > 0 && (
                                  <Animated.View
                                    style={[
                                      styles.chapterContent,
                                      {
                                        opacity: chapterAnimations.current[chapter.id],
                                      },
                                    ]}
                                  >
                                    <View style={styles.lessonsList}>
                                      {lessons.map((lesson) => (
                                        <View
                                          key={lesson.id}
                                          style={[
                                            styles.lessonItem,
                                            {
                                              backgroundColor: colors.cardBackground,
                                              borderColor: colors.cardBorder,
                                            },
                                          ]}
                                        >
                                          <View style={[styles.lessonIconWrapper, { backgroundColor: colors.warning + '15' }]}>
                                            <MaterialIcons name="article" size={18} color={colors.warning} />
                                          </View>
                                          <TouchableOpacity
                                            style={styles.lessonInfo}
                                            onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: lesson.id } })}
                                            activeOpacity={0.7}
                                          >
                                            <Text style={[styles.lessonName, { color: colors.text }]} numberOfLines={1}>
                                              {lesson.name}
                                            </Text>
                                            {lesson.description && (
                                              <Text style={[styles.lessonDescription, { color: colors.secondary }]} numberOfLines={1}>
                                                {lesson.description}
                                              </Text>
                                            )}
                                          </TouchableOpacity>
                                          {lesson.is_active && (
                                            <View style={[styles.lessonActiveBadge, { backgroundColor: colors.success }]}>
                                              <MaterialIcons name="check-circle" size={12} color="#FFFFFF" />
                                            </View>
                                          )}
                                        </View>
                                      ))}
                                    </View>
                                  </Animated.View>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      </Animated.View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

// ==================== Styles ====================
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingScreen: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingBlob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.6,
  },
  loadingBlob1: {
    width: 200,
    height: 200,
    top: -50,
    right: -50,
  },
  loadingBlob2: {
    width: 150,
    height: 150,
    bottom: -30,
    left: -30,
  },
  loadingCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  loadingIconWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  loadingTitle: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    textAlign: 'center',
  },
  loadingSubtitle: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    marginBottom: 24,
  },
  loadingSpinnerContainer: {
    marginTop: 8,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  headerIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextContainer: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  blob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.4,
  },
  blobTop: {
    width: 300,
    height: 300,
    top: -100,
    right: -100,
  },
  blobBottom: {
    width: 250,
    height: 250,
    bottom: -80,
    left: -80,
  },
  errorContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  errorIconWrapper: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  errorText: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 20,
  },
  emptyIconWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    lineHeight: 22,
  },
  headerSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
    paddingHorizontal: 4,
  },
  subjectsList: {
    gap: 16,
  },
  subjectCollapsibleCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    position: 'relative',
  },
  subjectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    gap: 12,
  },
  subjectHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  subjectHeaderImageContainer: {
    width: 56,
    height: 56,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  subjectHeaderImage: {
    width: '100%',
    height: '100%',
  },
  subjectHeaderImagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectHeaderActiveBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectHeaderInfo: {
    flex: 1,
  },
  subjectHeaderName: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
  },
  subjectHeaderMeta: {
    flexDirection: 'row',
    gap: 8,
  },
  subjectHeaderMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  subjectHeaderMetaText: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectHeaderRight: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectContent: {
    overflow: 'hidden',
  },
  chaptersList: {
    padding: 12,
    gap: 12,
  },
  chapterCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: 8,
  },
  chapterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    gap: 12,
  },
  chapterHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  chapterIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chapterHeaderInfo: {
    flex: 1,
  },
  chapterName: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  chapterDescription: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.8,
  },
  chapterHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chapterBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  chapterBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  chapterContent: {
    overflow: 'hidden',
  },
  lessonsList: {
    padding: 12,
    gap: 8,
  },
  lessonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  lessonIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lessonInfo: {
    flex: 1,
  },
  lessonName: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 2,
  },
  lessonDescription: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.7,
  },
  lessonActiveBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    position: 'relative',
  },
  subjectCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  subjectImageContainer: {
    width: '100%',
    height: 160,
    position: 'relative',
    overflow: 'hidden',
  },
  subjectImage: {
    width: '100%',
    height: '100%',
  },
  subjectImagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectActiveBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  subjectInfo: {
    padding: 16,
    paddingBottom: 12,
  },
  subjectName: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
    lineHeight: 24,
  },
  subjectDescription: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
    lineHeight: 20,
  },
  subjectFooter: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  subjectDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  subjectDate: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
});
