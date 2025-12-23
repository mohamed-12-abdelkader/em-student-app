import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    Modal,
    Switch,
    Dimensions,
    FlatList,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';

import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';

interface CourseResponse {
  course: CourseDetails;
  lectures: Lecture[];
}

interface CourseDetails {
  id: number;
  title: string;
  description?: string;
  avatar?: string;
  price?: number;
  created_at?: string;
  updated_at?: string;
  grade_name?: string;
  level?: string;
  total_students?: number;
  teacher_name?: string;
}

interface Lecture {
  id: number;
  title: string;
  description?: string;
  position?: number;
  locked?: boolean;
  videos?: LectureVideo[];
  files?: LectureFile[];
  exam?: LectureExam | null;
}

interface LectureVideo {
  id: number;
  title?: string;
  video_url?: string;
  position?: number;
}

interface LectureFile {
  id: number;
  filename?: string;
  file_url?: string;
}

interface LectureExam {
  id: number;
  title?: string;
  total_grade?: number;
  is_visible?: boolean;
  type?: string;
}

interface CourseExam {
  id: number;
  title: string;
  total_grade?: number;
  duration_minutes?: number;
  is_active?: boolean;
  questions_count?: number;
  is_visible_to_students?: boolean;
  visibility_end_date?: string;
  show_answers_immediately?: boolean;
  answers_visible_at?: string;
  attempt_limit?: number;
  attempts_count?: number;
  attempts_remaining?: number | null;
  last_attempt_number?: number;
  can_attempt?: boolean;
  image?: string;
  created_at?: string;
}

interface CourseStream {
  id: number;
  title: string;
  status: 'started' | 'idle' | 'ended';
  egress_url?: string | null;
}

type CourseTabKey = 'lectures' | 'exams' | 'live' | 'files';

const STREAM_BASE_URL =
  process.env.EXPO_PUBLIC_STREAM_REDIRECT_URL ||
  process.env.EXPO_STREAM_REDIRECT_URL ||
  'https://stream.e-monline.online/stream';

export const options = {
  headerShown: false,
};

