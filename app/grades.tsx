import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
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
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface ExamGrade {
  exam_id: number;
  exam_title: string;
  exam_type?: 'course' | 'lecture' | 'comprehensive' | 'course_exam';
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
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const [exams, setExams] = useState<ExamGrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchGrades = useCallback(
    async (withSpinner = true) => {
      try {
        if (withSpinner) setLoading(true);
        else setRefreshing(true);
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
        if (withSpinner) setLoading(false);
        else setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchGrades();
  }, [fetchGrades]);

  const submittedExams = useMemo(() => exams.filter((exam) => exam.status === 'submitted'), [exams]);
  const pendingExams = useMemo(() => exams.filter((exam) => exam.status !== 'submitted'), [exams]);
  const passedCount = useMemo(() => submittedExams.filter((exam) => exam.passed).length, [submittedExams]);
  const failedCount = useMemo(() => submittedExams.filter((exam) => !exam.passed).length, [submittedExams]);
  const averageGrade = useMemo(() => {
    if (!submittedExams.length) return 0;
    const total = submittedExams.reduce((sum, exam) => {
      const student = exam.student_grade ?? 0;
      const max = exam.total_grade ?? 100;
      return sum + (max > 0 ? (student / max) * 100 : 0);
    }, 0);
    return Math.round(total / submittedExams.length);
  }, [submittedExams]);

  const onRefresh = () => fetchGrades(false);

  const formatDate = (value?: string | null) => {
    if (!value) return '---';
    try {
      return new Date(value).toLocaleDateString('ar-EG', {
        month: 'short',
        day: 'numeric',
      });
    } catch { return value; }
  };

  const handleStartExam = (exam: ExamGrade) => {
    if (exam.status === 'submitted') return;
    router.push(`/exam/${exam.exam_id}` as never);
  };

  // --- Components ---

  const StatCard = ({ label, value, icon, gradient, delay }: any) => (
    <View style={[styles.statCard, { backgroundColor: colors.cardBackground }]}>
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={styles.statIconBox}
      >
        <MaterialIcons name={icon} size={20} color="white" />
      </LinearGradient>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.secondary }]}>{label}</Text>
    </View>
  );

  const renderExamTicket = (exam: ExamGrade, index: number) => {
    const isSubmitted = exam.status === 'submitted';
    const isPassed = !!exam.passed;
    const studentGrade = exam.student_grade ?? 0;
    const totalGrade = exam.total_grade ?? 100;
    const percentage = isSubmitted && totalGrade ? Math.round((studentGrade / totalGrade) * 100) : 0;

    // Card Styles
    const ticketColor = isSubmitted
      ? isPassed ? ['#10B981', '#34D399'] : ['#EF4444', '#F87171']
      : ['#3B82F6', '#60A5FA'];

    const statusIcon = isSubmitted
      ? isPassed ? 'verified' : 'cancel'
      : 'schedule';

    const getExamTypeLabel = (type?: string) => {
      switch (type) {
        case 'comprehensive': return 'امتحان شامل';
        case 'lecture': return 'امتحان محاضرة';
        case 'course_exam': return 'امتحان كورس';
        case 'course': return 'امتحان شامل'; // Legacy fallback
        default: return 'امتحان';
      }
    };

    return (
      <TouchableOpacity
        key={exam.exam_id}
        activeOpacity={0.9}
        style={[styles.ticketContainer, { backgroundColor: colors.cardBackground }]}
        onPress={() => !isSubmitted && handleStartExam(exam)}
      >
        {/* Left Stub (Grade) */}
        <LinearGradient
          colors={ticketColor}
          style={styles.ticketStub}
        >
          {isSubmitted ? (
            <>
              <Text style={styles.ticketGrade}>{percentage}%</Text>
              <Text style={styles.ticketGradeLabel}>{isPassed ? 'ناجح' : 'راسب'}</Text>
            </>
          ) : (
            <MaterialIcons name="play-arrow" size={32} color="white" />
          )}
          {/* Decorative Circles (Punch holes) */}
          <View style={[styles.punchHole, styles.punchTop, { backgroundColor: colors.background }]} />
          <View style={[styles.punchHole, styles.punchBottom, { backgroundColor: colors.background }]} />
        </LinearGradient>

        {/* Dotted Line */}
        <View style={styles.dottedLine}>
          {Array.from({ length: 15 }).map((_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: colors.secondary + '40' }]} />
          ))}
        </View>

        {/* Right Content */}
        <View style={styles.ticketContent}>
          <View style={styles.ticketHeader}>
            <Text style={[styles.ticketTitle, { color: colors.text }]} numberOfLines={1}>{exam.exam_title}</Text>
            <MaterialIcons name={statusIcon} size={18} color={ticketColor[0]} />
          </View>

          <Text style={[styles.ticketCourse, { color: colors.secondary }]} numberOfLines={1}>
            {exam.course_title || 'عام'} • {getExamTypeLabel(exam.exam_type)}
          </Text>

          <View style={styles.ticketFooter}>
            {isSubmitted ? (
              <View style={styles.scoreRow}>
                <Text style={[styles.scoreText, { color: colors.text }]}>{studentGrade} / {totalGrade}</Text>
                <Text style={[styles.dateText, { color: colors.secondary }]}>{formatDate(exam.submitted_at)}</Text>
              </View>
            ) : (
              <View style={styles.actionRow}>
                <Text style={[styles.statusText, { color: '#3B82F6' }]}>جاهز للبدء</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>

      {/* 1. Performance Hub - Hero Section */}
      <View style={styles.heroContainer}>
        <LinearGradient
          colors={['#4F46E5', '#6a97faff']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroGradient}
        >
          <View style={styles.heroContent}>
            <View>
              <Text style={styles.heroTitle}>لوحة الإنجازات 🏆</Text>
              <Text style={styles.heroSubtitle}>مستواك العام ممتاز، استمر!</Text>
            </View>
            {/* Circular Average */}
            <View style={styles.averageContainer}>
              <View style={styles.averageCircle}>
                <Text style={styles.averageValue}>{averageGrade}%</Text>
                <Text style={styles.averageLabel}>المعدل</Text>
              </View>
            </View>
          </View>
        </LinearGradient>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 50 }} />
        ) : (
          <>
            {/* 2. Insight Cards - Horizontal Scroll */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statsScroll} style={{ flexGrow: 0 }}>
              <StatCard
                label="إجمالي الامتحانات"
                value={exams.length}
                icon="assignment"
                gradient={['#3B82F6', '#2563EB']}
              />
              <StatCard
                label="الامتحانات المجتازة"
                value={passedCount}
                icon="check-circle"
                gradient={['#10B981', '#059669']}
              />
              <StatCard
                label="لم تنجح"
                value={failedCount}
                icon="cancel"
                gradient={['#EF4444', '#DC2626']}
              />
              <StatCard
                label="قيد الانتظار"
                value={pendingExams.length}
                icon="hourglass-empty"
                gradient={['#F59E0B', '#D97706']}
              />
            </ScrollView>

            {/* 3. Result Tickets */}
            <Text style={[styles.sectionTitle, { color: colors.text }]}>سجل النتائج</Text>

            <View style={styles.ticketsList}>
              {exams.length === 0 ? (
                <View style={styles.emptyState}>
                  <MaterialIcons name="receipt-long" size={64} color={colors.secondary + '40'} />
                  <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد امتحانات حتى الآن</Text>
                </View>
              ) : (
                exams.map((exam, i) => renderExamTicket(exam, i))
              )}
            </View>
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
  heroContainer: {
    height: 100,
    marginBottom: 20,
    borderRadius: 0,
    overflow: 'hidden',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    elevation: 10,
    shadowColor: '#4F46E5',
    shadowOpacity: 0.3,
    shadowRadius: 15,
  },
  heroGradient: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  heroContent: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 6,
    textAlign: 'right',
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    textAlign: 'right',
  },
  averageContainer: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  averageCircle: {
    alignItems: 'center',
  },
  averageValue: {
    color: 'white',
    fontSize: 26,
    fontWeight: 'bold',
  },
  averageLabel: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  statsScroll: {
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    width: 140,
    padding: 16,
    borderRadius: 20,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  statIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  statValue: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginHorizontal: 24,
    marginBottom: 16,
    textAlign: 'right',
  },
  ticketsList: {
    paddingHorizontal: 20,
    gap: 16,
  },
  ticketContainer: {
    flexDirection: 'row-reverse',
    borderRadius: 16,
    height: 110,
    overflow: 'hidden', // IMPORTANT for border radius
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
  },
  ticketStub: {
    width: 90,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ticketGrade: {
    color: 'white',
    fontSize: 22,
    fontWeight: 'bold',
  },
  ticketGradeLabel: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontWeight: '600',
  },
  punchHole: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    left: -10, // Half sticking out
    zIndex: 10,
  },
  punchTop: {
    top: -10,
  },
  punchBottom: {
    bottom: -10,
  },
  dottedLine: {
    width: 1,
    height: '80%',
    flexDirection: 'column',
    justifyContent: 'space-between',
    alignSelf: 'center',
    marginHorizontal: 2,
  },
  dot: {
    width: 2,
    height: 4,
    borderRadius: 1,
  },
  ticketContent: {
    flex: 1,
    padding: 16,
    justifyContent: 'space-between',
  },
  ticketHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'right',
    marginLeft: 8,
  },
  ticketCourse: {
    fontSize: 13,
    textAlign: 'right',
  },
  ticketFooter: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scoreRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    justifyContent: 'space-between',
  },
  scoreText: {
    fontSize: 14,
    fontWeight: '700',
  },
  dateText: {
    fontSize: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    marginTop: 40,
    gap: 10,
  },
  emptyText: {
    fontSize: 16,
  },
});
