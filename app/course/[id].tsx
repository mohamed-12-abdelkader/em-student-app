import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import * as Print from 'expo-print';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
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
  is_visible?: boolean;
  created_at?: string;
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

type CourseTabKey = 'lectures' | 'exams' | 'live' | 'files' | 'students' | 'stats' | 'codes';

type CourseEnrollmentStudent = {
  id: number;
  name?: string | null;
  avatar?: string | null | { url?: string | null; secure_url?: string | null; path?: string | null };
  phone?: string | null;
  email?: string | null;
  activation_code?: string | null;
  enrolled_at?: string | null;
  subscription_status?: 'active' | 'expired' | 'suspended' | string | null;
  is_blocked_by_teacher?: boolean | null;
  blocked_at?: string | null;
  is_content_blocked?: boolean | null;
};

type CourseActivationCode = {
  id?: number;
  code?: string;
  qr_code?: string | null;
  expires_at?: string | null;
  used_at?: string | null;
  is_used?: boolean | null;
};

type CourseProgressStats = {
  total_students?: number;
  total_lectures?: number;
  total_videos?: number;
  total_lecture_exams?: number;
  total_course_exams?: number;
};

type CourseProgressStudentDetails = {
  id: number;
  name?: string;
  avatar?: string | null;
  watched_lectures_count?: number;
  total_lectures?: number;
  progress_percentage?: number;
  lectures_completion_percentage?: number;
  watched_lectures?: Array<{
    id: number;
    title?: string;
    position?: number;
    watched_videos?: number;
    total_videos?: number;
    is_watched?: boolean;
  }>;
  not_watched_lectures?: Array<{
    id: number;
    title?: string;
    position?: number;
    remaining_videos?: number;
  }>;
  solved_lecture_exams?: Array<{
    id: number;
    title?: string;
    passed?: boolean;
    grade?: number;
    total_grade?: number;
  }>;
  solved_course_exams?: Array<{
    id: number;
    title?: string;
    passed?: boolean;
    grade?: number;
    total_grade?: number;
  }>;
  not_solved_lecture_exams?: Array<{
    id: number;
    title?: string;
  }>;
  not_solved_course_exams?: Array<{
    id: number;
    title?: string;
  }>;
};