const CourseDetailsScreen = () => {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const courseId = useMemo(() => {
    if (!id) return null;
    return Array.isArray(id) ? id[0] : id;
  }, [id]);

  const [course, setCourse] = useState<CourseDetails | null>(null);
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [courseExams, setCourseExams] = useState<CourseExam[]>([]);
  const [courseStreams, setCourseStreams] = useState<CourseStream[]>([]);
  const [streamsError, setStreamsError] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedLectureId, setExpandedLectureId] = useState<number | null>(null);
  const [lectureTabs, setLectureTabs] = useState<Record<number, number>>({});
  const [activeCourseTab, setActiveCourseTab] = useState<CourseTabKey>('lectures');
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isTeacher, setIsTeacher] = useState(false);
  
  // Exam modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModal, setEditModal] = useState<{ isOpen: boolean; exam: CourseExam | null }>({ isOpen: false, exam: null });
  const [deleteDialog, setDeleteDialog] = useState<{ isOpen: boolean; exam: CourseExam | null }>({ isOpen: false, exam: null });
  const [questionManagerModal, setQuestionManagerModal] = useState<{ isOpen: boolean; exam: CourseExam | null; tabIndex: number }>({ isOpen: false, exam: null, tabIndex: 0 });
  const [actionLoading, setActionLoading] = useState(false);
  
  // Create exam form state
  const [createForm, setCreateForm] = useState({
    title: '',
    questions_count: '',
    duration_minutes: '',
    is_visible_to_students: true,
    visibility_end_date: '',
    show_answers_immediately: true,
    answers_visible_at: '',
    is_active: true,
    attempt_limit: '',
  });
  
  // Edit exam form state
  const [editForm, setEditForm] = useState({
    title: '',
    questions_count: '',
    duration_minutes: '',
    is_visible_to_students: true,
    visibility_end_date: '',
    show_answers_immediately: true,
    answers_visible_at: '',
    is_active: true,
    attempt_limit: '',
  });
  
  useEffect(() => {
    if (editModal.exam) {
      setEditForm({
        title: editModal.exam.title || '',
        questions_count: editModal.exam.questions_count?.toString() || '',
        duration_minutes: editModal.exam.duration_minutes?.toString() || '',
        is_visible_to_students: editModal.exam.is_visible_to_students ?? true,
        visibility_end_date: editModal.exam.visibility_end_date || '',
        show_answers_immediately: editModal.exam.show_answers_immediately ?? true,
        answers_visible_at: editModal.exam.answers_visible_at || '',
        is_active: editModal.exam.is_active ?? true,
        attempt_limit: editModal.exam.attempt_limit?.toString() || '',
      });
    }
  }, [editModal.exam]);
  
  // Question manager state
  const [singleImageQuestion, setSingleImageQuestion] = useState({
    text: '',
    choices: ['', '', '', ''],
    correctIndex: 0,
    imageFile: null as ImagePicker.ImagePickerAsset | null,
    imagePreview: '',
  });
  const [imageQuestionItems, setImageQuestionItems] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [bulkTextInput, setBulkTextInput] = useState('');
  const [bulkJsonInput, setBulkJsonInput] = useState('');
  const [singleImageLoading, setSingleImageLoading] = useState(false);
  const [imageQuestionsLoading, setImageQuestionsLoading] = useState(false);
  const [bulkTextLoading, setBulkTextLoading] = useState(false);
  const [bulkJsonLoading, setBulkJsonLoading] = useState(false);
  const fileLibrary = useMemo(
    () =>
      lectures.flatMap((lecture) =>
        (lecture.files ?? []).map((file) => ({
          ...file,
          lectureTitle: lecture.title,
        }))
      ),
    [lectures]
  );
  const courseTabItems = useMemo(
    () => [
      { key: 'lectures' as CourseTabKey, label: 'محاضرات', icon: 'menu-book' },
      { key: 'exams' as CourseTabKey, label: 'امتحانات', icon: 'grading' },
      { key: 'live' as CourseTabKey, label: 'حصص مباشرة', icon: 'live-tv' },
      { key: 'files' as CourseTabKey, label: 'ملفات', icon: 'folder' },
    ],
    []
  );

  const checkUserRole = async () => {
    try {
      const userStr = await AsyncStorage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        setCurrentUser(user);
        const userIsTeacher = user?.role === 'teacher' || user?.role === 'admin';
        setIsTeacher(userIsTeacher);
        return userIsTeacher;
      }
      return false;
    } catch (err) {
      console.error('Error checking user role:', err);
      return false;
    }
  };

  useEffect(() => {
    const initializeData = async () => {
      if (courseId) {
        // Check user role first, then fetch data
        await checkUserRole();
        fetchCourseData();
      }
    };
    initializeData();
  }, [courseId]);

  const fetchCourseData = async (options: { showSpinner?: boolean } = {}) => {
    if (!courseId) return;
    const { showSpinner = true } = options;
    if (showSpinner) {
      setLoading(true);
    }
    setError(null);
    try {
      const token = await AsyncStorage.getItem('token');
      setAuthToken(token);
      
      // Check user role
      let userIsTeacher = false;
      try {
        const userStr = await AsyncStorage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          userIsTeacher = user?.role === 'teacher' || user?.role === 'admin';
          setCurrentUser(user);
          setIsTeacher(userIsTeacher);
        }
      } catch (err) {
        console.error('Error checking user role:', err);
      }
      
      // Fetch course details
      const detailsResponse = await baseUrl.get<CourseResponse>(`api/course/${courseId}/details`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      setCourse(detailsResponse.data?.course ?? null);
      setLectures(detailsResponse.data?.lectures ?? []);
      
      // Fetch course exams - use different endpoint for students vs teachers
      if (token) {
        try {
          const endpoint = userIsTeacher 
            ? `api/course/${courseId}/course-exams`
            : `api/exams/course/${courseId}/student`;
          
          const examsResponse = await baseUrl.get<{ exams?: CourseExam[] } | CourseExam[]>(
            endpoint,
            {
              headers: { Authorization: `Bearer ${token}` },
            }
          );
          
          // Handle different response structures
          let exams: CourseExam[] = [];
          if (examsResponse.data) {
            if (Array.isArray(examsResponse.data)) {
              exams = examsResponse.data;
            } else if (examsResponse.data.exams && Array.isArray(examsResponse.data.exams)) {
              exams = examsResponse.data.exams;
            }
          }
          setCourseExams(exams);
        } catch (examErr: any) {
          console.error('Error fetching course exams:', examErr);
          // For students, 403 might mean no exams available (not an error)
          if (examErr?.response?.status === 403 && !userIsTeacher) {
            setCourseExams([]);
          } else {
            setCourseExams([]);
            console.warn('Could not load course exams:', examErr?.response?.data?.message || examErr.message);
          }
        }
      } else {
        setCourseExams([]);
      }

      if (token) {
        try {
          const streamsResponse = await baseUrl.get<{ meetings: CourseStream[] }>(
            `api/meeting/course/${courseId}`,
            {
              headers: { Authorization: `Bearer ${token}` },
            }
          );
          setCourseStreams(streamsResponse.data?.meetings ?? []);
          setStreamsError(null);
        } catch (streamErr) {
          console.error('Error loading course streams:', streamErr);
          setCourseStreams([]);
          setStreamsError('تعذر تحميل جلسات البث المباشر حالياً.');
        }
      } else {
        setCourseStreams([]);
        setStreamsError('سجّل الدخول لعرض جلسات البث المباشر.');
      }
    } catch (err: any) {
      console.error('Error loading course details:', err);
      if (
        err?.sessionExpired ||
        err?.response?.status === 401 ||
        err?.response?.data?.message === 'Session expired or replaced'
      ) {
        Alert.alert('انتهت الجلسة', 'يرجى تسجيل الدخول مرة أخرى.', [
          {
            text: 'موافق',
            onPress: () => router.replace('/login'),
          },
        ]);
        return;
      }
      setError(err?.response?.data?.message || 'حدث خطأ في تحميل بيانات الكورس');
    } finally {
      if (showSpinner) {
        setLoading(false);
      }
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchCourseData({ showSpinner: false });
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return 'غير متاح';
    try {
      return new Date(dateStr).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const parseDateSafe = (value?: string): Date | null => {
    if (!value) return null;
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  };

  const getExamAvailabilityStatus = (exam: CourseExam) => {
    const now = new Date();
    
    if (!exam.is_visible_to_students) {
      return { label: 'مخفي', color: '#6B7280', bg: '#F3F4F6' };
    }
    
    const visibilityEndDate = parseDateSafe(exam.visibility_end_date);
    if (visibilityEndDate && now > visibilityEndDate) {
      return { label: 'انتهى', color: '#DC2626', bg: '#FEE2E2' };
    }
    
    if (visibilityEndDate && now < visibilityEndDate) {
      return { label: 'متاح الآن', color: '#16A34A', bg: '#DCFCE7' };
    }
    
    return { label: 'متاح الآن', color: '#16A34A', bg: '#DCFCE7' };
  };

  const toDateTimeLocalValue = (value?: string): string => {
    if (!value) return '';
    const date = parseDateSafe(value);
    if (!date) return '';
    const offset = date.getTimezoneOffset();
    const local = new Date(date.getTime() - offset * 60000);
    return local.toISOString().slice(0, 16);
  };

  const fromDateTimeLocalValue = (value: string): string => {
    if (!value) return '';
    const date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toISOString();
  };

  const validateExamFlowSettings = (payload: any): string | null => {
    if (payload.is_visible_to_students === false && !payload.visibility_end_date) {
      return 'يرجى تحديد موعد انتهاء الظهور عند إخفاء الامتحان.';
    }
    if (payload.show_answers_immediately === false && !payload.answers_visible_at) {
      return 'يرجى تحديد موعد إظهار الإجابات عند تعطيل الإظهار الفوري.';
    }
    return null;
  };

  const normalizeExamPayload = (payload: any) => {
    const normalized = {
      ...payload,
      questions_count: payload.questions_count === '' ? undefined : Number(payload.questions_count),
      duration_minutes: payload.duration_minutes === '' ? undefined : Number(payload.duration_minutes),
      attempt_limit: payload.attempt_limit === '' ? undefined : Number(payload.attempt_limit),
    };
    
    Object.keys(normalized).forEach((key) => {
      if (normalized[key] === '' || normalized[key] === null) {
        delete normalized[key];
      }
    });
    
    return normalized;
  };

  const buildExamPayload = (payload: any) => {
    const jsonPayload: any = {};
    
    if (payload.courseId !== undefined) jsonPayload.courseId = payload.courseId;
    if (payload.course_id !== undefined) jsonPayload.courseId = payload.course_id;
    
    if (payload.title !== undefined) jsonPayload.title = payload.title;
    if (payload.questions_count !== undefined) jsonPayload.questionsCount = payload.questions_count;
    if (payload.duration_minutes !== undefined) jsonPayload.durationMinutes = payload.duration_minutes;
    if (payload.is_visible_to_students !== undefined) jsonPayload.isVisibleToStudents = payload.is_visible_to_students;
    if (payload.visibility_end_date !== undefined && payload.visibility_end_date !== '') {
      jsonPayload.visibilityEndDate = payload.visibility_end_date;
    }
    if (payload.show_answers_immediately !== undefined) jsonPayload.showAnswersImmediately = payload.show_answers_immediately;
    if (payload.answers_visible_at !== undefined && payload.answers_visible_at !== '') {
      jsonPayload.answersVisibleAt = payload.answers_visible_at;
    }
    if (payload.is_active !== undefined) jsonPayload.isActive = payload.is_active;
    if (payload.attempt_limit !== undefined) jsonPayload.attemptLimit = payload.attempt_limit;
    
    return jsonPayload;
  };

  const handleOpenLink = async (url?: string) => {
    if (!url) {
      Alert.alert('الرابط غير متاح', 'لا يوجد رابط صالح لهذا العنصر.');
      return;
    }
    try {
      const isSupported = await Linking.canOpenURL(url);
      if (!isSupported) {
        throw new Error('unsupported');
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert('لا يمكن فتح الرابط', 'يرجى التحقق من صحة الرابط أو المحاولة لاحقاً.');
    }
  };

  const toggleLecture = (lectureId: number) => {
    setExpandedLectureId((prev) => (prev === lectureId ? null : lectureId));
    setLectureTabs((prev) => {
      if (prev[lectureId] !== undefined) return prev;
      return { ...prev, [lectureId]: 0 };
    });
  };

  const renderLoading = () => (
    <View style={styles.courseLoadingScreen}>
      <View style={styles.courseLoadingHero}>
        <View style={styles.courseLoadingBadge}>
          <MaterialIcons name='auto-awesome' size={30} color='#FFFFFF' />
        </View>
        <View style={styles.courseLoadingLines}>
          <View style={styles.courseLoadingLinePrimary} />
          <View style={styles.courseLoadingLineSecondary} />
        </View>
      </View>
      {Array.from({ length: 3 }).map((_, index) => (
        <View key={index} style={styles.courseLoadingCard}>
          <View style={styles.courseLoadingImage} />
          <View style={styles.courseLoadingTextBlock}>
            <View style={styles.courseLoadingLineWide} />
            <View style={styles.courseLoadingLineMedium} />
            <View style={styles.courseLoadingLineShort} />
          </View>
        </View>
      ))}
    </View>
  );

  const renderError = () => (
    <View style={styles.centeredState}>
      <MaterialIcons name="error-outline" size={56} color="#E53935" />
      <Text style={[styles.centeredStateText, { color: '#E53935', marginTop: 12 }]}>{error}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={() => fetchCourseData()}>
        <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
      </TouchableOpacity>
    </View>
  );

  const renderHero = () => (
    <View style={styles.heroCard}>
        <Image
          source={{
            uri:
              course?.avatar ||
            'https://via.placeholder.com/1200x600/1E88E5/FFFFFF?text=Course+Cover',
          }}
        style={styles.heroBackground}
          contentFit="cover"
        />
      <View style={styles.heroGradient} />
      <View style={styles.heroContentCompact}>
        <View style={styles.heroHeaderRow}>
          <View style={styles.heroBadgeRow}>
            <View style={[styles.heroPill, { backgroundColor: 'rgba(15,23,42,0.25)' }]}>
              <MaterialIcons name="star" size={16} color="#FFFFFF" />
              <Text style={styles.heroPillText}>{course?.grade_name || 'برنامج مميز'}</Text>
            </View>
            <View style={[styles.heroPill, { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
              <MaterialIcons name="schedule" size={16} color="#FFFFFF" />
              <Text style={styles.heroPillText}>{formatDate(course?.updated_at)}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.heroActionButton} onPress={() => router.push('/courses' as never)}>
            <MaterialIcons name="arrow-forward" size={18} color="#0F172A" />
          </TouchableOpacity>
        </View>
        <Text style={styles.heroTitleCompact}>{course?.title || 'عنوان الكورس'}</Text>
          {course?.description ? (
          <Text style={styles.heroSubtitleCompact} numberOfLines={2}>
              {course.description}
            </Text>
          ) : null}
        <View style={styles.heroMiniStatsRow}>
          <View style={styles.heroMiniStat}>
            <Text style={styles.heroMiniLabel}>المحاضرات</Text>
            <Text style={styles.heroMiniValue}>{lectures.length}</Text>
            </View>
          <View style={styles.heroMiniDivider} />
          <View style={styles.heroMiniStat}>
            <Text style={styles.heroMiniLabel}>المستوى</Text>
            <Text style={styles.heroMiniValue}>{course?.level || 'متنوع'}</Text>
            </View>
          <View style={styles.heroMiniDivider} />
          <View style={styles.heroMiniStat}>
            <Text style={styles.heroMiniLabel}>الطلاب</Text>
            <Text style={styles.heroMiniValue}>{course?.total_students ? `${course.total_students}+` : 'متزايد'}</Text>
            </View>
          </View>
        </View>
      </View>
  );

  const renderLecture = (lecture: Lecture) => {
    const isExpanded = expandedLectureId === lecture.id;
    const activeTab = lectureTabs[lecture.id] ?? 0;
    const setActiveTab = (tabIndex: number) => {
      setLectureTabs((prev) => ({ ...prev, [lecture.id]: tabIndex }));
    };
    const tabConfig = [
      {
        key: 'videos',
        label: 'الفيديوهات',
        icon: 'ondemand-video' as const,
        count: lecture.videos?.length ?? 0,
      },
      {
        key: 'files',
        label: 'الملفات',
        icon: 'folder' as const,
        count: lecture.files?.length ?? 0,
      },
      {
        key: 'exam',
        label: 'الامتحانات ',
        icon: 'quiz' as const,
        count: lecture.exam ? 1 : 0,
      },
      {
        key: 'discussion',
        label: 'المناقشة',
        icon: 'forum' as const,
        badge: 'تواصل',
      },
    ];

    const renderVideosTab = () => {
      if (!lecture.videos?.length) {
        return (
          <View style={styles.tabEmptyState}>
            <MaterialIcons name="ondemand-video" size={36} color="#B0BEC5" />
            <Text style={styles.tabEmptyTitle}>لا توجد فيديوهات بعد</Text>
            <Text style={styles.tabEmptySubtitle}>
              سيتم إضافة فيديوهات تعليمية لهذه المحاضرة قريباً
            </Text>
          </View>
        );
      }
      return lecture.videos.map((video) => (
        <TouchableOpacity
          key={video.id}
          style={styles.videoRow}
          onPress={() => router.push(`/video/${video.id}` as never)}
        >
          <View style={styles.videoIcon}>
            <MaterialIcons name="play-arrow" size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.videoTitle}>{video.title || 'فيديو تعليمي'}</Text>
            <Text style={styles.videoSubtitle}>اضغط لبدء المشاهدة</Text>
          </View>
          <MaterialIcons name="chevron-left" size={20} color="#90A4AE" />
        </TouchableOpacity>
      ));
    };

    const renderFilesTab = () => {
      if (!lecture.files?.length) {
        return (
          <View style={styles.tabEmptyState}>
            <MaterialIcons name="folder" size={36} color="#B0BEC5" />
            <Text style={styles.tabEmptyTitle}>لا توجد ملفات مرفقة</Text>
            <Text style={styles.tabEmptySubtitle}>
              عند إرفاق ملفات للكورس ستظهر هنا للتحميل
            </Text>
          </View>
        );
      }
      return lecture.files.map((file) => (
        <TouchableOpacity
          key={file.id}
          style={styles.fileRow}
          onPress={() => handleOpenLink(file.file_url)}
        >
          <View style={styles.fileIcon}>
            <MaterialIcons name="picture-as-pdf" size={18} color="#1E88E5" />
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={styles.fileTitle}>{file.filename || 'ملف تعليمي'}</Text>
            {file.file_url ? (
              <Text style={styles.fileSubtitle} numberOfLines={1}>
                {file.file_url}
              </Text>
            ) : null}
          </View>
          <MaterialIcons name="download" size={18} color="#90A4AE" />
        </TouchableOpacity>
      ));
    };

    const renderExamTab = () => {
      if (!lecture.exam) {
        return (
          <View style={styles.tabEmptyState}>
            <MaterialIcons name="quiz" size={36} color="#B0BEC5" />
            <Text style={styles.tabEmptyTitle}>لا يوجد امتحان لهذه المحاضرة</Text>
            <Text style={styles.tabEmptySubtitle}>
              عند تفعيل الامتحان سيظهر هنا لتتمكن من مراجعته
            </Text>
          </View>
        );
      }
      const handleStartExam = () => {
        if (!lecture.exam?.id) {
          Alert.alert('الامتحان غير متاح', 'لم يتم توفير تفاصيل الامتحان بعد.');
          return;
        }
        if (!lecture.exam.is_visible) {
          Alert.alert('قريباً', 'سيتم فتح هذا الامتحان فور تفعيله من المحاضر.');
          return;
        }
        router.push(`/exam/${lecture.exam.id}` as never);
      };

      return (
        <View style={styles.examCard}>
          <Text style={styles.examTitle}>{lecture.exam.title || 'امتحان المحاضرة'}</Text>
          <View style={styles.examRow}>
            <MaterialIcons name="grading" size={18} color="#43A047" />
            <Text style={styles.examRowText}>
              الدرجة الكاملة: {lecture.exam.total_grade ?? '--'}
            </Text>
          </View>
          <View style={styles.examRow}>
            <MaterialIcons name="visibility" size={18} color="#43A047" />
            <Text style={styles.examRowText}>
              {lecture.exam.is_visible ? 'متاح للطلاب' : 'قيد الإعداد'}
            </Text>
          </View>
          <TouchableOpacity style={styles.examButton} onPress={handleStartExam}>
            <MaterialIcons name="play-arrow" size={20} color="#FFFFFF" />
            <Text style={styles.examButtonText}>ابدأ الامتحان</Text>
          </TouchableOpacity>
        </View>
      );
    };

    const renderDiscussionTab = () => (
      <View style={styles.discussionCard}>
        <View style={styles.discussionHeader}>
          <MaterialIcons name="forum" size={22} color="#FF9800" />
          <Text style={styles.discussionTitle}>مناقشة المحاضرة</Text>
        </View>
        <Text style={styles.discussionText}>
          شارك أفكارك أو استفساراتك حول هذه المحاضرة مع زملائك. ستجد في صفحة المناقشة
          تعليقات الطلاب وردود المحاضر في تجربة محادثة مرتبة.
        </Text>
        <TouchableOpacity
          style={styles.discussionButton}
          onPress={() => lecture.id && router.push(`/discussion/${lecture.id}` as never)}
        >
          <MaterialIcons name="chat-bubble-outline" size={18} color="#1E88E5" />
          <Text style={styles.discussionButtonText}>ابدأ المناقشة</Text>
        </TouchableOpacity>
      </View>
    );

    const renderTabContent = () => {
      switch (activeTab) {
        case 0:
          return renderVideosTab();
        case 1:
          return renderFilesTab();
        case 2:
          return renderExamTab();
        case 3:
        default:
          return renderDiscussionTab();
      }
    };
    return (
      <View key={lecture.id} style={styles.lectureCard}>
        <TouchableOpacity style={styles.lectureHeader} onPress={() => toggleLecture(lecture.id)}>
          <View style={styles.lectureHeaderLeft}>
            <View style={styles.lectureIconWrapper}>
              <MaterialIcons
                name={lecture.locked ? 'lock' : 'play-circle-outline'}
                size={22}
                color={lecture.locked ? '#E53935' : '#1E88E5'}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lectureTitle}>{lecture.title}</Text>
              {lecture.description ? (
                <Text style={styles.lectureSubtitle} numberOfLines={1}>
                  {lecture.description}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.lectureHeaderRight}>
            {typeof lecture.position === 'number' && (
              <Text style={styles.positionBadge}>#{lecture.position}</Text>
            )}
            <MaterialIcons
              name={isExpanded ? 'expand-less' : 'expand-more'}
              size={26}
              color="#1E88E5"
            />
          </View>
        </TouchableOpacity>
        {isExpanded && (
          <View style={styles.lectureBody}>
            <View style={styles.lectureTabHeader}>
              {tabConfig.map((tab, index) => {
                const isActive = activeTab === index;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    style={[styles.lectureTabButton, isActive && styles.lectureTabButtonActive]}
                    onPress={() => setActiveTab(index)}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons
                      name={tab.icon}
                      size={18}
                      color={isActive ? '#FFFFFF' : '#1E88E5'}
                    />
                    <Text style={[styles.lectureTabButtonText, isActive && styles.lectureTabButtonTextActive]}>
                      {tab.label}
                    </Text>
                    {tab.count !== undefined ? (
                      <View style={[styles.lectureTabBadge, isActive && styles.lectureTabBadgeActive]}>
                        <Text style={[styles.lectureTabBadgeText, isActive && styles.lectureTabBadgeTextActive]}>
                          {tab.count}
                        </Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.lectureTabContent}>{renderTabContent()}</View>
          </View>
        )}
      </View>
    );
  };

  const renderLectures = () => (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>محتوى الكورس</Text>
      <Text style={styles.sectionSubtitle}>
        استعرض جميع المحاضرات والفيديوهات والملفات المتاحة لك
      </Text>
      {lectures.length ? (
        lectures.map(renderLecture)
      ) : (
        <View style={styles.emptyState}>
          <MaterialIcons name="library-books" size={40} color="#B0BEC5" />
          <Text style={styles.emptyTitle}>لا توجد محاضرات متاحة الآن</Text>
          <Text style={styles.emptyText}>سيتم إضافة محتوى جديد للكورس قريباً</Text>
        </View>
      )}
    </View>
  );

  const handleStartCourseExam = (examId: number) => {
    if (!examId) {
      Alert.alert('خطأ', 'معرف الامتحان غير صحيح');
      return;
    }
    router.push(`/exam/${examId}` as never);
  };

  const refreshExams = async () => {
    if (!courseId) return;
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        setCourseExams([]);
        return;
      }
      
      // Check user role
      let userIsTeacher = false;
      try {
        const userStr = await AsyncStorage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          userIsTeacher = user?.role === 'teacher' || user?.role === 'admin';
        }
      } catch (err) {
        console.error('Error checking user role:', err);
      }
      
      const endpoint = userIsTeacher 
        ? `api/course/${courseId}/course-exams`
        : `api/exams/course/${courseId}/student`;
      
      const examsResponse = await baseUrl.get<{ exams?: CourseExam[] } | CourseExam[]>(
        endpoint,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      
      // Handle different response structures
      let exams: CourseExam[] = [];
      if (examsResponse.data) {
        if (Array.isArray(examsResponse.data)) {
          exams = examsResponse.data;
        } else if (examsResponse.data.exams && Array.isArray(examsResponse.data.exams)) {
          exams = examsResponse.data.exams;
        }
      }
      setCourseExams(exams);
    } catch (err: any) {
      console.error('Error refreshing exams:', err);
      // Check user role for error handling
      let userIsTeacher = false;
      try {
        const userStr = await AsyncStorage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          userIsTeacher = user?.role === 'teacher' || user?.role === 'admin';
        }
      } catch (roleErr) {
        // Ignore role check error
      }
      
      // For students, 403 might mean no exams available (not an error)
      if (err?.response?.status === 403 && !userIsTeacher) {
        setCourseExams([]);
      } else {
        setCourseExams([]);
        console.warn('Could not refresh course exams:', err?.response?.data?.message || err.message);
      }
    }
  };

  const handleCreateExam = async () => {
    if (!createForm.title.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال عنوان الامتحان');
      return;
    }
    if (!createForm.questions_count || Number(createForm.questions_count) <= 0) {
      Alert.alert('خطأ', 'عدد الأسئلة يجب أن يكون أكبر من صفر');
      return;
    }
    if (!createForm.duration_minutes || Number(createForm.duration_minutes) <= 0) {
      Alert.alert('خطأ', 'مدة الامتحان مطلوبة ويجب أن تكون موجبة');
      return;
    }

    const validationMessage = validateExamFlowSettings(createForm);
    if (validationMessage) {
      Alert.alert('خطأ', validationMessage);
      return;
    }

    setActionLoading(true);
    try {
      const token = await AsyncStorage.getItem('token');
      const normalizedPayload = normalizeExamPayload(createForm);
      const requestData = buildExamPayload({
        ...normalizedPayload,
        courseId: courseId,
      });
      
      await baseUrl.post(`/api/exams`, requestData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      
      Alert.alert('نجح', 'تم إنشاء الامتحان بنجاح');
      setCreateModalOpen(false);
      setCreateForm({
        title: '',
        questions_count: '',
        duration_minutes: '',
        is_visible_to_students: true,
        visibility_end_date: '',
        show_answers_immediately: true,
        answers_visible_at: '',
        is_active: true,
        attempt_limit: '',
      });
      refreshExams();
    } catch (err: any) {
      Alert.alert('خطأ', err.response?.data?.message || err.message || 'حدث خطأ');
    } finally {
      setActionLoading(false);
    }
  };

  const handleEditExam = async (examId: number, payload: any) => {
    setActionLoading(true);
    try {
      const token = await AsyncStorage.getItem('token');
      await baseUrl.patch(`/api/exams/${examId}`, payload, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      Alert.alert('نجح', 'تم تعديل الامتحان بنجاح');
      setEditModal({ isOpen: false, exam: null });
      refreshExams();
    } catch (err: any) {
      Alert.alert('خطأ', err.response?.data?.message || 'حدث خطأ غير متوقع');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteExam = async (examId: number) => {
    setActionLoading(true);
    try {
      const token = await AsyncStorage.getItem('token');
      await baseUrl.delete(`/api/exams/${examId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      Alert.alert('نجح', 'تم حذف الامتحان بنجاح');
      setDeleteDialog({ isOpen: false, exam: null });
      refreshExams();
    } catch (err: any) {
      Alert.alert('خطأ', err.response?.data?.message || 'حدث خطأ غير متوقع');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleVisibility = async (examId: number, currentVisibility: boolean) => {
    setActionLoading(true);
    try {
      const token = await AsyncStorage.getItem('token');
      await baseUrl.patch(
        `/api/exams/${examId}`,
        { isVisibleToStudents: !currentVisibility },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );
      Alert.alert('نجح', !currentVisibility ? 'تم إظهار الامتحان' : 'تم إخفاء الامتحان');
      refreshExams();
    } catch (err: any) {
      Alert.alert('خطأ', err.response?.data?.message || 'حدث خطأ غير متوقع');
    } finally {
      setActionLoading(false);
    }
  };

  const renderCourseExamsTab = () => {
    const { width } = Dimensions.get('window');
    const numColumns = width > 768 ? 3 : width > 480 ? 2 : 1;
    const cardWidth = numColumns === 1 ? '100%' : numColumns === 2 ? '48%' : '31%';

    const renderExamCard = ({ item: exam }: { item: CourseExam }) => {
      const availabilityStatus = getExamAvailabilityStatus(exam);
      const active = !!exam.is_active;
      
      return (
        <View style={[styles.examGridCard, { width: cardWidth }]}>
          <View style={styles.examCardContent}>
            <View style={styles.examCardIconHeader}>
              <View style={styles.examCardIconWrapper}>
                <MaterialIcons name="workspace-premium" size={28} color="#1E88E5" />
              </View>
            </View>
            <View style={styles.examCardHeader}>
              <Text style={styles.examCardTitle} numberOfLines={2}>{exam.title}</Text>
            </View>
            
            <View style={styles.examCardInfo}>
              <View style={styles.examCardInfoRow}>
                <MaterialIcons name="menu-book" size={16} color="#64748B" />
                <Text style={styles.examCardInfoText}>{exam.questions_count || '--'} سؤال</Text>
              </View>
              <View style={styles.examCardInfoRow}>
                <MaterialIcons name="av-timer" size={16} color="#64748B" />
                <Text style={styles.examCardInfoText}>{exam.duration_minutes || '--'} دقيقة</Text>
              </View>
              {!isTeacher && exam.attempt_limit && (
                <View style={styles.examCardInfoRow}>
                  <MaterialIcons name="star" size={16} color="#64748B" />
                  <Text style={styles.examCardInfoText}>
                    المحاولات: {exam.attempts_count || 0} / {exam.attempt_limit}
                    {exam.attempts_remaining !== null && exam.attempts_remaining !== undefined && ` (متبقي: ${exam.attempts_remaining})`}
                  </Text>
                </View>
              )}
              {!isTeacher && exam.attempt_limit && exam.last_attempt_number && (
                <View style={styles.examCardInfoRow}>
                  <MaterialIcons name="calendar-today" size={16} color="#64748B" />
                  <Text style={styles.examCardInfoText}>آخر محاولة: #{exam.last_attempt_number}</Text>
                </View>
              )}
              <View style={styles.examCardInfoRow}>
                <MaterialIcons name={exam.is_visible_to_students ? 'visibility' : 'visibility-off'} size={16} color="#64748B" />
                <Text style={styles.examCardInfoText}>
                  الحالة: {exam.is_visible_to_students ? 'ظاهر' : 'مخفي'}
                </Text>
              </View>
            </View>
            
            <View style={styles.examCardBadges}>
              <View style={[styles.examBadge, { backgroundColor: availabilityStatus.bg }]}>
                <Text style={[styles.examBadgeText, { color: availabilityStatus.color }]}>
                  {availabilityStatus.label}
                </Text>
              </View>
              {!exam.is_active && (
                <View style={[styles.examBadge, { backgroundColor: '#F3F4F6' }]}>
                  <Text style={[styles.examBadgeText, { color: '#6B7280' }]}>غير نشط</Text>
                </View>
              )}
              {!isTeacher && exam.can_attempt === false && (
                <View style={[styles.examBadge, { backgroundColor: '#FEE2E2' }]}>
                  <Text style={[styles.examBadgeText, { color: '#DC2626' }]}>لا يمكن المحاولة</Text>
                </View>
              )}
              {!isTeacher && exam.can_attempt === true && exam.attempt_limit && exam.attempts_remaining !== null && exam.attempts_remaining !== undefined && exam.attempts_remaining > 0 && (
                <View style={[styles.examBadge, { backgroundColor: '#DCFCE7' }]}>
                  <Text style={[styles.examBadgeText, { color: '#16A34A' }]}>
                    يمكن المحاولة ({exam.attempts_remaining} متبقي)
                  </Text>
                </View>
              )}
            </View>
            
            <Text style={styles.examCardDate}>تاريخ الإنشاء: {formatDate(exam.created_at)}</Text>
            
            <TouchableOpacity
              style={styles.examCardButton}
              onPress={() => handleStartCourseExam(exam.id)}
            >
              <MaterialIcons name="workspace-premium" size={18} color="#FFFFFF" />
              <Text style={styles.examCardButtonText}>
                {isTeacher
                  ? 'عرض الامتحان'
                  : exam.can_attempt === false
                  ? 'عرض الامتحان'
                  : exam.attempts_count && exam.attempts_count > 0
                  ? `محاولة جديدة (${exam.attempts_count + 1})`
                  : 'ابدأ الامتحان'}
              </Text>
            </TouchableOpacity>
            
            {isTeacher && (
              <View style={styles.examCardActions}>
                <TouchableOpacity
                  style={styles.examActionButton}
                  onPress={() => handleToggleVisibility(exam.id, exam.is_visible_to_students || false)}
                  disabled={actionLoading}
                >
                  <MaterialIcons
                    name={exam.is_visible_to_students ? 'visibility' : 'visibility-off'}
                    size={16}
                    color={exam.is_visible_to_students ? '#1E88E5' : '#6B7280'}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.examActionButton}
                  onPress={() => setQuestionManagerModal({ isOpen: true, exam, tabIndex: 0 })}
                >
                  <MaterialIcons name="add" size={16} color="#16A34A" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.examActionButton}
                  onPress={() => setQuestionManagerModal({ isOpen: true, exam, tabIndex: 1 })}
                >
                  <MaterialIcons name="camera-alt" size={16} color="#9333EA" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.examActionButton, styles.examActionButtonEdit]}
                  onPress={() => setEditModal({ isOpen: true, exam })}
                >
                  <MaterialIcons name="edit" size={16} color="#F59E0B" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.examActionButton, styles.examActionButtonDelete]}
                  onPress={() => setDeleteDialog({ isOpen: true, exam })}
                >
                  <MaterialIcons name="delete" size={16} color="#DC2626" />
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      );
    };

    // Check if exams are still loading (during initial load)
    const examsLoading = loading && courseExams.length === 0;

    return (
      <View style={styles.sectionCard}>
        <View style={styles.examSectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>الامتحانات الشاملة</Text>
            <Text style={styles.sectionSubtitle}>اختبر معلوماتك بعد الانتهاء من كل وحدة</Text>
          </View>
          {isTeacher && (
            <TouchableOpacity
              style={styles.createExamButton}
              onPress={() => setCreateModalOpen(true)}
            >
              <MaterialIcons name="add" size={20} color="#FFFFFF" />
              <Text style={styles.createExamButtonText}>إنشاء امتحان شامل</Text>
            </TouchableOpacity>
          )}
        </View>
        
        {examsLoading ? (
          <View style={styles.tabEmptyState}>
            <ActivityIndicator size="large" color="#1E88E5" />
            <Text style={styles.tabEmptyTitle}>جاري تحميل الامتحانات الشاملة...</Text>
          </View>
        ) : !courseExams.length ? (
          <View style={styles.tabEmptyState}>
            <MaterialIcons name="workspace-premium" size={48} color="#B0BEC5" />
            <Text style={styles.tabEmptyTitle}>لا يوجد امتحانات شاملة حتى الآن</Text>
            <Text style={styles.tabEmptySubtitle}>
              {isTeacher ? 'ابدأ بإنشاء امتحان شامل جديد' : 'سيتم إضافة الامتحانات فور تجهيزها من المحاضر.'}
            </Text>
          </View>
        ) : (
          <FlatList
            data={courseExams}
            renderItem={renderExamCard}
            keyExtractor={(item) => item.id.toString()}
            numColumns={numColumns}
            scrollEnabled={false}
            columnWrapperStyle={numColumns > 1 ? styles.examGridRow : undefined}
            contentContainerStyle={styles.examGridContainer}
            key={numColumns}
          />
        )}
      </View>
    );
  };

  const renderFilesLibraryTab = () => (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>ملفات الكورس</Text>
      <Text style={styles.sectionSubtitle}>كل المرفقات من المحاضرات في مكتبة واحدة</Text>
      {!fileLibrary.length ? (
        <View style={styles.tabEmptyState}>
          <MaterialIcons name="folder-off" size={38} color="#B0BEC5" />
          <Text style={styles.tabEmptyTitle}>لا يوجد ملفات حتى الآن</Text>
          <Text style={styles.tabEmptySubtitle}>سيتم إضافة الملفات التعليمية فور توافرها.</Text>
        </View>
      ) : (
        fileLibrary.map((file) => (
          <TouchableOpacity
            key={`${file.id}-${file.lectureTitle || 'lecture'}`}
            style={styles.fileRow}
            onPress={() => handleOpenLink(file.file_url)}
          >
            <View style={[styles.fileIcon, { backgroundColor: '#E0F2FE' }]}>
              <MaterialIcons name="folder" size={18} color="#0284C7" />
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Text style={styles.fileTitle}>{file.filename || 'ملف تعليمي'}</Text>
              <Text style={styles.fileSubtitle}>
                {file.lectureTitle ? `من محاضرة ${file.lectureTitle}` : 'ملف مشترك'}
              </Text>
            </View>
            <MaterialIcons name="download" size={18} color="#90A4AE" />
          </TouchableOpacity>
        ))
      )}
    </View>
  );

  const statusMeta: Record<
    CourseStream['status'],
    { label: string; color: string; badgeBg: string; border: string }
  > = {
    started: { label: 'مباشر الآن', color: '#16A34A', badgeBg: '#DCFCE7', border: '#A7F3D0' },
    idle: { label: 'قيد الانتظار', color: '#EA580C', badgeBg: '#FFE4D5', border: '#FED7AA' },
    ended: { label: 'انتهى', color: '#7C3AED', badgeBg: '#F3E8FF', border: '#E9D5FF' },
  };

  const handleOpenStream = async (stream: CourseStream) => {
    try {
      if (stream.status === 'started') {
        if (!STREAM_BASE_URL || !authToken) {
          Alert.alert('البث غير متاح', 'رابط البث المباشر غير متوفر حالياً.');
          return;
        }
        const url = `${STREAM_BASE_URL.replace(/\/$/, '')}/${stream.id}?t=${authToken}`;
        await Linking.openURL(url);
      } else if (stream.status === 'ended' && stream.egress_url) {
        await Linking.openURL(stream.egress_url);
      } else {
        Alert.alert('بانتظار البث', 'سيتم تفعيل الرابط بمجرد بدء الجلسة.');
      }
    } catch (err) {
      Alert.alert('تعذر فتح الرابط', 'حدث خطأ أثناء محاولة فتح جلسة البث.');
    }
  };

  const renderLiveSessionsTab = () => (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>جلسات البث المباشر</Text>
      <Text style={styles.sectionSubtitle}>تابع أحدث الجلسات وتفاعل مباشرة مع محاضرك</Text>
      {streamsError ? (
        <View style={styles.streamErrorCard}>
          <MaterialIcons name='error-outline' size={22} color='#DC2626' />
          <Text style={styles.streamErrorText}>{streamsError}</Text>
        </View>
      ) : null}
      {!courseStreams.length ? (
        <View style={styles.liveEmptyState}>
          <MaterialIcons name='live-tv' size={42} color='#94A3B8' />
          <Text style={styles.liveEmptyTitle}>لا يوجد أي بث مباشر حالياً</Text>
          <Text style={styles.liveEmptySubtitle}>عند تحديد موعد جلسة جديدة ستظهر لك هنا فوراً.</Text>
        </View>
      ) : (
        courseStreams.map((stream) => {
          const meta = statusMeta[stream.status];
          return (
            <View key={stream.id} style={[styles.liveStreamCard, { borderColor: meta.border }]}>
              <View style={styles.liveStreamHeader}>
                <View style={styles.liveStreamTitleWrapper}>
                  <MaterialIcons name='play-circle-filled' size={32} color='#1E88E5' />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.liveStreamTitle}>{stream.title}</Text>
                    <Text style={styles.liveStreamSubtitle}>
                      {stream.status === 'started'
                        ? 'البث متاح الآن'
                        : stream.status === 'idle'
                        ? 'سيتم بدء البث قريباً'
                        : 'يمكنك مشاهدة التسجيل'}
                    </Text>
                  </View>
                </View>
                <View style={[styles.liveStatusBadge, { backgroundColor: meta.badgeBg }]}>
                  <Text style={[styles.liveStatusBadgeText, { color: meta.color }]}>{meta.label}</Text>
                </View>
              </View>
              <View style={styles.liveStreamFooter}>
                {stream.status === 'started' ? (
                  <TouchableOpacity
                    style={styles.liveActionButton}
                    activeOpacity={0.85}
                    onPress={() => handleOpenStream(stream)}
                  >
                    <MaterialIcons name='sensor-door' size={18} color='#FFFFFF' />
                    <Text style={styles.liveActionButtonText}>دخول البث</Text>
                  </TouchableOpacity>
                ) : stream.status === 'ended' && stream.egress_url ? (
                  <TouchableOpacity
                    style={[styles.liveActionButton, styles.liveActionSecondary]}
                    activeOpacity={0.85}
                    onPress={() => handleOpenStream(stream)}
                  >
                    <MaterialIcons name='play-arrow' size={18} color='#7C3AED' />
                    <Text style={[styles.liveActionButtonText, { color: '#7C3AED' }]}>
                      مشاهدة التسجيل
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.liveWaitingText}>بانتظار إشارة البدء من المحاضر</Text>
                )}
              </View>
            </View>
          );
        })
      )}
    </View>
  );

  const renderCourseTabContent = () => {
    switch (activeCourseTab) {
      case 'lectures':
        return renderLectures();
      case 'exams':
        return renderCourseExamsTab();
      case 'files':
        return renderFilesLibraryTab();
      case 'live':
      default:
        return renderLiveSessionsTab();
    }
  };

  const renderCourseTabsHeader = () => (
    <View style={styles.courseTabsWrapper}>
      {courseTabItems.map((tab) => {
        const active = activeCourseTab === tab.key;
        return (
          <TouchableOpacity
            key={tab.key}
            style={[styles.courseTabButton, active && styles.courseTabButtonActive]}
            onPress={() => setActiveCourseTab(tab.key)}
            activeOpacity={0.9}
          >
            <View style={[styles.courseTabIconWrapper, active && styles.courseTabIconWrapperActive]}>
              <MaterialIcons name={tab.icon as any} size={20} color={active ? '#FFFFFF' : '#1E88E5'} />
            </View>
            <Text style={[styles.courseTabLabel, active && styles.courseTabLabelActive]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  // Create Exam Modal
  const renderCreateExamModal = () => (
    <Modal
      visible={createModalOpen}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setCreateModalOpen(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderIcon}>
              <MaterialIcons name="description" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalHeaderTitle}>إنشاء امتحان شامل جديد</Text>
              <Text style={styles.modalHeaderSubtitle}>اضبط جميع إعدادات Exam Flow من مكان واحد</Text>
            </View>
            <TouchableOpacity onPress={() => setCreateModalOpen(false)}>
              <MaterialIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          
          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            <View style={styles.modalSection}>
              <Text style={styles.modalSectionTitle}>المعلومات الأساسية</Text>
              
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>عنوان الامتحان *</Text>
                <TextInput
                  style={styles.formInput}
                  value={createForm.title}
                  onChangeText={(text) => setCreateForm({ ...createForm, title: text })}
                  placeholder="مثال: امتحان نهاية الكورس"
                />
              </View>
              
              <View style={styles.formRow}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>عدد الأسئلة *</Text>
                  <TextInput
                    style={styles.formInput}
                    value={createForm.questions_count}
                    onChangeText={(text) => setCreateForm({ ...createForm, questions_count: text })}
                    keyboardType="numeric"
                    placeholder="0"
                  />
                </View>
                <View style={[styles.formGroup, { flex: 1, marginLeft: 12 }]}>
                  <Text style={styles.formLabel}>مدة الامتحان (دقائق) *</Text>
                  <TextInput
                    style={styles.formInput}
                    value={createForm.duration_minutes}
                    onChangeText={(text) => setCreateForm({ ...createForm, duration_minutes: text })}
                    keyboardType="numeric"
                    placeholder="0"
                  />
                </View>
              </View>
              
              <View style={styles.formGroup}>
                <View style={styles.switchRow}>
                  <Text style={styles.formLabel}>إظهار الامتحان للطلاب</Text>
                  <Switch
                    value={createForm.is_visible_to_students}
                    onValueChange={(value) =>
                      setCreateForm({
                        ...createForm,
                        is_visible_to_students: value,
                        visibility_end_date: value ? '' : createForm.visibility_end_date,
                      })
                    }
                    trackColor={{ false: '#D1D5DB', true: '#10B981' }}
                    thumbColor="#FFFFFF"
                  />
                </View>
                {!createForm.is_visible_to_students && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.formLabel}>موعد انتهاء الظهور *</Text>
                    <TextInput
                      style={styles.formInput}
                      value={toDateTimeLocalValue(createForm.visibility_end_date)}
                      onChangeText={(text) =>
                        setCreateForm({
                          ...createForm,
                          visibility_end_date: fromDateTimeLocalValue(text),
                        })
                      }
                      placeholder="YYYY-MM-DDTHH:mm"
                    />
                  </View>
                )}
              </View>
            </View>
            
            <View style={styles.modalSection}>
              <Text style={styles.modalSectionTitle}>إعدادات عرض الإجابات</Text>
              
              <View style={styles.formGroup}>
                <View style={styles.switchRow}>
                  <Text style={styles.formLabel}>إظهار الإجابات فور التسليم</Text>
                  <Switch
                    value={createForm.show_answers_immediately}
                    onValueChange={(value) =>
                      setCreateForm({ ...createForm, show_answers_immediately: value })
                    }
                    trackColor={{ false: '#D1D5DB', true: '#3B82F6' }}
                    thumbColor="#FFFFFF"
                  />
                </View>
                {!createForm.show_answers_immediately && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.formLabel}>موعد إظهار الإجابات *</Text>
                    <TextInput
                      style={styles.formInput}
                      value={toDateTimeLocalValue(createForm.answers_visible_at)}
                      onChangeText={(text) =>
                        setCreateForm({
                          ...createForm,
                          answers_visible_at: fromDateTimeLocalValue(text),
                        })
                      }
                      placeholder="YYYY-MM-DDTHH:mm"
                    />
                  </View>
                )}
              </View>
            </View>
            
            <View style={styles.modalSection}>
              <Text style={styles.modalSectionTitle}>حالة الامتحان والمحاولات</Text>
              
              <View style={styles.formGroup}>
                <View style={styles.switchRow}>
                  <Text style={styles.formLabel}>الامتحان نشط</Text>
                  <Switch
                    value={createForm.is_active}
                    onValueChange={(value) => setCreateForm({ ...createForm, is_active: value })}
                    trackColor={{ false: '#D1D5DB', true: '#10B981' }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </View>
              
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>حد المحاولات</Text>
                <TextInput
                  style={styles.formInput}
                  value={createForm.attempt_limit}
                  onChangeText={(text) => setCreateForm({ ...createForm, attempt_limit: text })}
                  keyboardType="numeric"
                  placeholder="اتركه فارغاً لعدد غير محدود"
                />
                <Text style={styles.formHint}>اتركه فارغاً للسماح بعدد غير محدود من المحاولات</Text>
              </View>
            </View>
          </ScrollView>
          
          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={[styles.modalButton, styles.modalButtonCancel]}
              onPress={() => setCreateModalOpen(false)}
            >
              <Text style={styles.modalButtonCancelText}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, styles.modalButtonPrimary]}
              onPress={handleCreateExam}
              disabled={actionLoading}
            >
              {actionLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.modalButtonPrimaryText}>إنشاء</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  // Edit Exam Modal
  const renderEditExamModal = () => {
    const handleSubmit = () => {
      if (!editForm.title.trim()) {
        Alert.alert('خطأ', 'يرجى إدخال عنوان الامتحان');
        return;
      }
      if (!editForm.questions_count || Number(editForm.questions_count) <= 0) {
        Alert.alert('خطأ', 'عدد الأسئلة يجب أن يكون أكبر من صفر');
        return;
      }
      if (!editForm.duration_minutes || Number(editForm.duration_minutes) <= 0) {
        Alert.alert('خطأ', 'مدة الامتحان مطلوبة');
        return;
      }

      const validationMessage = validateExamFlowSettings(editForm);
      if (validationMessage) {
        Alert.alert('خطأ', validationMessage);
        return;
      }

      const normalizedPayload = normalizeExamPayload(editForm);
      const payloadToSend = buildExamPayload(normalizedPayload);
      if (editModal.exam) {
        handleEditExam(editModal.exam.id, payloadToSend);
      }
    };

    return (
      <Modal
        visible={editModal.isOpen}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setEditModal({ isOpen: false, exam: null })}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={[styles.modalHeader, { backgroundColor: '#9333EA' }]}>
              <View style={styles.modalHeaderIcon}>
                <MaterialIcons name="settings" size={24} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalHeaderTitle}>تعديل الامتحان الشامل</Text>
                <Text style={styles.modalHeaderSubtitle}>قم بمزامنة إعدادات Exam Flow مع طلابك</Text>
              </View>
              <TouchableOpacity onPress={() => setEditModal({ isOpen: false, exam: null })}>
                <MaterialIcons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            
            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <View style={styles.modalSection}>
                <Text style={styles.modalSectionTitle}>المعلومات الأساسية</Text>
                
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>عنوان الامتحان *</Text>
                  <TextInput
                    style={styles.formInput}
                    value={editForm.title}
                    onChangeText={(text) => setEditForm({ ...editForm, title: text })}
                  />
                </View>
                
                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel}>عدد الأسئلة *</Text>
                    <TextInput
                      style={styles.formInput}
                      value={editForm.questions_count}
                      onChangeText={(text) => setEditForm({ ...editForm, questions_count: text })}
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={[styles.formGroup, { flex: 1, marginLeft: 12 }]}>
                    <Text style={styles.formLabel}>مدة الامتحان (دقائق) *</Text>
                    <TextInput
                      style={styles.formInput}
                      value={editForm.duration_minutes}
                      onChangeText={(text) => setEditForm({ ...editForm, duration_minutes: text })}
                      keyboardType="numeric"
                    />
                  </View>
                </View>
                
                <View style={styles.formGroup}>
                  <View style={styles.switchRow}>
                    <Text style={styles.formLabel}>إظهار الامتحان للطلاب</Text>
                    <Switch
                      value={editForm.is_visible_to_students}
                      onValueChange={(value) =>
                        setEditForm({
                          ...editForm,
                          is_visible_to_students: value,
                          visibility_end_date: value ? '' : editForm.visibility_end_date,
                        })
                      }
                      trackColor={{ false: '#D1D5DB', true: '#10B981' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                  {!editForm.is_visible_to_students && (
                    <View style={{ marginTop: 12 }}>
                      <Text style={styles.formLabel}>موعد انتهاء الظهور *</Text>
                      <TextInput
                        style={styles.formInput}
                        value={toDateTimeLocalValue(editForm.visibility_end_date)}
                        onChangeText={(text) =>
                          setEditForm({
                            ...editForm,
                            visibility_end_date: fromDateTimeLocalValue(text),
                          })
                        }
                        placeholder="YYYY-MM-DDTHH:mm"
                      />
                    </View>
                  )}
                </View>
              </View>
              
              <View style={styles.modalSection}>
                <Text style={styles.modalSectionTitle}>إعدادات عرض الإجابات</Text>
                
                <View style={styles.formGroup}>
                  <View style={styles.switchRow}>
                    <Text style={styles.formLabel}>إظهار الإجابات فور التسليم</Text>
                    <Switch
                      value={editForm.show_answers_immediately}
                      onValueChange={(value) =>
                        setEditForm({ ...editForm, show_answers_immediately: value })
                      }
                      trackColor={{ false: '#D1D5DB', true: '#3B82F6' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                  {!editForm.show_answers_immediately && (
                    <View style={{ marginTop: 12 }}>
                      <Text style={styles.formLabel}>موعد إظهار الإجابات *</Text>
                      <TextInput
                        style={styles.formInput}
                        value={toDateTimeLocalValue(editForm.answers_visible_at)}
                        onChangeText={(text) =>
                          setEditForm({
                            ...editForm,
                            answers_visible_at: fromDateTimeLocalValue(text),
                          })
                        }
                        placeholder="YYYY-MM-DDTHH:mm"
                      />
                    </View>
                  )}
                </View>
              </View>
              
              <View style={styles.modalSection}>
                <Text style={styles.modalSectionTitle}>حالة الامتحان والمحاولات</Text>
                
                <View style={styles.formGroup}>
                  <View style={styles.switchRow}>
                    <Text style={styles.formLabel}>الامتحان نشط</Text>
                    <Switch
                      value={editForm.is_active}
                      onValueChange={(value) => setEditForm({ ...editForm, is_active: value })}
                      trackColor={{ false: '#D1D5DB', true: '#10B981' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>
                
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>حد المحاولات</Text>
                  <TextInput
                    style={styles.formInput}
                    value={editForm.attempt_limit}
                    onChangeText={(text) => setEditForm({ ...editForm, attempt_limit: text })}
                    keyboardType="numeric"
                    placeholder="اتركه فارغاً لعدد غير محدود"
                  />
                  <Text style={styles.formHint}>اتركه فارغاً للسماح بعدد غير محدود من المحاولات</Text>
                </View>
              </View>
            </ScrollView>
            
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonCancel]}
                onPress={() => setEditModal({ isOpen: false, exam: null })}
              >
                <Text style={styles.modalButtonCancelText}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonPrimary]}
                onPress={handleSubmit}
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalButtonPrimaryText}>حفظ التعديلات</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  // Delete Dialog
  const renderDeleteDialog = () => (
    <Modal
      visible={deleteDialog.isOpen}
      animationType="fade"
      transparent={true}
      onRequestClose={() => setDeleteDialog({ isOpen: false, exam: null })}
    >
      <View style={styles.dialogOverlay}>
        <View style={styles.dialogContent}>
          <Text style={styles.dialogTitle}>تأكيد حذف الامتحان</Text>
          <Text style={styles.dialogMessage}>
            هل أنت متأكد من حذف "{deleteDialog.exam?.title}"؟ لا يمكن التراجع عن هذا الإجراء.
          </Text>
          <View style={styles.dialogFooter}>
            <TouchableOpacity
              style={[styles.dialogButton, styles.dialogButtonCancel]}
              onPress={() => setDeleteDialog({ isOpen: false, exam: null })}
            >
              <Text style={styles.dialogButtonCancelText}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.dialogButton, styles.dialogButtonDelete]}
              onPress={() => deleteDialog.exam && handleDeleteExam(deleteDialog.exam.id)}
              disabled={actionLoading}
            >
              {actionLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.dialogButtonDeleteText}>حذف</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#1E88E5" />}
      >
        {loading ? (
          renderLoading()
        ) : error ? (
          renderError()
        ) : (
          <>
            {renderHero()}
            <View style={styles.contentWrapper}>
              {renderCourseTabsHeader()}
              {renderCourseTabContent()}
            </View>
          </>
        )}
      </ScrollView>
      
      {/* Modals */}
      {renderCreateExamModal()}
      {renderEditExamModal()}
      {renderDeleteDialog()}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F5F7FB',
  },
  heroCard: {
    margin: 16,
    borderRadius: 32,
    overflow: 'hidden',
    position: 'relative',
    minHeight: 220,
    backgroundColor: '#0F172A',
  },
  heroBackground: {
    width: '100%',
    height: 260,
  },
  heroGradient: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.55)',
  },
  heroContentCompact: {
    position: 'absolute',
    inset: 0,
    padding: 20,
    justifyContent: 'space-between',
  },
  heroHeaderRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroBadgeRow: {
    flexDirection: 'row-reverse',
    gap: 8,
    flexWrap: 'wrap',
  },
  heroPill: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  heroPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  heroActionButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitleCompact: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
    marginTop: 12,
  },
  heroSubtitleCompact: {
    color: '#E2E8F0',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
    marginTop: 4,
  },
  heroMiniStatsRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 18,
    padding: 12,
    marginTop: 16,
  },
  heroMiniStat: {
    flex: 1,
    alignItems: 'center',
  },
  heroMiniDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  heroMiniLabel: {
    color: '#E2E8F0',
    fontSize: 12,
  },
  heroMiniValue: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  contentWrapper: {
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#607D8B',
    marginBottom: 14,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
    marginTop: 8,
    width: '100%',
    alignSelf: 'stretch',
  },
  lectureCard: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 16,
    marginTop: 12,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#FAFBFF',
  },
  lectureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  lectureHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  lectureHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lectureIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(30,136,229,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  lectureTitle: {
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '700',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  lectureSubtitle: {
    fontSize: 12,
    color: '#607D8B',
    textAlign: 'right',
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  positionBadge: {
    backgroundColor: '#E3F2FD',
    color: '#1E88E5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  lectureBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  lectureTabHeader: {
    flexDirection: 'column',
    gap: 10,
    backgroundColor: '#EEF2FF',
    borderRadius: 18,
    padding: 10,
  },
  lectureTabButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#D7E3FC',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
    width: '90%',
    alignSelf: 'center',
  },
  lectureTabButtonActive: {
    backgroundColor: '#1E88E5',
    borderColor: '#1E88E5',
    shadowColor: '#1E88E5',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  lectureTabButtonText: {
    color: '#0F172A',
    fontSize: 13,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  lectureTabButtonTextActive: {
    color: '#FFFFFF',
  },
  lectureTabBadge: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#D7E3FC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  lectureTabBadgeActive: {
    borderColor: '#FFFFFF',
  },
  lectureTabBadgeText: {
    color: '#1E88E5',
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  lectureTabBadgeTextActive: {
    color: '#FFFFFF',
  },
  lectureTabContent: {
    marginTop: 14,
    gap: 12,
  },
  tabEmptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 14,
    backgroundColor: '#FAFBFF',
  },
  tabEmptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  tabEmptySubtitle: {
    fontSize: 13,
    color: '#78909C',
    marginTop: 4,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  videoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEFF1',
  },
  videoIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F44336',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
  videoSubtitle: {
    fontSize: 12,
    color: '#78909C',
    marginTop: 2,
    textAlign: 'right',
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEFF1',
  },
  fileIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fileTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  fileSubtitle: {
    fontSize: 12,
    color: '#78909C',
    marginTop: 2,
  },
  examCard: {
    backgroundColor: '#E8F5E9',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    gap: 10,
  },
  examTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1B5E20',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  examRowText: {
    fontSize: 13,
    color: '#1B5E20',
    fontFamily: Fonts?.arabic || undefined,
  },
  examIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1E88E5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  examRowTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examRowSubtitle: {
    fontSize: 12,
    color: '#607D8B',
    marginTop: 2,
    textAlign: 'right',
  },
  examRightColumn: {
    alignItems: 'flex-end',
    gap: 4,
  },
  examDuration: {
    fontSize: 12,
    color: '#607D8B',
  },
  examStatus: {
    fontSize: 12,
    fontWeight: '700',
  },
  examButton: {
    marginTop: 12,
    backgroundColor: '#1E88E5',
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  examButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  courseTabsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  courseTabButton: {
    flexBasis: '48%',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E7FF',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: 'transparent',
  },
  courseTabButtonActive: {
    backgroundColor: '#1E88E5',
    borderColor: '#1E88E5',
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 3,
  },
  courseTabIconWrapper: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#E3F2FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseTabIconWrapperActive: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  courseTabLabel: {
    fontSize: 15,
    color: '#1E40AF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  courseTabLabelActive: {
    color: '#FFFFFF',
  },
  courseExamCard: {
    marginTop: 16,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  courseExamHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  courseExamBadge: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#1E88E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseExamTitle: {
    fontSize: 18,
    color: '#0F172A',
    fontWeight: 'bold',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  courseExamSubtitle: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'right',
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  examStatusBadge: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  examStatusBadgeText: {
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
    color: '#0F172A',
  },
  examStatusActive: {
    backgroundColor: '#E6F6EF',
  },
  examStatusInactive: {
    backgroundColor: '#FFF4E5',
  },
  courseExamStats: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    marginTop: 16,
    gap: 12,
  },
  courseExamStat: {
    flex: 1,
    alignItems: 'flex-end',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 12,
    gap: 4,
  },
  courseExamStatLabel: {
    fontSize: 12,
    color: '#94A3B8',
    fontFamily: Fonts?.arabic || undefined,
  },
  courseExamStatValue: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  examStartButton: {
    marginTop: 18,
    borderRadius: 16,
    paddingVertical: 14,
    backgroundColor: '#1E88E5',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  examStartButtonDisabled: {
    backgroundColor: '#CBD5F5',
  },
  examStartButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  streamErrorCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streamErrorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  liveEmptyState: {
    marginTop: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingVertical: 32,
    alignItems: 'center',
    gap: 10,
  },
  liveEmptyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  liveEmptySubtitle: {
    fontSize: 14,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  liveStreamCard: {
    marginTop: 16,
    borderRadius: 24,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  liveStreamHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  liveStreamTitleWrapper: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  liveStreamTitle: {
    fontSize: 17,
    color: '#0F172A',
    fontWeight: 'bold',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  liveStreamSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  liveStatusBadge: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  liveStatusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  liveStreamFooter: {
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  liveActionButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: '#1E88E5',
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  liveActionSecondary: {
    backgroundColor: '#F3E8FF',
    shadowColor: '#7C3AED',
  },
  liveActionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  liveWaitingText: {
    fontSize: 13,
    color: '#94A3B8',
    fontFamily: Fonts?.arabic || undefined,
  },
  discussionCard: {
    backgroundColor: '#FFF3E0',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FFE0B2',
    gap: 10,
  },
  discussionHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
  },
  discussionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#E65100',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  discussionText: {
    fontSize: 13,
    color: '#6D4C41',
    textAlign: 'right',
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  discussionButton: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#1E88E5',
    borderRadius: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
  },
  discussionButtonText: {
    color: '#1E88E5',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#607D8B',
    textAlign: 'center',
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 12,
  },
  centeredStateText: {
    fontSize: 16,
    color: '#607D8B',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    marginTop: 12,
    backgroundColor: '#1E88E5',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 999,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  courseLoadingScreen: {
    paddingHorizontal: 20,
    paddingTop: 32,
    gap: 16,
  },
  courseLoadingHero: {
    borderRadius: 28,
    padding: 20,
    backgroundColor: '#1E88E5',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 16,
  },
  courseLoadingBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseLoadingLines: {
    flex: 1,
    gap: 10,
  },
  courseLoadingLinePrimary: {
    height: 18,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.8)',
  },
  courseLoadingLineSecondary: {
    height: 10,
    width: '70%',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  courseLoadingCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  courseLoadingImage: {
    height: 140,
    backgroundColor: '#E3F2FD',
  },
  courseLoadingTextBlock: {
    padding: 16,
    gap: 8,
  },
  courseLoadingLineWide: {
    height: 14,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  courseLoadingLineMedium: {
    width: '60%',
    height: 12,
    borderRadius: 999,
    backgroundColor: '#E5E7EB',
  },
  courseLoadingLineShort: {
    width: '40%',
    height: 10,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  // Exam Grid Styles
  examSectionHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  createExamButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#1E88E5',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 999,
    gap: 8,
  },
  createExamButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examGridContainer: {
    gap: 16,
  },
  examGridRow: {
    justifyContent: 'space-between',
  },
  examGridCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  examCardContent: {
    padding: 20,
  },
  examCardIconHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  examCardIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E3F2FD',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#BBDEFB',
  },
  examCardHeader: {
    marginBottom: 12,
  },
  examCardTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examCardInfo: {
    gap: 8,
    marginBottom: 12,
  },
  examCardInfoRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
  },
  examCardInfoText: {
    fontSize: 13,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  examCardBadges: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  examBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  examBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  examCardDate: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 12,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  examCardButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E88E5',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 999,
    gap: 8,
    marginBottom: 12,
  },
  examCardButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  examCardButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examCardActions: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    gap: 8,
  },
  examActionButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
  },
  examActionButtonEdit: {
    backgroundColor: '#FEF3C7',
  },
  examActionButtonDelete: {
    backgroundColor: '#FEE2E2',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#3B82F6',
    padding: 20,
    gap: 12,
  },
  modalHeaderIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalHeaderTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalHeaderSubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  modalBody: {
    padding: 20,
  },
  modalSection: {
    marginBottom: 24,
    padding: 16,
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  modalSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  formGroup: {
    marginBottom: 16,
  },
  formRow: {
    flexDirection: 'row-reverse',
    gap: 12,
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  formInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    backgroundColor: '#FFFFFF',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  formHint: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  switchRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalFooter: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalButtonCancel: {
    backgroundColor: '#F3F4F6',
  },
  modalButtonCancelText: {
    color: '#374151',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalButtonPrimary: {
    backgroundColor: '#1E88E5',
  },
  modalButtonPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  // Dialog Styles
  dialogOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialogContent: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
  },
  dialogTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 12,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  dialogMessage: {
    fontSize: 15,
    color: '#64748B',
    marginBottom: 24,
    textAlign: 'right',
    lineHeight: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  dialogFooter: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    gap: 12,
  },
  dialogButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogButtonCancel: {
    backgroundColor: '#F3F4F6',
  },
  dialogButtonCancelText: {
    color: '#374151',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  dialogButtonDelete: {
    backgroundColor: '#DC2626',
  },
  dialogButtonDeleteText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
});

export default CourseDetailsScreen;

