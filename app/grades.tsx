import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

interface ExamGrade {
  exam_id: number;
  exam_title: string;
  exam_type?: 'course' | 'lecture';
  course_title?: string;
  total_grade?: number;
  student_grade?: number;
  status?: 'submitted' | 'pending' | string;
  passed?: boolean;
  submitted_at?: string | null;
}

export const options = {
  headerShown: false,
};

export default function GradesScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme] as any;

  const [exams, setExams] = useState<ExamGrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchGrades = useCallback(
    async (withSpinner = true) => {
      try {
        if (withSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setError(null);
        const token = await storage.getItem('token');
        const response = await baseUrl.get<{ exams?: ExamGrade[] }>('api/course/my-exam-grades', {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        setExams(response.data?.exams ?? []);
      } catch (err: any) {
        console.error('Error fetching grades:', err);
        setError(err?.response?.data?.message || 'حدث خطأ أثناء تحميل الدرجات.');
      } finally {
        if (withSpinner) {
          setLoading(false);
        } else {
          setRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    fetchGrades();
  }, [fetchGrades]);

  const submittedExams = useMemo(() => exams.filter((exam) => exam.status === 'submitted'), [exams]);
  const passedCount = useMemo(() => submittedExams.filter((exam) => exam.passed).length, [submittedExams]);
  const averageGrade = useMemo(() => {
    if (!submittedExams.length) return 0;
    const total = submittedExams.reduce((sum, exam) => sum + (exam.student_grade ?? 0), 0);
    return Math.round(total / submittedExams.length);
  }, [submittedExams]);

  const onRefresh = () => fetchGrades(false);

  const formatDate = (value?: string | null) => {
    if (!value) return 'لم يتم التسليم';
    try {
      return new Date(value).toLocaleString('ar-EG', {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        day: 'numeric',
        month: 'numeric',
      });
    } catch {
      return value;
    }
  };

  const handleStartExam = (exam: ExamGrade) => {
    if (exam.status === 'submitted') return;
    if (exam.exam_type === 'course') {
      Alert.alert('امتحان الكورس', 'سيتم فتح امتحانات الكورس قريباً.');
      return;
    }
    router.push(`/exam/${exam.exam_id}` as never);
  };

  const renderLoading = () => (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={[styles.centerText, { color: colors.secondary }]}>جاري تحميل الدرجات...</Text>
    </View>
  );

  const renderError = () => (
    <View style={styles.center}>
      <MaterialIcons name="error-outline" size={48} color={colors.error} />
      <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
      <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={() => fetchGrades()}>
        <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
      </TouchableOpacity>
    </View>
  );

  const renderEmptyState = () => (
    <View style={[styles.emptyState, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
      <MaterialIcons name="hourglass-empty" size={52} color={colors.secondary} />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد نتائج حتى الآن</Text>
      <Text style={[styles.emptySubtitle, { color: colors.secondary }]}>ابدأ بالاشتراك في كورساتك وأكمل الامتحانات لعرض النتائج هنا.</Text>
    </View>
  );

  const renderExamCard = (exam: ExamGrade, index: number) => {
    const isSubmitted = exam.status === 'submitted';
    const isPassed = !!exam.passed;
    const gradientColors: [string, string] = isSubmitted
      ? isPassed
        ? colorScheme === 'dark' 
          ? [colors.surfaceVariant, colors.cardBackground]
          : ['#ECFDF5', '#FFFFFF']
        : colorScheme === 'dark'
          ? [colors.surfaceVariant, colors.cardBackground]
          : ['#FEF2F2', '#FFFFFF']
      : colorScheme === 'dark'
        ? [colors.surfaceVariant, colors.cardBackground]
        : ['#E3F2FD', '#FFFFFF'];

    const scorePercentage =
      isSubmitted && exam.total_grade ? Math.min(100, Math.round(((exam.student_grade ?? 0) / exam.total_grade) * 100)) : 0;

    return (
      <View key={`${exam.exam_id}-${index}`} style={styles.examCardWrapper}>
        <LinearGradient colors={gradientColors} style={[styles.examCard, { backgroundColor: colors.cardBackground }]}>
          <View style={styles.examCardHeader}>
            <View style={[styles.examIconWrapper, { backgroundColor: colors.surfaceVariant }]}>
              <MaterialIcons
                name={exam.exam_type === 'course' ? 'school' : 'quiz'}
                size={24}
                color={exam.exam_type === 'course' ? '#7C3AED' : colors.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.examTitle, { color: colors.text }]}>{exam.exam_title}</Text>
              <Text style={[styles.examCourse, { color: colors.secondary }]}>{exam.course_title || 'كورساتي'}</Text>
            </View>
            <View style={[
              styles.typeBadge, 
              { backgroundColor: exam.exam_type === 'course' 
                ? (colorScheme === 'dark' ? colors.surfaceVariant : '#F3E8FF')
                : (colorScheme === 'dark' ? colors.surfaceVariant : '#DBEAFE')
              }
            ]}>
              <Text style={[styles.typeBadgeText, { color: colors.primary }]}>{exam.exam_type === 'course' ? 'امتحان شامل' : 'امتحان محاضرة'}</Text>
            </View>
          </View>

          <View style={styles.examStatsRow}>
            <View style={[styles.statPill, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
              <MaterialIcons name="star-rate" size={18} color="#F59E0B" />
              <Text style={[styles.statLabel, { color: colors.secondary }]}>الدرجة الكلية</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>{exam.total_grade ?? '--'}</Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
              <MaterialIcons name="schedule" size={18} color={colors.primary} />
              <Text style={[styles.statLabel, { color: colors.secondary }]}>آخر تحديث</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>{formatDate(exam.submitted_at)}</Text>
            </View>
            <View
              style={[
                styles.statusPill,
                isSubmitted 
                  ? (isPassed 
                      ? { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#DCFCE7' }
                      : { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' })
                  : { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF3C7' }
              ]}
            >
              <Text style={[styles.statusText, { color: colors.text }]}>
                {isSubmitted ? (isPassed ? 'تم النجاح' : 'تم التسليم') : 'لم يتم التسليم'}
              </Text>
            </View>
          </View>

          <View style={styles.examFooter}>
            {isSubmitted ? (
              <View style={[styles.scoreCircle, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                <Text style={[styles.scoreCircleValue, { color: colors.text }]}>{exam.student_grade ?? '--'}</Text>
                <Text style={[styles.scoreCircleLabel, { color: colors.secondary }]}>من {exam.total_grade ?? '--'}</Text>
                <View style={[styles.scoreProgress, { width: `${scorePercentage}%`, backgroundColor: colors.primary }]} />
              </View>
            ) : (
              <View style={[styles.pendingInfo, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EFF6FF', borderColor: colors.cardBorder }]}>
                <MaterialIcons name="info-outline" size={20} color={colors.primary} />
                <Text style={[styles.pendingText, { color: colors.primary }]}>لم تُسلم الامتحان بعد. اضغط للبدء الآن.</Text>
              </View>
            )}

            <TouchableOpacity
              style={[
                styles.examButton, 
                { backgroundColor: colors.primary },
                isSubmitted && { backgroundColor: colors.surfaceVariant, opacity: 0.6 }
              ]}
              onPress={() => handleStartExam(exam)}
              disabled={isSubmitted}
            >
              <Text style={styles.examButtonText}>
                {isSubmitted ? 'تم التسليم' : exam.exam_type === 'course' ? 'قريباً' : 'ابدأ الامتحان'}
              </Text>
              {!isSubmitted && exam.exam_type !== 'course' ? (
                <MaterialIcons name="chevron-left" size={18} color="#FFFFFF" />
              ) : null}
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          renderLoading()
        ) : error ? (
          renderError()
        ) : (
          <>
            <LinearGradient colors={[colors.primary, colors.primary]} style={styles.heroCard}>
              <View style={styles.heroContent}>
                <View style={styles.heroTextWrapper}>
                  <Text style={styles.heroTitle}>لوحة درجاتك</Text>
                  <Text style={styles.heroSubtitle}>تابع تطورك واطّلع على آخر نتائج الامتحانات</Text>
                </View>
                <View style={styles.heroStatsRow}>
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>امتحانات منتهية</Text>
                    <Text style={styles.heroStatValue}>{submittedExams.length}</Text>
                  </View>
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>عدد النجاح</Text>
                    <Text style={styles.heroStatValue}>{passedCount}</Text>
                  </View>
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>متوسط الدرجة</Text>
                    <Text style={styles.heroStatValue}>{averageGrade || '--'}</Text>
                  </View>
                </View>
              </View>
            </LinearGradient>

            <Text style={[styles.sectionTitle, { color: colors.text }]}>نتائج الامتحانات</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>كل الامتحانات المرتبطة بكورساتك النشطة</Text>

            {!exams.length ? renderEmptyState() : exams.map(renderExamCard)}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 32,
    paddingTop: 16,
  },
  center: {
    marginTop: 120,
    alignItems: 'center',
  },
  centerText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 16,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyState: {
    marginTop: 60,
    alignItems: 'center',
    padding: 24,
    borderRadius: 24,
    borderWidth: 1,
  },
  emptyTitle: {
    marginTop: 16,
    fontSize: 20,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptySubtitle: {
    marginTop: 6,
    fontSize: 14,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  heroCard: {
    borderRadius: 30,
    padding: 20,
    marginBottom: 20,
  },
  heroContent: {
    gap: 16,
  },
  heroTextWrapper: {
    gap: 6,
  },
  heroTitle: {
    fontSize: 24,
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  heroSubtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.85)',
    fontFamily: Fonts?.arabic || undefined,
  },
  heroStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroStat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    padding: 16,
    marginHorizontal: 4,
  },
  heroStatLabel: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
    marginBottom: 6,
    fontFamily: Fonts?.arabic || undefined,
  },
  heroStatValue: {
    fontSize: 20,
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  sectionSubtitle: {
    marginTop: 4,
    fontSize: 14,
    marginBottom: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  examCardWrapper: {
    marginBottom: 18,
  },
  examCard: {
    borderRadius: 28,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  examCardHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  examIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 1,
  },
  examTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examCourse: {
    fontSize: 14,
    textAlign: 'right',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  typeBadge: {
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  typeBadgeText: {
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  examStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  statLabel: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  statusPill: {
    flex: 1,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  statusText: {
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  scoreCircle: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  scoreCircleValue: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  scoreCircleLabel: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  scoreProgress: {
    marginTop: 12,
    height: 6,
    borderRadius: 999,
  },
  pendingInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  pendingText: {
    flex: 1,
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  examButton: {
    minWidth: 120,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  examButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
});