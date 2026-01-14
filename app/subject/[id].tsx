import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ==================== Types ====================
interface Subject {
  id: number;
  name: string;
  description: string | null;
  image: string | null;
  image_url: string | null;
  created_at: string;
  question_bank_id: number;
  created_by: number;
  updated_at: string;
  is_active: boolean;
  color: string | null;
  question_bank_name: string;
  grade_name: string;
}

interface Chapter {
  id: number;
  subject_id: number;
  name: string;
  description: string | null;
  image_url: string | null;
  created_by: number;
  created_at: string;
  updated_at: string;
}

interface SubjectDetailsResponse {
  success: boolean;
  data: {
    subject: Subject;
    chapters: Chapter[];
  };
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
export const options = {
  headerShown: false,
};

export default function SubjectDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const subjectId = useMemo(() => {
    if (!id) return null;
    return Array.isArray(id) ? id[0] : id;
  }, [id]);

  const [subject, setSubject] = useState<Subject | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch subject details
  const fetchSubjectDetails = useCallback(
    async (showSpinner: boolean = true) => {
      if (!subjectId) return;

      try {
        if (showSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setError(null);

        const response = await baseUrl.get<SubjectDetailsResponse>(
          `/api/subjects/${subjectId}/with-chapters`
        );

        if (response.data?.success && response.data.data) {
          setSubject(response.data.data.subject);
          setChapters(response.data.data.chapters || []);
        } else {
          throw new Error('فشل في جلب بيانات المادة');
        }
      } catch (err: any) {
        console.error('Error fetching subject details:', err);
        const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل بيانات المادة';
        setError(errorMessage);
        if (err.response?.status === 401) {
          router.replace('/login');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [subjectId, router]
  );

  useEffect(() => {
    fetchSubjectDetails(true);
  }, [fetchSubjectDetails]);

  const onRefresh = useCallback(() => {
    fetchSubjectDetails(false);
  }, [fetchSubjectDetails]);

  // Calculate grid columns for chapters
  const numColumns = SCREEN_WIDTH >= 768 ? 3 : SCREEN_WIDTH >= 480 ? 2 : 1;
  const cardWidth = (SCREEN_WIDTH - 32 - 12 * (numColumns - 1)) / numColumns;

  // Loading screen
  if (loading && !subject) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.loadingScreen}
      >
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
            <Text style={[styles.loadingSubtitle, { color: colors.secondary }]}>جاري تحميل تفاصيل المادة</Text>
            <View style={styles.loadingSpinnerContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          </LinearGradient>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  // Error screen
  if (error && !subject) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.container}
      >
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={[styles.backButton, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}
            >
              <MaterialIcons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>
          <View style={styles.emptyContainer}>
            <LinearGradient
              colors={[colors.error + '20', colors.error + '10']}
              style={styles.emptyIconWrapper}
            >
              <MaterialIcons name="error-outline" size={64} color={colors.error} />
            </LinearGradient>
            <Text style={[styles.emptyText, { color: colors.text }]}>{error}</Text>
            <TouchableOpacity
              onPress={() => fetchSubjectDetails(true)}
              style={[styles.retryButton, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.cardBackground, borderBottomColor: colors.cardBorder }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[styles.backButton, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#F3F4F6', borderColor: colors.cardBorder }]}
          >
            <MaterialIcons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerContent}>
            <LinearGradient
              colors={[colors.primary + '20', colors.primary + '10']}
              style={styles.headerIconWrapper}
            >
              <MaterialIcons name="book" size={24} color={colors.primary} />
            </LinearGradient>
            <View style={styles.headerTextContainer}>
              <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
                {subject?.name || 'المادة'}
              </Text>
              <Text style={[styles.headerSubtitle, { color: colors.secondary }]}>
                {chapters.length} {chapters.length === 1 ? 'فصل' : 'فصل'}
              </Text>
            </View>
          </View>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Decorative Blobs */}
          <View style={[styles.blob, styles.blobTop, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(59,130,246,0.08)' }]} />
          <View style={[styles.blob, styles.blobBottom, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(168,85,247,0.08)' }]} />

          {subject && (
            <>
              {/* Subject Card */}
              <LinearGradient
                colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
                style={[styles.subjectCard, { borderColor: colors.cardBorder }]}
              >
                <LinearGradient
                  colors={colorScheme === 'dark' ? ['transparent', 'transparent'] : ['rgba(59,130,246,0.03)', 'rgba(139,92,246,0.03)']}
                  style={styles.subjectCardGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                />

                {/* Subject Image */}
                <View style={styles.subjectImageContainer}>
                  {subject.image_url ? (
                    <Image source={{ uri: subject.image_url }} style={styles.subjectImage} contentFit="cover" />
                  ) : (
                    <LinearGradient
                      colors={subject.color 
                        ? [`${subject.color}40`, `${subject.color}20`]
                        : [colors.primary + '30', colors.primary + '20']
                      }
                      style={styles.subjectImagePlaceholder}
                    >
                      <MaterialIcons 
                        name="book" 
                        size={64} 
                        color={subject.color || colors.primary} 
                      />
                    </LinearGradient>
                  )}
                  {subject.is_active && (
                    <View style={[styles.activeBadge, { backgroundColor: colors.success }]}>
                      <MaterialIcons name="check-circle" size={18} color="#FFFFFF" />
                      <Text style={styles.activeBadgeText}>نشط</Text>
                    </View>
                  )}
                </View>

                {/* Subject Info */}
                <View style={styles.subjectInfo}>
                  <Text style={[styles.subjectName, { color: colors.text }]}>{subject.name}</Text>
                  {subject.description && (
                    <Text style={[styles.subjectDescription, { color: colors.secondary }]}>
                      {subject.description}
                    </Text>
                  )}
                </View>

                {/* Subject Details */}
                <View style={styles.subjectDetails}>
                  <View style={[styles.detailRow, { backgroundColor: colors.surfaceVariant + '40' }]}>
                    <View style={[styles.detailIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                      <MaterialIcons name="quiz" size={18} color={colors.primary} />
                    </View>
                    <View style={styles.detailTextWrapper}>
                      <Text style={[styles.detailLabel, { color: colors.secondary }]}>بنك الأسئلة</Text>
                      <Text style={[styles.detailValue, { color: colors.text }]}>
                        {subject.question_bank_name || '—'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.detailRow, { backgroundColor: colors.surfaceVariant + '40' }]}>
                    <View style={[styles.detailIconWrapper, { backgroundColor: colors.success + '15' }]}>
                      <MaterialIcons name="school" size={18} color={colors.success} />
                    </View>
                    <View style={styles.detailTextWrapper}>
                      <Text style={[styles.detailLabel, { color: colors.secondary }]}>الصف</Text>
                      <Text style={[styles.detailValue, { color: colors.text }]}>
                        {subject.grade_name || '—'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.detailRow, { backgroundColor: colors.surfaceVariant + '40' }]}>
                    <View style={[styles.detailIconWrapper, { backgroundColor: colors.warning + '15' }]}>
                      <MaterialIcons name="menu-book" size={18} color={colors.warning} />
                    </View>
                    <View style={styles.detailTextWrapper}>
                      <Text style={[styles.detailLabel, { color: colors.secondary }]}>عدد الفصول</Text>
                      <Text style={[styles.detailValue, { color: colors.text }]}>
                        {chapters.length} {chapters.length === 1 ? 'فصل' : 'فصل'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.detailRow, { backgroundColor: colors.surfaceVariant + '40' }]}>
                    <View style={[styles.detailIconWrapper, { backgroundColor: colors.secondary + '15' }]}>
                      <MaterialIcons name="calendar-today" size={18} color={colors.secondary} />
                    </View>
                    <View style={styles.detailTextWrapper}>
                      <Text style={[styles.detailLabel, { color: colors.secondary }]}>تاريخ الإنشاء</Text>
                      <Text style={[styles.detailValue, { color: colors.text }]}>
                        {formatDate(subject.created_at)}
                      </Text>
                    </View>
                  </View>
                </View>
              </LinearGradient>

              {/* Chapters Section */}
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <LinearGradient
                    colors={[colors.primary + '20', colors.primary + '10']}
                    style={styles.sectionIconWrapper}
                  >
                    <MaterialIcons name="menu-book" size={24} color={colors.primary} />
                  </LinearGradient>
                  <View style={styles.sectionTextWrapper}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>الفصول الدراسية</Text>
                    <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>
                      {chapters.length} {chapters.length === 1 ? 'فصل متاح' : 'فصول متاحة'}
                    </Text>
                  </View>
                </View>

                {chapters.length === 0 ? (
                  <View style={styles.emptyChaptersContainer}>
                    <LinearGradient
                      colors={[colors.secondary + '20', colors.secondary + '10']}
                      style={styles.emptyChaptersIconWrapper}
                    >
                      <MaterialIcons name="menu-book" size={48} color={colors.secondary} />
                    </LinearGradient>
                    <Text style={[styles.emptyChaptersText, { color: colors.text }]}>لا توجد فصول دراسية حالياً</Text>
                    <Text style={[styles.emptyChaptersSubtext, { color: colors.secondary }]}>
                      لم يتم إضافة أي فصول دراسية لهذه المادة بعد
                    </Text>
                  </View>
                ) : (
                  <View style={styles.chaptersGrid}>
                    {chapters.map((chapter) => (
                      <TouchableOpacity
                        key={chapter.id}
                        style={[
                          styles.chapterCard,
                          {
                            width: cardWidth,
                            backgroundColor: colors.cardBackground,
                            borderColor: colors.cardBorder,
                          },
                        ]}
                        activeOpacity={0.8}
                      >
                        <LinearGradient
                          colors={colorScheme === 'dark' ? ['transparent', 'transparent'] : ['rgba(59,130,246,0.02)', 'rgba(139,92,246,0.02)']}
                          style={styles.chapterCardGradient}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                        />

                        {/* Chapter Image */}
                        <View style={styles.chapterImageContainer}>
                          {chapter.image_url ? (
                            <Image source={{ uri: chapter.image_url }} style={styles.chapterImage} contentFit="cover" />
                          ) : (
                            <LinearGradient
                              colors={[colors.primary + '25', colors.primary + '15']}
                              style={styles.chapterImagePlaceholder}
                            >
                              <MaterialIcons name="menu-book" size={32} color={colors.primary} />
                            </LinearGradient>
                          )}
                        </View>

                        {/* Chapter Info */}
                        <View style={styles.chapterInfo}>
                          <Text style={[styles.chapterName, { color: colors.text }]} numberOfLines={2}>
                            {chapter.name}
                          </Text>
                          {chapter.description && (
                            <Text style={[styles.chapterDescription, { color: colors.secondary }]} numberOfLines={2}>
                              {chapter.description}
                            </Text>
                          )}
                        </View>

                        {/* Chapter Footer */}
                        <View style={styles.chapterFooter}>
                          <View style={[styles.chapterDateRow, { backgroundColor: colors.surfaceVariant + '40' }]}>
                            <MaterialIcons name="calendar-today" size={12} color={colors.secondary} />
                            <Text style={[styles.chapterDate, { color: colors.secondary }]}>
                              {formatDate(chapter.created_at)}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            </>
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
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
    gap: 12,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextContainer: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 13,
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
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 100,
    gap: 20,
  },
  emptyIconWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    opacity: 0.8,
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  subjectCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 20,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  subjectCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 24,
  },
  subjectImageContainer: {
    alignItems: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  subjectImage: {
    width: '100%',
    height: 200,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
  },
  subjectImagePlaceholder: {
    width: '100%',
    height: 200,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  activeBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  subjectInfo: {
    marginBottom: 20,
  },
  subjectName: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  subjectDescription: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.8,
    lineHeight: 22,
  },
  subjectDetails: {
    gap: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    gap: 12,
  },
  detailIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailTextWrapper: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  sectionContainer: {
    marginTop: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
  },
  sectionIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionTextWrapper: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  emptyChaptersContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 16,
  },
  emptyChaptersIconWrapper: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  emptyChaptersText: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    opacity: 0.8,
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  emptyChaptersSubtext: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.65,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  chaptersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'flex-start',
  },
  chapterCard: {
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
  chapterCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  chapterImageContainer: {
    width: '100%',
    height: 160,
    position: 'relative',
    overflow: 'hidden',
  },
  chapterImage: {
    width: '100%',
    height: '100%',
  },
  chapterImagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  chapterInfo: {
    padding: 16,
    paddingBottom: 12,
  },
  chapterName: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
    lineHeight: 24,
  },
  chapterDescription: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
    lineHeight: 20,
  },
  chapterFooter: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  chapterDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  chapterDate: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
});



