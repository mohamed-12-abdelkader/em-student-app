import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';

interface ExamChoice {
  id: number;
  text?: string;
  is_correct?: boolean;
}

interface ExamQuestion {
  id: number;
  text?: string;
  question_text?: string;
  questionText?: string;
  image?: string;
  question_image?: string;
  questionImage?: string;
  choices?: ExamChoice[];
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  option_a?: string;
  option_b?: string;
  option_c?: string;
  option_d?: string;
  type?: string;
  correct_answer?: string;
  correctAnswer?: string;
  is_correct?: boolean;
  grade?: number;
}

type ExamWindowState = 'hidden' | 'not_open_yet' | 'ready' | 'closed' | 'already_submitted';

interface ExamReleaseInfo {
  releaseReason?: string;
  releaseAt?: string;
  showAnswers?: boolean;
  policyLabel?: string;
}

interface ExamWindowMeta {
  state?: ExamWindowState;
  message?: string;
  startWindow?: string | null;
  endWindow?: string | null;
}

interface ExamDetailsResponse {
  title?: string;
  lecture_title?: string;
  exam?: { title?: string };
  questions?: ExamQuestion[];
  windowState?: ExamWindowState;
  windowStatus?: ExamWindowMeta;
  windowMessage?: string;
  startWindow?: string | null;
  endWindow?: string | null;
  availabilityMessage?: string;
  attemptStatus?: AttemptStatus;
  activeAttempt?: AttemptInfo & { status?: AttemptStatus };
  latestResult?: SubmitExamResponse;
  releaseInfo?: ExamReleaseInfo;
  allowMultipleAttempts?: boolean;
  meta?: {
    allowMultipleAttempts?: boolean;
    releaseInfo?: ExamReleaseInfo;
  };
}

const RELEASE_REASON_LABELS: Record<string, string> = {
  immediate: 'تصحيح فوري',
  scheduled_release: 'سيتم الإظهار في الموعد المحدد',
  after_hours: 'تصحيح بعد مدة زمنية',
  manual: 'يتم نشر النتائج يدوياً',
};

const AVAILABILITY_CONFIG: Record<
  ExamWindowState,
  { title: string; icon: keyof typeof MaterialIcons.glyphMap; tint: string; bg: string; border: string; iconBg: string }
> = {
  hidden: {
    title: 'الامتحان غير متاح حالياً',
    icon: 'visibility-off',
    tint: '#475569',
    bg: '#ECEFF1',
    border: '#CFD8DC',
    iconBg: '#94A3B8',
  },
  not_open_yet: {
    title: 'يبدأ قريباً',
    icon: 'hourglass-top',
    tint: '#1E88E5',
    bg: '#E3F2FD',
    border: '#BBDEFB',
    iconBg: '#64B5F6',
  },
  ready: {
    title: 'متاح الآن',
    icon: 'play-circle-outline',
    tint: '#1B5E20',
    bg: '#E8F5E9',
    border: '#C8E6C9',
    iconBg: '#66BB6A',
  },
  closed: {
    title: 'انتهت نافذة الامتحان',
    icon: 'lock-clock',
    tint: '#C62828',
    bg: '#FFEBEE',
    border: '#FFCDD2',
    iconBg: '#EF5350',
  },
  already_submitted: {
    title: 'تم تسليم الامتحان',
    icon: 'task-alt',
    tint: '#6A1B9A',
    bg: '#F3E5F5',
    border: '#E1BEE7',
    iconBg: '#AB47BC',
  },
};

const getReleaseReasonLabel = (reason?: string) => {
  if (!reason) return 'سياسة المعلم';
  return RELEASE_REASON_LABELS[reason] || 'سياسة مخصّصة';
};

const formatDateLocalized = (value?: string | null) => {
  if (!value) return null;
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return value;
  }
  return new Date(timestamp).toLocaleString('ar-EG', {
    dateStyle: 'full',
    timeStyle: 'short',
  });
};

const formatLongDuration = (seconds: number | null) => {
  if (seconds == null) return null;
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600)
    .toString()
    .padStart(2, '0');
  const mins = Math.floor((safe % 3600) / 60)
    .toString()
    .padStart(2, '0');
  const secs = Math.floor(safe % 60)
    .toString()
    .padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
};

interface WrongQuestion {
  questionId: number;
  questionText?: string;
  questionImage?: string;
  correctChoice?: { text?: string };
  yourChoice?: { text?: string };
}

interface AttemptInfo {
  attemptId: number;
  attemptStartTime?: string;
  attemptExpireAt?: string;
  remainingSeconds?: number;
  timeLimitMinutes?: number;
}

type AttemptStatus = 'idle' | 'in_progress' | 'submitted' | 'late' | 'expired' | 'already_submitted';

interface SubmitExamResponse {
  attemptId?: number;
  status?: AttemptStatus;
  totalGrade?: number;
  maxGrade?: number;
  passed?: boolean;
  showAnswers?: boolean;
  releaseReason?: string;
  wrongQuestions?: WrongQuestion[];
  message?: string;
}

export const options = {
  headerShown: false,
};

