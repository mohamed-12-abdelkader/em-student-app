import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Fonts } from '@/constants/theme';

export const options = {
  headerShown: false,
};

interface Lecture {
  id: number;
  title: string;
  duration: number; // in minutes
  isCompleted: boolean;
  isLocked: boolean;
  type: 'video' | 'assignment' | 'quiz';
}

interface Section {
  id: number;
  title: string;
  lectures: Lecture[];
}

interface CourseDetails {
  id: number;
  title: string;
  description: string;
  category: string;
  instructor: string;
  image?: string;
  totalLectures: number;
  totalDuration: number;
  enrolledStudents: number;
  rating: number;
  sections: Section[];
}

// Mock data generator
const generateMockCourseDetails = (courseId: number): CourseDetails | null => {
  const courses: Record<number, Omit<CourseDetails, 'sections'>> = {
    1: {
      id: 1,
      title: 'إدارة الأعمال الحديثة',
      description: 'تعلم أساسيات إدارة الأعمال من الصفر إلى الاحتراف',
      category: 'إدارة أعمال',
      instructor: 'أحمد محمد',
      totalLectures: 45,
      totalDuration: 1200,
      enrolledStudents: 1250,
      rating: 4.8,
    },
    2: {
      id: 2,
      title: 'البرمجة للمبتدئين',
      description: 'ابدأ رحلتك في عالم البرمجة مع هذا الكورس الشامل',
      category: 'برمجة',
      instructor: 'سارة علي',
      totalLectures: 60,
      totalDuration: 1800,
      enrolledStudents: 3200,
      rating: 4.9,
    },
    3: {
      id: 3,
      title: 'التسويق الرقمي المتقدم',
      description: 'أتقن فنون التسويق الرقمي ووسائل التواصل الاجتماعي',
      category: 'تسويق',
      instructor: 'محمد حسن',
      totalLectures: 35,
      totalDuration: 900,
      enrolledStudents: 2100,
      rating: 4.7,
    },
    4: {
      id: 4,
      title: 'التصميم الجرافيكي',
      description: 'تعلم التصميم الجرافيكي باستخدام أحدث الأدوات',
      category: 'تصميم',
      instructor: 'فاطمة أحمد',
      totalLectures: 50,
      totalDuration: 1500,
      enrolledStudents: 1800,
      rating: 4.6,
    },
    5: {
      id: 5,
      title: 'الذكاء الاصطناعي',
      description: 'مقدمة شاملة في الذكاء الاصطناعي وتعلم الآلة',
      category: 'تقنية',
      instructor: 'خالد إبراهيم',
      totalLectures: 40,
      totalDuration: 1100,
      enrolledStudents: 950,
      rating: 4.9,
    },
    6: {
      id: 6,
      title: 'المحاسبة المالية',
      description: 'أساسيات المحاسبة المالية للمحترفين',
      category: 'مالية',
      instructor: 'نورا سعيد',
      totalLectures: 30,
      totalDuration: 800,
      enrolledStudents: 1400,
      rating: 4.5,
    },
  };

  const baseCourse = courses[courseId];
  if (!baseCourse) return null;

  // Generate sections and lectures
  const sections: Section[] = [
    {
      id: 1,
      title: 'المقدمة والأساسيات',
      lectures: [
        { id: 1, title: 'مقدمة الكورس', duration: 15, isCompleted: true, isLocked: false, type: 'video' },
        { id: 2, title: 'المفاهيم الأساسية', duration: 25, isCompleted: true, isLocked: false, type: 'video' },
        { id: 3, title: 'تمارين تطبيقية', duration: 20, isCompleted: false, isLocked: false, type: 'assignment' },
        { id: 4, title: 'اختبار الفصل الأول', duration: 30, isCompleted: false, isLocked: false, type: 'quiz' },
      ],
    },
    {
      id: 2,
      title: 'المستوى المتوسط',
      lectures: [
        { id: 5, title: 'المفاهيم المتوسطة', duration: 30, isCompleted: false, isLocked: false, type: 'video' },
        { id: 6, title: 'التطبيق العملي', duration: 45, isCompleted: false, isLocked: false, type: 'video' },
        { id: 7, title: 'مشروع تطبيقي', duration: 60, isCompleted: false, isLocked: false, type: 'assignment' },
        { id: 8, title: 'اختبار الفصل الثاني', duration: 30, isCompleted: false, isLocked: false, type: 'quiz' },
      ],
    },
    {
      id: 3,
      title: 'المستوى المتقدم',
      lectures: [
        { id: 9, title: 'المفاهيم المتقدمة', duration: 40, isCompleted: false, isLocked: true, type: 'video' },
        { id: 10, title: 'حالات دراسية', duration: 50, isCompleted: false, isLocked: true, type: 'video' },
        { id: 11, title: 'مشروع نهائي', duration: 90, isCompleted: false, isLocked: true, type: 'assignment' },
        { id: 12, title: 'الامتحان النهائي', duration: 60, isCompleted: false, isLocked: true, type: 'quiz' },
      ],
    },
  ];

  return {
    ...baseCourse,
    sections,
  };
};

