import AsyncStorage from '@react-native-async-storage/async-storage';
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

import { Fonts } from '@/constants/theme';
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
        const token = await AsyncStorage.getItem('token');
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
      <ActivityIndicator size="large" color="#1E88E5" />
      <Text style={styles.centerText}>جاري تحميل الدرجات...</Text>
    </View>
  );

  const renderError = () => (
    <View style={styles.center}>
      <MaterialIcons name="error-outline" size={48} color="#EF4444" />
      <Text style={styles.errorText}>{error}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={() => fetchGrades()}>
        <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
      </TouchableOpacity>
    </View>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <MaterialIcons name="hourglass-empty" size={52} color="#94A3B8" />
      <Text style={styles.emptyTitle}>لا توجد نتائج حتى الآن</Text>
      <Text style={styles.emptySubtitle}>ابدأ بالاشتراك في كورساتك وأكمل الامتحانات لعرض النتائج هنا.</Text>
    </View>
  );

  const renderExamCard = (exam: ExamGrade, index: number) => {
    const isSubmitted = exam.status === 'submitted';
    const isPassed = !!exam.passed;
    const gradientColors = isSubmitted
      ? isPassed
        ? ['#ECFDF5', '#FFFFFF']
        : ['#FEF2F2', '#FFFFFF']
      : ['#E3F2FD', '#FFFFFF'];

    const scorePercentage =
      isSubmitted && exam.total_grade ? Math.min(100, Math.round(((exam.student_grade ?? 0) / exam.total_grade) * 100)) : 0;

    return (
      <View key={`${exam.exam_id}-${index}`} style={styles.examCardWrapper}>
        <LinearGradient colors={gradientColors} style={styles.examCard}>
          <View style={styles.examCardHeader}>
            <View style={styles.examIconWrapper}>
              <MaterialIcons
                name={exam.exam_type === 'course' ? 'school' : 'quiz'}
                size={24}
                color={exam.exam_type === 'course' ? '#7C3AED' : '#1E88E5'}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.examTitle}>{exam.exam_title}</Text>
              <Text style={styles.examCourse}>{exam.course_title || 'كورساتي'}</Text>
            </View>
            <View style={[styles.typeBadge, exam.exam_type === 'course' ? styles.courseBadge : styles.lectureBadge]}>
              <Text style={styles.typeBadgeText}>{exam.exam_type === 'course' ? 'امتحان شامل' : 'امتحان محاضرة'}</Text>
            </View>
          </View>

          <View style={styles.examStatsRow}>
            <View style={styles.statPill}>
              <MaterialIcons name="star-rate" size={18} color="#F59E0B" />
              <Text style={styles.statLabel}>الدرجة الكلية</Text>
              <Text style={styles.statValue}>{exam.total_grade ?? '--'}</Text>
            </View>
            <View style={styles.statPill}>
              <MaterialIcons name="schedule" size={18} color="#0EA5E9" />
              <Text style={styles.statLabel}>آخر تحديث</Text>
              <Text style={styles.statValue}>{formatDate(exam.submitted_at)}</Text>
            </View>
            <View
              style={[
                styles.statusPill,
                isSubmitted ? (isPassed ? styles.statusSuccess : styles.statusFail) : styles.statusPending,
              ]}
            >
              <Text style={styles.statusText}>
                {isSubmitted ? (isPassed ? 'تم النجاح' : 'تم التسليم') : 'لم يتم التسليم'}
              </Text>
            </View>
          </View>

          <View style={styles.examFooter}>
            {isSubmitted ? (
              <View style={styles.scoreCircle}>
                <Text style={styles.scoreCircleValue}>{exam.student_grade ?? '--'}</Text>
                <Text style={styles.scoreCircleLabel}>من {exam.total_grade ?? '--'}</Text>
                <View style={[styles.scoreProgress, { width: `${scorePercentage}%` }]} />
              </View>
            ) : (
              <View style={styles.pendingInfo}>
                <MaterialIcons name="info-outline" size={20} color="#0284C7" />
                <Text style={styles.pendingText}>لم تُسلم الامتحان بعد. اضغط للبدء الآن.</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.examButton, isSubmitted && styles.examButtonDisabled]}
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
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#1E88E5" />}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          renderLoading()
        ) : error ? (
          renderError()
        ) : (
          <>
            <LinearGradient colors={['#1E88E5', '#2563EB']} style={styles.heroCard}>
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

            <Text style={styles.sectionTitle}>نتائج الامتحانات</Text>
            <Text style={styles.sectionSubtitle}>كل الامتحانات المرتبطة بكورساتك النشطة</Text>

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
    backgroundColor: '#F5F7FB',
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
    color: '#64748B',
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorText: {
    marginTop: 16,
    color: '#B91C1C',
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: '#1E88E5',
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
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    marginTop: 16,
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptySubtitle: {
    marginTop: 6,
    color: '#64748B',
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
    color: '#0F172A',
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  sectionSubtitle: {
    marginTop: 4,
    color: '#94A3B8',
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
    backgroundColor: '#FFFFFF',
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
    backgroundColor: '#FFFFFF',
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
    color: '#0F172A',
    fontWeight: 'bold',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examCourse: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'right',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  typeBadge: {
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  courseBadge: {
    backgroundColor: '#F3E8FF',
  },
  lectureBadge: {
    backgroundColor: '#DBEAFE',
  },
  typeBadgeText: {
    fontSize: 12,
    color: '#1E3A8A',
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
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statLabel: {
    fontSize: 13,
    color: '#475569',
    fontFamily: Fonts?.arabic || undefined,
  },
  statValue: {
    fontSize: 14,
    color: '#0F172A',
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
  statusSuccess: {
    backgroundColor: '#DCFCE7',
  },
  statusFail: {
    backgroundColor: '#FEE2E2',
  },
  statusPending: {
    backgroundColor: '#FEF3C7',
  },
  statusText: {
    color: '#0F172A',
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
    borderColor: '#E2E8F0',
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  scoreCircleValue: {
    fontSize: 24,
    color: '#0F172A',
    fontWeight: 'bold',
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  scoreCircleLabel: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  scoreProgress: {
    marginTop: 12,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#1E88E5',
  },
  pendingInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  pendingText: {
    flex: 1,
    color: '#0369A1',
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  examButton: {
    minWidth: 120,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 18,
    backgroundColor: '#1E88E5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  examButtonDisabled: {
    backgroundColor: '#CBD5F5',
  },
  examButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
});