type CourseProgressResponse = {
  course_stats?: CourseProgressStats;
  completed_students?: number;
  students_details?: CourseProgressStudentDetails[];
};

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
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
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
  const [lectureVisibilityLoading, setLectureVisibilityLoading] = useState<Record<number, boolean>>({});

  // Teacher lecture CRUD
  const [lectureModalOpen, setLectureModalOpen] = useState(false);
  const [lectureModalMode, setLectureModalMode] = useState<'create' | 'edit'>('create');
  const [activeLecture, setActiveLecture] = useState<Lecture | null>(null);
  const [lectureForm, setLectureForm] = useState({ title: '', description: '', position: '1' });
  const [lectureSaving, setLectureSaving] = useState(false);

  // Video CRUD modals
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [videoModalMode, setVideoModalMode] = useState<'create' | 'edit'>('create');
  const [activeVideo, setActiveVideo] = useState<{ video: LectureVideo | null; lectureId: number | null }>({ video: null, lectureId: null });
  const [videoForm, setVideoForm] = useState({ title: '', video_url: '' });
  const [videoSaving, setVideoSaving] = useState(false);

  // File CRUD modals
  const [fileModalOpen, setFileModalOpen] = useState(false);
  const [fileModalMode, setFileModalMode] = useState<'create' | 'edit'>('create');
  const [activeFile, setActiveFile] = useState<{ file: LectureFile | null; lectureId: number | null }>({ file: null, lectureId: null });
  const [fileForm, setFileForm] = useState({ filename: '', file_url: '' });
  const [fileSaving, setFileSaving] = useState(false);

  // Lecture Exam CRUD modals
  const [lectureExamModalOpen, setLectureExamModalOpen] = useState(false);
  const [lectureExamModalMode, setLectureExamModalMode] = useState<'create' | 'edit'>('create');
  const [activeLectureExam, setActiveLectureExam] = useState<{ exam: LectureExam | null; lectureId: number | null }>({ exam: null, lectureId: null });
  const [lectureExamForm, setLectureExamForm] = useState({ title: '', total_grade: '100', is_visible: true });
  const [lectureExamSaving, setLectureExamSaving] = useState(false);

  // Activate student modal
  const [activateStudentModalOpen, setActivateStudentModalOpen] = useState(false);
  const [studentIdInput, setStudentIdInput] = useState('');
  const [activatingStudent, setActivatingStudent] = useState(false);

  // Teacher dashboard (students / statistics / activation codes)
  const [students, setStudents] = useState<CourseEnrollmentStudent[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);
  const [studentsActionLoading, setStudentsActionLoading] = useState(false);

  const [progressData, setProgressData] = useState<CourseProgressResponse | null>(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState<string | null>(null);
  const [progressFilter, setProgressFilter] = useState<'all' | 'completed' | 'incomplete'>('all');
  const [progressSearch, setProgressSearch] = useState('');
  const [expandedProgressStudentId, setExpandedProgressStudentId] = useState<number | null>(null);

  const [activationCodes, setActivationCodes] = useState<CourseActivationCode[]>([]);
  const [codesLoading, setCodesLoading] = useState(false);
  const [codesError, setCodesError] = useState<string | null>(null);
  const [createCodesModalOpen, setCreateCodesModalOpen] = useState(false);
  const [codesCount, setCodesCount] = useState('1');
  const [codesExpiresAt, setCodesExpiresAt] = useState('');
  const [codesCreating, setCodesCreating] = useState(false);
  const [pdfRangeModalOpen, setPdfRangeModalOpen] = useState(false);
  const [pdfStartIndex, setPdfStartIndex] = useState('1');
  const [pdfEndIndex, setPdfEndIndex] = useState('');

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
  const courseTabItems = useMemo(() => {
    const base = [
      { key: 'files' as CourseTabKey, label: 'ملفات', icon: 'folder' },
      { key: 'exams' as CourseTabKey, label: 'امتحانات', icon: 'grading' },
      { key: 'live' as CourseTabKey, label: 'مباشر', icon: 'live-tv' },

      { key: 'lectures' as CourseTabKey, label: 'المحتوى', icon: 'menu-book' },
    ];

    if (isTeacher) {
      base.unshift({ key: 'students' as CourseTabKey, label: 'الطلاب', icon: 'groups' });
      base.unshift({ key: 'stats' as CourseTabKey, label: 'إحصائيات', icon: 'insights' });
      base.unshift({ key: 'codes' as CourseTabKey, label: 'أكواد', icon: 'qr-code-2' });
    }

    return base;
  }, [isTeacher]);

  const checkUserRole = async () => {
    try {
      const userStr = await storage.getItem('user');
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
      const token = await storage.getItem('token');
      setAuthToken(token);

      // Check user role
      let userIsTeacher = false;
      try {
        const userStr = await storage.getItem('user');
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

  const fetchEnrollments = async () => {
    if (!courseId) return;
    try {
      setStudentsLoading(true);
      setStudentsError(null);
      const token = await storage.getItem('token');
      const res = await baseUrl.get<{ students?: CourseEnrollmentStudent[] }>(`api/course/${courseId}/enrollments`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      setStudents(Array.isArray(res.data?.students) ? res.data.students : []);
    } catch (e: any) {
      setStudents([]);
      setStudentsError(e?.response?.data?.message || 'تعذر تحميل الطلاب.');
    } finally {
      setStudentsLoading(false);
    }
  };

  const blockAllStudents = async () => {
    if (!courseId) return;
    try {
      setStudentsActionLoading(true);
      const token = await storage.getItem('token');
      await baseUrl.post(`/api/courses/${courseId}/block-all`, {}, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      await fetchEnrollments();
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حظر جميع الطلاب.');
    } finally {
      setStudentsActionLoading(false);
    }
  };

  const unblockAllStudents = async () => {
    if (!courseId) return;
    try {
      setStudentsActionLoading(true);
      const token = await storage.getItem('token');
      await baseUrl.post(`/api/courses/${courseId}/unblock-all`, {}, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      await fetchEnrollments();
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر إلغاء حظر جميع الطلاب.');
    } finally {
      setStudentsActionLoading(false);
    }
  };

  const blockStudent = async (studentId: number) => {
    if (!courseId) return;
    try {
      setStudentsActionLoading(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        `/api/courses/${courseId}/block-student`,
        { student_id: studentId },
        { headers: token ? { Authorization: `Bearer ${token}` } : undefined }
      );
      await fetchEnrollments();
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حظر الطالب.');
    } finally {
      setStudentsActionLoading(false);
    }
  };

  const unblockStudent = async (studentId: number) => {
    if (!courseId) return;
    try {
      setStudentsActionLoading(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        `/api/courses/${courseId}/unblock-student`,
        { student_id: studentId },
        { headers: token ? { Authorization: `Bearer ${token}` } : undefined }
      );
      await fetchEnrollments();
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر إلغاء حظر الطالب.');
    } finally {
      setStudentsActionLoading(false);
    }
  };

  const blockSelectedStudents = async () => {
    if (!courseId) return;
    if (selectedStudentIds.length === 0) return;
    try {
      setStudentsActionLoading(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        `/api/courses/${courseId}/block-students`,
        { student_ids: selectedStudentIds },
        { headers: token ? { Authorization: `Bearer ${token}` } : undefined }
      );
      setSelectedStudentIds([]);
      await fetchEnrollments();
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حظر الطلاب المحددين.');
    } finally {
      setStudentsActionLoading(false);
    }
  };

  const unblockSelectedStudents = async () => {
    if (!courseId) return;
    if (selectedStudentIds.length === 0) return;
    try {
      setStudentsActionLoading(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        `/api/courses/${courseId}/unblock-students`,
        { student_ids: selectedStudentIds },
        { headers: token ? { Authorization: `Bearer ${token}` } : undefined }
      );
      setSelectedStudentIds([]);
      await fetchEnrollments();
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر إلغاء حظر الطلاب المحددين.');
    } finally {
      setStudentsActionLoading(false);
    }
  };

  const deleteEnrollment = async (studentId: number, studentName?: string) => {
    if (!courseId) return;
    Alert.alert('حذف طالب', `هل تريد حذف ${studentName || 'الطالب'} من الكورس؟`, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            setStudentsActionLoading(true);
            const token = await storage.getItem('token');
            await baseUrl.delete(`api/courses/${courseId}/enrollments/${studentId}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            });
            await fetchEnrollments();
          } catch (e: any) {
            Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حذف الطالب.');
          } finally {
            setStudentsActionLoading(false);
          }
        },
      },
    ]);
  };

  const fetchProgress = async () => {
    if (!courseId) return;
    try {
      setProgressLoading(true);
      setProgressError(null);
      const token = await storage.getItem('token');
      const res = await baseUrl.get<CourseProgressResponse>(`/api/course/${courseId}/students-progress`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      setProgressData(res.data ?? null);
    } catch (e: any) {
      setProgressData(null);
      setProgressError(e?.response?.data?.message || 'تعذر تحميل إحصائيات التقدم.');
    } finally {
      setProgressLoading(false);
    }
  };

  const fetchActivationCodes = async () => {
    if (!courseId) return;
    try {
      setCodesLoading(true);
      setCodesError(null);
      const token = await storage.getItem('token');
      const res = await baseUrl.get<{ activation_codes?: CourseActivationCode[] }>(`api/course/my-activation-codes?course_id=${courseId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      setActivationCodes(Array.isArray(res.data?.activation_codes) ? res.data.activation_codes : []);
    } catch (e: any) {
      setActivationCodes([]);
      setCodesError(e?.response?.data?.message || 'تعذر تحميل الأكواد.');
    } finally {
      setCodesLoading(false);
    }
  };

  const createActivationCodes = async () => {
    if (!courseId) return;
    const count = Number(String(codesCount || '').trim());
    if (!Number.isFinite(count) || count <= 0) {
      Alert.alert('خطأ', 'من فضلك اكتب عدد أكواد صحيح.');
      return;
    }

    try {
      setCodesCreating(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        'api/course/activation-code',
        {
          course_id: Number(courseId),
          count,
        },
        { headers: token ? { Authorization: `Bearer ${token}` } : undefined }
      );
      setCreateCodesModalOpen(false);
      await fetchActivationCodes();
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر إنشاء الأكواد.');
    } finally {
      setCodesCreating(false);
    }
  };

  const generateCodeCardHTML = (code: CourseActivationCode, logoBase64: string, courseName?: string, teacherName?: string, gradeName?: string) => {
    const qrCodeUrl = code.qr_code || '';
    const codeText = code.code || '—';

    return `
      <div style="
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        justify-content: space-between;
        padding: 6px;
        box-sizing: border-box;
        border: 1px solid #E5E7EB;
        border-radius: 4px;
        background: white;
        position: relative;
        min-height: 85px;
        overflow: hidden;
      ">
        ${logoBase64 ? `
        <!-- Background Logo (Watermark) -->
        <div style="
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 120px;
          height: 120px;
          opacity: 0.12;
          z-index: 0;
          pointer-events: none;
        ">
           <Image
            source=${require('@/assets/images/Picsart_25-08-26_23-28-39-014.png')}
            style={styles.logo}
            contentFit="contain"
          />
        </div>
        ` : ''}
        
        <!-- Header: Grade and Teacher Name -->
        <div style="
          display: flex;
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          margin-bottom: 4px;
          position: relative;
          z-index: 1;
        ">
          <div style="
            font-size: 9px;
            font-weight: bold;
            color: #3B82F6;
            text-align: right;
            font-family: Arial, sans-serif;
          ">${gradeName || 'الصف الثالث الثانوي'}</div>
          <div style="
            font-size: 10px;
            font-weight: bold;
            color: #3B82F6;
            text-align: right;
            font-family: Arial, sans-serif;
          ">${teacherName || 'شريف رشدي'}</div>
        </div>
        
        <!-- Main Content: QR Code and Activation Code (Side by Side) -->
        <div style="
          display: flex;
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          gap: 8px;
          flex: 1;
          position: relative;
          z-index: 1;
        ">
          <!-- QR Code (Left) -->
          <div style="
            width: 50px;
            height: 50px;
            border: 1px solid #E5E7EB;
            border-radius: 3px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #FFFFFF;
            flex-shrink: 0;
          ">
            ${qrCodeUrl ? `
              <img src="${qrCodeUrl}" style="width: 100%; height: 100%; object-fit: contain;" />
            ` : `
              <div style="
                width: 100%;
                height: 100%;
                display: flex;
                align-items: center;
                justify-content: center;
                color: #6B7280;
                font-size: 7px;
                text-align: center;
              ">QR</div>
            `}
          </div>
          
          <!-- Activation Code (Right) -->
          <div style="
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            justify-content: center;
            text-align: right;
            position: relative;
          ">
            <div style="
              font-size: 8px;
              font-weight: bold;
              color: #3B82F6;
              margin-bottom: 3px;
              font-family: Arial, sans-serif;
            ">كود التفعيل</div>
            <div style="
              font-size: 11px;
              font-weight: bold;
              color: #DC2626;
              font-family: 'Courier New', monospace;
              letter-spacing: 1px;
            ">${codeText}</div>
          </div>
        </div>
      </div>
    `;
  };

  const generatePDFForCodes = async (startIdx?: number, endIdx?: number) => {
    if (activationCodes.length === 0) {
      Alert.alert('لا توجد أكواد', 'لا توجد أكواد لتحميلها.');
      return;
    }

    try {
      setCodesLoading(true);

      // تحميل اللوجو وتحويله إلى base64
      let logoBase64 = '';
      try {
        console.log('[PDF] Starting logo load...');
        const logoModule = require('@/assets/images/Picsart_25-08-26_23-28-39-014.png');
        const logoAsset = Asset.fromModule(logoModule);

        // تحميل الصورة
        await logoAsset.downloadAsync();
        console.log('[PDF] Logo asset downloaded:', {
          localUri: logoAsset.localUri,
          uri: logoAsset.uri,
        });

        // الحصول على URI - في بعض الحالات نحتاج لاستخدام uri مباشرة
        let logoUri: string | null = null;

        // محاولة الحصول على localUri أولاً
        if (logoAsset.localUri) {
          logoUri = logoAsset.localUri;
          console.log('[PDF] Using localUri:', logoUri);
        } else if (logoAsset.uri) {
          console.log('[PDF] Using uri:', logoAsset.uri);
          // إذا كان URI هو رابط HTTP/HTTPS، نحتاج لتحميله أولاً
          if (logoAsset.uri.startsWith('http://') || logoAsset.uri.startsWith('https://')) {
            // تحميل الصورة من الرابط
            try {
              const docDir = (FileSystem as any).documentDirectory || '';
              if (docDir) {
                const downloadResult = await FileSystem.downloadAsync(
                  logoAsset.uri,
                  docDir + 'logo.png'
                );
                logoUri = downloadResult.uri;
                console.log('[PDF] Downloaded logo to:', logoUri);
              } else {
                console.warn('[PDF] documentDirectory is null');
              }
            } catch (e) {
              console.warn('[PDF] Error downloading logo:', e);
            }
          } else {
            logoUri = logoAsset.uri;
          }
        }

        if (logoUri) {
          // التحقق من أن الملف موجود
          const fileInfo = await FileSystem.getInfoAsync(logoUri);
          console.log('[PDF] File info:', fileInfo);
          if (fileInfo.exists) {
            logoBase64 = await FileSystem.readAsStringAsync(logoUri, {
              encoding: 'base64' as any,
            });
            console.log('[PDF] Logo loaded successfully, base64 length:', logoBase64.length);
            if (logoBase64.length === 0) {
              console.warn('[PDF] Warning: base64 string is empty!');
            }
          } else {
            console.warn('[PDF] Logo file does not exist at:', logoUri);
          }
        } else {
          console.warn('[PDF] Logo URI is null or undefined');
        }
      } catch (logoError: any) {
        console.error('[PDF] Error loading logo:', logoError);
        console.error('[PDF] Error details:', {
          message: logoError?.message,
          stack: logoError?.stack,
        });
        // استمر بدون اللوجو إذا فشل التحميل
        logoBase64 = '';
      }

      if (!logoBase64) {
        console.warn('[PDF] Logo base64 is empty, cards will be generated without logo watermark');
      }

      const courseName = course?.title || '';
      const teacherName = course?.teacher_name || currentUser?.name || 'شريف رشدي';
      const gradeName = course?.grade_name || 'الصف الثالث الثانوي';

      // تحديد الأكواد المطلوبة
      const start = startIdx !== undefined ? Math.max(0, startIdx - 1) : 0;
      const end = endIdx !== undefined ? Math.min(activationCodes.length, endIdx) : activationCodes.length;
      const selectedCodes = activationCodes.slice(start, end);

      if (selectedCodes.length === 0) {
        Alert.alert('خطأ', 'لا توجد أكواد في النطاق المحدد.');
        setCodesLoading(false);
        return;
      }

      // تقسيم الأكواد إلى مجموعات من 20 كود لكل صفحة (4 أعمدة × 5 صفوف)
      const codesPerPage = 20;
      const columns = 4;
      const rowsPerPage = 5;

      // إنشاء HTML لجميع الصفحات
      let allPagesHTML = '';

      for (let pageIndex = 0; pageIndex < Math.ceil(selectedCodes.length / codesPerPage); pageIndex++) {
        const pageStartIdx = pageIndex * codesPerPage;
        const pageEndIdx = Math.min(pageStartIdx + codesPerPage, selectedCodes.length);
        const pageCodes = selectedCodes.slice(pageStartIdx, pageEndIdx);

        // إنشاء grid من 4 أعمدة و 5 صفوف مع هوامش متساوية
        let pageHTML = '';
        for (let row = 0; row < rowsPerPage; row++) {
          pageHTML += '<div style="display: flex; gap: 4mm; margin-bottom: 4mm; page-break-inside: avoid;">';
          for (let col = 0; col < columns; col++) {
            const codeIndex = row * columns + col;
            if (codeIndex < pageCodes.length) {
              const code = pageCodes[codeIndex];
              pageHTML += `
                <div style="flex: 1; min-height: 95px; page-break-inside: avoid;">
                  ${generateCodeCardHTML(code, logoBase64, courseName, teacherName, gradeName)}
                </div>
              `;
            } else {
              // مساحة فارغة إذا لم يكن هناك كود
              pageHTML += '<div style="flex: 1; page-break-inside: avoid;"></div>';
            }
          }
          pageHTML += '</div>';
        }

        allPagesHTML += `
          <div style="page-break-after: ${pageIndex < Math.ceil(selectedCodes.length / codesPerPage) - 1 ? 'always' : 'auto'}; padding: 10mm; page-break-inside: avoid;">
            ${pageHTML}
          </div>
        `;
      }

      const fullHTML = `
        <!DOCTYPE html>
        <html dir="rtl">
          <head>
            <meta charset="UTF-8">
            <style>
              @page {
                size: A4 landscape;
                margin: 0;
              }
              body {
                margin: 0;
                padding: 0;
                font-family: Arial, sans-serif;
                direction: rtl;
              }
              .page-container {
                page-break-inside: avoid;
              }
              .card-row {
                page-break-inside: avoid;
              }
              .card {
                page-break-inside: avoid;
              }
            </style>
          </head>
          <body>
            ${allPagesHTML}
          </body>
        </html>
      `;

      // إنشاء PDF
      const { uri } = await Print.printToFileAsync({
        html: fullHTML,
        base64: false,
      });

      // مشاركة الملف
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'تحميل أكواد التفعيل',
        });
      } else {
        Alert.alert('نجح', `تم إنشاء PDF بنجاح في: ${uri}`);
      }

      setPdfRangeModalOpen(false);
      setPdfStartIndex('1');
      setPdfEndIndex('');
    } catch (error: any) {
      console.error('Error generating PDF:', error);
      Alert.alert('خطأ', 'فشل في إنشاء PDF: ' + (error?.message || 'خطأ غير معروف'));
    } finally {
      setCodesLoading(false);
    }
  };

  const handleOpenPDFRangeModal = () => {
    if (activationCodes.length === 0) {
      Alert.alert('لا توجد أكواد', 'لا توجد أكواد لتحميلها.');
      return;
    }
    setPdfEndIndex(String(activationCodes.length));
    setPdfRangeModalOpen(true);
  };

  // Video CRUD functions
  const createVideo = async () => {
    if (!activeVideo.lectureId || !videoForm.title.trim() || !videoForm.video_url.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال جميع البيانات المطلوبة');
      return;
    }
    try {
      setVideoSaving(true);
      const token = await storage.getItem('token');
      await baseUrl.post(`api/course/lecture/${activeVideo.lectureId}/videos`, {
        title: videoForm.title,
        video_url: videoForm.video_url,
      }, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      Alert.alert('نجح', 'تم إضافة الفيديو بنجاح');
      setVideoModalOpen(false);
      setVideoForm({ title: '', video_url: '' });
      await fetchCourseData({ showSpinner: false });
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر إضافة الفيديو.');
    } finally {
      setVideoSaving(false);
    }
  };

  const updateVideo = async () => {
    if (!activeVideo.video?.id || !videoForm.title.trim() || !videoForm.video_url.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال جميع البيانات المطلوبة');
      return;
    }
    try {
      setVideoSaving(true);
      const token = await storage.getItem('token');
      await baseUrl.put(`api/course/lecture-video/${activeVideo.video.id}`, {
        title: videoForm.title,
        video_url: videoForm.video_url,
      }, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      Alert.alert('نجح', 'تم تعديل الفيديو بنجاح');
      setVideoModalOpen(false);
      setVideoForm({ title: '', video_url: '' });
      await fetchCourseData({ showSpinner: false });
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر تعديل الفيديو.');
    } finally {
      setVideoSaving(false);
    }
  };

  const deleteVideo = async (videoId: number, videoTitle?: string) => {
    Alert.alert('حذف فيديو', `هل تريد حذف "${videoTitle || 'الفيديو'}"؟`, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            const token = await storage.getItem('token');
            await baseUrl.delete(`api/course/lecture-video/${videoId}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            });
            Alert.alert('نجح', 'تم حذف الفيديو بنجاح');
            await fetchCourseData({ showSpinner: false });
          } catch (e: any) {
            Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حذف الفيديو.');
          }
        },
      },
    ]);
  };

  // File CRUD functions
  const createFile = async () => {
    if (!activeFile.lectureId || !fileForm.filename.trim() || !fileForm.file_url.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال جميع البيانات المطلوبة');
      return;
    }
    try {
      setFileSaving(true);
      const token = await storage.getItem('token');
      await baseUrl.post(`api/course/lecture/${activeFile.lectureId}/files`, {
        filename: fileForm.filename,
        file_url: fileForm.file_url,
      }, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      Alert.alert('نجح', 'تم إضافة الملف بنجاح');
      setFileModalOpen(false);
      setFileForm({ filename: '', file_url: '' });
      await fetchCourseData({ showSpinner: false });
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر إضافة الملف.');
    } finally {
      setFileSaving(false);
    }
  };

  const updateFile = async () => {
    if (!activeFile.file?.id || !fileForm.filename.trim() || !fileForm.file_url.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال جميع البيانات المطلوبة');
      return;
    }
    try {
      setFileSaving(true);
      const token = await storage.getItem('token');
      await baseUrl.put(`api/course/lecture-file/${activeFile.file.id}`, {
        filename: fileForm.filename,
        file_url: fileForm.file_url,
      }, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      Alert.alert('نجح', 'تم تعديل الملف بنجاح');
      setFileModalOpen(false);
      setFileForm({ filename: '', file_url: '' });
      await fetchCourseData({ showSpinner: false });
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر تعديل الملف.');
    } finally {
      setFileSaving(false);
    }
  };

  const deleteFile = async (fileId: number, fileName?: string) => {
    Alert.alert('حذف ملف', `هل تريد حذف "${fileName || 'الملف'}"؟`, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            const token = await storage.getItem('token');
            await baseUrl.delete(`api/course/lecture-file/${fileId}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            });
            Alert.alert('نجح', 'تم حذف الملف بنجاح');
            await fetchCourseData({ showSpinner: false });
          } catch (e: any) {
            Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حذف الملف.');
          }
        },
      },
    ]);
  };

  // Lecture Exam CRUD functions
  const createLectureExam = async () => {
    if (!activeLectureExam.lectureId || !lectureExamForm.title.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال عنوان الامتحان');
      return;
    }
    try {
      setLectureExamSaving(true);
      const token = await storage.getItem('token');
      await baseUrl.post(`api/course/lecture/${activeLectureExam.lectureId}/exam`, {
        title: lectureExamForm.title,
        total_grade: Number(lectureExamForm.total_grade) || 100,
        is_visible: lectureExamForm.is_visible,
      }, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      Alert.alert('نجح', 'تم إضافة الامتحان بنجاح');
      setLectureExamModalOpen(false);
      setLectureExamForm({ title: '', total_grade: '100', is_visible: true });
      await fetchCourseData({ showSpinner: false });
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر إضافة الامتحان.');
    } finally {
      setLectureExamSaving(false);
    }
  };

  const updateLectureExam = async () => {
    if (!activeLectureExam.exam?.id || !lectureExamForm.title.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال عنوان الامتحان');
      return;
    }
    try {
      setLectureExamSaving(true);
      const token = await storage.getItem('token');
      await baseUrl.patch(`api/course/lecture/exam/${activeLectureExam.exam.id}`, {
        title: lectureExamForm.title,
        total_grade: Number(lectureExamForm.total_grade) || 100,
        is_visible: lectureExamForm.is_visible,
      }, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      Alert.alert('نجح', 'تم تعديل الامتحان بنجاح');
      setLectureExamModalOpen(false);
      setLectureExamForm({ title: '', total_grade: '100', is_visible: true });
      await fetchCourseData({ showSpinner: false });
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر تعديل الامتحان.');
    } finally {
      setLectureExamSaving(false);
    }
  };

  const deleteLectureExam = async (examId: number, examTitle?: string) => {
    Alert.alert('حذف امتحان', `هل تريد حذف "${examTitle || 'الامتحان'}"؟`, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            const token = await storage.getItem('token');
            await baseUrl.delete(`api/course/lecture/exam/${examId}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            });
            Alert.alert('نجح', 'تم حذف الامتحان بنجاح');
            await fetchCourseData({ showSpinner: false });
          } catch (e: any) {
            Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حذف الامتحان.');
          }
        },
      },
    ]);
  };

  const toggleLectureVisibility = async (lectureId: number, currentVisibility: boolean) => {
    try {
      setLectureVisibilityLoading((prev) => ({ ...prev, [lectureId]: true }));
      const token = await storage.getItem('token');
      await baseUrl.patch(`api/course/lecture/${lectureId}/visibility`, {
        is_visible: !currentVisibility,
      }, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      // Update local state
      setLectures((prev) =>
        prev.map((lec) => (lec.id === lectureId ? { ...lec, is_visible: !currentVisibility } : lec))
      );
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر تغيير حالة المحاضرة.');
    } finally {
      setLectureVisibilityLoading((prev) => ({ ...prev, [lectureId]: false }));
    }
  };

  const handleActivateStudent = async () => {
    if (!studentIdInput.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال رقم الطالب');
      return;
    }

    if (!courseId) {
      Alert.alert('خطأ', 'معرف الكورس غير متاح');
      return;
    }

    try {
      setActivatingStudent(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        `api/course/${courseId}/open-for-student/${studentIdInput.trim()}`,
        {},
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        }
      );

      Alert.alert('نجح', `تم تفعيل الطالب برقم ${studentIdInput.trim()} للكورس بنجاح`);
      setActivateStudentModalOpen(false);
      setStudentIdInput('');
      // Refresh course data
      await fetchCourseData({ showSpinner: false });
    } catch (e: any) {
      Alert.alert('خطأ في التفعيل', e?.response?.data?.message || 'حدث خطأ غير متوقع');
    } finally {
      setActivatingStudent(false);
    }
  };

  useEffect(() => {
    if (!isTeacher || !courseId) return;
    if (activeCourseTab === 'students' && students.length === 0 && !studentsLoading) fetchEnrollments();
    if (activeCourseTab === 'stats' && !progressData && !progressLoading) fetchProgress();
    if (activeCourseTab === 'codes' && activationCodes.length === 0 && !codesLoading) fetchActivationCodes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCourseTab, isTeacher, courseId]);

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

  const openCreateLecture = () => {
    setLectureModalMode('create');
    setActiveLecture(null);
    setLectureForm({ title: '', description: '', position: '1' });
    setLectureModalOpen(true);
  };

  const openEditLecture = (lecture: Lecture) => {
    setLectureModalMode('edit');
    setActiveLecture(lecture);
    setLectureForm({
      title: lecture.title || '',
      description: lecture.description || '',
      position: lecture.position != null ? String(lecture.position) : '1',
    });
    setLectureModalOpen(true);
  };

  const submitLecture = async () => {
    if (!courseId) return;
    if (lectureSaving) return;
    const title = lectureForm.title.trim();
    if (!title) {
      Alert.alert('بيانات ناقصة', 'من فضلك اكتب عنوان المحاضرة.');
      return;
    }
    const positionNum = Number(String(lectureForm.position || '').trim());
    const payload: any = {
      title,
      description: lectureForm.description?.trim() || '',
      position: Number.isFinite(positionNum) && positionNum > 0 ? positionNum : 1,
    };

    try {
      setLectureSaving(true);
      const token = await storage.getItem('token');
      if (lectureModalMode === 'create') {
        await baseUrl.post(`api/course/${courseId}/lectures`, payload, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
      } else {
        if (!activeLecture?.id) throw new Error('Missing lecture id');
        await baseUrl.put(`api/course-content/lectures/${activeLecture.id}`, payload, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
      }

      setLectureModalOpen(false);
      setActiveLecture(null);
      await fetchCourseData({ showSpinner: false });
    } catch (e: any) {
      Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حفظ المحاضرة.');
    } finally {
      setLectureSaving(false);
    }
  };

  const confirmDeleteLecture = (lecture: Lecture) => {
    Alert.alert('حذف المحاضرة', `هل تريد حذف "${lecture.title}"؟`, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            const token = await storage.getItem('token');
            await baseUrl.delete(`api/course-content/lectures/${lecture.id}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            });
            await fetchCourseData({ showSpinner: false });
          } catch (e: any) {
            Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حذف المحاضرة.');
          }
        },
      },
    ]);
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
      <MaterialIcons name="error-outline" size={56} color={colors.error} />
      <Text style={[styles.centeredStateText, { color: colors.error, marginTop: 12 }]}>{error}</Text>
      <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={() => fetchCourseData()}>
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
        {isTeacher && (
          <TouchableOpacity
            style={[styles.activateStudentButton, { backgroundColor: colors.success }]}
            onPress={() => setActivateStudentModalOpen(true)}
            activeOpacity={0.85}
          >
            <MaterialIcons name="person-add" size={20} color="#FFFFFF" />
            <Text style={styles.activateStudentButtonText}>تفعيل طالب</Text>
          </TouchableOpacity>
        )}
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
          <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
            <MaterialIcons name="ondemand-video" size={36} color={colors.secondary} />
            <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>لا توجد فيديوهات بعد</Text>
            <Text style={[styles.tabEmptySubtitle, { color: colors.secondary }]}>
              سيتم إضافة فيديوهات تعليمية لهذه المحاضرة قريباً
            </Text>
            {isTeacher && (
              <TouchableOpacity
                style={[styles.addButton, { backgroundColor: colors.success, marginTop: 16 }]}
                onPress={() => {
                  setActiveVideo({ video: null, lectureId: lecture.id });
                  setVideoForm({ title: '', video_url: '' });
                  setVideoModalMode('create');
                  setVideoModalOpen(true);
                }}
              >
                <MaterialIcons name="add" size={20} color="#FFFFFF" />
                <Text style={styles.addButtonText}>إضافة فيديو</Text>
              </TouchableOpacity>
            )}
          </View>
        );
      }
      return (
        <View style={{ gap: 12 }}>
          {lecture.videos.map((video) => (
            <View key={video.id} style={[styles.videoRow, { borderBottomColor: colors.cardBorder, backgroundColor: colors.cardBackground }]}>
              <TouchableOpacity
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                onPress={() => router.push(`/video/${video.id}` as never)}
              >
                <View style={styles.videoIcon}>
                  <MaterialIcons name="play-arrow" size={20} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.videoTitle, { color: colors.text }]}>{video.title || 'فيديو تعليمي'}</Text>
                  <Text style={[styles.videoSubtitle, { color: colors.secondary }]}>اضغط لبدء المشاهدة</Text>
                </View>
                <MaterialIcons name="chevron-left" size={20} color={colors.secondary} />
              </TouchableOpacity>
              {isTeacher && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.lectureMiniAction, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}
                    onPress={() => {
                      setActiveVideo({ video, lectureId: lecture.id });
                      setVideoForm({ title: video.title || '', video_url: video.video_url || '' });
                      setVideoModalMode('edit');
                      setVideoModalOpen(true);
                    }}
                  >
                    <MaterialIcons name="edit" size={16} color={colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.lectureMiniAction, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' }]}
                    onPress={() => deleteVideo(video.id, video.title || undefined)}
                  >
                    <MaterialIcons name="delete-outline" size={16} color={colors.error} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))}
          {isTeacher && (
            <TouchableOpacity
              style={[styles.addButton, { backgroundColor: colors.success }]}
              onPress={() => {
                setActiveVideo({ video: null, lectureId: lecture.id });
                setVideoForm({ title: '', video_url: '' });
                setVideoModalMode('create');
                setVideoModalOpen(true);
              }}
            >
              <MaterialIcons name="add" size={20} color="#FFFFFF" />
              <Text style={styles.addButtonText}>إضافة فيديو جديد</Text>
            </TouchableOpacity>
          )}
        </View>
      );
    };

    const renderFilesTab = () => {
      if (!lecture.files?.length) {
        return (
          <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
            <MaterialIcons name="folder" size={36} color={colors.secondary} />
            <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>لا توجد ملفات مرفقة</Text>
            <Text style={[styles.tabEmptySubtitle, { color: colors.secondary }]}>
              عند إرفاق ملفات للكورس ستظهر هنا للتحميل
            </Text>
            {isTeacher && (
              <TouchableOpacity
                style={[styles.addButton, { backgroundColor: colors.primary, marginTop: 16 }]}
                onPress={() => {
                  setActiveFile({ file: null, lectureId: lecture.id });
                  setFileForm({ filename: '', file_url: '' });
                  setFileModalMode('create');
                  setFileModalOpen(true);
                }}
              >
                <MaterialIcons name="add" size={20} color="#FFFFFF" />
                <Text style={styles.addButtonText}>إضافة ملف</Text>
              </TouchableOpacity>
            )}
          </View>
        );
      }
      return (
        <View style={{ gap: 12 }}>
          {lecture.files.map((file) => (
            <View key={file.id} style={[styles.fileRow, { borderBottomColor: colors.cardBorder, backgroundColor: colors.cardBackground }]}>
              <TouchableOpacity
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                onPress={() => handleOpenLink(file.file_url)}
              >
                <View style={[styles.fileIcon, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD' }]}>
                  <MaterialIcons name="picture-as-pdf" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <Text style={[styles.fileTitle, { color: colors.text }]}>{file.filename || 'ملف تعليمي'}</Text>
                  {file.file_url ? (
                    <Text style={[styles.fileSubtitle, { color: colors.secondary }]} numberOfLines={1}>
                      {file.file_url}
                    </Text>
                  ) : null}
                </View>
                <MaterialIcons name="download" size={18} color={colors.secondary} />
              </TouchableOpacity>
              {isTeacher && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.lectureMiniAction, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}
                    onPress={() => {
                      setActiveFile({ file, lectureId: lecture.id });
                      setFileForm({ filename: file.filename || '', file_url: file.file_url || '' });
                      setFileModalMode('edit');
                      setFileModalOpen(true);
                    }}
                  >
                    <MaterialIcons name="edit" size={16} color={colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.lectureMiniAction, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' }]}
                    onPress={() => deleteFile(file.id, file.filename || undefined)}
                  >
                    <MaterialIcons name="delete-outline" size={16} color={colors.error} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))}
          {isTeacher && (
            <TouchableOpacity
              style={[styles.addButton, { backgroundColor: colors.primary }]}
              onPress={() => {
                setActiveFile({ file: null, lectureId: lecture.id });
                setFileForm({ filename: '', file_url: '' });
                setFileModalMode('create');
                setFileModalOpen(true);
              }}
            >
              <MaterialIcons name="add" size={20} color="#FFFFFF" />
              <Text style={styles.addButtonText}>إضافة ملف جديد</Text>
            </TouchableOpacity>
          )}
        </View>
      );
    };

    const renderExamTab = () => {
      if (!lecture.exam) {
        return (
          <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
            <MaterialIcons name="quiz" size={36} color={colors.secondary} />
            <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>لا يوجد امتحان لهذه المحاضرة</Text>
            <Text style={[styles.tabEmptySubtitle, { color: colors.secondary }]}>
              عند تفعيل الامتحان سيظهر هنا لتتمكن من مراجعته
            </Text>
            {isTeacher && (
              <TouchableOpacity
                style={[styles.addButton, { backgroundColor: colors.success, marginTop: 16 }]}
                onPress={() => {
                  setActiveLectureExam({ exam: null, lectureId: lecture.id });
                  setLectureExamForm({ title: '', total_grade: '100', is_visible: true });
                  setLectureExamModalMode('create');
                  setLectureExamModalOpen(true);
                }}
              >
                <MaterialIcons name="add" size={20} color="#FFFFFF" />
                <Text style={styles.addButtonText}>إضافة امتحان</Text>
              </TouchableOpacity>
            )}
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
        <View style={[styles.examCard, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E8F5E9', borderColor: colors.cardBorder }]}>
          <Text style={[styles.examTitle, { color: colors.text }]}>{lecture.exam.title || 'امتحان المحاضرة'}</Text>
          <View style={styles.examRow}>
            <MaterialIcons name="grading" size={18} color={colors.success} />
            <Text style={[styles.examRowText, { color: colors.text }]}>
              الدرجة الكاملة: {lecture.exam.total_grade ?? '--'}
            </Text>
          </View>
          <View style={styles.examRow}>
            <MaterialIcons name="visibility" size={18} color={colors.success} />
            <Text style={[styles.examRowText, { color: colors.text }]}>
              {lecture.exam.is_visible ? 'متاح للطلاب' : 'قيد الإعداد'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <TouchableOpacity style={[styles.examButton, { backgroundColor: colors.primary, flex: 1 }]} onPress={handleStartExam}>
              <MaterialIcons name="play-arrow" size={20} color="#FFFFFF" />
              <Text style={styles.examButtonText}>{isTeacher ? 'عرض الامتحان' : 'ابدأ الامتحان'}</Text>
            </TouchableOpacity>
            {isTeacher && (
              <>
                <TouchableOpacity
                  style={[styles.lectureMiniAction, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF', paddingHorizontal: 12 }]}
                  onPress={() => {
                    setActiveLectureExam({ exam: lecture.exam, lectureId: lecture.id });
                    setLectureExamForm({
                      title: lecture.exam?.title || '',
                      total_grade: String(lecture.exam?.total_grade || 100),
                      is_visible: lecture.exam?.is_visible ?? true,
                    });
                    setLectureExamModalMode('edit');
                    setLectureExamModalOpen(true);
                  }}
                >
                  <MaterialIcons name="edit" size={18} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.lectureMiniAction, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2', paddingHorizontal: 12 }]}
                  onPress={() => deleteLectureExam(lecture.exam?.id || 0, lecture.exam?.title || undefined)}
                >
                  <MaterialIcons name="delete-outline" size={18} color={colors.error} />
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      );
    };

    const renderDiscussionTab = () => (
      <View style={[styles.discussionContainer, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FFF7ED', borderColor: colors.cardBorder }]}>
        <View style={styles.discussionIconArea}>
          <View style={[styles.discussionIconCircle, { backgroundColor: '#FFEDD5' }]}>
            <MaterialIcons name="forum" size={24} color="#F97316" />
          </View>
        </View>
        <View style={styles.discussionContent}>
          <Text style={[styles.discussionTitleNew, { color: colors.text }]}>ساحة النقاش</Text>
          <Text style={[styles.discussionDesc, { color: colors.secondary }]}>
            هل لديك استفسار؟ شارك أفكارك وأسئلتك مع زملائك والمحاضر هنا.
          </Text>
          <TouchableOpacity
            style={[styles.discussionActionBtn, { backgroundColor: '#F97316' }]}
            onPress={() => lecture.id && router.push(`/discussion/${lecture.id}` as never)}
            activeOpacity={0.85}
          >
            <Text style={styles.discussionActionBtnText}>الانضمام للمناقشة</Text>
            <MaterialIcons name="arrow-back" size={16} color="#FFFFFF" style={{ transform: [{ rotate: '180deg' }] }} />
          </TouchableOpacity>
        </View>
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
    const isVisible = lecture.is_visible ?? true;
    const canExpand = !lecture.locked || isTeacher;
    const isLoading = lectureVisibilityLoading[lecture.id] || false;

    return (
      <View
        key={lecture.id}
        style={[
          styles.lectureCardNew,
          {
            backgroundColor: colors.cardBackground,
            borderColor: isExpanded ? colors.primary : 'transparent',
            elevation: isExpanded ? 4 : 2,
            shadowColor: colorScheme === 'dark' ? '#FFFFFF' : (isExpanded ? colors.primary : '#000'),
            shadowOpacity: colorScheme === 'dark' ? 0.15 : 0.08,
          },
        ]}
      >
        {/* Gradient Stripe */}
        <LinearGradient
          colors={lecture.locked && !isTeacher ? ['#EF4444', '#B91C1C'] : ['#3B82F6', '#1D4ED8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ height: 4, width: '100%' }}
        />

        <View style={styles.lectureCardInner}>
          {/* Teacher Controls - Now nicer and cleaner */}
          {isTeacher && (
            <View style={[styles.teacherToolbar, { borderBottomColor: colorScheme === 'dark' ? colors.cardBorder : '#F1F5F9' }]}>
              <View style={styles.teacherToolbarLeft}>
                <TouchableOpacity
                  onPress={() => confirmDeleteLecture(lecture)}
                  style={[styles.teacherToolBtnDestructive, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF2F2' }]}
                >
                  <MaterialIcons name="delete-outline" size={16} color={colors.error} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => openEditLecture(lecture)}
                  style={[styles.teacherToolBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EFF6FF' }]}
                >
                  <MaterialIcons name="edit" size={16} color={colors.primary} />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => toggleLectureVisibility(lecture.id, isVisible)}
                disabled={isLoading}
                style={[styles.teacherToolStatus, { backgroundColor: isVisible ? '#DCFCE7' : '#FEF2F2' }]}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color={isVisible ? colors.success : colors.error} />
                ) : (
                  <>
                    <Text style={[styles.teacherToolStatusText, { color: isVisible ? '#166534' : '#991B1B' }]}>
                      {isVisible ? 'ظاهرة للطلاب' : 'مخفية'}
                    </Text>
                    <MaterialIcons name={isVisible ? 'visibility' : 'visibility-off'} size={14} color={isVisible ? '#166534' : '#991B1B'} />
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* Main Card Content */}
          <View style={styles.lectureMainContent}>
            {/* Left Action Button (Play/Lock) */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => canExpand && toggleLecture(lecture.id)}
              disabled={!canExpand}
              style={[
                styles.lectureFab,
                {
                  backgroundColor: lecture.locked && !isTeacher
                    ? (colorScheme === 'dark' ? '#450A0A' : '#FEF2F2')
                    : (isExpanded ? colors.primary : (colorScheme === 'dark' ? '#1E293B' : '#F1F5F9'))
                }
              ]}
            >
              <MaterialIcons
                name={lecture.locked && !isTeacher ? 'lock' : (isExpanded ? 'expand-less' : 'play-arrow')}
                size={28}
                color={lecture.locked && !isTeacher ? colors.error : (isExpanded ? '#FFFFFF' : colors.primary)}
              />
            </TouchableOpacity>

            {/* Right Info Area */}
            <TouchableOpacity
              style={styles.lectureInfoArea}
              onPress={() => canExpand && toggleLecture(lecture.id)}
              disabled={!canExpand}
              activeOpacity={1}
            >
              <View style={styles.lectureHeaderBadges}>
                {lecture.exam && (
                  <View style={[styles.miniBadge, { backgroundColor: lecture.exam.is_visible ? (colorScheme === 'dark' ? '#064E3B' : '#DCFCE7') : (colorScheme === 'dark' ? '#450A0A' : '#FEF2F2') }]}>
                    <Text style={[styles.miniBadgeText, { color: lecture.exam.is_visible ? (colorScheme === 'dark' ? '#6EE7B7' : '#15803D') : (colorScheme === 'dark' ? '#FCA5A5' : '#B91C1C') }]}>
                      {lecture.exam.is_visible ? 'امتحان متاح' : 'امتحان قريباً'}
                    </Text>
                    <MaterialIcons name="assignment" size={10} color={lecture.exam.is_visible ? (colorScheme === 'dark' ? '#6EE7B7' : '#15803D') : (colorScheme === 'dark' ? '#FCA5A5' : '#B91C1C')} />
                  </View>
                )}
                <View style={[styles.miniBadge, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
                  <Text style={[styles.miniBadgeText, { color: colorScheme === 'dark' ? '#94A3B8' : '#64748B' }]}>#{lecture.position}</Text>
                </View>
              </View>

              <Text style={[styles.lectureTitleNew, { color: colors.text }]} numberOfLines={2}>
                {lecture.title}
              </Text>

              <View style={styles.lectureMetaNew}>
                <Text style={styles.lectureDateNew}>{formatDate(lecture.created_at)}</Text>
                <MaterialIcons name="calendar-today" size={12} color="#94A3B8" />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* Expanded Content */}
        {isExpanded && (
          <View
            style={[
              styles.lectureExpandedSection,
              { backgroundColor: colorScheme === 'dark' ? colors.cardBackground : '#F8FAFC', borderTopColor: colors.cardBorder },
            ]}
          >
            {/* Tabs Header */}
            {/* Tabs Grid */}
            <View style={[styles.tabsGrid, { borderBottomColor: colors.cardBorder }]}>
              {tabConfig.map((tab, index) => {
                const active = activeTab === index;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    style={[
                      styles.gridTabBtn,
                      {
                        backgroundColor: active
                          ? (isTeacher || !lecture.locked ? (colorScheme === 'dark' ? colors.surfaceVariant : '#EFF6FF') : 'transparent')
                          : (colorScheme === 'dark' ? colors.cardBackground : '#FFFFFF'),
                        borderColor: active
                          ? colors.primary
                          : (colorScheme === 'dark' ? '#334155' : '#E2E8F0'),
                      }
                    ]}
                    onPress={() => setActiveTab(index)}
                  >
                    <View style={[
                      styles.gridTabBadge,
                      active
                        ? { backgroundColor: colors.primary }
                        : { backgroundColor: (colorScheme === 'dark' ? '#334155' : '#F1F5F9') }
                    ]}>
                      <Text style={[
                        styles.gridTabBadgeText,
                        active
                          ? { color: '#FFF' }
                          : { color: (colorScheme === 'dark' ? '#94A3B8' : '#64748B') }
                      ]}>
                        {tab.count !== undefined ? tab.count : (tab.badge || '')}
                      </Text>
                    </View>
                    <Text style={[
                      styles.gridTabLabel,
                      active
                        ? { color: colors.primary }
                        : { color: (colorScheme === 'dark' ? '#CBD5E1' : '#64748B') }
                    ]}>
                      {tab.label}
                    </Text>
                    <MaterialIcons
                      name={tab.icon}
                      size={16}
                      color={active ? colors.primary : (colorScheme === 'dark' ? '#94A3B8' : '#94A3B8')}
                    />
                  </TouchableOpacity>
                )
              })}
            </View>

            {/* Content Area */}
            <View style={styles.lectureContentArea}>
              {renderTabContent()}
            </View>
          </View>
        )}

        {!canExpand && (
          <View style={[styles.lockedBanner, { backgroundColor: colorScheme === 'dark' ? '#450A0A' : '#FEF2F2' }]}>
            <Text style={styles.lockedBannerText}>يجب إكمال المتطلبات السابقة لفتح هذه المحاضرة</Text>
            <MaterialIcons name="lock" size={14} color="#EF4444" />
          </View>
        )}
      </View>
    );
  };

  const renderLectures = () => (
    <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground }]}>
      <View style={styles.lectureSectionHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>محتوى الكورس</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>
            استعرض جميع المحاضرات والفيديوهات والملفات المتاحة لك
          </Text>
        </View>
        {isTeacher ? (
          <TouchableOpacity style={[styles.addLectureBtn, { backgroundColor: colors.primary }]} onPress={openCreateLecture} activeOpacity={0.85}>
            <MaterialIcons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addLectureBtnText}>إضافة محاضرة</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {lectures.length ? (
        lectures.map(renderLecture)
      ) : (
        <View style={styles.emptyState}>
          <MaterialIcons name="library-books" size={40} color={colors.secondary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد محاضرات متاحة الآن</Text>
          <Text style={[styles.emptyText, { color: colors.secondary }]}>سيتم إضافة محتوى جديد للكورس قريباً</Text>
        </View>
      )}
    </View>
  );

  const renderLectureModal = () => (
    <Modal visible={lectureModalOpen} transparent animationType="fade" onRequestClose={() => setLectureModalOpen(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
            <View style={styles.modalHeaderIcon}>
              <MaterialIcons name="menu-book" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalHeaderTitle}>{lectureModalMode === 'create' ? 'إضافة محاضرة' : 'تعديل المحاضرة'}</Text>
              <Text style={styles.modalHeaderSubtitle}>اضبط العنوان والوصف والترتيب</Text>
            </View>
            <TouchableOpacity onPress={() => setLectureModalOpen(false)} disabled={lectureSaving}>
              <MaterialIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>عنوان المحاضرة *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={lectureForm.title}
                  onChangeText={(t) => setLectureForm((p) => ({ ...p, title: t }))}
                  placeholder="مثال: محاضرة 1"
                  placeholderTextColor={colors.secondary}
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>وصف المحاضرة</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text, minHeight: 90 }]}
                  value={lectureForm.description}
                  onChangeText={(t) => setLectureForm((p) => ({ ...p, description: t }))}
                  placeholder="اكتب وصفًا مختصرًا…"
                  placeholderTextColor={colors.secondary}
                  textAlign="right"
                  writingDirection="rtl"
                  multiline
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>ترتيب المحاضرة</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={lectureForm.position}
                  onChangeText={(t) => setLectureForm((p) => ({ ...p, position: t }))}
                  placeholder="1"
                  placeholderTextColor={colors.secondary}
                  keyboardType="numeric"
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setLectureModalOpen(false)} disabled={lectureSaving}>
              <Text style={styles.modalButtonCancelText}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonPrimary]} onPress={submitLecture} disabled={lectureSaving} activeOpacity={0.85}>
              {lectureSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.modalButtonPrimaryText}>حفظ</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderVideoModal = () => (
    <Modal visible={videoModalOpen} transparent animationType="fade" onRequestClose={() => setVideoModalOpen(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.error }]}>
            <View style={styles.modalHeaderIcon}>
              <MaterialIcons name="ondemand-video" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalHeaderTitle}>{videoModalMode === 'create' ? 'إضافة فيديو' : 'تعديل الفيديو'}</Text>
              <Text style={styles.modalHeaderSubtitle}>أدخل عنوان الفيديو والرابط</Text>
            </View>
            <TouchableOpacity onPress={() => setVideoModalOpen(false)} disabled={videoSaving}>
              <MaterialIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>عنوان الفيديو *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={videoForm.title}
                  onChangeText={(t) => setVideoForm((p) => ({ ...p, title: t }))}
                  placeholder="مثال: فيديو تعليمي 1"
                  placeholderTextColor={colors.secondary}
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>رابط الفيديو *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={videoForm.video_url}
                  onChangeText={(t) => setVideoForm((p) => ({ ...p, video_url: t }))}
                  placeholder="https://..."
                  placeholderTextColor={colors.secondary}
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setVideoModalOpen(false)} disabled={videoSaving}>
              <Text style={styles.modalButtonCancelText}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonPrimary]} onPress={videoModalMode === 'create' ? createVideo : updateVideo} disabled={videoSaving} activeOpacity={0.85}>
              {videoSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.modalButtonPrimaryText}>حفظ</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderFileModal = () => (
    <Modal visible={fileModalOpen} transparent animationType="fade" onRequestClose={() => setFileModalOpen(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
            <View style={styles.modalHeaderIcon}>
              <MaterialIcons name="folder" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalHeaderTitle}>{fileModalMode === 'create' ? 'إضافة ملف' : 'تعديل الملف'}</Text>
              <Text style={styles.modalHeaderSubtitle}>أدخل اسم الملف والرابط</Text>
            </View>
            <TouchableOpacity onPress={() => setFileModalOpen(false)} disabled={fileSaving}>
              <MaterialIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>اسم الملف *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={fileForm.filename}
                  onChangeText={(t) => setFileForm((p) => ({ ...p, filename: t }))}
                  placeholder="مثال: ملف تعليمي.pdf"
                  placeholderTextColor={colors.secondary}
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>رابط الملف *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={fileForm.file_url}
                  onChangeText={(t) => setFileForm((p) => ({ ...p, file_url: t }))}
                  placeholder="https://..."
                  placeholderTextColor={colors.secondary}
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setFileModalOpen(false)} disabled={fileSaving}>
              <Text style={styles.modalButtonCancelText}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonPrimary]} onPress={fileModalMode === 'create' ? createFile : updateFile} disabled={fileSaving} activeOpacity={0.85}>
              {fileSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.modalButtonPrimaryText}>حفظ</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderLectureExamModal = () => (
    <Modal visible={lectureExamModalOpen} transparent animationType="fade" onRequestClose={() => setLectureExamModalOpen(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.success }]}>
            <View style={styles.modalHeaderIcon}>
              <MaterialIcons name="quiz" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalHeaderTitle}>{lectureExamModalMode === 'create' ? 'إضافة امتحان' : 'تعديل الامتحان'}</Text>
              <Text style={styles.modalHeaderSubtitle}>أدخل عنوان الامتحان والدرجة الكاملة</Text>
            </View>
            <TouchableOpacity onPress={() => setLectureExamModalOpen(false)} disabled={lectureExamSaving}>
              <MaterialIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>عنوان الامتحان *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={lectureExamForm.title}
                  onChangeText={(t) => setLectureExamForm((p) => ({ ...p, title: t }))}
                  placeholder="مثال: امتحان المحاضرة 1"
                  placeholderTextColor={colors.secondary}
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>الدرجة الكاملة</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={lectureExamForm.total_grade}
                  onChangeText={(t) => setLectureExamForm((p) => ({ ...p, total_grade: t }))}
                  placeholder="100"
                  placeholderTextColor={colors.secondary}
                  keyboardType="numeric"
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>

              <View style={styles.formGroup}>
                <View style={styles.switchRow}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>إظهار الامتحان للطلاب</Text>
                  <Switch
                    value={lectureExamForm.is_visible}
                    onValueChange={(v) => setLectureExamForm((p) => ({ ...p, is_visible: v }))}
                    trackColor={{ false: '#D1D5DB', true: '#10B981' }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </View>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setLectureExamModalOpen(false)} disabled={lectureExamSaving}>
              <Text style={styles.modalButtonCancelText}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonPrimary]} onPress={lectureExamModalMode === 'create' ? createLectureExam : updateLectureExam} disabled={lectureExamSaving} activeOpacity={0.85}>
              {lectureExamSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.modalButtonPrimaryText}>حفظ</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderActivateStudentModal = () => (
    <Modal visible={activateStudentModalOpen} transparent animationType="fade" onRequestClose={() => setActivateStudentModalOpen(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.success }]}>
            <View style={styles.modalHeaderIcon}>
              <MaterialIcons name="person-add" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalHeaderTitle}>تفعيل طالب للكورس</Text>
              <Text style={styles.modalHeaderSubtitle}>أدخل رقم الطالب المراد تفعيله</Text>
            </View>
            <TouchableOpacity onPress={() => setActivateStudentModalOpen(false)} disabled={activatingStudent}>
              <MaterialIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.modalBody}>
            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <Text style={[styles.formLabel, { color: colors.text, marginBottom: 12, textAlign: 'center' }]}>
                أدخل رقم الطالب المراد تفعيله للكورس
              </Text>
              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>رقم الطالب *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={studentIdInput}
                  onChangeText={setStudentIdInput}
                  placeholder="أدخل رقم الطالب"
                  placeholderTextColor={colors.secondary}
                  keyboardType="numeric"
                  textAlign="right"
                />
              </View>
            </View>
          </View>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setActivateStudentModalOpen(false)} disabled={activatingStudent}>
              <Text style={styles.modalButtonCancelText}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, styles.modalButtonPrimary, { flexDirection: 'row-reverse', gap: 8 }]}
              onPress={handleActivateStudent}
              disabled={activatingStudent}
              activeOpacity={0.85}
            >
              {activatingStudent ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="person-add" size={18} color="#FFFFFF" />
                  <Text style={styles.modalButtonPrimaryText}>تفعيل الطالب</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const handleStartCourseExam = (examId: number) => {
    if (!examId) {
      Alert.alert('خطأ', 'معرف الامتحان غير صحيح');
      return;
    }
    if (isTeacher) {
      router.push(`/teacher/exam/${examId}/dashboard` as never);
    } else {
      router.push(`/exam/${examId}?isComprehensive=true` as never);
    }
  };

  const refreshExams = async () => {
    if (!courseId) return;
    try {
      const token = await storage.getItem('token');
      if (!token) {
        setCourseExams([]);
        return;
      }

      // Check user role
      let userIsTeacher = false;
      try {
        const userStr = await storage.getItem('user');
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
        const userStr = await storage.getItem('user');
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
      const token = await storage.getItem('token');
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
      const token = await storage.getItem('token');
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
      const token = await storage.getItem('token');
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
      const token = await storage.getItem('token');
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
        <View style={[styles.examGridCard, { width: cardWidth, backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
          <View style={styles.examCardContent}>
            <View style={styles.examCardIconHeader}>
              <View style={[styles.examCardIconWrapper, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD', borderColor: colors.cardBorder }]}>
                <MaterialIcons name="workspace-premium" size={28} color={colors.primary} />
              </View>
            </View>
            <View style={styles.examCardHeader}>
              <Text style={[styles.examCardTitle, { color: colors.text }]} numberOfLines={2}>{exam.title}</Text>
            </View>

            <View style={styles.examCardInfo}>
              <View style={styles.examCardInfoRow}>
                <MaterialIcons name="menu-book" size={16} color={colors.secondary} />
                <Text style={[styles.examCardInfoText, { color: colors.secondary }]}>{exam.questions_count || '--'} سؤال</Text>
              </View>
              <View style={styles.examCardInfoRow}>
                <MaterialIcons name="av-timer" size={16} color={colors.secondary} />
                <Text style={[styles.examCardInfoText, { color: colors.secondary }]}>{exam.duration_minutes || '--'} دقيقة</Text>
              </View>
              {!isTeacher && exam.attempt_limit && (
                <View style={styles.examCardInfoRow}>
                  <MaterialIcons name="star" size={16} color={colors.secondary} />
                  <Text style={[styles.examCardInfoText, { color: colors.secondary }]}>
                    المحاولات: {exam.attempts_count || 0} / {exam.attempt_limit}
                    {exam.attempts_remaining !== null && exam.attempts_remaining !== undefined && ` (متبقي: ${exam.attempts_remaining})`}
                  </Text>
                </View>
              )}
              {!isTeacher && exam.attempt_limit && exam.last_attempt_number && (
                <View style={styles.examCardInfoRow}>
                  <MaterialIcons name="calendar-today" size={16} color={colors.secondary} />
                  <Text style={[styles.examCardInfoText, { color: colors.secondary }]}>آخر محاولة: #{exam.last_attempt_number}</Text>
                </View>
              )}
              <View style={styles.examCardInfoRow}>
                <MaterialIcons name={exam.is_visible_to_students ? 'visibility' : 'visibility-off'} size={16} color={colors.secondary} />
                <Text style={[styles.examCardInfoText, { color: colors.secondary }]}>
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

            <Text style={[styles.examCardDate, { color: colors.secondary }]}>تاريخ الإنشاء: {formatDate(exam.created_at)}</Text>

            <TouchableOpacity
              style={[styles.examCardButton, { backgroundColor: colors.primary }]}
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
                  style={[styles.examActionButton, { backgroundColor: colors.inputBackground }]}
                  onPress={() => handleToggleVisibility(exam.id, exam.is_visible_to_students || false)}
                  disabled={actionLoading}
                >
                  <MaterialIcons
                    name={exam.is_visible_to_students ? 'visibility' : 'visibility-off'}
                    size={16}
                    color={exam.is_visible_to_students ? colors.primary : colors.secondary}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.examActionButton, { backgroundColor: colors.inputBackground }]}
                  onPress={() => setQuestionManagerModal({ isOpen: true, exam, tabIndex: 0 })}
                >
                  <MaterialIcons name="add" size={16} color={colors.success} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.examActionButton, { backgroundColor: colors.inputBackground }]}
                  onPress={() => setQuestionManagerModal({ isOpen: true, exam, tabIndex: 1 })}
                >
                  <MaterialIcons name="camera-alt" size={16} color="#9333EA" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.examActionButton, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF3C7' }]}
                  onPress={() => setEditModal({ isOpen: true, exam })}
                >
                  <MaterialIcons name="edit" size={16} color="#F59E0B" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.examActionButton, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' }]}
                  onPress={() => setDeleteDialog({ isOpen: true, exam })}
                >
                  <MaterialIcons name="delete" size={16} color={colors.error} />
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
      <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground }]}>
        <View style={styles.examSectionHeader}>
          <View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>الامتحانات الشاملة</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>اختبر معلوماتك بعد الانتهاء من كل وحدة</Text>
          </View>
          {isTeacher && (
            <TouchableOpacity
              style={[styles.createExamButton, { backgroundColor: colors.primary }]}
              onPress={() => setCreateModalOpen(true)}
            >
              <MaterialIcons name="add" size={20} color="#FFFFFF" />
              <Text style={styles.createExamButtonText}>إنشاء امتحان شامل</Text>
            </TouchableOpacity>
          )}
        </View>

        {examsLoading ? (
          <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>جاري تحميل الامتحانات الشاملة...</Text>
          </View>
        ) : !courseExams.length ? (
          <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
            <MaterialIcons name="workspace-premium" size={48} color={colors.secondary} />
            <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>لا يوجد امتحانات شاملة حتى الآن</Text>
            <Text style={[styles.tabEmptySubtitle, { color: colors.secondary }]}>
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
    <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground }]}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>ملفات الكورس</Text>
      <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>كل المرفقات من المحاضرات في مكتبة واحدة</Text>
      {!fileLibrary.length ? (
        <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
          <MaterialIcons name="folder-off" size={38} color={colors.secondary} />
          <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>لا يوجد ملفات حتى الآن</Text>
          <Text style={[styles.tabEmptySubtitle, { color: colors.secondary }]}>سيتم إضافة الملفات التعليمية فور توافرها.</Text>
        </View>
      ) : (
        fileLibrary.map((file) => (
          <TouchableOpacity
            key={`${file.id}-${file.lectureTitle || 'lecture'}`}
            style={[styles.fileRow, { borderBottomColor: colors.cardBorder }]}
            onPress={() => handleOpenLink(file.file_url)}
          >
            <View style={[styles.fileIcon, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E0F2FE' }]}>
              <MaterialIcons name="folder" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Text style={[styles.fileTitle, { color: colors.text }]}>{file.filename || 'ملف تعليمي'}</Text>
              <Text style={[styles.fileSubtitle, { color: colors.secondary }]}>
                {file.lectureTitle ? `من محاضرة ${file.lectureTitle}` : 'ملف مشترك'}
              </Text>
            </View>
            <MaterialIcons name="download" size={18} color={colors.secondary} />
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
    <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground }]}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>جلسات البث المباشر</Text>
      <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>تابع أحدث الجلسات وتفاعل مباشرة مع محاضرك</Text>
      {streamsError ? (
        <View style={[styles.streamErrorCard, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF2F2', borderColor: colors.error }]}>
          <MaterialIcons name='error-outline' size={22} color={colors.error} />
          <Text style={[styles.streamErrorText, { color: colors.error }]}>{streamsError}</Text>
        </View>
      ) : null}
      {!courseStreams.length ? (
        <View style={[styles.liveEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
          <MaterialIcons name='live-tv' size={42} color={colors.secondary} />
          <Text style={[styles.liveEmptyTitle, { color: colors.text }]}>لا يوجد أي بث مباشر حالياً</Text>
          <Text style={[styles.liveEmptySubtitle, { color: colors.secondary }]}>عند تحديد موعد جلسة جديدة ستظهر لك هنا فوراً.</Text>
        </View>
      ) : (
        courseStreams.map((stream) => {
          const meta = statusMeta[stream.status];
          return (
            <View key={stream.id} style={[styles.liveStreamCard, { borderColor: meta.border, backgroundColor: colors.cardBackground }]}>
              <View style={styles.liveStreamHeader}>
                <View style={styles.liveStreamTitleWrapper}>
                  <MaterialIcons name='play-circle-filled' size={32} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.liveStreamTitle, { color: colors.text }]}>{stream.title}</Text>
                    <Text style={[styles.liveStreamSubtitle, { color: colors.secondary }]}>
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
                    style={[styles.liveActionButton, { backgroundColor: colors.primary }]}
                    activeOpacity={0.85}
                    onPress={() => handleOpenStream(stream)}
                  >
                    <MaterialIcons name='sensor-door' size={18} color='#FFFFFF' />
                    <Text style={styles.liveActionButtonText}>دخول البث</Text>
                  </TouchableOpacity>
                ) : stream.status === 'ended' && stream.egress_url ? (
                  <TouchableOpacity
                    style={[styles.liveActionButton, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#F3E8FF' }]}
                    activeOpacity={0.85}
                    onPress={() => handleOpenStream(stream)}
                  >
                    <MaterialIcons name='play-arrow' size={18} color='#7C3AED' />
                    <Text style={[styles.liveActionButtonText, { color: '#7C3AED' }]}>
                      مشاهدة التسجيل
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={[styles.liveWaitingText, { color: colors.secondary }]}>بانتظار إشارة البدء من المحاضر</Text>
                )}
              </View>
            </View>
          );
        })
      )}
    </View>
  );

  const formatDateCompact = (value?: string | null) => {
    if (!value) return '—';
    try {
      return new Date(value).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' });
    } catch {
      return String(value);
    }
  };

  const normalizeLatin = (value: any) => {
    if (value === null || value === undefined) return '';
    return String(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  };

  const normalizeArabic = (value: any) => {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '') // tashkeel
      .replace(/\u0640/g, '') // tatweel
      .replace(/[إأآا]/g, 'ا')
      .replace(/[يى]/g, 'ي')
      .replace(/ة/g, 'ه')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  };

  const normalizeDigits = (value: any) => {
    if (value === null || value === undefined) return '';
    return String(value).replace(/\D/g, '');
  };

  const sortStudentsByName = (list: CourseEnrollmentStudent[]) => {
    const copy = Array.isArray(list) ? [...list] : [];
    return copy.sort((a, b) => {
      const aName = normalizeArabic(a?.name);
      const bName = normalizeArabic(b?.name);
      if (!aName && !bName) return 0;
      if (!aName) return 1;
      if (!bName) return -1;
      try {
        return aName.localeCompare(bName, 'ar', { sensitivity: 'base', numeric: true });
      } catch {
        return aName.localeCompare(bName);
      }
    });
  };

  const getStudentAvatarUri = (avatar: CourseEnrollmentStudent['avatar']) => {
    if (!avatar) return null;
    if (typeof avatar === 'string') return avatar;
    if (typeof avatar === 'object') {
      return avatar.secure_url || avatar.url || avatar.path || null;
    }
    return null;
  };

  const filteredStudents = useMemo(() => {
    const raw = String(studentSearch || '').trim();
    if (!raw) return sortStudentsByName(students);

    const tokens = normalizeArabic(raw).split(' ').filter(Boolean);
    const digitToken = normalizeDigits(raw);

    const filtered = students.filter((student) => {
      const name = normalizeArabic(student?.name);
      const email = normalizeLatin(student?.email);
      const code = normalizeLatin(student?.activation_code);
      const phoneDigits = normalizeDigits(student?.phone);

      if (digitToken && tokens.length === 0) {
        return phoneDigits.includes(digitToken);
      }

      return tokens.every((t) => {
        const tDigits = normalizeDigits(t);
        if (tDigits) return phoneDigits.includes(tDigits);
        return (name && name.includes(t)) || (email && email.includes(t)) || (code && code.includes(t));
      });
    });

    return sortStudentsByName(filtered);
  }, [studentSearch, students]);

  const filteredProgressStudents = useMemo(() => {
    const list = progressData?.students_details || [];
    const q = (progressSearch || '').trim().toLowerCase();
    const filteredBySearch = q ? list.filter((s) => (s.name || '').toLowerCase().includes(q)) : list;

    if (progressFilter === 'completed') {
      return filteredBySearch.filter((s) => {
        const watched = Number(s.watched_lectures_count || 0);
        const total = Number(s.total_lectures || progressData?.course_stats?.total_lectures || 0);
        return total > 0 && watched >= total;
      });
    }
    if (progressFilter === 'incomplete') {
      return filteredBySearch.filter((s) => {
        const watched = Number(s.watched_lectures_count || 0);
        const total = Number(s.total_lectures || progressData?.course_stats?.total_lectures || 0);
        return total > 0 && watched < total;
      });
    }
    return filteredBySearch;
  }, [progressData, progressFilter, progressSearch]);

  const renderTeacherStudentsTab = () => {
    const total = students.length;
    const blocked = students.filter((s) => !!s.is_blocked_by_teacher).length;
    const active = total - blocked;
    const selectedCount = selectedStudentIds.length;
    const allIdsInFiltered = filteredStudents.map((s) => s.id);
    const allSelected = allIdsInFiltered.length > 0 && allIdsInFiltered.every((id) => selectedStudentIds.includes(id));
    const isIndeterminate = selectedStudentIds.length > 0 && !allSelected;

    const toggleSelected = (id: number) => {
      setSelectedStudentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const toggleSelectAll = () => {
      if (allSelected) setSelectedStudentIds([]);
      else setSelectedStudentIds(allIdsInFiltered);
    };

    const confirmBlockAll = () => {
      Alert.alert('تأكيد', 'هل أنت متأكد من حظر جميع الطلاب في هذا الكورس؟', [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'حظر الكل', style: 'destructive', onPress: blockAllStudents },
      ]);
    };

    const confirmUnblockAll = () => {
      Alert.alert('تأكيد', 'هل أنت متأكد من إلغاء حظر جميع الطلاب في هذا الكورس؟', [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'إلغاء الحظر', style: 'default', onPress: unblockAllStudents },
      ]);
    };

    const statusMeta = (status?: string | null) => {
      if (status === 'active') return { label: 'نشط', bg: colorScheme === 'dark' ? colors.surfaceVariant : '#DCFCE7', color: colors.success };
      if (status === 'expired') return { label: 'منتهي', bg: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2', color: colors.error };
      if (status === 'suspended') return { label: 'معلق', bg: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF3C7', color: colors.warning };
      return { label: 'غير معروف', bg: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF', color: colors.secondary };
    };

    return (
      <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground }]}>
        <View style={styles.teacherTabHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>طلاب الكورس</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>بحث سريع + تحكم في الحظر</Text>
          </View>
          <View style={styles.teacherHeaderActions}>
            <TouchableOpacity
              style={[styles.teacherChipBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' }]}
              onPress={confirmBlockAll}
              activeOpacity={0.85}
              disabled={studentsActionLoading}
            >
              <MaterialIcons name="block" size={16} color={colors.error} />
              <Text style={[styles.teacherChipText, { color: colors.error }]}>حظر الكل</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.teacherChipBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#DCFCE7' }]}
              onPress={confirmUnblockAll}
              activeOpacity={0.85}
              disabled={studentsActionLoading}
            >
              <MaterialIcons name="lock-open" size={16} color={colors.success} />
              <Text style={[styles.teacherChipText, { color: colors.success }]}>فك الحظر</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.teacherStatsRow}>
          <View style={[styles.teacherStatPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
            <Text style={[styles.teacherStatValue, { color: colors.primary }]}>{total}</Text>
            <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>الإجمالي</Text>
          </View>
          <View style={[styles.teacherStatPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#DCFCE7' }]}>
            <Text style={[styles.teacherStatValue, { color: colors.success }]}>{active}</Text>
            <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>نشط</Text>
          </View>
          <View style={[styles.teacherStatPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' }]}>
            <Text style={[styles.teacherStatValue, { color: colors.error }]}>{blocked}</Text>
            <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>محظور</Text>
          </View>
        </View>

        <View style={[styles.teacherSearchWrap, { backgroundColor: colors.inputBackground, borderColor: colors.cardBorder }]}>
          <MaterialIcons name="search" size={18} color={colors.secondary} />
          <TextInput
            value={studentSearch}
            onChangeText={setStudentSearch}
            placeholder="ابحث باسم الطالب أو رقم الهاتف أو كود التفعيل…"
            placeholderTextColor={colors.secondary}
            style={[styles.teacherSearchInput, { color: colors.text }]}
            textAlign="right"
            writingDirection="rtl"
          />
        </View>

        {/* Bulk selection actions (like web) */}
        <View style={styles.teacherBulkRow}>
          <TouchableOpacity
            style={[styles.teacherBulkSelectBtn, { borderColor: colors.cardBorder, backgroundColor: colors.cardBackground }]}
            onPress={toggleSelectAll}
            activeOpacity={0.85}
            disabled={studentsActionLoading || filteredStudents.length === 0}
          >
            <MaterialIcons
              name={allSelected ? 'check-box' : isIndeterminate ? 'indeterminate-check-box' : 'check-box-outline-blank'}
              size={20}
              color={colors.primary}
            />
            <Text style={[styles.teacherBulkText, { color: colors.text }]}>تحديد الكل</Text>
          </TouchableOpacity>

          {selectedCount > 0 ? (
            <View style={styles.teacherBulkActions}>
              <TouchableOpacity
                style={[styles.teacherBulkActionBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' }]}
                onPress={blockSelectedStudents}
                activeOpacity={0.85}
                disabled={studentsActionLoading}
              >
                <MaterialIcons name="lock" size={18} color={colors.error} />
                <Text style={[styles.teacherBulkActionText, { color: colors.error }]}>حظر ({selectedCount})</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.teacherBulkActionBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#DCFCE7' }]}
                onPress={unblockSelectedStudents}
                activeOpacity={0.85}
                disabled={studentsActionLoading}
              >
                <MaterialIcons name="lock-open" size={18} color={colors.success} />
                <Text style={[styles.teacherBulkActionText, { color: colors.success }]}>فك الحظر</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.teacherBulkActionBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}
                onPress={() => setSelectedStudentIds([])}
                activeOpacity={0.85}
                disabled={studentsActionLoading}
              >
                <MaterialIcons name="close" size={18} color={colors.secondary} />
                <Text style={[styles.teacherBulkActionText, { color: colors.secondary }]}>إلغاء</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {studentsLoading ? (
          <View style={{ paddingVertical: 16, alignItems: 'center', gap: 10 }}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.centeredStateText, { color: colors.secondary }]}>جاري تحميل الطلاب…</Text>
          </View>
        ) : studentsError ? (
          <View style={[styles.streamErrorCard, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF2F2', borderColor: colors.error }]}>
            <MaterialIcons name="error-outline" size={22} color={colors.error} />
            <Text style={[styles.streamErrorText, { color: colors.error }]}>{studentsError}</Text>
            <TouchableOpacity onPress={fetchEnrollments} style={{ marginLeft: 10 }}>
              <Text style={{ color: colors.primary, fontFamily: Fonts?.arabicSemiBold || undefined }}>إعادة</Text>
            </TouchableOpacity>
          </View>
        ) : filteredStudents.length === 0 ? (
          <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
            <MaterialIcons name="group-off" size={42} color={colors.secondary} />
            <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>لا توجد نتائج</Text>
            <Text style={[styles.tabEmptySubtitle, { color: colors.secondary }]}>جرّب تغيير كلمة البحث.</Text>
          </View>
        ) : (
          <View style={{ marginTop: 10 }}>
            {filteredStudents.map((s) => {
              const isBlocked = !!s.is_blocked_by_teacher;
              const isSelected = selectedStudentIds.includes(s.id);
              const st = statusMeta(s.subscription_status);
              const avatarUri = getStudentAvatarUri(s.avatar);
              return (
                <View
                  key={s.id}
                  style={[
                    styles.studentCard,
                    {
                      borderColor: isSelected ? colors.primary : colors.cardBorder,
                      backgroundColor: colors.cardBackground,
                    },
                  ]}
                >
                  {/* Header */}
                  <View style={styles.studentHeaderRow}>
                    <View style={styles.studentAvatarWrap}>
                      {avatarUri ? (
                        <Image source={{ uri: avatarUri }} style={styles.studentAvatarImg} contentFit="cover" />
                      ) : (
                        <View style={[styles.studentAvatarFallback, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
                          <MaterialIcons name="person" size={24} color={colors.primary} />
                        </View>
                      )}
                    </View>

                    <View style={styles.studentHeaderInfo}>
                      <View style={styles.studentNameRow}>
                        <Text style={[styles.studentName, { color: colors.text }]} numberOfLines={1}>
                          {s.name || `طالب #${s.id}`}
                        </Text>
                        {isBlocked ? (
                          <View style={[styles.studentTag, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' }]}>
                            <Text style={[styles.studentTagText, { color: colors.error }]}>محظور</Text>
                          </View>
                        ) : null}
                      </View>

                      <View style={styles.studentBadgesRow}>
                        <View style={[styles.studentTag, { backgroundColor: st.bg }]}>
                          <Text style={[styles.studentTagText, { color: st.color }]}>{st.label}</Text>
                        </View>
                        {s.is_content_blocked ? (
                          <View style={[styles.studentTag, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' }]}>
                            <Text style={[styles.studentTagText, { color: colors.error }]}>المحتوى محجوب</Text>
                          </View>
                        ) : (
                          <View style={[styles.studentTag, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#DCFCE7' }]}>
                            <Text style={[styles.studentTagText, { color: colors.success }]}>المحتوى متاح</Text>
                          </View>
                        )}
                        {isBlocked && s.blocked_at ? (
                          <View style={[styles.studentTag, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
                            <Text style={[styles.studentTagText, { color: colors.secondary }]} numberOfLines={1}>
                              {formatDateCompact(s.blocked_at)}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>

                    <TouchableOpacity
                      style={styles.studentSelectBtn}
                      onPress={() => toggleSelected(s.id)}
                      activeOpacity={0.85}
                      disabled={studentsActionLoading}
                    >
                      <MaterialIcons name={isSelected ? 'check-circle' : 'radio-button-unchecked'} size={22} color={isSelected ? colors.primary : colors.secondary} />
                    </TouchableOpacity>
                  </View>

                  {/* Info */}
                  <View style={styles.studentInfoGrid}>
                    <View style={[styles.studentInfoPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : colors.inputBackground, borderColor: colors.cardBorder }]}>
                      <MaterialIcons name="phone" size={14} color={colors.secondary} />
                      <Text style={[styles.studentInfoText, { color: colors.text }]} numberOfLines={1}>{s.phone || '-'}</Text>
                    </View>
                    <View style={[styles.studentInfoPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : colors.inputBackground, borderColor: colors.cardBorder }]}>
                      <MaterialIcons name="email" size={14} color={colors.secondary} />
                      <Text style={[styles.studentInfoText, { color: colors.text }]} numberOfLines={1}>{s.email || '-'}</Text>
                    </View>
                    <View style={[styles.studentInfoPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : colors.inputBackground, borderColor: colors.cardBorder }]}>
                      <MaterialIcons name="calendar-today" size={14} color={colors.secondary} />
                      <Text style={[styles.studentInfoText, { color: colors.text }]} numberOfLines={1}>{formatDateCompact(s.enrolled_at)}</Text>
                    </View>
                    {s.activation_code ? (
                      <View style={[styles.studentInfoPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#F3E8FF', borderColor: colors.cardBorder }]}>
                        <MaterialIcons name="vpn-key" size={14} color={colors.primary} />
                        <Text style={[styles.studentInfoCode, { color: colors.primary }]} numberOfLines={1}>{s.activation_code}</Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Actions */}
                  <View style={styles.studentActionsRow}>
                    <TouchableOpacity
                      style={[
                        styles.studentActionBtn,
                        { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : (isBlocked ? '#DCFCE7' : '#FEE2E2') },
                      ]}
                      onPress={() => (isBlocked ? unblockStudent(s.id) : blockStudent(s.id))}
                      activeOpacity={0.85}
                      disabled={studentsActionLoading}
                    >
                      <MaterialIcons name={isBlocked ? 'lock-open' : 'lock'} size={18} color={isBlocked ? colors.success : colors.error} />
                      <Text style={[styles.studentActionText, { color: isBlocked ? colors.success : colors.error }]}>
                        {isBlocked ? 'فك الحظر' : 'حظر'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.studentActionBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2' }]}
                      onPress={() => deleteEnrollment(s.id, s.name || undefined)}
                      activeOpacity={0.85}
                      disabled={studentsActionLoading}
                    >
                      <MaterialIcons name="delete-outline" size={18} color={colors.error} />
                      <Text style={[styles.studentActionText, { color: colors.error }]}>حذف</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  const renderTeacherStatsTab = () => {
    const totalLectures = Number(progressData?.course_stats?.total_lectures || 0);
    const list = filteredProgressStudents;
    return (
      <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground }]}>
        <View style={styles.teacherTabHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>إحصائيات التقدم</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>نظرة سريعة على أداء الطلاب</Text>
          </View>
          <TouchableOpacity style={[styles.teacherChipBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]} onPress={fetchProgress} activeOpacity={0.85}>
            <MaterialIcons name="refresh" size={16} color={colors.primary} />
            <Text style={[styles.teacherChipText, { color: colors.primary }]}>تحديث</Text>
          </TouchableOpacity>
        </View>

        {progressLoading ? (
          <View style={{ paddingVertical: 16, alignItems: 'center', gap: 10 }}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.centeredStateText, { color: colors.secondary }]}>جاري تحميل الإحصائيات…</Text>
          </View>
        ) : progressError ? (
          <View style={[styles.streamErrorCard, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF2F2', borderColor: colors.error }]}>
            <MaterialIcons name="error-outline" size={22} color={colors.error} />
            <Text style={[styles.streamErrorText, { color: colors.error }]}>{progressError}</Text>
          </View>
        ) : !progressData ? (
          <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
            <MaterialIcons name="insights" size={42} color={colors.secondary} />
            <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>لا توجد بيانات</Text>
          </View>
        ) : (
          <>
            <View style={{ gap: 10, marginTop: 8 }}>
              <View style={styles.teacherStatsRow}>
                <View style={[styles.teacherStatPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
                  <MaterialIcons name="groups" size={16} color={colors.primary} />
                  <Text style={[styles.teacherStatValue, { color: colors.primary }]}>{progressData.course_stats?.total_students || 0}</Text>
                  <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>الطلاب</Text>
                </View>
                <View style={[styles.teacherStatPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#F3E8FF' }]}>
                  <MaterialIcons name="menu-book" size={16} color="#7C3AED" />
                  <Text style={[styles.teacherStatValue, { color: '#7C3AED' }]}>{progressData.course_stats?.total_lectures || 0}</Text>
                  <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>المحاضرات</Text>
                </View>
                <View style={[styles.teacherStatPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E0F2FE' }]}>
                  <MaterialIcons name="ondemand-video" size={16} color="#0EA5E9" />
                  <Text style={[styles.teacherStatValue, { color: '#0EA5E9' }]}>{progressData.course_stats?.total_videos || 0}</Text>
                  <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>الفيديوهات</Text>
                </View>
              </View>

              <View style={styles.teacherStatsRow}>
                <View style={[styles.teacherStatPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#DCFCE7' }]}>
                  <MaterialIcons name="check-circle" size={16} color={colors.success} />
                  <Text style={[styles.teacherStatValue, { color: colors.success }]}>{progressData.completed_students || 0}</Text>
                  <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>مكتملين</Text>
                </View>
                <View style={[styles.teacherStatPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FFF7ED' }]}>
                  <MaterialIcons name="quiz" size={16} color={colors.warning} />
                  <Text style={[styles.teacherStatValue, { color: colors.warning }]}>
                    {(progressData.course_stats?.total_lecture_exams || 0) + (progressData.course_stats?.total_course_exams || 0)}
                  </Text>
                  <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>الامتحانات</Text>
                </View>
                <View style={[styles.teacherStatPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
                  <MaterialIcons name="insights" size={16} color={colors.primary} />
                  <Text style={[styles.teacherStatValue, { color: colors.primary }]}>{list.length}</Text>
                  <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>نتائج</Text>
                </View>
              </View>
            </View>

            <View style={styles.teacherFilterRow}>
              <TouchableOpacity
                style={[
                  styles.teacherFilterPill,
                  { backgroundColor: progressFilter === 'all' ? colors.primary : colors.cardBackground, borderColor: colors.cardBorder },
                ]}
                onPress={() => setProgressFilter('all')}
                activeOpacity={0.85}
              >
                <Text style={[styles.teacherFilterText, { color: progressFilter === 'all' ? '#FFFFFF' : colors.text }]}>الكل</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.teacherFilterPill,
                  { backgroundColor: progressFilter === 'completed' ? colors.success : colors.cardBackground, borderColor: colors.cardBorder },
                ]}
                onPress={() => setProgressFilter('completed')}
                activeOpacity={0.85}
              >
                <Text style={[styles.teacherFilterText, { color: progressFilter === 'completed' ? '#FFFFFF' : colors.text }]}>مكتمل</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.teacherFilterPill,
                  { backgroundColor: progressFilter === 'incomplete' ? colors.warning : colors.cardBackground, borderColor: colors.cardBorder },
                ]}
                onPress={() => setProgressFilter('incomplete')}
                activeOpacity={0.85}
              >
                <Text style={[styles.teacherFilterText, { color: progressFilter === 'incomplete' ? '#FFFFFF' : colors.text }]}>غير مكتمل</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.teacherSearchWrap, { backgroundColor: colors.inputBackground, borderColor: colors.cardBorder }]}>
              <MaterialIcons name="search" size={18} color={colors.secondary} />
              <TextInput
                value={progressSearch}
                onChangeText={setProgressSearch}
                placeholder="ابحث باسم الطالب…"
                placeholderTextColor={colors.secondary}
                style={[styles.teacherSearchInput, { color: colors.text }]}
                textAlign="right"
                writingDirection="rtl"
              />
            </View>

            {list.length === 0 ? (
              <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
                <MaterialIcons name="person-search" size={42} color={colors.secondary} />
                <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>لا توجد نتائج</Text>
              </View>
            ) : (
              <View style={{ marginTop: 10, gap: 10 }}>
                {list.map((s) => {
                  const watched = Number(s.watched_lectures_count || 0);
                  const total = Number(s.total_lectures || totalLectures || 0);
                  const percentFromApi = Number(s.lectures_completion_percentage ?? s.progress_percentage);
                  const percent = Number.isFinite(percentFromApi)
                    ? Math.round(percentFromApi)
                    : total > 0
                      ? Math.round((watched / total) * 100)
                      : 0;
                  const solvedExams =
                    (s.solved_lecture_exams?.length || 0) + (s.solved_course_exams?.length || 0);
                  const pendingExams =
                    (s.not_solved_lecture_exams?.length || 0) + (s.not_solved_course_exams?.length || 0);
                  const isExpanded = expandedProgressStudentId === s.id;
                  return (
                    <View key={s.id} style={[styles.teacherProgressCard, { borderColor: colors.cardBorder, backgroundColor: colors.surface }]}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => setExpandedProgressStudentId((prev) => (prev === s.id ? null : s.id))}
                      >
                        <View style={styles.teacherProgressTopRow}>
                          <View style={styles.teacherStudentAvatar}>
                            {s.avatar ? (
                              <Image source={{ uri: s.avatar }} style={styles.teacherAvatarImg} contentFit="cover" />
                            ) : (
                              <View style={[styles.teacherAvatarFallback, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
                                <MaterialIcons name="person" size={22} color={colors.primary} />
                              </View>
                            )}
                          </View>
                          <View style={{ flex: 1, alignItems: 'flex-end' }}>
                            <Text style={[styles.teacherStudentName, { color: colors.text }]} numberOfLines={1}>
                              {s.name || `طالب #${s.id}`}
                            </Text>
                            <Text style={[styles.teacherStudentMeta, { color: colors.secondary }]} numberOfLines={1}>
                              المحاضرات: {watched} / {total || '—'} • الامتحانات: {solvedExams}/{solvedExams + pendingExams}
                            </Text>
                          </View>
                          <View style={[styles.teacherPercentPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
                            <Text style={[styles.teacherPercentText, { color: colors.primary }]}>{percent}%</Text>
                          </View>
                          <MaterialIcons name={isExpanded ? 'expand-less' : 'expand-more'} size={24} color={colors.secondary} />
                        </View>
                        <View style={[styles.teacherProgressBarTrack, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E2E8F0' }]}>
                          <View style={[styles.teacherProgressBarFill, { width: `${Math.min(100, Math.max(0, percent))}%`, backgroundColor: percent === 100 ? colors.success : colors.primary }]} />
                        </View>
                      </TouchableOpacity>

                      {isExpanded ? (
                        <View style={{ marginTop: 12, gap: 12 }}>
                          {(s.watched_lectures?.length || 0) > 0 ? (
                            <View>
                              <Text style={[styles.teacherDetailTitle, { color: colors.success }]}>
                                المحاضرات المشاهدة ({s.watched_lectures?.length || 0})
                              </Text>
                              {(s.watched_lectures || []).slice(0, 3).map((lec) => (
                                <View key={lec.id} style={[styles.teacherDetailRow, { borderColor: colors.cardBorder }]}>
                                  <Text style={[styles.teacherDetailText, { color: colors.text }]} numberOfLines={1}>
                                    #{lec.position ?? '—'} - {lec.title || 'محاضرة'}
                                  </Text>
                                  <Text style={[styles.teacherDetailSubText, { color: colors.secondary }]} numberOfLines={1}>
                                    فيديوهات: {lec.watched_videos ?? 0}/{lec.total_videos ?? 0} {lec.is_watched ? '• مكتملة' : ''}
                                  </Text>
                                </View>
                              ))}
                              {(s.watched_lectures || []).length > 3 ? (
                                <Text style={[styles.teacherDetailMore, { color: colors.secondary }]}>
                                  + {(s.watched_lectures || []).length - 3} محاضرة أخرى
                                </Text>
                              ) : null}
                            </View>
                          ) : null}

                          {(s.not_watched_lectures?.length || 0) > 0 ? (
                            <View>
                              <Text style={[styles.teacherDetailTitle, { color: colors.error }]}>
                                المحاضرات المتراكمة ({s.not_watched_lectures?.length || 0})
                              </Text>
                              {(s.not_watched_lectures || []).slice(0, 3).map((lec) => (
                                <View key={lec.id} style={[styles.teacherDetailRow, { borderColor: colors.cardBorder }]}>
                                  <Text style={[styles.teacherDetailText, { color: colors.text }]} numberOfLines={1}>
                                    #{lec.position ?? '—'} - {lec.title || 'محاضرة'}
                                  </Text>
                                  <Text style={[styles.teacherDetailSubText, { color: colors.secondary }]} numberOfLines={1}>
                                    متبقي: {lec.remaining_videos ?? 0} فيديو
                                  </Text>
                                </View>
                              ))}
                              {(s.not_watched_lectures || []).length > 3 ? (
                                <Text style={[styles.teacherDetailMore, { color: colors.secondary }]}>
                                  + {(s.not_watched_lectures || []).length - 3} محاضرة أخرى
                                </Text>
                              ) : null}
                            </View>
                          ) : null}

                          {solvedExams > 0 ? (
                            <View>
                              <Text style={[styles.teacherDetailTitle, { color: colors.success }]}>
                                الامتحانات المحلولة ({solvedExams})
                              </Text>
                              {[...(s.solved_lecture_exams || []), ...(s.solved_course_exams || [])].slice(0, 3).map((ex) => (
                                <View key={ex.id} style={[styles.teacherDetailRow, { borderColor: colors.cardBorder }]}>
                                  <Text style={[styles.teacherDetailText, { color: colors.text }]} numberOfLines={1}>
                                    {ex.title || 'امتحان'}
                                  </Text>
                                  <Text style={[styles.teacherDetailSubText, { color: colors.secondary }]} numberOfLines={1}>
                                    {ex.passed ? 'نجح' : 'رسب'} • {ex.grade ?? 0}/{ex.total_grade ?? 100}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          ) : null}

                          {pendingExams > 0 ? (
                            <View>
                              <Text style={[styles.teacherDetailTitle, { color: colors.error }]}>
                                الامتحانات المتراكمة ({pendingExams})
                              </Text>
                              {[...(s.not_solved_lecture_exams || []), ...(s.not_solved_course_exams || [])].slice(0, 3).map((ex) => (
                                <View key={ex.id} style={[styles.teacherDetailRow, { borderColor: colors.cardBorder }]}>
                                  <Text style={[styles.teacherDetailText, { color: colors.text }]} numberOfLines={1}>
                                    {ex.title || 'امتحان'}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </View>
    );
  };

  const renderTeacherCodesTab = () => {
    return (
      <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground }]}>
        <View style={styles.teacherTabHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>أكواد التفعيل</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>إنشاء أكواد و مراجعة الصالح/المستخدم</Text>
          </View>
          <View style={styles.teacherHeaderActions}>
            <TouchableOpacity
              style={[styles.teacherChipBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}
              onPress={fetchActivationCodes}
              activeOpacity={0.85}
            >
              <MaterialIcons name="refresh" size={16} color={colors.primary} />
              <Text style={[styles.teacherChipText, { color: colors.primary }]}>تحديث</Text>
            </TouchableOpacity>
            {activationCodes.length > 0 && (
              <TouchableOpacity
                style={[styles.teacherChipBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#DCFCE7' }]}
                onPress={handleOpenPDFRangeModal}
                activeOpacity={0.85}
                disabled={codesLoading}
              >
                <MaterialIcons name="picture-as-pdf" size={16} color={colors.success} />
                <Text style={[styles.teacherChipText, { color: colors.success }]}>تحميل PDF</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.teacherChipBtn, { backgroundColor: colors.primary }]}
              onPress={() => setCreateCodesModalOpen(true)}
              activeOpacity={0.85}
            >
              <MaterialIcons name="add" size={16} color="#FFFFFF" />
              <Text style={[styles.teacherChipText, { color: '#FFFFFF' }]}>إنشاء</Text>
            </TouchableOpacity>
          </View>
        </View>

        {codesLoading ? (
          <View style={{ paddingVertical: 16, alignItems: 'center', gap: 10 }}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.centeredStateText, { color: colors.secondary }]}>جاري تحميل الأكواد…</Text>
          </View>
        ) : codesError ? (
          <View style={[styles.streamErrorCard, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF2F2', borderColor: colors.error }]}>
            <MaterialIcons name="error-outline" size={22} color={colors.error} />
            <Text style={[styles.streamErrorText, { color: colors.error }]}>{codesError}</Text>
          </View>
        ) : activationCodes.length === 0 ? (
          <View style={[styles.tabEmptyState, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
            <MaterialIcons name="qr-code-2" size={42} color={colors.secondary} />
            <Text style={[styles.tabEmptyTitle, { color: colors.text }]}>لا توجد أكواد بعد</Text>
            <Text style={[styles.tabEmptySubtitle, { color: colors.secondary }]}>اضغط "إنشاء" لإضافة أكواد جديدة.</Text>
          </View>
        ) : (
          <View style={{ marginTop: 10, gap: 10 }}>
            {activationCodes.map((c, idx) => {
              const used = !!c.is_used || !!c.used_at;
              return (
                <View key={String(c.id ?? idx)} style={[styles.teacherCodeCard, { borderColor: colors.cardBorder, backgroundColor: colors.surface }]}>
                  <View style={styles.teacherCodeTopRow}>
                    {c.qr_code ? (
                      <Image source={{ uri: c.qr_code }} style={styles.teacherCodeQr} contentFit="cover" />
                    ) : (
                      <View style={[styles.teacherCodeQrFallback, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
                        <MaterialIcons name="qr-code-2" size={22} color={colors.primary} />
                      </View>
                    )}

                    <View style={{ flex: 1, alignItems: 'flex-end' }}>
                      <Text style={[styles.teacherCodeText, { color: colors.text }]} numberOfLines={1}>
                        {c.code || '—'}
                      </Text>
                      <Text style={[styles.teacherStudentMeta, { color: colors.secondary }]} numberOfLines={1}>
                        انتهاء: {formatDateCompact(c.expires_at)}
                      </Text>
                    </View>

                    <View style={[styles.teacherCodeBadge, { backgroundColor: used ? (colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2') : (colorScheme === 'dark' ? colors.surfaceVariant : '#DCFCE7') }]}>
                      <Text style={[styles.teacherCodeBadgeText, { color: used ? colors.error : colors.success }]}>{used ? 'مستخدم' : 'متاح'}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  const renderPDFRangeModal = () => (
    <Modal visible={pdfRangeModalOpen} animationType="fade" transparent onRequestClose={() => setPdfRangeModalOpen(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
            <View style={styles.modalHeaderIcon}>
              <MaterialIcons name="picture-as-pdf" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalHeaderTitle}>تحميل أكواد التفعيل</Text>
              <Text style={styles.modalHeaderSubtitle}>حدد نطاق الأكواد المراد تحميلها</Text>
            </View>
            <TouchableOpacity onPress={() => setPdfRangeModalOpen(false)} disabled={codesLoading}>
              <MaterialIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.modalBody}>
            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <Text style={[styles.formLabel, { color: colors.text, marginBottom: 12, textAlign: 'center' }]}>
                إجمالي الأكواد المتاحة: {activationCodes.length}
              </Text>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>من رقم *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={pdfStartIndex}
                  onChangeText={setPdfStartIndex}
                  placeholder="1"
                  placeholderTextColor={colors.secondary}
                  keyboardType="numeric"
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>إلى رقم *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={pdfEndIndex}
                  onChangeText={setPdfEndIndex}
                  placeholder={String(activationCodes.length)}
                  placeholderTextColor={colors.secondary}
                  keyboardType="numeric"
                  textAlign="right"
                  writingDirection="rtl"
                />
                <Text style={[styles.formHint, { color: colors.secondary }]}>
                  اتركه فارغاً لتحميل جميع الأكواد من الرقم المحدد
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setPdfRangeModalOpen(false)} disabled={codesLoading}>
              <Text style={styles.modalButtonCancelText}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, styles.modalButtonPrimary]}
              onPress={() => {
                const start = Number(pdfStartIndex);
                const end = pdfEndIndex ? Number(pdfEndIndex) : undefined;

                if (!Number.isFinite(start) || start < 1 || start > activationCodes.length) {
                  Alert.alert('خطأ', 'من فضلك أدخل رقم بداية صحيح.');
                  return;
                }

                if (end !== undefined && (!Number.isFinite(end) || end < start || end > activationCodes.length)) {
                  Alert.alert('خطأ', 'من فضلك أدخل رقم نهاية صحيح.');
                  return;
                }

                generatePDFForCodes(start, end);
              }}
              disabled={codesLoading}
            >
              {codesLoading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.modalButtonPrimaryText}>تحميل</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderCreateCodesModal = () => (
    <Modal visible={createCodesModalOpen} animationType="fade" transparent onRequestClose={() => setCreateCodesModalOpen(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
            <View style={styles.modalHeaderIcon}>
              <MaterialIcons name="qr-code-2" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalHeaderTitle}>إنشاء أكواد تفعيل</Text>
              <Text style={styles.modalHeaderSubtitle}>حدد العدد وتاريخ الانتهاء</Text>
            </View>
            <TouchableOpacity onPress={() => setCreateCodesModalOpen(false)} disabled={codesCreating}>
              <MaterialIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>عدد الأكواد</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={codesCount}
                  onChangeText={setCodesCount}
                  keyboardType="numeric"
                  placeholder="مثال: 10"
                  placeholderTextColor={colors.secondary}
                  textAlign="right"
                  writingDirection="rtl"
                />
              </View>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={() => setCreateCodesModalOpen(false)} disabled={codesCreating}>
              <Text style={styles.modalButtonCancelText}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.modalButton, styles.modalButtonPrimary]} onPress={createActivationCodes} disabled={codesCreating}>
              {codesCreating ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.modalButtonPrimaryText}>إنشاء</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderCourseTabContent = () => {
    switch (activeCourseTab) {
      case 'students':
        return isTeacher ? renderTeacherStudentsTab() : renderLectures();
      case 'stats':
        return isTeacher ? renderTeacherStatsTab() : renderLectures();
      case 'codes':
        return isTeacher ? renderTeacherCodesTab() : renderLectures();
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
    <View style={{ marginBottom: 16 }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.courseTabsContent}
        style={styles.courseTabsScroll}
      >
        {courseTabItems.map((tab) => {
          const active = activeCourseTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.courseTabButton,
                {
                  backgroundColor: active
                    ? colors.primary
                    : (colorScheme === 'dark' ? colors.cardBackground : '#FFFFFF'),
                  borderColor: active
                    ? colors.primary
                    : (colorScheme === 'dark' ? colors.cardBorder : '#E2E8F0')
                },
                active && styles.courseTabButtonActive
              ]}
              onPress={() => setActiveCourseTab(tab.key)}
              activeOpacity={0.9}
            >
              <MaterialIcons
                name={tab.icon as any}
                size={18}
                color={active ? '#FFFFFF' : (colorScheme === 'dark' ? '#94A3B8' : colors.primary)}
              />
              <Text style={[
                styles.courseTabLabel,
                { color: active ? '#FFFFFF' : (colorScheme === 'dark' ? '#CBD5E1' : colors.text) },
                active && styles.courseTabLabelActive
              ]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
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
        <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
          <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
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
            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <Text style={[styles.modalSectionTitle, { color: colors.text }]}>المعلومات الأساسية</Text>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>عنوان الامتحان *</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={createForm.title}
                  onChangeText={(text) => setCreateForm({ ...createForm, title: text })}
                  placeholder="مثال: امتحان نهاية الكورس"
                  placeholderTextColor={colors.secondary}
                />
              </View>

              <View style={styles.formRow}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>عدد الأسئلة *</Text>
                  <TextInput
                    style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                    value={createForm.questions_count}
                    onChangeText={(text) => setCreateForm({ ...createForm, questions_count: text })}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={colors.secondary}
                  />
                </View>
                <View style={[styles.formGroup, { flex: 1, marginLeft: 12 }]}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>مدة الامتحان (دقائق) *</Text>
                  <TextInput
                    style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                    value={createForm.duration_minutes}
                    onChangeText={(text) => setCreateForm({ ...createForm, duration_minutes: text })}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={colors.secondary}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <View style={styles.switchRow}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>إظهار الامتحان للطلاب</Text>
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
                    <Text style={[styles.formLabel, { color: colors.text }]}>موعد انتهاء الظهور *</Text>
                    <TextInput
                      style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                      value={toDateTimeLocalValue(createForm.visibility_end_date)}
                      onChangeText={(text) =>
                        setCreateForm({
                          ...createForm,
                          visibility_end_date: fromDateTimeLocalValue(text),
                        })
                      }
                      placeholder="YYYY-MM-DDTHH:mm"
                      placeholderTextColor={colors.secondary}
                    />
                  </View>
                )}
              </View>
            </View>

            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <Text style={[styles.modalSectionTitle, { color: colors.text }]}>إعدادات عرض الإجابات</Text>

              <View style={styles.formGroup}>
                <View style={styles.switchRow}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>إظهار الإجابات فور التسليم</Text>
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
                    <Text style={[styles.formLabel, { color: colors.text }]}>موعد إظهار الإجابات *</Text>
                    <TextInput
                      style={[styles.formInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                      value={toDateTimeLocalValue(createForm.answers_visible_at)}
                      onChangeText={(text) =>
                        setCreateForm({
                          ...createForm,
                          answers_visible_at: fromDateTimeLocalValue(text),
                        })
                      }
                      placeholder="YYYY-MM-DDTHH:mm"
                      placeholderTextColor={colors.secondary}
                    />
                  </View>
                )}
              </View>
            </View>

            <View style={[styles.modalSection, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
              <Text style={[styles.modalSectionTitle, { color: colors.text }]}>حالة الامتحان والمحاولات</Text>

              <View style={styles.formGroup}>
                <View style={styles.switchRow}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الامتحان نشط</Text>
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
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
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
      {renderCreateCodesModal()}
      {renderPDFRangeModal()}
      {renderLectureModal()}
      {renderVideoModal()}
      {renderFileModal()}
      {renderLectureExamModal()}
      {renderActivateStudentModal()}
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
  activateStudentButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 12,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  activateStudentButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined,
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
    alignSelf: 'stretch', direction: "ltr"
  },
  lectureCardModern: {
    borderRadius: 20,
    marginTop: 12,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  lectureCardContent: {
    padding: 16,
    gap: 12,
  },
  lectureActionsTopRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  actionIconTop: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  lectureMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lectureActionsColumn: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
    marginRight: 8,
  },
  actionIconColumn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  lectureInfoModern: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 8,
  },
  lectureTitleContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    width: '100%',
  },
  lectureTitleModern: {
    fontSize: 16,
    fontWeight: '800',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
    lineHeight: 24,
    letterSpacing: 0.2,
    marginBottom: 4,
  },
  lectureMetaRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  lectureDateModern: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  lectureMetaText: {
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  lecturePlayWrapper: {
    marginLeft: 8,
  },
  lecturePlayIconModern: {
    width: 64,
    height: 64,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  lectureActionsModern: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
  },
  teacherActionsRow: {
    flexDirection: 'column',
    gap: 8,
  },
  actionButtonModern: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  expandButton: {
    padding: 8,
    borderRadius: 12,
  },
  lectureCard: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20,
    marginTop: 12,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  lectureCardNew: {
    borderRadius: 16,
    marginTop: 12,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  lectureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  lectureHeaderNew: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  lecturePlayBtnNew: {
    marginRight: 12,
  },
  lecturePlayIconNew: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  lectureContentNew: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 6,
  },
  lectureTitleSection: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    width: '100%',
  },
  lectureTitleNew: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    flex: 1,
    textAlign: 'right',
  },
  lectureDateNew: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  lectureBadgesNew: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  lectureBadgeNew: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  lectureBadgeTextNew: {
    fontSize: 11,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    fontWeight: '600',
  },
  lectureActionsNew: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lectureIconBtnNew: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lectureExpandBtnNew: {
    padding: 4,
  },
  lecturePlayButton: {
    marginRight: 12,
  },
  lecturePlayIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  lectureHeaderPressArea: {
    flex: 1,
    marginRight: 12,
  },
  lectureInfoContainer: {
    alignItems: 'flex-end',
    gap: 4,
  },
  lectureTitleRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    width: '100%',
  },
  lectureBadgesRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  lectureExpandBtn: {
    padding: 4,
    marginLeft: 4,
  },
  lectureMiniAction: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  lectureActionButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  lectureSectionHeader: { flexDirection: 'row-reverse', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  addLectureBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  addLectureBtnText: { color: '#FFFFFF', fontSize: 13.5, fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined },
  addButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  addButtonText: { color: '#FFFFFF', fontSize: 14, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
  lectureHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  positionBadgeText: {
    fontSize: 11.5,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    fontWeight: '700',
  },
  positionBadgeNew: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  positionBadgeTextNew: {
    fontSize: 11,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    fontWeight: '700',
  },
  positionBadgeModern: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  positionBadgeTextModern: {
    fontSize: 11,
    fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined,
    fontWeight: '800',
  },
  positionBadgeFinal: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  positionBadgeTextFinal: {
    fontSize: 11,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    fontWeight: '700',
  },
  lectureStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  lectureStatusBadgeText: {
    fontSize: 11.5,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    fontWeight: '700',
  },
  lectureDateText: {
    fontSize: 11,
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  lectureLockedMessage: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  lectureLockedText: {
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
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
    gap: 12, direction: 'rtl'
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
  courseTabsScroll: {
    marginBottom: 16,
  },
  courseTabsContent: {
    paddingHorizontal: 4,
    gap: 10,
    flexDirection: 'row-reverse',
  },
  courseTabButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  courseTabButtonActive: {
    shadowColor: '#1E88E5',
    shadowOpacity: 0.3,
    elevation: 4,
  },
  courseTabLabel: {
    fontSize: 14,
    fontWeight: '700',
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
  // Teacher dashboard (students / stats / codes)
  teacherTabHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  teacherHeaderActions: { flexDirection: 'row-reverse', gap: 8, alignItems: 'center' },
  teacherChipBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  teacherChipText: { fontSize: 12.5, fontFamily: Fonts?.arabicSemiBold || undefined },
  teacherStatsRow: { flexDirection: 'row-reverse', gap: 10, marginTop: 8 },
  teacherStatPill: { flex: 1, borderRadius: 16, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  teacherStatValue: { fontSize: 16, fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined },
  teacherStatLabel: { fontSize: 11.5, marginTop: 2, fontFamily: Fonts?.arabic || undefined },
  teacherSearchWrap: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  teacherSearchInput: { flex: 1, fontSize: 13.5, fontFamily: Fonts?.arabic || undefined, padding: 0 },
  teacherStudentRow: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginTop: 10,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  teacherStudentAvatar: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  teacherAvatarImg: { width: 52, height: 52, borderRadius: 26 },
  teacherAvatarFallback: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  teacherStudentMain: { flex: 1, alignItems: 'flex-end' },
  teacherStudentTopLine: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'flex-start',
    alignSelf: 'stretch',
  },
  teacherSmallBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  teacherSmallBadgeText: { fontSize: 11.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right' },
  teacherStudentName: { fontSize: 14.5, fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined, textAlign: 'right' },
  teacherStudentMeta: { fontSize: 12, marginTop: 4, fontFamily: Fonts?.arabic || undefined, textAlign: 'right' },
  teacherStudentBadge: { fontSize: 12, marginTop: 4, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right' },
  teacherStudentLeft: { flexDirection: 'row-reverse', gap: 8, alignItems: 'center' },
  teacherMiniBtn: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  teacherStudentInfoGrid: { marginTop: 10, gap: 6, alignSelf: 'stretch' },
  teacherInfoLine: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, alignSelf: 'stretch' },
  teacherCodePill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, maxWidth: 200 },
  teacherCodePillText: { fontSize: 11.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right' },
  teacherSelectBox: { padding: 4 },
  teacherFilterRow: { flexDirection: 'row-reverse', gap: 8, marginTop: 12 },
  teacherFilterPill: { flex: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  teacherFilterText: { fontSize: 12.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
  teacherProgressCard: { borderWidth: 1, borderRadius: 16, padding: 12 },
  teacherProgressTopRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  teacherPercentPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  teacherPercentText: { fontSize: 12.5, fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined },
  teacherProgressBarTrack: { height: 10, borderRadius: 999, overflow: 'hidden', marginTop: 10 },
  teacherProgressBarFill: { height: 10, borderRadius: 999 },
  teacherCodeCard: { borderWidth: 1, borderRadius: 16, padding: 12 },
  teacherCodeTopRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  teacherCodeQr: { width: 44, height: 44, borderRadius: 12 },
  teacherCodeQrFallback: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  teacherCodeText: { fontSize: 14, fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined, textAlign: 'right' },
  teacherCodeBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  teacherCodeBadgeText: { fontSize: 12, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
  teacherBulkRow: { marginTop: 12, gap: 10 },
  teacherBulkSelectBtn: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    alignSelf: 'flex-start',
  },
  teacherBulkText: { fontSize: 12.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right' },
  teacherBulkActions: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  teacherBulkActionBtn: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  teacherBulkActionText: { fontSize: 12.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
  // New student card (clean mobile layout)
  studentCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  studentHeaderRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  studentAvatarWrap: { width: 54, height: 54, borderRadius: 27, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  studentAvatarImg: { width: 54, height: 54, borderRadius: 27 },
  studentAvatarFallback: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  studentHeaderInfo: { flex: 1, alignItems: 'flex-end', gap: 6 },
  studentNameRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, alignSelf: 'stretch', justifyContent: 'space-between' },
  studentName: { fontSize: 15, fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined, textAlign: 'right', flex: 1 },
  studentBadgesRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, alignSelf: 'stretch' },
  studentTag: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  studentTagText: { fontSize: 11.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right' },
  studentSelectBtn: { padding: 4 },
  studentInfoGrid: { marginTop: 12, flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  studentInfoPill: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
  },
  studentInfoText: { fontSize: 12.5, fontFamily: Fonts?.arabic || undefined, textAlign: 'right', maxWidth: 220 },
  studentInfoCode: { fontSize: 12.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right', maxWidth: 220 },
  studentActionsRow: { marginTop: 12, flexDirection: 'row-reverse', gap: 10 },
  studentActionBtn: { flex: 1, borderRadius: 14, paddingVertical: 12, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 },
  studentActionText: { fontSize: 13, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
  teacherDetailTitle: {
    fontSize: 13.5,
    fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
    marginBottom: 8,
  },
  teacherDetailRow: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    marginTop: 8,
    alignItems: 'flex-end',
  },
  teacherDetailText: {
    fontSize: 13,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  teacherDetailSubText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    marginTop: 4,
  },
  teacherDetailMore: {
    marginTop: 8,
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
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
  // New Modern Lecture Card Styles
  lectureCardNew: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
  },
  lectureCardInner: {
    padding: 16,
    paddingTop: 12,
  },
  teacherToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  teacherToolbarLeft: {
    flexDirection: 'row',
    gap: 8,
  },
  teacherToolBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  teacherToolBtnDestructive: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  teacherToolStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  teacherToolStatusText: {
    fontSize: 10,
    fontFamily: Fonts?.arabicBold,
  },
  lectureMainContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lectureInfoArea: {
    flex: 1,
    paddingLeft: 12, // Space from play button
    alignItems: 'flex-end', // Right align for Arabic
  },
  lectureFab: {
    width: 54,
    height: 54,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  lectureTitleNew: {
    fontSize: 17,
    fontFamily: Fonts?.arabicBold,
    textAlign: 'right',
    lineHeight: 26,
    marginBottom: 6,
  },
  lectureHeaderBadges: {
    flexDirection: 'row-reverse',
    gap: 8,
    marginBottom: 8,
  },
  miniBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  miniBadgeText: {
    fontSize: 11,
    fontFamily: Fonts?.arabicSemiBold,
    color: '#64748B',
  },
  lectureMetaNew: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
  },
  lectureDateNew: {
    fontSize: 12,
    fontFamily: Fonts?.arabic,
    color: '#94A3B8',
  },
  lectureExpandedSection: {
    backgroundColor: '#FAFAFA', // Lighter background
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  lectureContentArea: {
    padding: 16,
  },
  tabsGrid: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  gridTabBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    width: '47%', // Ensure 2 items per row
  },
  gridTabLabel: {
    fontSize: 13,
    fontFamily: Fonts?.arabicSemiBold,
    color: '#64748B',
  },
  gridTabBadge: {
    paddingHorizontal: 6,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridTabBadgeText: {
    fontSize: 10,
    fontFamily: Fonts?.arabicBold,
    color: '#64748B',
  },
  lockedBanner: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  lockedBannerText: {
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold,
    color: '#DC2626',
  },
  // Discussion New Styles
  discussionContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 16,
  },
  discussionIconArea: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  discussionIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discussionContent: {
    flex: 1,
    gap: 6,
  },
  discussionTitleNew: {
    fontSize: 16,
    fontFamily: Fonts?.arabicBold,
    textAlign: 'right',
  },
  discussionDesc: {
    fontSize: 12.5,
    fontFamily: Fonts?.arabic,
    textAlign: 'right',
    lineHeight: 18,
  },
  discussionActionBtn: {
    flexDirection: 'row-reverse', // Icon on left (RTL reversed)
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignSelf: 'flex-start', // Align right in RTL
    marginTop: 8,
    gap: 8,
  },
  discussionActionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Fonts?.arabicSemiBold,
  },
});

export default CourseDetailsScreen;