const shuffleQuestions = (questions: ExamQuestion[]) => {
  const list = [...questions];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

export default function LectureExamScreen() {
  const { id, isComprehensive } = useLocalSearchParams<{ id?: string; isComprehensive?: string }>();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const screenWidth = Dimensions.get('window').width;
  const examId = useMemo(() => {
    if (!id) return null;
    return Array.isArray(id) ? id[0] : id;
  }, [id]);

  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [examTitle, setExamTitle] = useState<string>('امتحان المحاضرة');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [studentAnswers, setStudentAnswers] = useState<Record<number, string>>({}); // Changed to string for A, B, C, D
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [examSession, setExamSession] = useState<{
    title?: string;
    durationMinutes?: number;
    startedAt?: string;
    timeLimitEnabled?: boolean;
    timeLimitMinutes?: number;
  } | null>(null);
  const [isStudentUser, setIsStudentUser] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitResult, setSubmitResult] = useState<SubmitExamResponse | null>(null);
  const [showResultModal, setShowResultModal] = useState(false);
  const [attemptInfo, setAttemptInfo] = useState<AttemptInfo | null>(null);
  const [attemptStatus, setAttemptStatus] = useState<AttemptStatus>('idle');
  const [startingAttempt, setStartingAttempt] = useState(false);
  const [attemptMessage, setAttemptMessage] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [attemptDetailsLoading, setAttemptDetailsLoading] = useState(false);
  const [examWindowState, setExamWindowState] = useState<ExamWindowState>('ready');
  const [windowMeta, setWindowMeta] = useState<ExamWindowMeta | null>(null);
  const [windowCountdown, setWindowCountdown] = useState<number | null>(null);
  const [releaseInfo, setReleaseInfo] = useState<ExamReleaseInfo | null>(null);
  const [allowMultipleAttempts, setAllowMultipleAttempts] = useState<boolean>(true);
  const timerExpiredRef = useRef(false);
  const handleSubmitExamRef = useRef<((autoSubmit?: boolean) => Promise<void>) | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const questionCardRef = useRef<View>(null);
  const questionCardY = useRef<number>(0);
  const remainingSecondsRef = useRef<number | null>(null);
  const [imageModalVisible, setImageModalVisible] = useState(false);
  const [modalImageUri, setModalImageUri] = useState<string | null>(null);

  // Teacher states
  const [isTeacher, setIsTeacher] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [editModal, setEditModal] = useState<{ open: boolean; question: ExamQuestion | null }>({ open: false, question: null });
  const [editForm, setEditForm] = useState<{ text: string; choices: Array<{ id?: number; text: string; is_correct: boolean }>; image: string }>({ text: '', choices: [], image: '' });
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [deleting, setDeleting] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{ open: boolean; qid: number | null }>({ open: false, qid: null });
  const [showGrades, setShowGrades] = useState(false);
  const [gradesData, setGradesData] = useState<any[]>([]);
  const [gradesLoading, setGradesLoading] = useState(false);
  const [gradesError, setGradesError] = useState<string | null>(null);
  const [examReport, setExamReport] = useState<any>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [addImageModal, setAddImageModal] = useState<{ open: boolean }>({ open: false });
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [addQuestionImageModal, setAddQuestionImageModal] = useState<{ open: boolean; questionId: number | null }>({ open: false, questionId: null });
  const [selectedQuestionImage, setSelectedQuestionImage] = useState<string | null>(null);
  const [questionImagePreview, setQuestionImagePreview] = useState<string>('');
  const [uploadingQuestionImage, setUploadingQuestionImage] = useState(false);
  const [pendingCorrect, setPendingCorrect] = useState<Record<number, number>>({});

  const fetchExamDetails = useCallback(
    async (showSpinner = true) => {
      if (!examId) return;
      // Don't fetch for teachers - they should use fetchQuestionsForTeacher
      if (isTeacher || isAdmin) {
        return;
      }

      // Check if it's a comprehensive exam start
      if (isComprehensive === 'true') {
        try {
          if (showSpinner) {
            setLoading(true);
          } else {
            setRefreshing(true);
          }
          setError(null);

          const token = await storage.getItem('token');
          const response = await baseUrl.post(
            `api/exams/${examId}/start`,
            {}, // Empty body as per assumption
            token ? { headers: { Authorization: `Bearer ${token}` } } : {}
          );

          const data = response.data;
          console.log('Comprehensive Exam Start response:', data);

          // Map questions
          const formattedQuestions = (data.questions || []).map((q: any) => ({
            id: q.id,
            text: q.questionText, // map questionText to text
            question_text: q.questionText,
            questionText: q.questionText,
            type: q.type,
            image: q.questionImage,
            questionImage: q.questionImage,
            // Construct choices for UI
            choices: [
              { id: 'A', text: q.optionA, is_correct: false },
              { id: 'B', text: q.optionB, is_correct: false },
              { id: 'C', text: q.optionC, is_correct: false },
              { id: 'D', text: q.optionD, is_correct: false },
            ],
            // Map separate options if needed by UI
            optionA: q.optionA,
            optionB: q.optionB,
            optionC: q.optionC,
            optionD: q.optionD,
            option_a: q.optionA,
            option_b: q.optionB,
            option_c: q.optionC,
            option_d: q.optionD,
          }));

          setQuestions(formattedQuestions);
          setExamTitle(data.examTitle || 'الامتحان الشامل');

          setExamSession({
            title: data.examTitle,
            durationMinutes: data.durationMinutes,
            startedAt: data.startedAt,
            timeLimitEnabled: !!data.durationMinutes,
            timeLimitMinutes: data.durationMinutes,
          });

          if (data.attemptId) {
            setAttemptInfo({
              attemptId: data.attemptId,
              remainingSeconds: data.durationMinutes ? data.durationMinutes * 60 : undefined,
              timeLimitMinutes: data.durationMinutes
            });
            setAttemptStatus('in_progress');
          }

          // Initialize timer
          if (data.durationMinutes) {
            const initialSeconds = data.durationMinutes * 60;
            setRemainingSeconds(initialSeconds);
            remainingSecondsRef.current = initialSeconds;
          } else {
            setRemainingSeconds(null);
            remainingSecondsRef.current = null;
          }

          setExamWindowState('ready'); // Assume ready since we just started it
          setAttemptMessage(null);
          setSubmitResult(null);
          setCurrentQuestionIndex(0);
          setStudentAnswers({});

        } catch (err: any) {
          console.error('Error starting comprehensive exam:', err);
          setError(err?.response?.data?.message || 'حدث خطأ أثناء بدء الامتحان.');
        } finally {
          if (showSpinner) {
            setLoading(false);
          } else {
            setRefreshing(false);
          }
        }
        return;
      }

      try {
        if (showSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setError(null);
        const response = await baseUrl.get<ExamDetailsResponse>(
          `api/exams/${examId}`
        );

        console.log('Exam details response:', response.data);
        const fetchedQuestions = response.data?.questions ?? [];
        console.log('Fetched questions:', fetchedQuestions);
        console.log('Questions count:', fetchedQuestions.length);

        // Format questions to handle image type questions properly
        const formattedQuestions = fetchedQuestions.map((q: any) => ({
          id: q.id,
          text: q.text || q.question_text || q.questionText || null,
          image: q.image || q.question_image || q.questionImage || null,
          question_text: q.text || q.question_text || q.questionText || null,
          question_image: q.image || q.question_image || q.questionImage || null,
          questionImage: q.image || q.question_image || q.questionImage || null,
          questionText: q.text || q.question_text || q.questionText || null,
          type: q.type || (q.image ? 'image' : 'text'),
          grade: q.grade || 1,
          choices: Array.isArray(q.choices)
            ? q.choices.map((c: any) => ({
              id: c.id,
              text: c.text || '',
              is_correct: c.is_correct || false,
            }))
            : [],
          // For image questions, map choices to optionA, optionB, etc.
          optionA: q.choices && q.choices[0] ? q.choices[0].text : null,
          optionB: q.choices && q.choices[1] ? q.choices[1].text : null,
          optionC: q.choices && q.choices[2] ? q.choices[2].text : null,
          optionD: q.choices && q.choices[3] ? q.choices[3].text : null,
          option_a: q.choices && q.choices[0] ? q.choices[0].text : null,
          option_b: q.choices && q.choices[1] ? q.choices[1].text : null,
          option_c: q.choices && q.choices[2] ? q.choices[2].text : null,
          option_d: q.choices && q.choices[3] ? q.choices[3].text : null,
        }));

        // Shuffle for students only
        const shuffledQuestions = shuffleQuestions(formattedQuestions);
        console.log('Formatted and shuffled questions:', shuffledQuestions);
        console.log('Formatted questions count:', shuffledQuestions.length);
        setQuestions(shuffledQuestions);

        const examTitleText = response.data?.title || response.data?.lecture_title || response.data?.exam?.title || 'امتحان المحاضرة';
        setExamTitle(examTitleText);

        // Set exam session info for students
        if (response.data?.exam) {
          setExamSession({
            title: examTitleText,
            durationMinutes: response.data.exam.duration || null,
            startedAt: new Date().toISOString(),
            timeLimitEnabled: !!response.data.exam.duration,
            timeLimitMinutes: response.data.exam.duration || null,
          });
        } else {
          // Set exam session even if exam data is not in response
          setExamSession({
            title: examTitleText,
            durationMinutes: null,
            startedAt: new Date().toISOString(),
            timeLimitEnabled: false,
            timeLimitMinutes: null,
          });
        }

        setStudentAnswers({});
        setCurrentQuestionIndex(0);
        const payload = response.data;
        const derivedWindowState: ExamWindowState =
          payload?.windowState ||
          payload?.windowStatus?.state ||
          payload?.meta?.windowState ||
          (payload?.allowMultipleAttempts === false && payload?.latestResult ? 'already_submitted' : 'ready');
        setExamWindowState(derivedWindowState);
        setWindowMeta({
          state: derivedWindowState,
          message: payload?.windowStatus?.message || payload?.windowMessage || payload?.availabilityMessage || undefined,
          startWindow: payload?.windowStatus?.startWindow ?? payload?.startWindow ?? null,
          endWindow: payload?.windowStatus?.endWindow ?? payload?.endWindow ?? null,
        });
        const latestResult = payload?.latestResult ?? null;
        setSubmitResult(latestResult);
        if (latestResult) {
          // If there's a result, don't show modal but show full result view
          setShowResultModal(false);
          // Set exam session info for display
          if (latestResult.attemptId) {
            setAttemptInfo({ attemptId: latestResult.attemptId });
          }
          // Set attempt status to already_submitted if no more attempts
          if (payload?.allowMultipleAttempts === false) {
            setAttemptStatus('already_submitted');
          }
        } else {
          setShowResultModal(false);
        }
        const nextReleaseInfo =
          payload?.releaseInfo ||
          payload?.meta?.releaseInfo ||
          (latestResult?.releaseReason
            ? {
              releaseReason: latestResult.releaseReason,
              showAnswers: latestResult.showAnswers,
            }
            : null);
        const normalizedReleaseInfo = nextReleaseInfo
          ? {
            ...nextReleaseInfo,
            policyLabel: nextReleaseInfo.policyLabel || getReleaseReasonLabel(nextReleaseInfo.releaseReason),
          }
          : null;
        setReleaseInfo(normalizedReleaseInfo);
        const allowMultiple =
          typeof payload?.allowMultipleAttempts === 'boolean'
            ? payload.allowMultipleAttempts
            : payload?.meta?.allowMultipleAttempts ?? true;
        setAllowMultipleAttempts(allowMultiple);
        if (payload?.activeAttempt) {
          setAttemptInfo(payload.activeAttempt);
          setAttemptStatus(payload.activeAttempt.status ?? 'in_progress');
        } else if (payload?.attemptStatus) {
          setAttemptInfo(null);
          setAttemptStatus(payload.attemptStatus);
        } else if (derivedWindowState === 'already_submitted' || latestResult) {
          setAttemptInfo(null);
          setAttemptStatus('already_submitted');
        } else {
          setAttemptInfo(null);
          setAttemptStatus('idle');
        }
        if (derivedWindowState === 'already_submitted' && !allowMultiple) {
          setAttemptMessage('تم حل الامتحان مسبقاً ولا توجد محاولات إضافية متاحة.');
        } else {
          setAttemptMessage(null);
        }
      } catch (err: any) {
        console.error('Error fetching lecture exam:', err);
        setError(err?.response?.data?.message || 'حدث خطأ أثناء تحميل الامتحان.');
      } finally {
        if (showSpinner) {
          setLoading(false);
        } else {
          setRefreshing(false);
        }
      }
    },
    [examId, isTeacher, isAdmin, isComprehensive]
  );

  // Wait for role check to complete before fetching
  const [roleChecked, setRoleChecked] = useState(false);

  // Check if user is student - MUST run first before any fetch
  useEffect(() => {
    const checkUserRole = async () => {
      try {
        const userStr = await storage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          const teacher = user?.role === 'teacher' || user?.role === 'admin';
          const admin = user?.role === 'admin';
          setIsTeacher(teacher);
          setIsAdmin(admin);
          setIsStudentUser(!teacher);
        } else {
          setIsStudentUser(true);
        }
      } catch (err) {
        console.error('Error checking user role:', err);
        setIsStudentUser(true);
      } finally {
        setRoleChecked(true);
      }
    };
    checkUserRole();
  }, []);

  const fetchExamForStudent = useCallback(async () => {
    if (!examId) return;
    try {
      setLoading(true);
      setError(null);
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      const token = await storage.getItem('token');

      // Use POST to start a new attempt
      const res = await baseUrl.post<{
        attemptId: number;
        examTitle?: string;
        durationMinutes?: number;
        startedAt?: string;
        questions?: ExamQuestion[];
      }>(
        `api/exams/${examId}/start`,
        {},
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      const data = res.data || {};

      // Save attemptId and set status first
      if (data.attemptId) {
        setAttemptInfo({ attemptId: data.attemptId });
        setAttemptStatus('in_progress');
      }

      // Setup exam session info
      setExamSession({
        title: data.examTitle || 'الامتحان الشامل',
        durationMinutes: data.durationMinutes,
        startedAt: data.startedAt || new Date().toISOString(),
      });

      // Setup questions
      const fetchedQuestions = data.questions || [];
      setQuestions(fetchedQuestions);
      setExamTitle(data.examTitle || 'الامتحان الشامل');

      // Setup timer - convert minutes to seconds
      const initialSeconds = data.durationMinutes ? data.durationMinutes * 60 : null;

      // Clear any existing timer interval first
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }

      // Reset timer expired flag
      timerExpiredRef.current = false;

      // Set remaining seconds and ref - this will trigger the timer useEffect
      // Make sure to set this after attemptStatus is set to 'in_progress'
      if (initialSeconds !== null && initialSeconds > 0) {
        setRemainingSeconds(initialSeconds);
        remainingSecondsRef.current = initialSeconds;
      } else {
        setRemainingSeconds(null);
        remainingSecondsRef.current = null;
      }

      setSubmitResult(null);
      setStudentAnswers({});
      setCurrentQuestionIndex(0);
    } catch (err: any) {
      console.error('Error fetching exam for student:', err);

      // Check if there's a previous attempt in the error response
      const errorData = err?.response?.data || {};
      const previousAttempt = errorData.previousAttempt;

      if (previousAttempt) {
        // If there's a previous attempt, show the result instead of error
        const wrongCount = previousAttempt.wrongQuestions?.length || 0;
        const correctCount = previousAttempt.maxGrade - wrongCount;

        // Transform wrongQuestions to match the expected format
        const transformedWrongQuestions = (previousAttempt.wrongQuestions || []).map((wrong: any) => {
          // Get the correct answer text based on the letter
          const correctAnswerLetter = wrong.correctAnswer;
          const yourAnswerLetter = wrong.yourAnswer;

          const correctAnswerText =
            correctAnswerLetter === 'A' ? wrong.optionA :
              correctAnswerLetter === 'B' ? wrong.optionB :
                correctAnswerLetter === 'C' ? wrong.optionC :
                  correctAnswerLetter === 'D' ? wrong.optionD : '';

          const yourAnswerText =
            yourAnswerLetter === 'A' ? wrong.optionA :
              yourAnswerLetter === 'B' ? wrong.optionB :
                yourAnswerLetter === 'C' ? wrong.optionC :
                  yourAnswerLetter === 'D' ? wrong.optionD : '';

          return {
            questionId: wrong.questionId,
            questionText: wrong.questionText || null,
            questionImage: wrong.questionImage || null,
            correctChoice: { text: correctAnswerText },
            yourChoice: { text: yourAnswerText },
          };
        });

        setSubmitResult({
          attemptId: previousAttempt.attemptId,
          totalGrade: previousAttempt.totalGrade,
          maxGrade: previousAttempt.maxGrade,
          correctCount: correctCount,
          wrongCount: wrongCount,
          showAnswers: previousAttempt.showAnswers || true, // Show answers if previousAttempt exists
          releaseReason: previousAttempt.releaseReason,
          answersVisibleAt: previousAttempt.answersVisibleAt,
          wrongQuestions: transformedWrongQuestions,
        });

        // Set attempt status to already_submitted
        setAttemptStatus('already_submitted');

        // Fetch exam info for title
        try {
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          const token = await storage.getItem('token');
          const examRes = await baseUrl.get(
            `api/course/course-exam/${examId}/questions`,
            token ? { headers: { Authorization: `Bearer ${token}` } } : {}
          );
          const examData = examRes.data || {};
          const examInfo = examData.exam || {};
          const examTitleText = examInfo.title || 'الامتحان الشامل';
          setExamTitle(examTitleText);
          setExamSession({
            title: examTitleText,
            durationMinutes: examInfo.durationMinutes,
            startedAt: previousAttempt.submittedAt,
          });
        } catch (examErr) {
          const examTitleText = 'الامتحان الشامل';
          setExamTitle(examTitleText);
          setExamSession({
            title: examTitleText,
            durationMinutes: null,
            startedAt: previousAttempt.submittedAt,
          });
        }

        // Don't show alert, just display the result
        // The result will be shown in the UI automatically
      } else {
        // If no previous attempt, show normal error
        const message = errorData.message || 'غير مسموح ببدء الامتحان حالياً';
        setError(message);
        Alert.alert('خطأ في بدء الامتحان', message);
      }
    } finally {
      setLoading(false);
    }
  }, [examId]);

  // Fetch questions for teacher
  const fetchQuestionsForTeacher = useCallback(async () => {
    if (!examId) return;
    try {
      setLoading(true);
      setError(null);
      const token = await storage.getItem('token');
      const res = await baseUrl.get<{ questions?: ExamQuestion[]; title?: string; exam?: { title?: string } }>(
        `/api/exams/${examId}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );
      const questionsData = res.data.questions || [];
      const formattedQuestions = questionsData.map((q) => ({
        id: q.id,
        text: q.text || q.question_text || q.questionText || undefined,
        image: q.image || q.question_image || q.questionImage || undefined,
        grade: (q as any).grade || 1,
        choices: Array.isArray(q.choices)
          ? q.choices.map((c) => ({
            id: c.id,
            text: c.text || '',
            is_correct: c.is_correct || false,
          }))
          : [],
      }));
      setQuestions(formattedQuestions);
      // Set exam title
      setExamTitle(res.data?.title || res.data?.exam?.title || 'امتحان المحاضرة');
    } catch (err: any) {
      console.error('Error fetching questions for teacher:', err);
      setError(err?.response?.data?.message || 'حدث خطأ أثناء جلب الأسئلة');
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    if (!roleChecked || !examId) return;

    if (isStudentUser) {
      // For students, first fetch exam details to get questions
      fetchExamDetails();
    } else if (isTeacher || isAdmin) {
      fetchQuestionsForTeacher();
    } else {
      fetchExamDetails();
    }
  }, [examId, roleChecked, isStudentUser, isTeacher, isAdmin, fetchExamDetails, fetchQuestionsForTeacher]);

  const totalQuestions = questions.length;
  const answeredCount = Object.keys(studentAnswers).length;
  const allAnswered = totalQuestions > 0 && answeredCount === totalQuestions;
  const showQuestionFlow = attemptStatus === 'in_progress' && !submitResult;
  const allowStartNow =
    examWindowState === 'ready' || (examWindowState === 'already_submitted' && allowMultipleAttempts);
  const baseStartLabel =
    attemptStatus === 'expired'
      ? 'بدء محاولة جديدة'
      : attemptInfo
        ? 'استئناف المحاولة'
        : 'بدء الامتحان الآن';
  const startCtaLabel = (() => {
    if (examWindowState === 'not_open_yet') return 'سيبدأ قريباً';
    if (examWindowState === 'hidden') return 'الامتحان غير متاح حالياً';
    if (examWindowState === 'closed') return 'انتهت نافذة الامتحان';
    if (examWindowState === 'already_submitted' && !allowMultipleAttempts) return 'تم تسليم الامتحان';
    return baseStartLabel;
  })();
  const startButtonDisabled = !allowStartNow || startingAttempt;
  const windowStartLabel = formatDateLocalized(windowMeta?.startWindow);
  const windowEndLabel = formatDateLocalized(windowMeta?.endWindow);
  const countdownLabel = formatLongDuration(windowCountdown);
  const releasePolicyLabel =
    releaseInfo?.policyLabel ?? getReleaseReasonLabel(releaseInfo?.releaseReason);
  const releaseDateLabel = formatDateLocalized(releaseInfo?.releaseAt);

  const computeRemainingSeconds = useCallback((info?: AttemptInfo | null) => {
    if (!info) return null;
    if (typeof info.remainingSeconds === 'number') return info.remainingSeconds;
    if (info.attemptExpireAt) {
      const diff = new Date(info.attemptExpireAt).getTime() - Date.now();
      return Math.max(0, Math.floor(diff / 1000));
    }
    if (typeof info.timeLimitMinutes === 'number') {
      return info.timeLimitMinutes * 60;
    }
    return null;
  }, []);

  useEffect(() => {
    if (!attemptInfo) {
      setRemainingSeconds(null);
      return;
    }
    setRemainingSeconds(computeRemainingSeconds(attemptInfo));
  }, [attemptInfo, computeRemainingSeconds]);

  // Store handleSubmitExam in ref to avoid stale closure
  useEffect(() => {
    handleSubmitExamRef.current = handleSubmitExam;
  }, [handleSubmitExam]);

  // Update ref when remainingSeconds changes
  useEffect(() => {
    remainingSecondsRef.current = remainingSeconds;
  }, [remainingSeconds]);

  // Timer countdown effect - runs when exam starts
  useEffect(() => {
    // Clear any existing interval first
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    // Only run timer when exam is in progress and we have remaining seconds
    if (attemptStatus !== 'in_progress' || remainingSeconds === null || remainingSeconds <= 0 || submitResult) {
      timerExpiredRef.current = false;

      // If time is already up and exam is in progress, submit immediately
      if (attemptStatus === 'in_progress' && remainingSeconds !== null && remainingSeconds <= 0 && !timerExpiredRef.current && !submitResult) {
        timerExpiredRef.current = true;
        if (!submitLoading && handleSubmitExamRef.current) {
          Alert.alert('انتهى الوقت!', 'يتم تسليم الامتحان تلقائياً.');
          handleSubmitExamRef.current(true);
        }
      }
      return;
    }

    // Start countdown timer
    timerIntervalRef.current = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev === null || prev <= 0) {
          // Time is up, submit automatically
          if (prev !== null && prev <= 0 && !timerExpiredRef.current && !submitLoading && !submitResult && handleSubmitExamRef.current) {
            timerExpiredRef.current = true;
            if (timerIntervalRef.current) {
              clearInterval(timerIntervalRef.current);
              timerIntervalRef.current = null;
            }
            Alert.alert('انتهى الوقت!', 'يتم تسليم الامتحان تلقائياً.');
            handleSubmitExamRef.current(true);
          }
          remainingSecondsRef.current = 0;
          return 0;
        }

        const newValue = prev - 1;
        remainingSecondsRef.current = newValue;
        return newValue;
      });
    }, 1000);

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  }, [attemptStatus, remainingSeconds, submitResult, submitLoading]);

  useEffect(() => {
    if (examWindowState !== 'not_open_yet' || !windowMeta?.startWindow) {
      setWindowCountdown(null);
      return;
    }
    const target = Date.parse(windowMeta.startWindow);
    if (Number.isNaN(target)) {
      setWindowCountdown(null);
      return;
    }
    const tick = () => {
      setWindowCountdown(Math.max(0, Math.floor((target - Date.now()) / 1000)));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [examWindowState, windowMeta?.startWindow]);

  const formatRemainingTime = (value: number | null) => {
    if (value == null) return '--:--';
    const safe = Math.max(0, value);
    const mins = Math.floor(safe / 60)
      .toString()
      .padStart(2, '0');
    const secs = (safe % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const attemptStatusLabels: Record<AttemptStatus, string> = {
    idle: 'لم تبدأ المحاولة بعد',
    in_progress: 'محاولة جارية',
    submitted: 'تم التسليم في الوقت',
    late: 'تم التسليم بعد انتهاء الوقت',
    expired: 'انتهى الوقت دون تسليم',
    already_submitted: 'تم استنفاد المحاولات المتاحة',
  };
  const attemptStatusLabel = attemptStatusLabels[attemptStatus];

  const handleStudentChoice = (questionId: number, answerLetter: string) => {
    // answerLetter should be "A", "B", "C", or "D"
    if (submitResult || attemptStatus !== 'in_progress') return;
    setStudentAnswers((prev) => ({ ...prev, [questionId]: answerLetter }));
  };

  const goToQuestion = (index: number) => {
    if (index < 0 || index >= totalQuestions) return;
    if (attemptStatus !== 'in_progress') return;
    setCurrentQuestionIndex(index);
    // Scroll to question card position (after the 3 sections: examSessionCard, timer, progressCard)
    // Estimate: examSessionCard (~100px) + progressCard (~250px) = ~350px
    setTimeout(() => {
      if (questionCardY.current > 0) {
        // Use the stored y position from onLayout
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, questionCardY.current - 30), // Subtract 30 for padding
          animated: true
        });
      } else {
        // Fallback: scroll to estimated position after the 3 sections
        scrollViewRef.current?.scrollTo({
          y: 350,
          animated: true
        });
      }
    }, 200);
  };

  const startExamAttempt = useCallback(async () => {
    if (!examId) return;
    const allowedToStart =
      examWindowState === 'ready' || (examWindowState === 'already_submitted' && allowMultipleAttempts);
    if (!allowedToStart && attemptStatus !== 'in_progress') {
      const message =
        examWindowState === 'already_submitted' && !allowMultipleAttempts
          ? 'تم حل الامتحان مسبقاً ولا توجد محاولات إضافية متاحة.'
          : 'لا يمكن بدء المحاولة الآن، يرجى التحقق من حالة الامتحان.';
      setAttemptMessage(message);
      if (examWindowState === 'already_submitted' && !allowMultipleAttempts) {
        Alert.alert('تم حل الامتحان مسبقاً', 'لا يسمح هذا الامتحان بمحاولة ثانية.');
      }
      return;
    }
    try {
      setStartingAttempt(true);
      setAttemptMessage(null);
      const { data } = await baseUrl.post<AttemptInfo>(`api/exams/${examId}/start`);
      setAttemptInfo(data);
      setAttemptStatus('in_progress');
      setSubmitResult(null);
      setShowResultModal(false);
    } catch (err: any) {
      console.error('Error starting attempt:', err);
      const msg = err?.response?.data?.message || 'تعذر بدء الامتحان حالياً.';
      setAttemptMessage(msg);
      const statusFromServer: AttemptStatus | undefined = err?.response?.data?.status;
      if (statusFromServer) {
        setAttemptStatus(statusFromServer);
      } else if (msg.toLowerCase().includes('already')) {
        setAttemptStatus('already_submitted');
      }
    } finally {
      setStartingAttempt(false);
    }
  }, [allowMultipleAttempts, attemptStatus, examId, examWindowState]);

  const fetchAttemptDetails = useCallback(async () => {
    if (!examId) return;
    const attemptId = submitResult?.attemptId || attemptInfo?.attemptId;
    if (!attemptId) return;
    try {
      setAttemptDetailsLoading(true);
      const { data } = await baseUrl.get<SubmitExamResponse>(`api/exams/${examId}/attempts/${attemptId}`);
      setSubmitResult((prev) => ({ ...prev, ...data }));
      // If we have result data, show it immediately
      if (data) {
        setShowResultModal(false); // Don't show modal, show full result view
      }
    } catch (err: any) {
      console.error('Error fetching attempt details:', err);
      setAttemptMessage(err?.response?.data?.message || 'تعذر تحميل تفاصيل المحاولة.');
    } finally {
      setAttemptDetailsLoading(false);
    }
  }, [examId, submitResult, attemptInfo]);

  // Function to view exam results when no more attempts are available
  const handleViewExamResults = useCallback(async () => {
    if (!examId) return;
    try {
      setLoading(true);
      setError(null);

      // Fetch exam details which should include latestResult
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      const token = await storage.getItem('token');

      // Try to get exam details which includes latestResult
      const response = await baseUrl.get<ExamDetailsResponse>(
        `api/questions/lecture-exam/${examId}/details`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      const payload = response.data;
      const latestResult = payload?.latestResult ?? null;

      if (latestResult) {
        setSubmitResult(latestResult);
        setShowResultModal(false); // Don't show modal, show full result view

        // Set exam title and other info
        setExamTitle(
          payload?.title || payload?.lecture_title || payload?.exam?.title || 'الامتحان الشامل'
        );

        // Set release info
        const nextReleaseInfo =
          payload?.releaseInfo ||
          payload?.meta?.releaseInfo ||
          (latestResult?.releaseReason
            ? {
              releaseReason: latestResult.releaseReason,
              showAnswers: latestResult.showAnswers,
            }
            : null);
        const normalizedReleaseInfo = nextReleaseInfo
          ? {
            ...nextReleaseInfo,
            policyLabel: nextReleaseInfo.policyLabel || getReleaseReasonLabel(nextReleaseInfo.releaseReason),
          }
          : null;
        setReleaseInfo(normalizedReleaseInfo);

        // Set attempt status
        setAttemptStatus('already_submitted');
      } else {
        // If no result found, try to fetch attempt details
        if (submitResult?.attemptId) {
          await fetchAttemptDetails();
        } else {
          Alert.alert('لا توجد نتائج', 'لم يتم العثور على نتائج لهذا الامتحان.');
        }
      }
    } catch (err: any) {
      console.error('Error viewing exam results:', err);
      setError(err?.response?.data?.message || 'تعذر تحميل نتائج الامتحان.');
      Alert.alert('خطأ', err?.response?.data?.message || 'تعذر تحميل نتائج الامتحان.');
    } finally {
      setLoading(false);
    }
  }, [examId, submitResult, fetchAttemptDetails]);

  const handleSubmitExam = useCallback(async (autoSubmit = false) => {
    if (!isStudentUser) return;
    if (!attemptInfo?.attemptId) {
      Alert.alert('خطأ', 'لا توجد محاولة نشطة لتسليمها');
      return;
    }

    // Prevent multiple submissions
    if (submitLoading || submitResult) return;

    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    const token = await storage.getItem('token');
    if (!token) {
      Alert.alert('يجب تسجيل الدخول لتسليم الامتحان');
      return;
    }

    setSubmitLoading(true);
    timerExpiredRef.current = autoSubmit;

    try {
      // Convert answers from letters (A, B, C, D) to the required format
      const answersArr = Object.entries(studentAnswers).map(([questionId, answerLetter]) => ({
        questionId: Number(questionId),
        selectedAnswer: answerLetter, // A, B, C, or D
      }));

      const res = await baseUrl.post<SubmitExamResponse>(
        `api/exams/${examId}/submit`,
        {
          attemptId: attemptInfo.attemptId,
          answers: answersArr,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      // Handle result according to new structure
      const resultData = res.data || {};
      setSubmitResult({
        attemptId: resultData.attemptId,
        totalGrade: resultData.totalGrade,
        maxGrade: resultData.maxGrade,
        correctCount: resultData.correctCount,
        wrongCount: resultData.wrongCount,
        showAnswers: resultData.showAnswers,
        releaseReason: resultData.releaseReason,
        answersVisibleAt: resultData.answersVisibleAt,
        wrongQuestions: resultData.wrongQuestions || [],
      });

      setExamSession(null);
      setRemainingSeconds(null);
      setAttemptStatus('submitted');

      // Different message based on auto-submit
      let successMessage = autoSubmit
        ? 'تم تسليم الامتحان تلقائياً لانتهاء الوقت'
        : 'تم تسليم الامتحان!';

      if (resultData.showAnswers) {
        successMessage += ' يمكنك الآن عرض الإجابات الصحيحة.';
      } else if (resultData.releaseReason === 'scheduled_pending') {
        const visibleDate = resultData.answersVisibleAt
          ? new Date(resultData.answersVisibleAt).toLocaleString('ar-EG')
          : 'لاحقاً';
        successMessage += ` سيتم إظهار الإجابات في: ${visibleDate}`;
      }

      if (!autoSubmit) {
        Alert.alert(successMessage);
      }
    } catch (err: any) {
      const errorMessage = err?.response?.data?.message || 'حدث خطأ غير متوقع';
      if (!autoSubmit) {
        Alert.alert(
          'فشل تسليم الامتحان',
          errorMessage
        );
      }
    } finally {
      setSubmitLoading(false);
    }
  }, [isStudentUser, attemptInfo, examId, studentAnswers, submitLoading, submitResult]);

  // Teacher functions
  const openEditModal = (q: ExamQuestion) => {
    const choices = q.choices && q.choices.length > 0
      ? q.choices.map((c) => ({ id: c.id, text: c.text || '', is_correct: (c as any).is_correct || false }))
      : [];
    setEditForm({
      text: q.text || q.question_text || q.questionText || '',
      choices: choices.length > 0 ? choices : [
        { text: '', is_correct: false },
        { text: '', is_correct: false },
        { text: '', is_correct: false },
        { text: '', is_correct: false },
      ],
      image: q.image || q.question_image || q.questionImage || '',
    });
    setImagePreview(q.image || q.question_image || q.questionImage || '');
    setSelectedFile(null);
    setEditModal({ open: true, question: q });
  };

  const handleEditChange = (field: string, value: any) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleChoiceChange = (idx: number, value: string) => {
    setEditForm((prev) => {
      const choices = [...prev.choices];
      choices[idx] = { ...choices[idx], text: value };
      return { ...prev, choices };
    });
  };

  const handleEditSave = async () => {
    const { question } = editModal;
    if (!question) return;
    try {
      const token = await storage.getItem('token');
      if (!editForm.text || !editForm.text.trim()) {
        Alert.alert('خطأ', 'يرجى إدخال نص السؤال');
        return;
      }
      if (!editForm.choices || editForm.choices.length !== 4) {
        Alert.alert('خطأ', 'يجب أن يحتوي السؤال على 4 اختيارات');
        return;
      }
      const hasCorrectAnswer = editForm.choices.some((c) => c.is_correct);
      if (!hasCorrectAnswer) {
        Alert.alert('خطأ', 'يجب تحديد إجابة صحيحة واحدة على الأقل');
        return;
      }
      const requestData: any = {
        text: editForm.text.trim(),
        choices: editForm.choices.map((c) => ({
          text: c.text.trim(),
          is_correct: c.is_correct || false,
        })),
      };
      if (selectedFile) {
        requestData.image = selectedFile;
      } else if (editForm.image) {
        requestData.image = editForm.image;
      }
      await baseUrl.put(
        `/api/course/course-exam/question/${question.id}`,
        requestData,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );
      Alert.alert('نجح', 'تم التعديل بنجاح');
      setEditModal({ open: false, question: null });
      setSelectedFile(null);
      setImagePreview('');
      await fetchQuestionsForTeacher();
    } catch (error: any) {
      console.error('Error updating question:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'حدث خطأ أثناء التعديل');
    }
  };

  const handleDelete = async () => {
    if (!deleteModal.qid) return;
    setDeleting(true);
    try {
      const token = await storage.getItem('token');
      await baseUrl.delete(
        `/api/exams/${examId}/questions/${deleteModal.qid}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );
      setQuestions((prev) => prev.filter((q) => q.id !== deleteModal.qid));
      Alert.alert('نجح', 'تم حذف السؤال');
      setDeleteModal({ open: false, qid: null });
      await fetchQuestionsForTeacher();
    } catch (error: any) {
      Alert.alert('خطأ', error.response?.data?.message || 'حدث خطأ أثناء الحذف');
    } finally {
      setDeleting(false);
    }
  };

  const handleSetCorrect = async (qid: number, cid: number) => {
    setPendingCorrect((prev) => ({ ...prev, [qid]: cid }));
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === qid
          ? {
            ...q,
            choices: q.choices?.map((c) => ({
              ...c,
              is_correct: c.id === cid,
            })),
          }
          : q
      )
    );
    try {
      const token = await storage.getItem('token');
      await baseUrl.patch(
        `/api/questions/lecture-exam-question/${qid}/answer`,
        { correct_answer: cid },
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );
      Alert.alert('نجح', 'تم تحديد الإجابة الصحيحة');
      setPendingCorrect((prev) => {
        const copy = { ...prev };
        delete copy[qid];
        return copy;
      });
    } catch (error: any) {
      Alert.alert('خطأ', error.response?.data?.message || 'حدث خطأ أثناء تحديد الإجابة');
      setPendingCorrect((prev) => {
        const copy = { ...prev };
        delete copy[qid];
        return copy;
      });
    }
  };

  const fetchGrades = async () => {
    if (!examId) return;
    setGradesLoading(true);
    setGradesError(null);
    try {
      const token = await storage.getItem('token');
      const res = await baseUrl.get(
        `/api/course/lecture-exam/${examId}/submissions`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );
      setGradesData(res.data.submissions || []);
      setShowGrades(true);
    } catch (err: any) {
      setGradesError('حدث خطأ أثناء تحميل الدرجات');
      Alert.alert('خطأ', 'حدث خطأ أثناء تحميل الدرجات');
    } finally {
      setGradesLoading(false);
    }
  };

  const fetchExamReport = async () => {
    if (!examId) return;
    setReportLoading(true);
    setReportError(null);
    try {
      const token = await storage.getItem('token');
      const res = await baseUrl.get(
        `/api/exams/${examId}/report`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );
      setExamReport(res.data);
      setShowReportModal(true);
    } catch (err: any) {
      console.error('Error fetching exam report:', err);
      setReportError(err.response?.data?.message || 'حدث خطأ أثناء تحميل التقرير');
      Alert.alert('خطأ', err.response?.data?.message || 'حدث خطأ أثناء تحميل التقرير');
    } finally {
      setReportLoading(false);
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('خطأ', 'يجب السماح بالوصول إلى الصور');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (!result.canceled && result.assets) {
      const uris = result.assets.map((asset) => asset.uri);
      setSelectedImages(uris);
      setImagePreviews(uris);
    }
  };

  const pickQuestionImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('خطأ', 'يجب السماح بالوصول إلى الصور');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      setSelectedQuestionImage(result.assets[0].uri);
      setQuestionImagePreview(result.assets[0].uri);
    }
  };

  const uploadImagesAsQuestions = async () => {
    if (selectedImages.length === 0) {
      Alert.alert('خطأ', 'يرجى اختيار صور أولاً');
      return;
    }
    setUploadingImages(true);
    try {
      const token = await storage.getItem('token');
      const formData = new FormData();
      formData.append('exam_id', examId as any);
      selectedImages.forEach((uri) => {
        formData.append('images', {
          uri,
          type: 'image/jpeg',
          name: 'image.jpg',
        } as any);
      });
      await baseUrl.post('/api/questions/lecture-exam-question', formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      });
      Alert.alert('نجح', `تم رفع ${selectedImages.length} صورة كأسئلة`);
      setAddImageModal({ open: false });
      setSelectedImages([]);
      setImagePreviews([]);
      await fetchQuestionsForTeacher();
    } catch (error: any) {
      console.error('Error uploading images:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'حدث خطأ أثناء رفع الصور');
    } finally {
      setUploadingImages(false);
    }
  };

  const uploadQuestionImage = async () => {
    if (!selectedQuestionImage || !addQuestionImageModal.questionId) {
      Alert.alert('خطأ', 'يرجى اختيار صورة أولاً');
      return;
    }
    setUploadingQuestionImage(true);
    try {
      const token = await storage.getItem('token');
      const formData = new FormData();
      formData.append('image', {
        uri: selectedQuestionImage,
        type: 'image/jpeg',
        name: 'image.jpg',
      } as any);
      await baseUrl.patch(
        `/api/questions/lecture-exam-question/${addQuestionImageModal.questionId}`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );
      Alert.alert('نجح', 'تم رفع الصورة بنجاح');
      setAddQuestionImageModal({ open: false, questionId: null });
      setSelectedQuestionImage(null);
      setQuestionImagePreview('');
      await fetchQuestionsForTeacher();
    } catch (error: any) {
      console.error('Error uploading question image:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'حدث خطأ أثناء رفع الصورة');
    } finally {
      setUploadingQuestionImage(false);
    }
  };

  const renderLoading = () => (
    <View style={styles.fullCenter}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={[styles.loadingText, { color: colors.text }]}>جاري تحميل الامتحان...</Text>
    </View>
  );

  const renderError = () => (
    <View style={styles.fullCenter}>
      <MaterialIcons name="error-outline" size={48} color={colors.error} />
      <Text style={[styles.errorTitle, { color: colors.text }]}>حدث خطأ</Text>
      <Text style={[styles.errorSubtitle, { color: colors.secondary }]}>{error}</Text>
      <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={() => fetchExamDetails()}>
        <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
      </TouchableOpacity>
    </View>
  );

  const currentQuestion = questions[currentQuestionIndex];
  const progressValue = totalQuestions ? (currentQuestionIndex + 1) / totalQuestions : 0;
  const answeredProgress = totalQuestions ? answeredCount / totalQuestions : 0;

  const availabilityCard = (() => {
    const metaExists = windowMeta?.message || windowStartLabel || windowEndLabel || examWindowState !== 'ready';
    if (!metaExists) return null;
    const config = AVAILABILITY_CONFIG[examWindowState];
    return (
      <View style={[styles.availabilityCard, { borderColor: config.border, backgroundColor: config.bg }]}>
        <View style={[styles.availabilityIcon, { backgroundColor: config.iconBg }]}>
          <MaterialIcons name={config.icon} size={24} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.availabilityTitle, { color: config.tint }]}>{config.title}</Text>
          {windowMeta?.message ? <Text style={styles.availabilityMessage}>{windowMeta.message}</Text> : null}
          {examWindowState === 'not_open_yet' && countdownLabel ? (
            <View style={styles.availabilityCountdown}>
              <MaterialIcons name="timer" size={18} color={config.tint} />
              <Text style={[styles.availabilityCountdownText, { color: config.tint }]}>{countdownLabel}</Text>
            </View>
          ) : null}
          {windowStartLabel ? (
            <View style={styles.availabilityTimeRow}>
              <MaterialIcons name="play-arrow" size={18} color={config.tint} />
              <View style={{ flex: 1 }}>
                <Text style={styles.availabilityTimeLabel}>يبدأ في</Text>
                <Text style={styles.availabilityTimeValue}>{windowStartLabel}</Text>
              </View>
            </View>
          ) : null}
          {windowEndLabel ? (
            <View style={styles.availabilityTimeRow}>
              <MaterialIcons name="stop" size={18} color={config.tint} />
              <View style={{ flex: 1 }}>
                <Text style={styles.availabilityTimeLabel}>ينتهي في</Text>
                <Text style={styles.availabilityTimeValue}>{windowEndLabel}</Text>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    );
  })();

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              if (isTeacher || isAdmin) {
                fetchQuestionsForTeacher();
              } else {
                fetchExamDetails(false);
              }
            }}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {!roleChecked || loading ? (
          renderLoading()
        ) : error ? (
          renderError()
        ) : showGrades ? (
          // Show grades view
          <>
            <View style={styles.headerCard}>
              <View style={styles.headerIconWrapper}>
                <MaterialIcons name="grading" size={32} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>درجات الطلاب في الامتحان</Text>
              </View>
            </View>
            <TouchableOpacity
              style={[styles.submitButton, { backgroundColor: '#1E88E5', marginBottom: 16 }]}
              onPress={() => setShowGrades(false)}
            >
              <MaterialIcons name="arrow-back" size={20} color="#FFFFFF" />
              <Text style={styles.submitButtonText}>عودة للأسئلة</Text>
            </TouchableOpacity>
            {gradesLoading ? (
              <View style={styles.fullCenter}>
                <ActivityIndicator size="large" color="#1E88E5" />
                <Text style={styles.loadingText}>جاري تحميل الدرجات...</Text>
              </View>
            ) : gradesError ? (
              <View style={styles.fullCenter}>
                <MaterialIcons name="error-outline" size={48} color="#E53935" />
                <Text style={styles.errorTitle}>حدث خطأ</Text>
                <Text style={styles.errorSubtitle}>{gradesError}</Text>
              </View>
            ) : gradesData.length > 0 ? (
              <View style={{ gap: 12 }}>
                {gradesData.map((s: any, idx: number) => (
                  <View
                    key={s.submission_id || idx}
                    style={[
                      styles.questionCard,
                      {
                        backgroundColor: s.passed ? '#E8F5E9' : '#FFEBEE',
                        borderColor: s.passed ? '#C8E6C9' : '#FFCDD2',
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <Text style={[styles.questionTitle, { color: '#1E88E5' }]}>
                        {idx + 1}. {s.name || `طالب ${idx + 1}`}
                      </Text>
                      <View
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 12,
                          backgroundColor: s.passed ? '#43A047' : '#E53935',
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: 'bold' }}>
                          {s.passed ? 'ناجح' : 'راسب'}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                      <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: '#E3F2FD' }}>
                        <Text style={{ color: '#1E88E5', fontSize: 13 }}>الدرجة: {s.total_grade || 0}</Text>
                      </View>
                      {s.phone && (
                        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: '#F3E5F5' }}>
                          <Text style={{ color: '#9333EA', fontSize: 13 }}>{s.phone}</Text>
                        </View>
                      )}
                    </View>
                    {s.submitted_at && (
                      <Text style={{ color: '#607D8B', fontSize: 12, marginTop: 8 }}>
                        تاريخ التسليم: {new Date(s.submitted_at).toLocaleString('ar-EG')}
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.fullCenter}>
                <MaterialIcons name="info-outline" size={48} color="#90A4AE" />
                <Text style={styles.errorTitle}>لا يوجد نتائج بعد</Text>
              </View>
            )}
          </>
        ) : (isTeacher || isAdmin) && !isStudentUser ? (
          // Teacher view
          <>
            {/* Exam Header */}
            <View style={[styles.teacherHeaderCard, { shadowColor: colors.primary }]}>
              <LinearGradient
                colors={[colors.primary, colors.primary + 'DD']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.teacherHeaderGradient}
              >
                <View style={styles.teacherHeaderTop}>
                  <View style={styles.teacherHeaderIconWrapper}>
                    <MaterialIcons name="assignment" size={28} color="#FFFFFF" />
                  </View>
                  <View style={styles.teacherHeaderInfo}>
                    <Text style={styles.teacherHeaderTitle}>{examTitle}</Text>
                    <View style={styles.teacherHeaderBadges}>
                      <View style={styles.teacherBadge}>
                        <MaterialIcons name="timer" size={14} color="#FFFFFF" />
                        <Text style={styles.teacherBadgeText}>
                          {examSession?.timeLimitMinutes ? `${examSession.timeLimitMinutes} دقيقة` : 'غير محدد'}
                        </Text>
                      </View>
                      <View style={[styles.teacherBadge, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                        <MaterialIcons name="help" size={14} color="#FFFFFF" />
                        <Text style={styles.teacherBadgeText}>{questions.length} سؤال</Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Stats Row */}
                <View style={styles.teacherStatsRow}>
                  <View style={styles.teacherStatItem}>
                    <Text style={styles.teacherStatValue}>{questions.reduce((acc, q) => acc + (q.grade || 1), 0)}</Text>
                    <Text style={styles.teacherStatLabel}>إجمالي الدرجات</Text>
                  </View>
                  <View style={styles.teacherStatsDivider} />
                  <View style={styles.teacherStatItem}>
                    <Text style={styles.teacherStatValue}>{questions.length}</Text>
                    <Text style={styles.teacherStatLabel}>عدد الأسئلة</Text>
                  </View>
                  <View style={styles.teacherStatsDivider} />
                  <View style={styles.teacherStatItem}>
                    <Text style={styles.teacherStatValue}>{examWindowState === 'ready' ? 'نشط' : 'مغلق'}</Text>
                    <Text style={styles.teacherStatLabel}>الحالة</Text>
                  </View>
                </View>
              </LinearGradient>
            </View>

            {/* Action Buttons */}
            <View style={styles.teacherActionsGrid}>
              <TouchableOpacity
                style={[styles.teacherActionButton, { backgroundColor: '#E8F5E9', borderColor: '#C8E6C9' }]}
                onPress={fetchGrades}
              >
                <MaterialIcons name="grading" size={24} color="#2E7D32" />
                <Text style={[styles.teacherActionButtonText, { color: '#2E7D32' }]}>الدرجات</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.teacherActionButton, { backgroundColor: '#FFF3E0', borderColor: '#FFE0B2' }]}
                onPress={fetchExamReport}
                disabled={reportLoading}
              >
                {reportLoading ? (
                  <ActivityIndicator color="#EF6C00" size="small" />
                ) : (
                  <>
                    <MaterialIcons name="analytics" size={24} color="#EF6C00" />
                    <Text style={[styles.teacherActionButtonText, { color: '#EF6C00' }]}>التقرير</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.teacherActionButton, { backgroundColor: '#F3E5F5', borderColor: '#E1BEE7' }]}
                onPress={() => setAddImageModal({ open: true })}
              >
                <MaterialIcons name="add-photo-alternate" size={24} color="#7B1FA2" />
                <Text style={[styles.teacherActionButtonText, { color: '#7B1FA2' }]}>صور</Text>
              </TouchableOpacity>
            </View>

            {/* Questions List Header */}
            <View style={styles.contentHeaderRow}>
              <Text style={[styles.contentHeaderTitle, { color: colors.text }]}>أسئلة الامتحان</Text>
              <View style={styles.contentHeaderBadge}>
                <Text style={styles.contentHeaderBadgeText}>{questions.length}</Text>
              </View>
            </View>

            {/* Questions List */}
            {questions.length > 0 ? (
              <View style={styles.teacherQuestionsList}>
                {questions.map((q, idx) => (
                  <View key={q.id} style={[styles.teacherQuestionCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                    {/* Card Header & Actions */}
                    <View style={styles.teacherQCardHeader}>
                      <View style={styles.teacherQNumberBadge}>
                        <Text style={styles.teacherQNumberText}>{idx + 1}</Text>
                      </View>
                      <View style={styles.teacherQCardActions}>
                        <TouchableOpacity
                          style={[styles.teacherQActionBtn, { backgroundColor: '#F3E5F5' }]}
                          onPress={() => setAddQuestionImageModal({ open: true, questionId: q.id })}
                        >
                          <MaterialIcons name="add-photo-alternate" size={18} color="#7B1FA2" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.teacherQActionBtn, { backgroundColor: '#E3F2FD' }]}
                          onPress={() => openEditModal(q)}
                        >
                          <MaterialIcons name="edit" size={18} color="#1976D2" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.teacherQActionBtn, { backgroundColor: '#FFEBEE' }]}
                          onPress={() => setDeleteModal({ open: true, qid: q.id })}
                          disabled={deleting}
                        >
                          {deleting ? (
                            <ActivityIndicator size="small" color="#C62828" />
                          ) : (
                            <MaterialIcons name="delete" size={18} color="#C62828" />
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Question Content */}
                    <View style={styles.teacherQContent}>
                      {q.text || q.question_text || q.questionText ? (
                        <Text style={[styles.teacherQText, { color: colors.text }]}>
                          {q.text || q.question_text || q.questionText}
                        </Text>
                      ) : null}

                      {(q.image || q.question_image || q.questionImage) && (
                        <TouchableOpacity
                          style={styles.teacherQImageContainer}
                          onPress={() => {
                            const uri = q.image || q.question_image || q.questionImage;
                            if (uri) {
                              setModalImageUri(uri);
                              setImageModalVisible(true);
                            }
                          }}
                        >
                          <Image
                            source={{ uri: q.image || q.question_image || q.questionImage }}
                            style={styles.teacherQImage}
                            contentFit="cover"
                          />
                          <View style={styles.imageZoomBadge}>
                            <MaterialIcons name="zoom-in" size={16} color="#FFFFFF" />
                          </View>
                        </TouchableOpacity>
                      )}
                    </View>

                    {/* Choices */}
                    <View style={styles.teacherQDivider} />
                    {q.choices && q.choices.length > 0 ? (
                      <View style={styles.teacherQChoices}>
                        {q.choices.map((choice, cidx) => {
                          const isCorrect = choice.is_correct || false;
                          const isPending = pendingCorrect[q.id] === choice.id;
                          return (
                            <TouchableOpacity
                              key={choice.id || cidx}
                              style={[
                                styles.teacherQChoiceRow,
                                isCorrect && styles.teacherQChoiceCorrect,
                                { borderColor: isCorrect ? '#43A047' : colors.cardBorder }
                              ]}
                              onPress={() => handleSetCorrect(q.id, choice.id)}
                              disabled={isPending || isCorrect}
                            >
                              <View style={[styles.teacherQChoiceRadio, isCorrect && { borderColor: '#43A047' }]}>
                                {isCorrect ? (
                                  <View style={styles.teacherQChoiceRadioInner} />
                                ) : null}
                              </View>
                              <Text style={[
                                styles.teacherQChoiceText,
                                { color: isCorrect ? '#2E7D32' : colors.secondary }
                              ]}>
                                {choice.text || 'بدون نص'}
                              </Text>
                              {isPending && <ActivityIndicator size="small" color={colors.primary} style={{ marginRight: 'auto' }} />}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : (
                      <View style={styles.teacherQNoChoices}>
                        <MaterialIcons name="text-fields" size={20} color={colors.secondary} />
                        <Text style={[styles.teacherQNoChoicesText, { color: colors.secondary }]}>سؤال مقالي (بدون اختيارات)</Text>
                      </View>
                    )}

                    <View style={styles.teacherQFooter}>
                      <Text style={styles.teacherQGrade}>
                        الدرجة: {q.grade || 1}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.fullCenter}>
                <View style={[styles.emptyStateIcon, { backgroundColor: '#F5F7FB' }]}>
                  <MaterialIcons name="post-add" size={48} color="#B0BEC5" />
                </View>
                <Text style={[styles.errorTitle, { marginTop: 16 }]}>لا توجد أسئلة</Text>
                <Text style={styles.errorSubtitle}>لم تتم إضافة أسئلة لهذا الامتحان بعد.</Text>
                <TouchableOpacity style={[styles.retryButton, { marginTop: 16 }]} onPress={fetchQuestionsForTeacher}>
                  <Text style={styles.retryButtonText}>تحديث</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        ) : submitResult ? (
          // Show result if available (even if no questions loaded)
          <>
            <View style={styles.headerCard}>
              <View style={styles.headerIconWrapper}>
                <MaterialIcons name="quiz" size={32} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>{examTitle}</Text>
                <Text style={styles.headerSubtitle}>
                  {submitResult.maxGrade ? `${submitResult.maxGrade} سؤال` : 'الامتحان الشامل'}
                </Text>
              </View>
            </View>

            {availabilityCard}

            <Modal visible={!!submitResult && showResultModal} transparent animationType="fade">
              <View style={styles.modalOverlay}>
                <View style={styles.modalCard}>
                  <View style={styles.modalIcon}>
                    <MaterialIcons name="emoji-events" size={42} color="#FFFFFF" />
                  </View>
                  <Text style={styles.modalTitle}>تهانينا!</Text>
                  <Text style={styles.modalSubtitle}>تم تسجيل إجاباتك بنجاح</Text>
                  <View style={styles.modalScoreBadge}>
                    <Text style={styles.modalScoreText}>
                      {submitResult?.totalGrade ?? '--'}
                      {submitResult?.maxGrade ? ` / ${submitResult?.maxGrade}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.modalHint}>
                    {submitResult?.message || 'راجع تفاصيل نتيجتك والأسئلة الخاطئة بالأسفل.'}
                  </Text>
                  <TouchableOpacity style={styles.modalButton} onPress={() => setShowResultModal(false)}>
                    <Text style={styles.modalButtonText}>استعرض التفاصيل</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>

            <View style={styles.resultCard}>
              <View style={styles.resultIcon}>
                <MaterialIcons name="emoji-events" size={32} color="#FFFFFF" />
              </View>
              <Text style={styles.resultTitle}>
                {submitResult.passed ? 'أحسنت! تم تقييم محاولتك' : 'تم تسجيل محاولتك'}
              </Text>
              <Text style={styles.resultSubtitle}>
                {attemptStatusLabel} • {submitResult.message || 'تابع التفاصيل بالأسفل'}
              </Text>
              <View style={styles.resultStatsRow}>
                <View style={styles.resultStat}>
                  <Text style={styles.resultStatLabel}>درجتك</Text>
                  <Text style={styles.resultStatValue}>
                    {submitResult.totalGrade ?? '--'}
                    {submitResult.maxGrade ? ` / ${submitResult.maxGrade}` : ''}
                  </Text>
                </View>
                <View style={styles.resultStat}>
                  <Text style={styles.resultStatLabel}>الحالة</Text>
                  <Text style={styles.resultStatValue}>{attemptStatusLabel}</Text>
                </View>
              </View>
              {releaseInfo ? (
                <View style={styles.releaseInfoPill}>
                  <MaterialIcons name="event-available" size={18} color="#1E88E5" />
                  <Text style={styles.releaseInfoText}>
                    سياسة التصحيح: {releasePolicyLabel}
                    {releaseDateLabel ? ` • ${releaseDateLabel}` : ''}
                  </Text>
                </View>
              ) : null}
              {!submitResult.showAnswers && (
                <TouchableOpacity
                  style={styles.refreshAnswersButton}
                  onPress={fetchAttemptDetails}
                  disabled={attemptDetailsLoading}
                >
                  {attemptDetailsLoading ? (
                    <ActivityIndicator color="#1E88E5" />
                  ) : (
                    <>
                      <MaterialIcons name="refresh" size={20} color="#1E88E5" />
                      <Text style={styles.refreshAnswersText}>تحقق من توفر التصحيح</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
            {/* Wrong Questions Review - Similar to ComprehensiveExam */}
            {submitResult.showAnswers && submitResult.wrongQuestions && submitResult.wrongQuestions.length > 0 && (
              <View style={styles.wrongAnswersCard}>
                <View style={styles.wrongAnswersHeader}>
                  <View style={styles.wrongAnswersIconContainer}>
                    <MaterialIcons name="close" size={24} color="#F59E0B" />
                  </View>
                  <Text style={styles.wrongAnswersTitle}>الأسئلة الخاطئة</Text>
                </View>

                <View style={styles.wrongQuestionsList}>
                  {submitResult.wrongQuestions.map((wrong, index) => (
                    <View key={wrong.questionId} style={styles.wrongQuestionCard}>
                      {/* Question Number Badge */}
                      <View style={styles.wrongQuestionBadge}>
                        <Text style={styles.wrongQuestionBadgeText}>{index + 1}</Text>
                      </View>

                      {/* Question Text */}
                      {wrong.questionText && (
                        <Text style={styles.wrongQuestionText}>
                          {wrong.questionText}
                        </Text>
                      )}

                      {/* Question Image */}
                      {wrong.questionImage && (
                        <TouchableOpacity
                          style={styles.wrongQuestionImageContainer}
                          activeOpacity={0.9}
                          onPress={() => {
                            if (wrong.questionImage) {
                              setModalImageUri(wrong.questionImage);
                              setImageModalVisible(true);
                            }
                          }}
                        >
                          <Image
                            source={{ uri: wrong.questionImage }}
                            style={styles.wrongQuestionImage}
                            contentFit="contain"
                            transition={200}
                          />
                          <View style={styles.imageZoomHint}>
                            <MaterialIcons name="zoom-in" size={20} color="#FFFFFF" />
                            <Text style={styles.imageZoomHintText}>اضغط للتكبير</Text>
                          </View>
                        </TouchableOpacity>
                      )}

                      {/* Your Answer */}
                      <View style={styles.answerBoxWrong}>
                        <View style={styles.answerBoxHeader}>
                          <MaterialIcons name="close" size={16} color="#DC2626" />
                          <Text style={styles.answerBoxTitle}>إجابتك:</Text>
                        </View>
                        <Text style={styles.answerBoxText}>
                          {wrong.yourChoice?.text || 'لم تجب'}
                        </Text>
                      </View>

                      {/* Correct Answer */}
                      <View style={styles.answerBoxCorrect}>
                        <View style={styles.answerBoxHeader}>
                          <MaterialIcons name="check" size={16} color="#16A34A" />
                          <Text style={styles.answerBoxTitle}>الإجابة الصحيحة:</Text>
                        </View>
                        <Text style={styles.answerBoxText}>
                          {wrong.correctChoice?.text || 'غير متاحة'}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </>
        ) : !totalQuestions ? (
          <View style={styles.fullCenter}>
            <MaterialIcons name="quiz" size={48} color="#B0BEC5" />
            <Text style={styles.errorTitle}>لا توجد أسئلة متاحة حالياً</Text>
            <Text style={styles.errorSubtitle}>عند توفير الامتحان سيظهر هنا تلقائياً.</Text>
          </View>
        ) : (
          <>
            <View style={styles.headerCard}>
              <View style={styles.headerIconWrapper}>
                <MaterialIcons name="quiz" size={32} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>{examTitle}</Text>
                <Text style={styles.headerSubtitle}>
                  {totalQuestions} سؤال • أجب عنها ثم اضغط تسليم الامتحان
                </Text>
              </View>
            </View>

            {availabilityCard}

            <Modal visible={!!submitResult && showResultModal} transparent animationType="fade">
              <View style={styles.modalOverlay}>
                <View style={styles.modalCard}>
                  <View style={styles.modalIcon}>
                    <MaterialIcons name="emoji-events" size={42} color="#FFFFFF" />
                  </View>
                  <Text style={styles.modalTitle}>تهانينا!</Text>
                  <Text style={styles.modalSubtitle}>تم تسجيل إجاباتك بنجاح</Text>
                  <View style={styles.modalScoreBadge}>
                    <Text style={styles.modalScoreText}>
                      {submitResult?.totalGrade ?? '--'}
                      {submitResult?.maxGrade ? ` / ${submitResult?.maxGrade}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.modalHint}>
                    {submitResult?.message || 'راجع تفاصيل نتيجتك والأسئلة الخاطئة بالأسفل.'}
                  </Text>
                  <TouchableOpacity style={styles.modalButton} onPress={() => setShowResultModal(false)}>
                    <Text style={styles.modalButtonText}>استعرض التفاصيل</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>

            {/* Result Display - Similar to ComprehensiveExam */}
            {submitResult ? (
              <>
                {/* Main Result Card - Similar to ComprehensiveExam */}
                <View style={styles.resultMainCard}>
                  <Text style={styles.resultMainTitle}>نتيجتك النهائية</Text>

                  {/* Circular Progress - Similar to ComprehensiveExam */}
                  <View style={styles.circularProgressContainer}>
                    <View style={styles.circularProgressWrapper}>
                      <Text style={styles.circularProgressValue}>
                        {submitResult?.totalGrade || 0}
                      </Text>
                      <Text style={styles.circularProgressMax}>
                        من {submitResult?.maxGrade || 100}
                      </Text>
                      <Text style={styles.circularProgressPercent}>
                        ({submitResult && submitResult.maxGrade
                          ? Math.round((submitResult.totalGrade / submitResult.maxGrade) * 100)
                          : 0}%)
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.wrongCountText}>
                    عدد الأسئلة الخاطئة: {submitResult?.wrongQuestions?.length || 0}
                  </Text>

                  {releaseInfo && (
                    <Text style={styles.releaseInfoText}>
                      {releaseInfo.releaseReason === 'immediate'
                        ? 'تم إظهار الإجابات فوراً'
                        : releaseInfo.releaseReason === 'scheduled_release'
                          ? 'تم إظهار الإجابات في الموعد المحدد'
                          : 'تم إظهار الإجابات بعد المدة المحددة'}
                    </Text>
                  )}
                </View>
              </>
            ) : attemptStatus === 'in_progress' ? (
              <>
                {/* Timer Card - Similar to ComprehensiveExam */}
                {examSession && attemptInfo && remainingSeconds !== null && remainingSeconds > 0 && (
                  <View style={[
                    styles.timerCard,
                    remainingSeconds < 300 && { backgroundColor: '#FEE2E2', borderColor: '#DC2626' }
                  ]}>
                    <Text style={[
                      styles.timerLabel,
                      remainingSeconds < 300 && { color: '#DC2626' }
                    ]}>
                      الوقت المتبقي
                    </Text>
                    <Text style={[
                      styles.timerValue,
                      remainingSeconds < 300 && { color: '#DC2626', fontWeight: 'bold' }
                    ]}>
                      {formatRemainingTime(remainingSeconds)}
                    </Text>
                    {remainingSeconds < 300 && (
                      <Text style={styles.timerWarning}>
                        ⚠️ الوقت على وشك الانتهاء!
                      </Text>
                    )}
                  </View>
                )}

                {/* Progress Card - Similar to ComprehensiveExam */}
                <View style={styles.progressCard}>
                  <View style={styles.progressHeader}>
                    <Text style={styles.progressTitle}>
                      التقدم: {Object.keys(studentAnswers).length} من {questions.length}
                    </Text>
                    <Text style={styles.progressQuestionNumber}>
                      السؤال {currentQuestionIndex + 1}
                    </Text>
                  </View>
                  <View style={styles.progressBarTrack}>
                    <View style={[
                      styles.progressBarFill,
                      { width: `${(Object.keys(studentAnswers).length / questions.length) * 100}%` }
                    ]} />
                  </View>

                  {/* Pagination - Similar to ComprehensiveExam */}
                  <View style={styles.paginationContainer}>
                    <Text style={styles.paginationTitle}>التنقل السريع</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.paginationRow}
                    >
                      {questions.map((question, index) => {
                        const isAnswered = !!studentAnswers[question.id];
                        const isCurrent = currentQuestionIndex === index;
                        return (
                          <TouchableOpacity
                            key={question.id}
                            style={[
                              styles.paginationButton,
                              isCurrent && styles.paginationButtonActive,
                              isAnswered && !isCurrent && styles.paginationButtonAnswered,
                            ]}
                            onPress={() => goToQuestion(index)}
                          >
                            <Text style={[
                              styles.paginationButtonText,
                              (isCurrent || isAnswered) && { color: '#FFFFFF' },
                            ]}>
                              {index + 1}
                            </Text>
                            {isAnswered && !isCurrent && (
                              <View style={styles.paginationIndicator} />
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                </View>

                {questions.length > 0 && currentQuestion && (
                  <View
                    ref={questionCardRef}
                    style={styles.questionCard}
                    onLayout={(event) => {
                      const { y } = event.nativeEvent.layout;
                      questionCardY.current = y;
                    }}
                  >
                    <View style={styles.questionHeader}>
                      <View style={styles.questionHeaderTop}>
                        <View style={styles.questionNumberBadge}>
                          <Text style={styles.questionNumberText}>{currentQuestionIndex + 1}</Text>
                        </View>
                        <View style={styles.questionHeaderInfo}>
                          <Text style={styles.questionIndexLabel}>
                            السؤال {currentQuestionIndex + 1} من {totalQuestions}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.questionTitleContainer}>
                        <MaterialIcons name="help-outline" size={24} color="#1E88E5" />
                        {(currentQuestion.questionText || currentQuestion.text || currentQuestion.question_text) ? (
                          <Text style={styles.questionTitle}>
                            {currentQuestion.questionText || currentQuestion.text || currentQuestion.question_text}
                          </Text>
                        ) : (
                          <Text style={styles.questionTitle}>
                            سؤال {currentQuestionIndex + 1}
                          </Text>
                        )}
                      </View>
                    </View>
                    {(currentQuestion.questionImage || currentQuestion.image || currentQuestion.question_image) && (
                      <TouchableOpacity
                        style={styles.questionImageWrapper}
                        activeOpacity={0.9}
                        onPress={() => {
                          const imageUri = currentQuestion.questionImage || currentQuestion.image || currentQuestion.question_image;
                          if (imageUri) {
                            setModalImageUri(imageUri);
                            setImageModalVisible(true);
                          }
                        }}
                      >
                        <Image
                          source={{
                            uri: currentQuestion.questionImage || currentQuestion.image || currentQuestion.question_image
                          }}
                          style={styles.questionImage}
                          contentFit="contain"
                          transition={200}
                        />
                        <View style={styles.imageZoomHint}>
                          <MaterialIcons name="zoom-in" size={20} color="#FFFFFF" />
                          <Text style={styles.imageZoomHintText}>اضغط للتكبير</Text>
                        </View>
                      </TouchableOpacity>
                    )}
                    {(currentQuestion.optionA || currentQuestion.option_a) ? (
                      <View style={styles.choicesWrapper}>
                        {[
                          { letter: 'A', arabicLetter: 'أ', text: currentQuestion.optionA || currentQuestion.option_a || '' },
                          { letter: 'B', arabicLetter: 'ب', text: currentQuestion.optionB || currentQuestion.option_b || '' },
                          { letter: 'C', arabicLetter: 'ج', text: currentQuestion.optionC || currentQuestion.option_c || '' },
                          { letter: 'D', arabicLetter: 'د', text: currentQuestion.optionD || currentQuestion.option_d || '' },
                        ].map((option) => {
                          const isSelected = studentAnswers[currentQuestion.id] === option.letter;
                          const isImageQuestion = currentQuestion.type === 'image' || currentQuestion.type === 'IMAGE' || (!currentQuestion.text && currentQuestion.image);
                          const displayText = isImageQuestion ? option.arabicLetter : option.text;
                          return (
                            <TouchableOpacity
                              key={option.letter}
                              style={[styles.choiceButton, isSelected && styles.choiceButtonSelected]}
                              activeOpacity={0.85}
                              onPress={() => handleStudentChoice(currentQuestion.id, option.letter)}
                            >
                              <View style={[styles.choiceRadio, isSelected && styles.choiceRadioSelected]}>
                                {isSelected ? (
                                  <MaterialIcons name="radio-button-checked" size={20} color="#3182CE" />
                                ) : (
                                  <MaterialIcons name="radio-button-unchecked" size={20} color="#B0BEC5" />
                                )}
                              </View>
                              <Text style={[styles.choiceText, isSelected && styles.choiceTextSelected]}>
                                {option.letter}. {displayText}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : currentQuestion.choices?.length ? (
                      <View style={styles.choicesWrapper}>
                        {currentQuestion.choices.map((choice, idx) => {
                          const letter = String.fromCharCode(65 + idx);
                          const isSelected = studentAnswers[currentQuestion.id] === letter;
                          return (
                            <TouchableOpacity
                              key={choice.id || idx}
                              style={[styles.choiceButton, isSelected && styles.choiceButtonSelected]}
                              activeOpacity={0.85}
                              onPress={() => handleStudentChoice(currentQuestion.id, letter)}
                            >
                              <View style={[styles.choiceRadio, isSelected && styles.choiceRadioSelected]}>
                                {isSelected ? (
                                  <MaterialIcons name="radio-button-checked" size={20} color="#3182CE" />
                                ) : (
                                  <MaterialIcons name="radio-button-unchecked" size={20} color="#B0BEC5" />
                                )}
                              </View>
                              <Text style={[styles.choiceText, isSelected && styles.choiceTextSelected]}>
                                {letter}. {choice.text || 'بدون نص'}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : (
                      <View style={styles.choiceEmptyState}>
                        <MaterialIcons name="info-outline" size={18} color="#90A4AE" />
                        <Text style={styles.choiceEmptyText}>لا توجد اختيارات متاحة لهذا السؤال.</Text>
                      </View>
                    )}
                  </View>
                )}

                {/* Navigation Buttons - Similar to ComprehensiveExam */}
                <View style={styles.navigationContainer}>
                  <TouchableOpacity
                    style={[
                      styles.navButton,
                      currentQuestionIndex === 0 && styles.navButtonDisabled
                    ]}
                    onPress={() => goToQuestion(currentQuestionIndex - 1)}
                    disabled={currentQuestionIndex === 0}
                  >
                    <MaterialIcons name="arrow-back" size={20} color={currentQuestionIndex === 0 ? '#9CA3AF' : '#1E88E5'} />
                    <Text style={[
                      styles.navButtonText,
                      currentQuestionIndex === 0 && { color: '#9CA3AF' }
                    ]}>
                      السابق
                    </Text>
                  </TouchableOpacity>

                  {/* Submit Button - Only shows when all questions answered */}
                  {Object.keys(studentAnswers).length === questions.length && (
                    <TouchableOpacity
                      style={[styles.submitButton, submitLoading && styles.submitButtonDisabled]}
                      onPress={handleSubmitExam}
                      disabled={submitLoading}
                    >
                      {submitLoading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <MaterialIcons name="check-circle" size={20} color="#FFFFFF" />
                          <Text style={styles.submitButtonText}>تسليم الامتحان</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.navButton,
                      currentQuestionIndex === totalQuestions - 1 && styles.navButtonDisabled,
                    ]}
                    onPress={() => goToQuestion(currentQuestionIndex + 1)}
                    disabled={currentQuestionIndex === totalQuestions - 1}
                  >
                    <Text style={[
                      styles.navButtonText,
                      currentQuestionIndex === totalQuestions - 1 && { color: '#9CA3AF' }
                    ]}>
                      {currentQuestionIndex === totalQuestions - 1 ? 'آخر سؤال' : 'التالي'}
                    </Text>
                    <MaterialIcons
                      name="arrow-forward"
                      size={20}
                      color={currentQuestionIndex === totalQuestions - 1 ? '#9CA3AF' : '#1E88E5'}
                    />
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={styles.attemptCard}>
                <View style={styles.attemptCardHeader}>
                  <View style={styles.attemptIcon}>
                    <MaterialIcons name="lock-clock" size={28} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attemptTitle}>{attemptStatusLabel}</Text>
                    <Text style={styles.attemptSubtitle}>
                      اضغط على الزر بالأسفل لبدء أو استئناف محاولتك.
                    </Text>
                  </View>
                </View>
                {attemptStatus === 'already_submitted' && !allowMultipleAttempts ? (
                  <View style={styles.attemptLockCard}>
                    <MaterialIcons name="task-alt" size={20} color="#9333EA" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.attemptLockTitle}>تم حل الامتحان مسبقاً</Text>
                      <Text style={styles.attemptLockSubtitle}>لا يسمح هذا الامتحان بمحاولة ثانية.</Text>
                    </View>
                  </View>
                ) : null}
                {attemptMessage && <Text style={styles.attemptWarning}>{attemptMessage}</Text>}
                {attemptInfo?.attemptExpireAt && (
                  <View style={styles.attemptMetaRow}>
                    <MaterialIcons name="schedule" size={18} color="#607D8B" />
                    <Text style={styles.attemptMetaText}>
                      ينتهي في: {new Date(attemptInfo.attemptExpireAt).toLocaleString('ar-EG')}
                    </Text>
                  </View>
                )}
                {examWindowState === 'already_submitted' && !allowMultipleAttempts ? (
                  // If exam is already submitted and no more attempts, show "View Exam" button
                  <TouchableOpacity
                    style={styles.startAttemptButton}
                    onPress={handleViewExamResults}
                    disabled={loading || attemptDetailsLoading}
                  >
                    {loading || attemptDetailsLoading ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <MaterialIcons name="visibility" size={22} color="#FFFFFF" />
                        <Text style={styles.startAttemptText}>عرض الامتحان</Text>
                      </>
                    )}
                  </TouchableOpacity>
                ) : (
                  <>
                    <TouchableOpacity
                      style={[styles.startAttemptButton, (startingAttempt || startButtonDisabled) && styles.startAttemptButtonDisabled]}
                      onPress={startExamAttempt}
                      disabled={startButtonDisabled}
                    >
                      {startingAttempt ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <MaterialIcons name="play-arrow" size={22} color="#FFFFFF" />
                          <Text style={styles.startAttemptText}>{startCtaLabel}</Text>
                        </>
                      )}
                    </TouchableOpacity>
                    {attemptStatus === 'already_submitted' && (
                      <TouchableOpacity
                        style={styles.secondaryAttemptButton}
                        onPress={fetchAttemptDetails}
                        disabled={attemptDetailsLoading}
                      >
                        {attemptDetailsLoading ? (
                          <ActivityIndicator color="#1E88E5" />
                        ) : (
                          <>
                            <MaterialIcons name="visibility" size={20} color="#1E88E5" />
                            <Text style={styles.secondaryAttemptText}>عرض تفاصيل آخر محاولة</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    )}
                  </>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Image Zoom Modal */}
      <Modal
        visible={imageModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setImageModalVisible(false)}
      >
        <View style={styles.imageModalOverlay}>
          <TouchableOpacity
            style={styles.imageModalCloseButton}
            onPress={() => setImageModalVisible(false)}
            activeOpacity={0.8}
          >
            <MaterialIcons name="close" size={28} color="#FFFFFF" />
          </TouchableOpacity>
          {modalImageUri && (
            <Image
              source={{ uri: modalImageUri }}
              style={styles.imageModalImage}
              contentFit="contain"
              transition={200}
            />
          )}
        </View>
      </Modal>

      {/* Edit Question Modal */}
      <Modal visible={editModal.open} transparent animationType="slide" onRequestClose={() => setEditModal({ open: false, question: null })}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { maxHeight: '90%', width: '95%', backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, borderWidth: 1, alignItems: 'stretch' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.cardBorder }}>
              <Text style={[styles.modalTitle, { fontSize: 22, color: colors.text, fontWeight: 'bold' }]}>تعديل السؤال</Text>
              <TouchableOpacity
                onPress={() => setEditModal({ open: false, question: null })}
                style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceVariant, alignItems: 'center', justifyContent: 'center' }}
              >
                <MaterialIcons name="close" size={22} color={colors.secondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 10 }}>
              <View style={{ gap: 24 }}>
                <View>
                  <Text style={{ fontSize: 16, fontWeight: '600', marginBottom: 12, color: colors.text }}>نص السؤال:</Text>
                  <TextInput
                    style={{
                      borderWidth: 1,
                      borderColor: colors.inputBorder,
                      borderRadius: 14,
                      padding: 16,
                      fontSize: 16,
                      textAlign: 'right',
                      minHeight: 120,
                      backgroundColor: colors.inputBackground,
                      color: colors.text,
                      fontFamily: Fonts?.arabic || undefined,
                    }}
                    value={editForm.text}
                    onChangeText={(value) => handleEditChange('text', value)}
                    multiline
                    placeholder="أدخل نص السؤال"
                    placeholderTextColor={colors.secondary}
                  />
                </View>
                <View>
                  <Text style={{ fontSize: 16, fontWeight: '600', marginBottom: 12, color: colors.text }}>صورة السؤال:</Text>
                  {imagePreview ? (
                    <View style={{ marginBottom: 12 }}>
                      <View style={{ backgroundColor: colors.surfaceVariant, borderRadius: 14, padding: 10, marginBottom: 12 }}>
                        <Image source={{ uri: imagePreview }} style={{ width: '100%', height: 220, borderRadius: 10 }} contentFit="contain" />
                      </View>
                      <TouchableOpacity
                        style={{ padding: 14, backgroundColor: colors.surfaceVariant, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.cardBorder, flexDirection: 'row', justifyContent: 'center', gap: 8 }}
                        onPress={async () => {
                          const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8 });
                          if (!result.canceled && result.assets[0]) {
                            setSelectedFile(result.assets[0].uri);
                            setImagePreview(result.assets[0].uri);
                          }
                        }}
                      >
                        <MaterialIcons name="edit" size={20} color={colors.primary} />
                        <Text style={{ color: colors.primary, fontSize: 15, fontWeight: '600' }}>تغيير الصورة</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={{ padding: 24, borderWidth: 2, borderColor: colors.inputBorder, borderStyle: 'dashed', borderRadius: 14, alignItems: 'center', backgroundColor: colors.surfaceVariant }}
                      onPress={async () => {
                        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8 });
                        if (!result.canceled && result.assets[0]) {
                          setSelectedFile(result.assets[0].uri);
                          setImagePreview(result.assets[0].uri);
                        }
                      }}
                    >
                      <MaterialIcons name="add-photo-alternate" size={44} color={colors.primary} />
                      <Text style={{ color: colors.primary, marginTop: 12, fontSize: 16, fontWeight: '600' }}>إضافة صورة</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <View>
                  <Text style={{ fontSize: 16, fontWeight: '600', marginBottom: 14, color: colors.text }}>الاختيارات:</Text>
                  {editForm.choices.map((choice, idx) => (
                    <View key={idx} style={{ marginBottom: 16 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <TextInput
                          style={{
                            flex: 1,
                            borderWidth: 1,
                            borderColor: choice.is_correct ? colors.success : colors.inputBorder,
                            borderRadius: 14,
                            padding: 16,
                            fontSize: 16,
                            textAlign: 'right',
                            backgroundColor: choice.is_correct ? (colorScheme === 'dark' ? 'rgba(52, 211, 153, 0.15)' : '#F0FDF4') : colors.inputBackground,
                            color: colors.text,
                            fontFamily: Fonts?.arabic || undefined,
                          }}
                          value={choice.text}
                          onChangeText={(value) => handleChoiceChange(idx, value)}
                          placeholder={`اختيار ${String.fromCharCode(65 + idx)}`}
                          placeholderTextColor={colors.secondary}
                        />
                        <TouchableOpacity
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 12,
                            backgroundColor: choice.is_correct ? colors.success : colors.cardBorder,
                            alignItems: 'center',
                            justifyContent: 'center',
                            shadowColor: choice.is_correct ? colors.success : colors.shadow,
                            shadowOffset: { width: 0, height: 2 },
                            shadowOpacity: 0.3,
                            shadowRadius: 4,
                            elevation: 3,
                          }}
                          onPress={() => {
                            const newChoices = editForm.choices.map((c, i) => ({
                              ...c,
                              is_correct: i === idx,
                            }));
                            handleEditChange('choices', newChoices);
                          }}
                        >
                          <MaterialIcons name={choice.is_correct ? 'check-circle' : 'radio-button-unchecked'} size={26} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 24, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.cardBorder }}>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: colors.primary, flex: 1 }]}
                onPress={handleEditSave}
              >
                <Text style={styles.submitButtonText}>حفظ</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: colors.secondary, flex: 1 }]}
                onPress={() => setEditModal({ open: false, question: null })}
              >
                <Text style={styles.submitButtonText}>إلغاء</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Question Modal */}
      <Modal visible={deleteModal.open} transparent animationType="fade" onRequestClose={() => setDeleteModal({ open: false, qid: null })}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={[styles.modalTitle, { fontSize: 20, marginBottom: 16 }]}>تأكيد الحذف</Text>
            <Text style={{ fontSize: 16, color: '#607D8B', marginBottom: 24, textAlign: 'right' }}>
              هل أنت متأكد أنك تريد حذف هذا السؤال؟ لا يمكن التراجع عن هذه العملية.
            </Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: '#E53935', flex: 1 }]}
                onPress={handleDelete}
                disabled={deleting}
              >
                {deleting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitButtonText}>تأكيد الحذف</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: '#9E9E9E', flex: 1 }]}
                onPress={() => setDeleteModal({ open: false, qid: null })}
              >
                <Text style={styles.submitButtonText}>إلغاء</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Images Modal */}
      <Modal visible={addImageModal.open} transparent animationType="slide" onRequestClose={() => setAddImageModal({ open: false })}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={[styles.modalTitle, { fontSize: 20 }]}>إضافة أسئلة كصور</Text>
              <TouchableOpacity onPress={() => setAddImageModal({ open: false })}>
                <MaterialIcons name="close" size={24} color="#607D8B" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{ gap: 16 }}>
                <View style={{ padding: 16, backgroundColor: '#E3F2FD', borderRadius: 12 }}>
                  <Text style={{ fontSize: 14, color: '#1E88E5', marginBottom: 8, fontWeight: '600' }}>تعليمات:</Text>
                  <Text style={{ fontSize: 13, color: '#1E88E5' }}>• يمكن رفع حتى 10 صور كحد أقصى</Text>
                  <Text style={{ fontSize: 13, color: '#1E88E5' }}>• أنواع الصور المدعومة: JPG, PNG, GIF</Text>
                  <Text style={{ fontSize: 13, color: '#1E88E5' }}>• حجم كل صورة يجب أن يكون أقل من 5MB</Text>
                </View>
                <TouchableOpacity
                  style={{ padding: 24, borderWidth: 2, borderColor: '#9333EA', borderStyle: 'dashed', borderRadius: 12, alignItems: 'center' }}
                  onPress={pickImage}
                >
                  <MaterialIcons name="add-photo-alternate" size={48} color="#9333EA" />
                  <Text style={{ color: '#9333EA', marginTop: 12, fontSize: 16, fontWeight: '600' }}>اضغط هنا لاختيار الصور</Text>
                </TouchableOpacity>
                {imagePreviews.length > 0 && (
                  <View style={{ gap: 12 }}>
                    <Text style={{ fontSize: 16, fontWeight: '600' }}>الصور المختارة ({imagePreviews.length}):</Text>
                    {imagePreviews.map((preview, index) => (
                      <View key={index} style={{ flexDirection: 'row', gap: 12, padding: 12, backgroundColor: '#F5F5F5', borderRadius: 12 }}>
                        <Image source={{ uri: preview }} style={{ width: 80, height: 80, borderRadius: 8 }} contentFit="cover" />
                        <View style={{ flex: 1, justifyContent: 'center' }}>
                          <Text style={{ fontSize: 14, fontWeight: '600' }}>الصورة {index + 1}</Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => {
                            setSelectedImages(selectedImages.filter((_, i) => i !== index));
                            setImagePreviews(imagePreviews.filter((_, i) => i !== index));
                          }}
                        >
                          <MaterialIcons name="delete" size={24} color="#E53935" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: '#9333EA', flex: 1 }]}
                onPress={uploadImagesAsQuestions}
                disabled={uploadingImages || selectedImages.length === 0}
              >
                {uploadingImages ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitButtonText}>رفع الصور</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: '#9E9E9E', flex: 1 }]}
                onPress={() => {
                  setAddImageModal({ open: false });
                  setSelectedImages([]);
                  setImagePreviews([]);
                }}
              >
                <Text style={styles.submitButtonText}>إلغاء</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Question Image Modal */}
      <Modal visible={addQuestionImageModal.open} transparent animationType="slide" onRequestClose={() => setAddQuestionImageModal({ open: false, questionId: null })}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={[styles.modalTitle, { fontSize: 20 }]}>إضافة صورة للسؤال</Text>
              <TouchableOpacity onPress={() => setAddQuestionImageModal({ open: false, questionId: null })}>
                <MaterialIcons name="close" size={24} color="#607D8B" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{ gap: 16 }}>
                <View style={{ padding: 16, backgroundColor: '#F3E5F5', borderRadius: 12 }}>
                  <Text style={{ fontSize: 14, color: '#9333EA', marginBottom: 8, fontWeight: '600' }}>تعليمات:</Text>
                  <Text style={{ fontSize: 13, color: '#9333EA' }}>• أنواع الصور المدعومة: JPG, PNG, GIF</Text>
                  <Text style={{ fontSize: 13, color: '#9333EA' }}>• حجم الصورة يجب أن يكون أقل من 5MB</Text>
                </View>
                {questionImagePreview ? (
                  <View>
                    <Image source={{ uri: questionImagePreview }} style={{ width: '100%', height: 300, borderRadius: 12, marginBottom: 12 }} contentFit="contain" />
                    <TouchableOpacity
                      style={{ padding: 8, backgroundColor: '#F5F5F5', borderRadius: 8, alignItems: 'center' }}
                      onPress={pickQuestionImage}
                    >
                      <Text style={{ color: '#1E88E5' }}>تغيير الصورة</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={{ padding: 24, borderWidth: 2, borderColor: '#9333EA', borderStyle: 'dashed', borderRadius: 12, alignItems: 'center' }}
                    onPress={pickQuestionImage}
                  >
                    <MaterialIcons name="add-photo-alternate" size={48} color="#9333EA" />
                    <Text style={{ color: '#9333EA', marginTop: 12, fontSize: 16, fontWeight: '600' }}>اضغط هنا لاختيار الصورة</Text>
                  </TouchableOpacity>
                )}
              </View>
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: '#9333EA', flex: 1 }]}
                onPress={uploadQuestionImage}
                disabled={uploadingQuestionImage || !selectedQuestionImage}
              >
                {uploadingQuestionImage ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitButtonText}>رفع الصورة</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: '#9E9E9E', flex: 1 }]}
                onPress={() => {
                  setAddQuestionImageModal({ open: false, questionId: null });
                  setSelectedQuestionImage(null);
                  setQuestionImagePreview('');
                }}
              >
                <Text style={styles.submitButtonText}>إلغاء</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Exam Report Modal */}
      <Modal visible={showReportModal} transparent animationType="slide" onRequestClose={() => setShowReportModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '90%', width: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={[styles.modalTitle, { fontSize: 20 }]}>تقرير الامتحان</Text>
              <TouchableOpacity onPress={() => setShowReportModal(false)}>
                <MaterialIcons name="close" size={24} color="#607D8B" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {reportLoading ? (
                <View style={{ padding: 40, alignItems: 'center' }}>
                  <ActivityIndicator size="large" color="#1E88E5" />
                  <Text style={{ marginTop: 12, color: '#607D8B' }}>جاري تحميل التقرير...</Text>
                </View>
              ) : reportError ? (
                <View style={{ padding: 20 }}>
                  <MaterialIcons name="error-outline" size={48} color="#E53935" />
                  <Text style={{ fontSize: 16, color: '#E53935', marginTop: 12, textAlign: 'right' }}>{reportError}</Text>
                  <TouchableOpacity
                    style={[styles.submitButton, { backgroundColor: '#1E88E5', marginTop: 16 }]}
                    onPress={fetchExamReport}
                  >
                    <Text style={styles.submitButtonText}>إعادة المحاولة</Text>
                  </TouchableOpacity>
                </View>
              ) : examReport ? (
                <View style={{ gap: 16 }}>
                  {examReport.exam && (
                    <View style={{ padding: 16, backgroundColor: '#E3F2FD', borderRadius: 12 }}>
                      <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1E88E5', marginBottom: 12 }}>معلومات الامتحان</Text>
                      <View style={{ gap: 8 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ fontWeight: '600' }}>العنوان:</Text>
                          <Text>{examReport.exam.title || 'غير محدد'}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ fontWeight: '600' }}>الدرجة الكلية:</Text>
                          <Text>{examReport.exam.totalGrade || 0}</Text>
                        </View>
                      </View>
                    </View>
                  )}
                  {examReport.attemptSummary && (
                    <View style={{ padding: 16, backgroundColor: '#E8F5E9', borderRadius: 12 }}>
                      <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#43A047', marginBottom: 12 }}>إحصائيات المحاولات</Text>
                      <View style={{ gap: 8 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ fontWeight: '600' }}>إجمالي المحاولات:</Text>
                          <Text style={{ fontWeight: 'bold', color: '#1E88E5' }}>{examReport.attemptSummary.total_attempts || 0}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ fontWeight: '600' }}>المحاولات المقدمة:</Text>
                          <Text style={{ fontWeight: 'bold', color: '#43A047' }}>{examReport.attemptSummary.submitted_attempts || 0}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ fontWeight: '600' }}>المحاولات المتأخرة:</Text>
                          <Text style={{ fontWeight: 'bold', color: '#FF9800' }}>{examReport.attemptSummary.late_attempts || 0}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ fontWeight: '600' }}>المحاولات المنتهية:</Text>
                          <Text style={{ fontWeight: 'bold', color: '#E53935' }}>{examReport.attemptSummary.expired_attempts || 0}</Text>
                        </View>
                      </View>
                    </View>
                  )}
                  {examReport.students && Array.isArray(examReport.students) && examReport.students.length > 0 && (
                    <View style={{ padding: 16, backgroundColor: '#F5F5F5', borderRadius: 12 }}>
                      <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 12 }}>قائمة الطلاب</Text>
                      <ScrollView style={{ maxHeight: 300 }}>
                        {examReport.students.map((student: any, idx: number) => (
                          <View key={student.studentId || idx} style={{ padding: 12, backgroundColor: '#FFFFFF', borderRadius: 8, marginBottom: 8 }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                              <Text style={{ fontWeight: '600' }}>{student.name || `طالب ${idx + 1}`}</Text>
                              <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: student.passed ? '#43A047' : '#E53935' }}>
                                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: 'bold' }}>{student.passed ? 'ناجح' : 'راسب'}</Text>
                              </View>
                            </View>
                            <Text style={{ fontSize: 14, color: '#607D8B' }}>الدرجة: {student.totalGrade || 0}</Text>
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                  )}
                </View>
              ) : (
                <View style={{ padding: 40, alignItems: 'center' }}>
                  <MaterialIcons name="info-outline" size={48} color="#90A4AE" />
                  <Text style={{ marginTop: 12, color: '#607D8B' }}>لم يتم تحميل التقرير بعد</Text>
                </View>
              )}
            </ScrollView>
            <TouchableOpacity
              style={[styles.submitButton, { backgroundColor: '#9E9E9E', marginTop: 20 }]}
              onPress={() => setShowReportModal(false)}
            >
              <Text style={styles.submitButtonText}>إغلاق</Text>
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
    backgroundColor: '#F5F7FB',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  fullCenter: {
    marginTop: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#546E7A',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorTitle: {
    marginTop: 16,
    fontSize: 20,
    color: '#1F2937',
    fontWeight: 'bold',
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  errorSubtitle: {
    marginTop: 8,
    fontSize: 15,
    color: '#607D8B',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    marginTop: 20,
    backgroundColor: '#1E88E5',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 16,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  headerIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#1E88E5',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 16,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#607D8B',
    marginTop: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  availabilityCard: {
    flexDirection: 'row',
    gap: 16,
    padding: 16,
    borderRadius: 24,
    marginBottom: 16,
    alignItems: 'flex-start',
  },
  availabilityIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  availabilityTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  availabilityMessage: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 10,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  availabilityTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  availabilityTimeLabel: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  availabilityTimeValue: {
    fontSize: 14,
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  availabilityCountdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.6)',
    alignSelf: 'flex-start',
  },
  availabilityCountdownText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  progressCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E3F2FD',
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  progressLabel: {
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  progressHintSmall: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  progressValueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  progressValue: {
    fontSize: 16,
    color: '#1E88E5',
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#E0F2F1',
  },
  timerText: {
    fontSize: 15,
    color: '#075E54',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  progressBarTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: '#E3F2FD',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#1E88E5',
  },
  progressHint: {
    marginTop: 10,
    fontSize: 13,
    color: '#78909C',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  paginationRow: {
    flexDirection: 'row-reverse',
    marginTop: 16,
    gap: 8,
  },
  paginationDot: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CFD8DC',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  paginationDotActive: {
    backgroundColor: '#1E88E5',
    borderColor: '#1E88E5',
  },
  paginationDotAnswered: {
    backgroundColor: '#43A047',
    borderColor: '#43A047',
  },
  paginationDotText: {
    fontSize: 16,
    color: '#1E88E5',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  resultCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E8F5E9',
  },
  resultIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: '#43A047',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  resultTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 6,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultSubtitle: {
    fontSize: 14,
    color: '#4B5563',
    marginBottom: 16,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  resultStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  resultStat: {
    flex: 1,
    padding: 12,
    borderRadius: 18,
    backgroundColor: '#F5F7FB',
    marginLeft: 8,
  },
  resultStatLabel: {
    fontSize: 13,
    color: '#607D8B',
    marginBottom: 6,
    fontFamily: Fonts?.arabic || undefined,
  },
  resultStatValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E88E5',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultHint: {
    marginTop: 10,
    fontSize: 13,
    color: '#607D8B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  releaseInfoPill: {
    marginTop: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: '#E3F2FD',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  releaseInfoText: {
    color: '#0F172A',
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  refreshAnswersButton: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#1E88E5',
    borderRadius: 18,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  refreshAnswersText: {
    color: '#1E88E5',
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  attemptCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 20,
    gap: 16,
    borderWidth: 1,
    borderColor: '#E0E7FF',
  },
  attemptCardHeader: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  attemptIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: '#1E88E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attemptTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  attemptSubtitle: {
    fontSize: 14,
    color: '#607D8B',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  attemptWarning: {
    fontSize: 13,
    color: '#C62828',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  attemptLockCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    padding: 12,
    backgroundColor: '#F3E8FF',
  },
  attemptLockTitle: {
    fontSize: 15,
    color: '#6A1B9A',
    fontWeight: '700',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  attemptLockSubtitle: {
    fontSize: 13,
    color: '#7E22CE',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  attemptMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  attemptMetaText: {
    fontSize: 13,
    color: '#607D8B',
    fontFamily: Fonts?.arabic || undefined,
  },
  startAttemptButton: {
    borderRadius: 18,
    paddingVertical: 14,
    backgroundColor: '#1E88E5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  startAttemptButtonDisabled: {
    opacity: 0.45,
  },
  startAttemptText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  secondaryAttemptButton: {
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E88E5',
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryAttemptText: {
    color: '#1E88E5',
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  examSessionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#BBDEFB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 2,
  },
  examSessionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E88E5',
    marginBottom: 12,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examSessionBadges: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
  },
  examSessionBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#E3F2FD',
    borderWidth: 1,
    borderColor: '#BBDEFB',
  },
  examSessionBadgeText: {
    fontSize: 13,
    color: '#1E88E5',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  examSessionStartedAt: {
    fontSize: 12,
    color: '#607D8B',
    marginTop: 8,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  questionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  questionHeader: {
    marginBottom: 20,
  },
  questionHeaderTop: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  questionHeaderInfo: {
    flex: 1,
    alignItems: 'flex-end',
  },
  questionIndexLabel: {
    fontSize: 14,
    color: '#64748B',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  questionNumberBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1E88E5',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  questionNumberText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  questionTitleContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 12,
    padding: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderRightWidth: 4,
    borderRightColor: '#1E88E5',
  },
  questionIndex: {
    fontSize: 14,
    color: '#1E88E5',
    marginBottom: 6,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  questionTitle: {
    flex: 1,
    fontSize: 18,
    color: '#0F172A',
    lineHeight: 28,
    textAlign: 'right',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  questionImageWrapper: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    padding: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    position: 'relative',
    overflow: 'hidden',
  },
  questionImage: {
    width: '100%',
    minHeight: 300,
    maxHeight: 450,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  imageZoomHint: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(30, 136, 229, 0.9)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    zIndex: 1,
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  imageZoomHintText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageModalCloseButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  imageModalImage: {
    width: '95%',
    height: '80%',
    borderRadius: 12,
  },
  choicesWrapper: {
    gap: 12,
  },
  choiceButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 16,
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    minHeight: 56,
  },
  choiceButtonSelected: {
    borderColor: '#1E88E5',
    backgroundColor: '#E3F2FD',
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
    transform: [{ scale: 1.02 }],
  },
  choiceRadio: {
    marginLeft: 12,
  },
  choiceRadioSelected: {
    // Additional styling if needed
  },
  choiceIndex: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#ECEFF1',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  choiceIndexText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#546E7A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  choiceText: {
    flex: 1,
    fontSize: 16,
    color: '#0F172A',
    lineHeight: 24,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  choiceTextSelected: {
    color: '#1E88E5',
    fontWeight: 'bold',
  },
  choiceStatus: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#ECEFF1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  choiceStatusSelected: {
    backgroundColor: '#FFFFFF',
  },
  choiceEmptyState: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  choiceEmptyText: {
    fontSize: 14,
    color: '#90A4AE',
    fontFamily: Fonts?.arabic || undefined,
  },
  navigationRow: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  navButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CFD8DC',
    borderRadius: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    gap: 6,
  },
  navButtonDisabled: {
    opacity: 0.4,
  },
  navButtonText: {
    fontSize: 16,
    color: '#1E88E5',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  submitButton: {
    marginTop: 12,
    borderRadius: 20,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E88E5',
    flexDirection: 'row',
    gap: 8,
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  wrongAnswersCard: {
    marginTop: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#FFE0B2',
    gap: 12,
  },
  wrongAnswersTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#BF360C',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  wrongAnswerItem: {
    borderRadius: 20,
    padding: 16,
    backgroundColor: '#FFF8E1',
  },
  wrongAnswerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  wrongAnswerBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#FFB74D',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  wrongAnswerBadgeText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  wrongAnswerTitle: {
    flex: 1,
    fontSize: 16,
    color: '#BF360C',
    fontWeight: '600',
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  answerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  wrongAnswerText: {
    fontSize: 15,
    color: '#B71C1C',
    fontFamily: Fonts?.arabic || undefined,
  },
  correctAnswerText: {
    fontSize: 15,
    color: '#1B5E20',
    fontFamily: Fonts?.arabic || undefined,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.15,
    shadowRadius: 30,
    elevation: 6,
  },
  modalIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: '#1E88E5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalSubtitle: {
    fontSize: 16,
    color: '#475569',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  modalScoreBadge: {
    marginTop: 18,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 24,
    backgroundColor: '#E3F2FD',
  },
  modalScoreText: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#1E88E5',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalHint: {
    marginTop: 12,
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  modalButton: {
    marginTop: 20,
    backgroundColor: '#1E88E5',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 32,
  },
  modalButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  // New styles for ComprehensiveExam-like UI
  timerCard: {
    backgroundColor: '#E3F2FD',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#1E88E5',
    alignItems: 'center',
  },
  timerLabel: {
    fontSize: 14,
    color: '#607D8B',
    marginBottom: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  timerValue: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#1E88E5',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  timerWarning: {
    fontSize: 14,
    color: '#DC2626',
    fontWeight: 'bold',
    marginTop: 8,
    fontFamily: Fonts?.arabicSemiBold || undefined,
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
    color: '#1E88E5',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  progressQuestionNumber: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#607D8B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  paginationContainer: {
    marginTop: 16,
  },
  paginationTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#607D8B',
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  paginationButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#CFD8DC',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    position: 'relative',
  },
  paginationButtonActive: {
    backgroundColor: '#1E88E5',
    borderColor: '#1E88E5',
  },
  paginationButtonAnswered: {
    backgroundColor: '#43A047',
    borderColor: '#43A047',
  },
  paginationButtonText: {
    fontSize: 16,
    color: '#1E88E5',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  paginationIndicator: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#43A047',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  navigationContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    marginBottom: 16,
    flexWrap: 'wrap',
  },
  resultMainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#C8E6C9',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 4,
  },
  resultMainTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1B5E20',
    marginBottom: 20,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  circularProgressContainer: {
    marginBottom: 20,
    alignItems: 'center',
  },
  circularProgressWrapper: {
    alignItems: 'center',
  },
  circularProgressValue: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#1B5E20',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  circularProgressMax: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1B5E20',
    marginTop: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  circularProgressPercent: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#43A047',
    marginTop: 4,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  wrongCountText: {
    fontSize: 16,
    color: '#F59E0B',
    marginTop: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  releaseInfoText: {
    fontSize: 14,
    color: '#1E88E5',
    marginTop: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  wrongAnswersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    gap: 12,
  },
  wrongAnswersIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wrongQuestionsList: {
    gap: 16,
  },
  wrongQuestionCard: {
    backgroundColor: '#FFF7ED',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FFE0B2',
    position: 'relative',
  },
  wrongQuestionBadge: {
    position: 'absolute',
    top: -10,
    right: -10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wrongQuestionBadgeText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  wrongQuestionText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#F59E0B',
    marginBottom: 12,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  wrongQuestionImageContainer: {
    marginTop: 12,
    marginBottom: 12,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: '#F59E0B',
    position: 'relative',
  },
  wrongQuestionImage: {
    width: '100%',
    height: 300,
    backgroundColor: '#F5F5F5',
  },
  answerBoxWrong: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 12,
  },
  answerBoxCorrect: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#D1FAE5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  answerBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  answerBoxTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#DC2626',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  // Teacher View Styles
  teacherHeaderCard: {
    borderRadius: 24,
    marginBottom: 20,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
  teacherHeaderGradient: {
    padding: 24,
  },
  teacherHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  teacherHeaderIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  teacherHeaderInfo: {
    flex: 1,
    marginLeft: 16,
  },
  teacherHeaderTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 10,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'left',
  },
  teacherHeaderBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  teacherBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 6,
  },
  teacherBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  teacherStatsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 16,
    padding: 16,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  teacherStatItem: {
    alignItems: 'center',
    flex: 1,
  },
  teacherStatValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  teacherStatLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
    fontFamily: Fonts?.arabic || undefined,
  },
  teacherStatsDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  teacherActionsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  teacherActionButton: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  teacherActionButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  contentHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  contentHeaderTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  contentHeaderBadge: {
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 8,
  },
  contentHeaderBadgeText: {
    color: '#1976D2',
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  teacherQuestionsList: {
    gap: 16,
    paddingBottom: 40,
  },
  teacherQuestionCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3, direction: "ltr"
  },
  teacherQCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  teacherQNumberBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#F3E5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  teacherQNumberText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#7B1FA2',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  teacherQCardActions: {
    flexDirection: 'row',
    gap: 8,
  },
  teacherQActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teacherQContent: {
    marginBottom: 12,
  },
  teacherQText: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 8,
  },
  teacherQImageContainer: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 8,
    backgroundColor: '#F5F5F5',
    position: 'relative',
  },
  teacherQImage: {
    width: '100%',
    height: '100%',
  },
  imageZoomBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: 6,
    borderRadius: 6,
  },
  teacherQDivider: {
    height: 1,
    backgroundColor: '#F0F0F0',
    marginBottom: 12,
  },
  teacherQChoices: {
    gap: 8,
  },
  teacherQChoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  teacherQChoiceCorrect: {
    backgroundColor: '#F0FDF4',
  },
  teacherQChoiceRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#B0BEC5',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  teacherQChoiceRadioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#43A047',
  },
  teacherQChoiceText: {
    flex: 1,
    fontSize: 14,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  teacherQNoChoices: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: '#F5F7FB',
    borderRadius: 12,
    gap: 8,
  },
  teacherQNoChoicesText: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  teacherQFooter: {
    marginTop: 12,
    alignItems: 'flex-start',
  },
  teacherQGrade: {
    fontSize: 12,
    color: '#607D8B',
    backgroundColor: '#ECEFF1',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyStateIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
});

