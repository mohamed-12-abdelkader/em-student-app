import { TeacherInfoCard } from '@/components/teacher-info-card';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

interface TeacherDetailsResponse {
  teacher: any;
  courses: any[];
  common_grades: { id: number; name: string }[];
}

export default function TeacherDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<TeacherDetailsResponse | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [modalCourseId, setModalCourseId] = useState<number | null>(null);
  const [activateLoading, setActivateLoading] = useState(false);
  const [activationSuccessVisible, setActivationSuccessVisible] = useState(false);
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenWidth(window.width);
    });
    return () => subscription?.remove();
  }, []);

  // Calculate number of columns based on screen width
  const getColumnsCount = () => {
    if (screenWidth >= 768) return 2; // Tablets and larger
    return 1; // Phones
  };

  const columnsCount = getColumnsCount();
  const cardWidth: number = columnsCount > 1 
    ? (screenWidth - 32 - 20) / 2 // Subtract padding (16*2) and gap (20)
    : screenWidth - 32; // Full width minus padding

  useEffect(() => {
    const fetchDetails = async () => {
      if (!id) return;
      try {
        setLoading(true);
        setError(null);
        const response = await baseUrl.get(`api/student/teacher/${id}/details`);
        setData(response.data);
      } catch (err) {
        console.error('Error loading teacher details:', err);
        setError('حدث خطأ في تحميل بيانات المحاضر.');
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [id]);

  const filteredCourses = useMemo(() => {
    if (!data?.courses) return [];
    if (!searchTerm.trim()) return data.courses;
    const term = searchTerm.toLowerCase();
    return data.courses.filter(
      (course) =>
        course?.title?.toLowerCase().includes(term) ||
        course?.description?.toLowerCase().includes(term)
    );
  }, [data, searchTerm]);

  const handleActivateCourse = async () => {
    if (!activationCode.trim() || !modalCourseId) return;
    try {
      setActivateLoading(true);
      await baseUrl.post('api/course/activate', {
        code: activationCode.trim(),
        course_id: modalCourseId,
      });

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          courses: prev.courses.map((course) =>
            course.id === modalCourseId ? { ...course, is_enrolled: true } : course
          ),
        };
      });

      setActivationCode('');
      setModalCourseId(null);
      setActivationSuccessVisible(true);
    } catch (err: any) {
      console.error('Course activation error:', err);
      const message = err?.response?.data?.message || 'فشل تفعيل الكورس، حاول مجدداً.';
      Alert.alert('خطأ', message);
    } finally {
      setActivateLoading(false);
    }
  };

  const renderCourseCard = (course: any) => {
    const grade =
      data?.common_grades && data.common_grades.length > 0 ? data.common_grades[0].name : 'مرحلة دراسية';

    return (
      <View key={course.id} style={[styles.courseCard, { width: cardWidth }]}>
        <View style={styles.courseImageWrapper}>
          <Image
            source={{
              uri:
                course.avatar ||
                'https://via.placeholder.com/320x200/4fd1c5/ffffff?text=Course',
            }}
            style={styles.courseImage}
            contentFit="cover"
          />
          <View style={styles.courseBadgeRight}>
            <Text style={styles.courseBadgeText}>{grade}</Text>
          </View>
          <View
            style={[
              styles.courseBadgeLeft,
              { backgroundColor: course.is_enrolled ? '#22c55e' : '#f97316' },
            ]}
          >
            <Text style={styles.courseBadgeText}>{course.is_enrolled ? 'مشترك' : 'غير مشترك'}</Text>
          </View>
        </View>

        <View style={styles.courseBody}>
          <Text style={styles.courseTitle} numberOfLines={2}>
            {course.title}
          </Text>
          {course.description ? (
            <Text style={styles.courseDescription} numberOfLines={3}>
              {course.description}
            </Text>
          ) : null}

          <View style={styles.courseMeta}>
            <View style={styles.courseMetaItem}>
              <MaterialIcons name="ondemand-video" size={18} color="#2563eb" />
              <Text style={styles.courseMetaText}>كورس أونلاين</Text>
            </View>
            {course.price ? (
              <Text style={styles.coursePrice}>{course.price} جنيه</Text>
            ) : null}
          </View>
        </View>

        <TouchableOpacity
          style={[styles.courseCTA, course.is_enrolled && styles.courseCTAEnrolled]}
          onPress={() =>
            course.is_enrolled
              ? router.push(`/course/${course.id}` as never)
              : setModalCourseId(course.id)
          }
        >
          <Text style={styles.courseCTAText}>
            {course.is_enrolled ? 'دخول الكورس' : 'شراء الكورس'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderTeacherLoading = () => (
    <View style={styles.teacherLoadingScreen}>
      <View style={styles.teacherLoadingHero}>
        <View style={styles.teacherLoadingAvatar} />
        <View style={styles.teacherLoadingTexts}>
          <View style={styles.teacherLoadingLineWide} />
          <View style={styles.teacherLoadingLineShort} />
        </View>
      </View>
      {Array.from({ length: 3 }).map((_, index) => (
        <View key={index} style={styles.teacherLoadingCourseCard}>
          <View style={styles.teacherLoadingThumb} />
          <View style={styles.teacherLoadingCourseTexts}>
            <View style={styles.teacherLoadingLineWide} />
            <View style={styles.teacherLoadingLineMedium} />
            <View style={styles.teacherLoadingLineShort} />
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {loading ? (
          renderTeacherLoading()
        ) : error ? (
          <View style={styles.errorBox}>
            <MaterialIcons name="error-outline" size={48} color="#f87171" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : data?.teacher ? (
          <>
            <TeacherInfoCard teacher={data.teacher} courseCount={data.courses?.length || 0} />

            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <MaterialIcons name="movie-filter" size={22} color="#2563eb" />
                <Text style={styles.sectionTitle}>كل الكورسات المتاحة</Text>
              </View>
              <View style={styles.searchInputRow}>
                <MaterialIcons name="search" size={20} color="#94a3b8" />
                <TextInput
                  placeholder="ابحث عن كورس بالاسم أو الوصف..."
                  placeholderTextColor="#94a3b8"
                  style={styles.searchInput}
                  value={searchTerm}
                  onChangeText={setSearchTerm}
                />
              </View>
            </View>

            {filteredCourses.length > 0 ? (
              <View 
                style={[
                  styles.coursesGrid,
                  columnsCount > 1 && {
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'flex-start',
                  }
                ]}
              >
                {filteredCourses.map(renderCourseCard)}
              </View>
            ) : (
              <View style={styles.emptyCourses}>
                <MaterialIcons name="event-busy" size={48} color="#94a3b8" />
                <Text style={styles.emptyCoursesText}>لا يوجد كورسات الآن، سيتم إضافتها قريباً</Text>
              </View>
            )}
          </>
        ) : null}
      </ScrollView>

      <Modal transparent visible={modalCourseId !== null} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.activationCard}>
            <View style={styles.activationHeader}>
              <MaterialIcons name="qr-code-scanner" size={28} color="#1E88E5" />
              <Text style={styles.activationTitle}>تفعيل الكورس</Text>
            </View>
            <Text style={styles.activationSubtitle}>
              أدخل كود التفعيل الذي حصلت عليه من المحاضر لإضافة الكورس إلى حسابك.
            </Text>
            <TextInput
              placeholder="مثال: ABCD-1234"
              placeholderTextColor="#94A3B8"
              style={styles.activationInput}
              value={activationCode}
              onChangeText={setActivationCode}
            />
            <View style={styles.activationActions}>
              <TouchableOpacity
                style={styles.activationGhost}
                onPress={() => {
                  setModalCourseId(null);
                  setActivationCode('');
                }}
                disabled={activateLoading}
              >
                <Text style={styles.activationGhostText}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.activationPrimary,
                  (!activationCode.trim() || activateLoading) && { opacity: 0.5 },
                ]}
                disabled={!activationCode.trim() || activateLoading}
                onPress={handleActivateCourse}
              >
                {activateLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.activationPrimaryText}>تأكيد التفعيل</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal transparent visible={activationSuccessVisible} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.successCard}>
            <View style={styles.successIconWrapper}>
              <MaterialIcons name="check-circle" size={48} color="#FFFFFF" />
            </View>
            <Text style={styles.successTitle}>تم تفعيل الكورس بنجاح</Text>
            <Text style={styles.successSubtitle}>
              يمكنك الآن الدخول إلى الكورس والاستفادة من المحتوى فوراً.
            </Text>
            <TouchableOpacity
              style={styles.successButton}
              onPress={() => setActivationSuccessVisible(false)}
            >
              <Text style={styles.successButtonText}>رائع، لنبدأ</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingBottom: 40,
  },
  errorBox: {
    margin: 24,
    padding: 24,
    borderRadius: 20,
    backgroundColor: '#fff1f2',
    alignItems: 'center',
    gap: 12,
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 16,
    textAlign: 'center',
  },
  teacherLoadingScreen: {
    padding: 24,
    gap: 18,
  },
  teacherLoadingHero: {
    borderRadius: 28,
    padding: 18,
    backgroundColor: '#EDF2FF',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 16,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  teacherLoadingAvatar: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: '#DBEAFE',
  },
  teacherLoadingTexts: {
    flex: 1,
    gap: 8,
  },
  teacherLoadingLineWide: {
    height: 16,
    borderRadius: 999,
    backgroundColor: '#CBD5F5',
  },
  teacherLoadingLineMedium: {
    width: '70%',
    height: 12,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  teacherLoadingLineShort: {
    width: '45%',
    height: 10,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  teacherLoadingCourseCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    flexDirection: 'row-reverse',
  },
  teacherLoadingThumb: {
    width: 110,
    backgroundColor: '#F1F5F9',
  },
  teacherLoadingCourseTexts: {
    flex: 1,
    padding: 16,
    gap: 10,
  },
  sectionHeader: {
    paddingHorizontal: 20,
    gap: 16,
    marginTop: 8,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    textAlign: 'right',
    color: '#0f172a',
  },
  coursesGrid: {
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 20,
  },
  courseCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    elevation: 6,
    marginBottom: 20,
  },
  courseImageWrapper: {
    height: 200,
    position: 'relative',
  },
  courseImage: {
    width: '100%',
    height: '100%',
  },
  courseBadgeRight: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#1e293b',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  courseBadgeLeft: {
    position: 'absolute',
    top: 12,
    left: 12,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  courseBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  courseBody: {
    paddingHorizontal: 18,
    paddingTop: 18,
    gap: 12,
  },
  courseTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'right',
  },
  courseDescription: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'right',
    lineHeight: 20,
  },
  courseMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  courseMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  courseMetaText: {
    color: '#475569',
    fontSize: 13,
  },
  coursePrice: {
    color: '#dc2626',
    fontSize: 16,
    fontWeight: '700',
  },
  courseCTA: {
    backgroundColor: '#2563eb',
    marginHorizontal: 18,
    marginBottom: 18,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  courseCTAEnrolled: {
    backgroundColor: '#22c55e',
  },
  courseCTAText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  emptyCourses: {
    marginHorizontal: 20,
    marginTop: 30,
    padding: 30,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    gap: 12,
  },
  emptyCoursesText: {
    color: '#0f172a',
    fontSize: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  activationCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    gap: 16,
  },
  activationHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  activationTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  activationSubtitle: {
    color: '#475569',
    fontSize: 14,
    textAlign: 'right',
    lineHeight: 20,
  },
  activationInput: {
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 16,
    textAlign: 'right',
    fontSize: 15,
    color: '#0f172a',
  },
  activationActions: {
    flexDirection: 'row-reverse',
    gap: 12,
    marginTop: 4,
  },
  activationGhost: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  activationGhostText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
  activationPrimary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: '#1E88E5',
    alignItems: 'center',
  },
  activationPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  successCard: {
    width: '90%',
    backgroundColor: '#1E88E5',
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  successIconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  successTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  successSubtitle: {
    color: '#E3F2FD',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  successButton: {
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  successButtonText: {
    color: '#1E88E5',
    fontWeight: '700',
    fontSize: 14,
  },
});