export default function GeneralCourseDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const courseId = useMemo(() => {
    if (!id) return null;
    return Array.isArray(id) ? parseInt(id[0]) : parseInt(id);
  }, [id]);

  const [courseData, setCourseData] = useState<CourseDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Record<number, boolean>>({});

  React.useEffect(() => {
    if (courseId) {
      // Simulate API call
      setTimeout(() => {
        const data = generateMockCourseDetails(courseId);
        setCourseData(data);
        setLoading(false);
        // Expand first section by default
        if (data?.sections[0]) {
          setExpandedSections({ [data.sections[0].id]: true });
        }
      }, 500);
    }
  }, [courseId]);

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
    }, 1000);
  };

  const toggleSection = (sectionId: number) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  const formatDuration = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}:${mins.toString().padStart(2, '0')}`;
    }
    return `${mins} دقيقة`;
  };

  const getProgressStats = () => {
    if (!courseData) return { completed: 0, total: 0, percentage: 0 };
    let completed = 0;
    let total = 0;
    courseData.sections.forEach((section) => {
      section.lectures.forEach((lecture) => {
        total++;
        if (lecture.isCompleted) completed++;
      });
    });
    return {
      completed,
      total,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  };

  const getCategoryColor = (category: string): string => {
    const colors: Record<string, string> = {
      'إدارة أعمال': '#1E88E5',
      'برمجة': '#8B5CF6',
      'تسويق': '#F59E0B',
      'تصميم': '#EC4899',
      'تقنية': '#10B981',
      'مالية': '#EF4444',
    };
    return colors[category] || '#64748B';
  };

  const getLectureIcon = (type: string) => {
    switch (type) {
      case 'video':
        return 'play-circle-filled';
      case 'assignment':
        return 'assignment';
      case 'quiz':
        return 'quiz';
      default:
        return 'play-circle-filled';
    }
  };

  const getLectureColor = (type: string) => {
    switch (type) {
      case 'video':
        return '#1E88E5';
      case 'assignment':
        return '#F59E0B';
      case 'quiz':
        return '#8B5CF6';
      default:
        return '#64748B';
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1E88E5" />
        <Text style={styles.loadingText}>جاري تحميل تفاصيل الكورس...</Text>
      </View>
    );
  }

  if (!courseData) {
    return (
      <View style={styles.errorContainer}>
        <MaterialIcons name="error-outline" size={64} color="#EF4444" />
        <Text style={styles.errorText}>الكورس غير موجود</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>رجوع</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const progress = getProgressStats();
  const categoryColor = getCategoryColor(courseData.category);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#1E88E5" />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
      

        {/* Hero Section */}
        <View style={styles.heroSection}>
      
          <View style={styles.heroContent}>
            <Text style={styles.heroTitle}>{courseData.title}</Text>
            <Text style={styles.heroDescription}>{courseData.description}</Text>
            <View style={styles.heroMeta}>
              <View style={styles.metaItem}>
                <MaterialIcons name="person" size={18} color="#64748B" />
                <Text style={styles.metaText}>{courseData.instructor}</Text>
              </View>
              <View style={styles.metaItem}>
                <MaterialIcons name="star" size={18} color="#F59E0B" />
                <Text style={styles.metaText}>{courseData.rating}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Progress Card */}
        <View style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressTitle}>تقدمك في الكورس</Text>
            <Text style={styles.progressPercentage}>{progress.percentage}%</Text>
          </View>
          <View style={styles.progressBarContainer}>
            <View style={[styles.progressBar, { width: `${progress.percentage}%`, backgroundColor: categoryColor }]} />
          </View>
          <View style={styles.progressStats}>
            <View style={styles.progressStatItem}>
              <MaterialIcons name="check-circle" size={20} color="#10B981" />
              <Text style={styles.progressStatText}>
                {progress.completed} منجز
              </Text>
            </View>
            <View style={styles.progressStatItem}>
              <MaterialIcons name="schedule" size={20} color="#64748B" />
              <Text style={styles.progressStatText}>
                {progress.total - progress.completed} متبقي
              </Text>
            </View>
          </View>
        </View>

        {/* Course Content */}
        <View style={styles.contentSection}>
          <Text style={styles.sectionTitle}>محتوى الكورس</Text>
          <Text style={styles.sectionSubtitle}>
            {courseData.totalLectures} محاضرة • {formatDuration(courseData.totalDuration)}
          </Text>

          {courseData.sections.map((section) => {
            const isExpanded = expandedSections[section.id] || false;
            const sectionProgress = section.lectures.filter((l) => l.isCompleted).length;
            const sectionTotal = section.lectures.length;
            const sectionPercentage = sectionTotal > 0 ? Math.round((sectionProgress / sectionTotal) * 100) : 0;

            return (
              <View key={section.id} style={styles.sectionCard}>
                <TouchableOpacity
                  style={styles.sectionHeader}
                  onPress={() => toggleSection(section.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.sectionHeaderLeft}>
                    <View style={[styles.sectionIcon, { backgroundColor: categoryColor + '20' }]}>
                      <MaterialIcons name="folder" size={24} color={categoryColor} />
                    </View>
                    <View style={styles.sectionHeaderText}>
                      <Text style={styles.sectionCardTitle}>{section.title}</Text>
                      <Text style={styles.sectionCardSubtitle}>
                        {sectionTotal} محاضرة • {sectionPercentage}% مكتمل
                      </Text>
                    </View>
                  </View>
                  <MaterialIcons
                    name={isExpanded ? 'expand-less' : 'expand-more'}
                    size={28}
                    color="#64748B"
                  />
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.lecturesList}>
                    {section.lectures.map((lecture, index) => {
                      const lectureColor = getLectureColor(lecture.type);
                      return (
                        <TouchableOpacity
                          key={lecture.id}
                          style={[
                            styles.lectureItem,
                            lecture.isLocked && styles.lectureItemLocked,
                          ]}
                          disabled={lecture.isLocked}
                          activeOpacity={0.7}
                        >
                          <View style={styles.lectureItemLeft}>
                            <View style={[styles.lectureIcon, { backgroundColor: lectureColor + '20' }]}>
                              <MaterialIcons
                                name={getLectureIcon(lecture.type)}
                                size={20}
                                color={lectureColor}
                              />
                            </View>
                            <View style={styles.lectureContent}>
                              <Text style={styles.lectureTitle}>{lecture.title}</Text>
                              <Text style={styles.lectureDuration}>{formatDuration(lecture.duration)}</Text>
                            </View>
                          </View>
                          <View style={styles.lectureItemRight}>
                            {lecture.isCompleted ? (
                              <View style={styles.completedBadge}>
                                <MaterialIcons name="check-circle" size={24} color="#10B981" />
                              </View>
                            ) : lecture.isLocked ? (
                              <MaterialIcons name="lock" size={24} color="#94A3B8" />
                            ) : (
                              <MaterialIcons name="play-circle-outline" size={24} color={lectureColor} />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  loadingText: {
    fontSize: 16,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 20,
  },
  errorText: {
    fontSize: 18,
    color: '#EF4444',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  backButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#1E88E5',
    borderRadius: 12,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  backIconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerContent: {
    flex: 1,
    alignItems: 'flex-end',
  },
  categoryBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  categoryBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  heroSection: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  heroImageContainer: {
    width: '100%',
    height: 200,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroImagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroContent: {
    padding: 20,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 8,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  heroDescription: {
    fontSize: 15,
    color: '#64748B',
    marginBottom: 16,
    textAlign: 'right',
    lineHeight: 22,
    fontFamily: Fonts?.arabic || undefined,
  },
  heroMeta: {
    flexDirection: 'row',
    gap: 16,
    flexWrap: 'wrap',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 14,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  progressCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 16,
    padding: 20,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  progressTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  progressPercentage: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E88E5',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressBar: {
    height: '100%',
    borderRadius: 4,
  },
  progressStats: {
    flexDirection: 'row',
    gap: 20,
  },
  progressStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressStatText: {
    fontSize: 14,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  contentSection: {
    marginHorizontal: 16,
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 6,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#64748B',
    marginBottom: 16,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  sectionIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionHeaderText: {
    flex: 1,
  },
  sectionCardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  sectionCardSubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  lecturesList: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  lectureItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  lectureItemLocked: {
    opacity: 0.6,
    backgroundColor: '#F1F5F9',
  },
  lectureItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  lectureIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lectureContent: {
    flex: 1,
  },
  lectureTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  lectureDuration: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  lectureItemRight: {
    marginLeft: 12,
  },
  completedBadge: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

