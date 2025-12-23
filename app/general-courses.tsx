import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';

export const options = {
  headerShown: false,
};

interface GeneralCourse {
  id: number;
  title: string;
  description: string;
  category: string;
  price: number;
  image?: string;
  created_by: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  is_enrolled: boolean;
  status: string; // "locked" or "unlocked"
}

interface ApiResponse {
  success: boolean;
  courses: GeneralCourse[];
  total: number;
  filter: string;
}


export default function GeneralCoursesScreen() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [courses, setCourses] = useState<GeneralCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCourses = async () => {
    try {
      setError(null);
      const response = await baseUrl.get<ApiResponse>('/api/general-courses/available');
      
      if (response.data.success && response.data.courses) {
        setCourses(response.data.courses);
      } else {
        setError('فشل في جلب الكورسات');
      }
    } catch (err: any) {
      console.error('Error fetching courses:', err);
      setError(err?.response?.data?.message || 'حدث خطأ أثناء جلب الكورسات');
      setCourses([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchCourses();
  };

  const handlePurchaseCourse = (courseId: number) => {
    // TODO: Implement purchase logic
    console.log('Purchase course:', courseId);
    // You can navigate to a purchase page or show a modal
    // router.push(`/purchase-course/${courseId}` as never);
  };

  const getCategoryColor = (category: string): string => {
    const colors: Record<string, string> = {
      'برمجة': '#8B5CF6',
      'لغات': '#1E88E5',
      'إدارة وتسويق': '#F59E0B',
      'بيزنس': '#10B981',
      'مهارات متنوعة': '#EC4899',
      'إدارة أعمال': '#1E88E5',
      'تسويق': '#F59E0B',
      'تصميم': '#EC4899',
      'تقنية': '#10B981',
      'مالية': '#EF4444',
    };
    return colors[category] || '#64748B';
  };

  const renderCourseCard = (course: GeneralCourse) => {
    const categoryColor = getCategoryColor(course.category);
    const { width } = Dimensions.get('window');
    const cardWidth = width - 32;

    return (
      <TouchableOpacity
        key={course.id}
        style={[styles.courseCard, { width: cardWidth }]}
        onPress={() => {
          // Only navigate if enrolled, otherwise do nothing (purchase button handles it)
          if (course.is_enrolled) {
            router.push(`/general-course/${course.id}` as never);
          }
        }}
        activeOpacity={0.8}
      >
        <View style={[styles.courseImageContainer, { backgroundColor: categoryColor + '20' }]}>
          {course.image ? (
            <Image source={{ uri: course.image }} style={styles.courseImage} contentFit="cover" />
          ) : (
            <View style={[styles.courseImagePlaceholder, { backgroundColor: categoryColor }]}>
              <MaterialIcons name="school" size={48} color="#FFFFFF" />
            </View>
          )}
          <View style={[styles.categoryBadge, { backgroundColor: categoryColor }]}>
            <Text style={styles.categoryBadgeText}>{course.category}</Text>
          </View>
        </View>

        <View style={styles.courseContent}>
          <Text style={styles.courseTitle} numberOfLines={2}>
            {course.title}
          </Text>
          <Text style={styles.courseDescription} numberOfLines={2}>
            {course.description}
          </Text>

          <View style={styles.courseMeta}>
            <View style={styles.metaItem}>
              <MaterialIcons name="person" size={16} color="#64748B" />
              <Text style={styles.metaText}>{course.created_by_name}</Text>
            </View>
          </View>

          <View style={styles.courseFooter}>
            {course.status === 'locked' && !course.is_enrolled ? (
              <TouchableOpacity
                style={[styles.actionButton, { backgroundColor: categoryColor }]}
                onPress={() => handlePurchaseCourse(course.id)}
                activeOpacity={0.8}
              >
                <MaterialIcons name="shopping-cart" size={20} color="#FFFFFF" />
                <Text style={styles.actionButtonText}>شراء الكورس</Text>
                {course.price && (
                  <Text style={styles.priceInButton}> - {course.price.toFixed(2)} ج.م</Text>
                )}
              </TouchableOpacity>
            ) : course.is_enrolled ? (
              <TouchableOpacity
                style={[styles.actionButton, { backgroundColor: '#10B981' }]}
                onPress={() => router.push(`/general-course/${course.id}` as never)}
                activeOpacity={0.8}
              >
                <MaterialIcons name="play-circle-filled" size={20} color="#FFFFFF" />
                <Text style={styles.actionButtonText}>دخول للكورس</Text>
              </TouchableOpacity>
            ) : (
              course.price && (
                <View style={[styles.priceBadge, { backgroundColor: categoryColor }]}>
                  <Text style={styles.priceText}>{course.price.toFixed(2)} ج.م</Text>
                </View>
              )
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1E88E5" />
          <Text style={styles.loadingText}>جاري تحميل الكورسات...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.errorContainer}>
          <MaterialIcons name="error-outline" size={64} color="#EF4444" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchCourses}>
            <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#1E88E5" />}
        showsVerticalScrollIndicator={false}
      >
        {courses.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="menu-book" size={64} color="#94A3B8" />
            <Text style={styles.emptyText}>لا توجد كورسات متاحة حالياً</Text>
          </View>
        ) : (
          <View style={styles.coursesGrid}>
            {courses.map(renderCourseCard)}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  headerIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#BBDEFB',
  },
  headerText: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  coursesGrid: {
    gap: 16,
  },
  courseCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  courseImageContainer: {
    width: '100%',
    height: 180,
    position: 'relative',
    overflow: 'hidden',
  },
  courseImage: {
    width: '100%',
    height: '100%',
  },
  courseImagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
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
  courseContent: {
    padding: 16,
  },
  courseTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 8,
    textAlign: 'right',
    lineHeight: 24,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  courseDescription: {
    fontSize: 14,
    color: '#64748B',
    marginBottom: 12,
    textAlign: 'right',
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  courseMeta: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 13,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  courseFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  studentsText: {
    fontSize: 13,
    color: '#94A3B8',
    fontFamily: Fonts?.arabic || undefined,
  },
  priceBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  priceText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
    flex: 1,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  priceInButton: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.9,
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
    padding: 32,
    gap: 16,
  },
  errorText: {
    fontSize: 16,
    color: '#EF4444',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    backgroundColor: '#1E88E5',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    minHeight: 400,
  },
  emptyText: {
    fontSize: 18,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
});

