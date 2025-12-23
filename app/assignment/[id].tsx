import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Dimensions,
  Platform,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ==================== Interfaces ====================
interface Choice {
  id: number;
  text: string;
  is_correct?: boolean;
}

interface Question {
  id: number;
  text?: string;
  image?: string;
  grade?: number;
  choices?: Choice[];
}

interface ExamData {
  id: number;
  title?: string;
  totalGrade?: number;
  timeLimitEnabled?: boolean;
  timeLimitMinutes?: number;
  startWindow?: string;
  endWindow?: string;
}

interface Attempt {
  attemptId: number;
  remainingSeconds?: number;
  timeLimitMinutes?: number;
  attemptExpireAt?: string;
}

interface WrongQuestion {
  questionId: number;
  questionText?: string;
  questionImage?: string;
  correctChoice?: { text?: string };
  yourChoice?: { text?: string };
}

interface Feedback {
  wrongQuestions?: WrongQuestion[];
  releaseReason?: string;
}

interface ExamStatus {
  status: 'hidden' | 'not_open_yet' | 'closed' | 'already_submitted' | 'ready';
  attempt?: Attempt;
  attemptHistory?: Array<{
    attemptId: number;
    status: string;
    totalGrade?: number;
    submittedAt?: string;
  }>;
  feedback?: Feedback;
}

interface ExamResponse {
  message?: string;
  exam?: ExamData;
  status?: string;
  questions?: Question[];
  attempt?: Attempt;
  attemptHistory?: Attempt['attemptId'][];
  feedback?: Feedback;
}

interface SubmitResponse {
  attemptId?: number;
  status?: string;
  totalGrade?: number;
  maxGrade?: number;
  passed?: boolean;
  wrongQuestions?: WrongQuestion[];
  releaseReason?: string;
  showAnswers?: boolean;
}

// ==================== Helper Functions ====================
const shuffleArray = <T,>(array: T[]): T[] => {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

const formatTime = (seconds: number): string => {
  const hrs = Math.floor(seconds / 3600).toString().padStart(2, '0');
  const mins = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
  const secs = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
};

const formatDate = (dateString?: string | null): string => {
  if (!dateString) return 'غير محدد';
  try {
    return new Date(dateString).toLocaleString('ar-EG', {
      dateStyle: 'full',
      timeStyle: 'short',
    });
  } catch {
    return dateString;
  }
};

// ==================== Main Component ====================
export const options = {
  headerShown: false,
};

export default function AssignmentScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const assignmentId = useMemo(() => {
    if (!id) return null;
    return Array.isArray(id) ? id[0] : id;
  }, [id]);

  // ==================== State ====================
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [examData, setExamData] = useState<ExamData | null>(null);
  const [examStatus, setExamStatus] = useState<ExamStatus['status'] | null>(null);
  const [currentAttempt, setCurrentAttempt] = useState<Attempt | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [attemptHistory, setAttemptHistory] = useState<ExamStatus['attemptHistory']>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [startingAttempt, setStartingAttempt] = useState(false);
  const [studentAnswers, setStudentAnswers] = useState<Record<number, number>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showPagination, setShowPagination] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitResult, setSubmitResult] = useState<SubmitResponse | null>(null);
  const [isTeacher, setIsTeacher] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [imageModalVisible, setImageModalVisible] = useState(false);
  const [modalImageUri, setModalImageUri] = useState<string | null>(null);

  const prevExamIdRef = useRef<string | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // ==================== Effects ====================
  useEffect(() => {
    if (assignmentId) {
      if (prevExamIdRef.current !== null && prevExamIdRef.current !== assignmentId) {
        // Reset states when exam ID changes
        setQuestions([]);
        setExamData(null);
        setExamStatus(null);
        setCurrentAttempt(null);
        setRemainingSeconds(null);
        setAttemptHistory([]);
        setFeedback(null);
        setError(null);
        setStudentAnswers({});
        setCurrentQuestionIndex(0);
        setSubmitResult(null);
      }
      prevExamIdRef.current = assignmentId;
      checkUserRole();
    }
  }, [assignmentId]);

  useEffect(() => {
    if (isTeacher !== undefined && isAdmin !== undefined && assignmentId) {
      fetchExamData();
    }
  }, [assignmentId, isTeacher, isAdmin]);

  // Timer effect
  useEffect(() => {
    if (currentAttempt && currentAttempt.remainingSeconds && currentAttempt.remainingSeconds > 0 && !isTeacher && !isAdmin) {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
      
      timerIntervalRef.current = setInterval(() => {
        setRemainingSeconds((prev) => {
          if (prev === null || prev <= 1) {
            if (timerIntervalRef.current) {
              clearInterval(timerIntervalRef.current);
              timerIntervalRef.current = null;
            }
            fetchExamData();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => {
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
      };
    }
  }, [currentAttempt, isTeacher, isAdmin]);

  // ==================== Functions ====================
  const checkUserRole = async () => {
    try {
      const userStr = await AsyncStorage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        setIsTeacher(user.role === 'teacher' || user.is_teacher === true);
        setIsAdmin(user.role === 'admin' || user.is_admin === true);
      }
    } catch (err) {
      console.error('Error checking user role:', err);
    }
  };

  const fetchExamData = async () => {
    if (!assignmentId) return;

    const currentExamId = assignmentId;
    try {
      setLoading(true);
      setError(null);
      
      if (prevExamIdRef.current !== null && prevExamIdRef.current !== currentExamId) {
        setQuestions([]);
      }

      const token = await AsyncStorage.getItem('token');
      const res = await baseUrl.get<ExamResponse>(
        `/api/exams/${currentExamId}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      if (currentExamId !== assignmentId) return;

      const data = res.data;
      setExamData(data.exam || null);
      setExamStatus((data.status as ExamStatus['status']) || null);
      setCurrentAttempt(data.attempt || null);
      setRemainingSeconds(data.attempt?.remainingSeconds || null);
      setAttemptHistory(data.attemptHistory || []);
      setFeedback(data.feedback || null);

      // For teachers/admins: get questions
      if (isTeacher || isAdmin) {
        if (data.questions && Array.isArray(data.questions)) {
          const formattedQuestions = data.questions.map((q) => ({
            id: q.id,
            text: q.text || undefined,
            image: q.image || undefined,
            grade: q.grade || 1,
            choices: Array.isArray(q.choices)
              ? q.choices.map((c) => ({
                  id: c.id,
                  text: c.text || '',
                  is_correct: c.is_correct || false,
                }))
              : [],
          }));
          setQuestions(formattedQuestions);
        } else {
          await fetchQuestionsForTeacher();
        }
      } else {
        // For students
        if (data.status === 'ready' && data.attempt) {
          await fetchQuestionsForStudent();
        } else if (data.feedback && data.feedback.wrongQuestions) {
          const questionsFromFeedback = data.feedback.wrongQuestions.map((wq) => ({
            id: wq.questionId,
            text: wq.questionText,
            image: wq.questionImage || undefined,
            choices: [],
          }));
          setQuestions(questionsFromFeedback);
        }
      }
    } catch (err: any) {
      if (currentExamId !== assignmentId) return;
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل بيانات الواجب';
      setError(errorMessage);
      setQuestions([]);
    } finally {
      if (currentExamId === assignmentId) {
        setLoading(false);
      }
    }
  };

  const fetchQuestionsForTeacher = async () => {
    if (!assignmentId) return;
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await baseUrl.get<{ questions?: Question[] }>(
        `/api/questions/lecture-exam/${assignmentId}/details`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      const questionsData = res.data.questions || [];
      const formattedQuestions = questionsData.map((q) => ({
        id: q.id,
        text: q.text || undefined,
        image: q.image || undefined,
        grade: q.grade || 1,
        choices: Array.isArray(q.choices)
          ? q.choices.map((c) => ({
              id: c.id,
              text: c.text || '',
              is_correct: c.is_correct || false,
            }))
          : [],
      }));
      setQuestions(formattedQuestions);
    } catch (err: any) {
      console.error('Error fetching questions for teacher:', err);
      setQuestions([]);
    }
  };

  const fetchQuestionsForStudent = async () => {
    if (!assignmentId) return;
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await baseUrl.get<{ questions?: Question[] }>(
        `/api/questions/lecture-exam/${assignmentId}/details`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );
      const questionsData = res.data.questions || [];
      setQuestions(shuffleArray(questionsData));
    } catch (err: any) {
      console.error('Error fetching questions for student:', err);
    }
  };

  const startAttempt = async () => {
    if (!assignmentId) return;
    setStartingAttempt(true);
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await baseUrl.post<Attempt>(
        `/api/exams/${assignmentId}/start`,
        {},
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      const attemptData = res.data;
      setCurrentAttempt(attemptData);
      setRemainingSeconds(attemptData.remainingSeconds || null);
      setExamStatus('ready');
      await fetchQuestionsForStudent();
    } catch (err: any) {
      Alert.alert('خطأ', err.response?.data?.message || 'حدث خطأ غير متوقع');
    } finally {
      setStartingAttempt(false);
    }
  };

  const handleStudentChoice = (questionId: number, choiceId: number) => {
    setStudentAnswers((prev) => ({ ...prev, [questionId]: choiceId }));
  };

  const goToNextQuestion = () => {
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    }
  };

  const goToPreviousQuestion = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  const goToQuestion = (index: number) => {
    setCurrentQuestionIndex(index);
  };

  const handleSubmitExam = async () => {
    if (!assignmentId) return;
    setSubmitLoading(true);
    try {
      const token = await AsyncStorage.getItem('token');
      const answersArr = Object.entries(studentAnswers).map(([questionId, choiceId]) => ({
        questionId: Number(questionId),
        choiceId: Number(choiceId),
      }));

      const res = await baseUrl.post<SubmitResponse>(
        `/api/exams/${assignmentId}/submit`,
        { answers: answersArr },
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      const result = res.data;
      setSubmitResult(result);
      setExamStatus(result.status === 'submitted' || result.status === 'late' ? 'already_submitted' : examStatus);
      setCurrentAttempt(null);
      setRemainingSeconds(null);

      if (result.wrongQuestions && result.wrongQuestions.length > 0) {
        setFeedback({
          wrongQuestions: result.wrongQuestions,
          releaseReason: result.releaseReason || 'immediate',
        });
      }

      Alert.alert('تم التسليم!', `الدرجة: ${result.totalGrade}/${result.maxGrade}`);
      await fetchExamData();
    } catch (err: any) {
      Alert.alert('خطأ', err.response?.data?.message || 'حدث خطأ غير متوقع');
    } finally {
      setSubmitLoading(false);
    }
  };

  const openImageModal = (imageUri: string) => {
    setModalImageUri(imageUri);
    setImageModalVisible(true);
  };

  const closeImageModal = () => {
    setImageModalVisible(false);
    setModalImageUri(null);
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchExamData();
    setRefreshing(false);
  }, [assignmentId, isTeacher, isAdmin]);

  // ==================== Render Functions ====================
  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1E88E5" />
        <Text style={styles.loadingText}>جاري تحميل بيانات الواجب...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerContainer}>
        <MaterialIcons name="error-outline" size={64} color="#EF4444" />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchExamData}>
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Student status views
  if (!isTeacher && !isAdmin) {
    if (examStatus === 'hidden') {
      return (
        <View style={styles.centerContainer}>
          <MaterialIcons name="visibility-off" size={64} color="#475569" />
          <Text style={styles.statusTitle}>الواجب غير متاح</Text>
          <Text style={styles.statusText}>هذا الواجب غير مرئي حالياً.</Text>
        </View>
      );
    }

    if (examStatus === 'not_open_yet') {
      return (
        <View style={styles.centerContainer}>
          <MaterialIcons name="hourglass-top" size={64} color="#1E88E5" />
          <Text style={styles.statusTitle}>الواجب لم يفتح بعد</Text>
          <Text style={styles.statusText}>سيتم فتح الواجب في الوقت المحدد.</Text>
          {examData?.startWindow && (
            <Text style={styles.dateText}>موعد الفتح: {formatDate(examData.startWindow)}</Text>
          )}
        </View>
      );
    }

    if (examStatus === 'closed') {
      return (
        <View style={styles.centerContainer}>
          <MaterialIcons name="lock-clock" size={64} color="#C62828" />
          <Text style={styles.statusTitle}>الواجب مغلق</Text>
          <Text style={styles.statusText}>انتهت فترة الواجب ولا يمكن بدء محاولات جديدة.</Text>
          {examData?.endWindow && (
            <Text style={styles.dateText}>موعد الإغلاق: {formatDate(examData.endWindow)}</Text>
          )}
        </View>
      );
    }

    if (examStatus === 'already_submitted' && !feedback) {
      return (
        <ScrollView style={styles.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          <View style={styles.centerContainer}>
            <MaterialIcons name="task-alt" size={64} color="#6A1B9A" />
            <Text style={styles.statusTitle}>تم إكمال الواجب</Text>
            <Text style={styles.statusText}>لقد أكملت هذا الواجب بالفعل.</Text>
            {attemptHistory && attemptHistory.length > 0 && (
              <View style={styles.historyContainer}>
                <Text style={styles.historyTitle}>تاريخ المحاولات:</Text>
                {attemptHistory.map((attempt, idx) => (
                  <View key={attempt.attemptId} style={styles.historyItem}>
                    <Text style={styles.historyText}>
                      المحاولة {idx + 1} - الدرجة: {attempt.totalGrade || 0} | التاريخ:{' '}
                      {attempt.submittedAt ? formatDate(attempt.submittedAt) : 'غير متاح'}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      );
    }

    if (examStatus === 'ready' && !currentAttempt && questions.length === 0) {
      return (
        <View style={styles.centerContainer}>
          <MaterialIcons name="play-circle-outline" size={64} color="#1B5E20" />
          <Text style={styles.statusTitle}>جاهز للبدء</Text>
          <Text style={styles.statusText}>اضغط على الزر أدناه لبدء الواجب.</Text>
          {examData?.timeLimitEnabled && examData?.timeLimitMinutes && (
            <Text style={styles.dateText}>المدة: {examData.timeLimitMinutes} دقيقة</Text>
          )}
          <TouchableOpacity
            style={[styles.startButton, startingAttempt && styles.startButtonDisabled]}
            onPress={startAttempt}
            disabled={startingAttempt}
          >
            {startingAttempt ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <MaterialIcons name="play-arrow" size={24} color="#FFFFFF" />
                <Text style={styles.startButtonText}>بدء الواجب</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      );
    }
  }

  // Main content
  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <MaterialIcons name="arrow-back" size={24} color="#1E88E5" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{examData?.title || 'الواجب'}</Text>
        </View>

        {/* Student view: Show result or questions */}
        {!isTeacher && !isAdmin && (
          <>
            {/* Result view */}
            {(submitResult || (feedback && feedback.wrongQuestions && feedback.wrongQuestions.length > 0)) ? (
              <View style={styles.resultContainer}>
                <View style={styles.resultCard}>
                  <MaterialIcons name="emoji-events" size={48} color="#10B981" />
                  <Text style={styles.resultTitle}>نتيجتك النهائية</Text>
                  {submitResult && (
                    <>
                      <Text style={styles.resultGrade}>
                        {submitResult.totalGrade} / {submitResult.maxGrade}
                      </Text>
                      <Text style={styles.resultPercentage}>
                        ({Math.round((submitResult.totalGrade! / submitResult.maxGrade!) * 100)}%)
                      </Text>
                      <Text style={styles.wrongCount}>
                        عدد الأسئلة الخاطئة: {submitResult.wrongQuestions?.length || 0}
                      </Text>
                    </>
                  )}

                  {/* Wrong questions */}
                  {((submitResult?.wrongQuestions && submitResult.wrongQuestions.length > 0) ||
                    (feedback?.wrongQuestions && feedback.wrongQuestions.length > 0)) && (
                    <View style={styles.wrongQuestionsContainer}>
                      <Text style={styles.wrongQuestionsTitle}>الأسئلة الخاطئة</Text>
                      {(submitResult?.wrongQuestions || feedback?.wrongQuestions || []).map((wq, idx) => (
                        <View key={wq.questionId} style={styles.wrongQuestionCard}>
                          <View style={styles.questionNumberBadge}>
                            <Text style={styles.questionNumberText}>{idx + 1}</Text>
                          </View>
                          {wq.questionText && (
                            <Text style={styles.wrongQuestionText}>{wq.questionText}</Text>
                          )}
                          {wq.questionImage && (
                            <TouchableOpacity onPress={() => openImageModal(wq.questionImage!)}>
                              <Image source={{ uri: wq.questionImage }} style={styles.questionImage} />
                            </TouchableOpacity>
                          )}
                          <View style={styles.answerComparison}>
                            <View style={styles.yourAnswerBox}>
                              <MaterialIcons name="close" size={20} color="#DC2626" />
                              <Text style={styles.answerLabel}>إجابتك:</Text>
                              <Text style={styles.yourAnswerText}>{wq.yourChoice?.text || 'لم تجب'}</Text>
                            </View>
                            <View style={styles.correctAnswerBox}>
                              <MaterialIcons name="check-circle" size={20} color="#16A34A" />
                              <Text style={styles.answerLabel}>الإجابة الصحيحة:</Text>
                              <Text style={styles.correctAnswerText}>{wq.correctChoice?.text}</Text>
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            ) : (
              /* Questions view */
              questions.length > 0 && (
                <>
                  {/* Progress bar */}
                  <View style={styles.progressContainer}>
                    {currentAttempt && remainingSeconds !== null && remainingSeconds > 0 && (
                      <View style={[styles.timerBox, remainingSeconds < 300 && styles.timerBoxWarning]}>
                        <Text style={styles.timerLabel}>الوقت المتبقي</Text>
                        <Text style={[styles.timerText, remainingSeconds < 300 && styles.timerTextWarning]}>
                          {formatTime(remainingSeconds)}
                        </Text>
                        {remainingSeconds < 300 && (
                          <Text style={styles.timerWarning}>⚠️ الوقت على وشك الانتهاء!</Text>
                        )}
                      </View>
                    )}
                    <View style={styles.progressInfo}>
                      <Text style={styles.progressText}>
                        التقدم: {Object.keys(studentAnswers).length} من {questions.length}
                      </Text>
                      <Text style={styles.progressText}>السؤال {currentQuestionIndex + 1}</Text>
                    </View>
                    <View style={styles.progressBar}>
                      <View
                        style={[
                          styles.progressBarFill,
                          { width: `${(Object.keys(studentAnswers).length / questions.length) * 100}%` },
                        ]}
                      />
                    </View>
                    <TouchableOpacity
                      style={styles.paginationToggle}
                      onPress={() => setShowPagination(!showPagination)}
                    >
                      <Text style={styles.paginationToggleText}>
                        {showPagination ? 'إخفاء' : 'عرض'} التنقل السريع
                      </Text>
                    </TouchableOpacity>
                    {showPagination && (
                      <View style={styles.paginationContainer}>
                        {questions.map((question, index) => {
                          const isAnswered = studentAnswers[question.id];
                          const isCurrent = currentQuestionIndex === index;
                          return (
                            <TouchableOpacity
                              key={index}
                              style={[
                                styles.paginationButton,
                                isCurrent && styles.paginationButtonActive,
                                isAnswered && !isCurrent && styles.paginationButtonAnswered,
                              ]}
                              onPress={() => goToQuestion(index)}
                            >
                              <Text
                                style={[
                                  styles.paginationButtonText,
                                  isCurrent && styles.paginationButtonTextActive,
                                  isAnswered && !isCurrent && styles.paginationButtonTextAnswered,
                                ]}
                              >
                                {index + 1}
                              </Text>
                              {isAnswered && !isCurrent && (
                                <View style={styles.answeredIndicator} />
                              )}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>

                  {/* Current question */}
                  <View style={styles.questionCard}>
                    <Text style={styles.questionNumber}>
                      {currentQuestionIndex + 1}. {questions[currentQuestionIndex].text}
                    </Text>
                    {questions[currentQuestionIndex].image && (
                      <TouchableOpacity
                        onPress={() => openImageModal(questions[currentQuestionIndex].image!)}
                      >
                        <Image
                          source={{ uri: questions[currentQuestionIndex].image }}
                          style={styles.questionImage}
                        />
                      </TouchableOpacity>
                    )}
                    {questions[currentQuestionIndex].choices && questions[currentQuestionIndex].choices!.length > 0 && (
                      <View style={styles.choicesContainer}>
                        {questions[currentQuestionIndex].choices!.map((choice, cidx) => {
                          const isSelected = studentAnswers[questions[currentQuestionIndex].id] === choice.id;
                          return (
                            <TouchableOpacity
                              key={choice.id}
                              style={[styles.choiceButton, isSelected && styles.choiceButtonSelected]}
                              onPress={() => handleStudentChoice(questions[currentQuestionIndex].id, choice.id)}
                              disabled={!!submitResult}
                            >
                              <View style={[styles.choiceRadio, isSelected && styles.choiceRadioSelected]}>
                                {isSelected && <View style={styles.choiceRadioInner} />}
                              </View>
                              <Text style={[styles.choiceText, isSelected && styles.choiceTextSelected]}>
                                {String.fromCharCode(65 + cidx)}. {choice.text}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>

                  {/* Navigation buttons */}
                  <View style={styles.navigationContainer}>
                    <TouchableOpacity
                      style={[styles.navButton, currentQuestionIndex === 0 && styles.navButtonDisabled]}
                      onPress={goToPreviousQuestion}
                      disabled={currentQuestionIndex === 0}
                    >
                      <MaterialIcons name="arrow-forward" size={20} color={currentQuestionIndex === 0 ? '#9CA3AF' : '#1E88E5'} />
                      <Text style={[styles.navButtonText, currentQuestionIndex === 0 && styles.navButtonTextDisabled]}>
                        السابق
                      </Text>
                    </TouchableOpacity>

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
                            <Text style={styles.submitButtonText}>تسليم الواجب</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={[
                        styles.navButton,
                        currentQuestionIndex === questions.length - 1 && styles.navButtonDisabled,
                      ]}
                      onPress={goToNextQuestion}
                      disabled={currentQuestionIndex === questions.length - 1}
                    >
                      <Text style={[styles.navButtonText, currentQuestionIndex === questions.length - 1 && styles.navButtonTextDisabled]}>
                        التالي
                      </Text>
                      <MaterialIcons
                        name="arrow-back"
                        size={20}
                        color={currentQuestionIndex === questions.length - 1 ? '#9CA3AF' : '#1E88E5'}
                      />
                    </TouchableOpacity>
                  </View>
                </>
              )
            )}
          </>
        )}

        {/* Teacher/Admin view */}
        {(isTeacher || isAdmin) && (
          <View style={styles.teacherContainer}>
            {questions.length > 0 ? (
              questions.map((q, idx) => (
                <View key={q.id} style={styles.teacherQuestionCard}>
                  <View style={styles.teacherQuestionHeader}>
                    <Text style={styles.teacherQuestionNumber}>
                      {idx + 1}. {q.text || 'سؤال بصورة'}
                    </Text>
                  </View>
                  {q.image && (
                    <TouchableOpacity onPress={() => openImageModal(q.image!)}>
                      <Image source={{ uri: q.image }} style={styles.questionImage} />
                    </TouchableOpacity>
                  )}
                  {q.choices && q.choices.length > 0 && (
                    <View style={styles.teacherChoicesContainer}>
                      {q.choices.map((choice, cidx) => (
                        <View
                          key={choice.id}
                          style={[
                            styles.teacherChoiceItem,
                            choice.is_correct && styles.teacherChoiceItemCorrect,
                          ]}
                        >
                          <MaterialIcons
                            name={choice.is_correct ? 'check-circle' : 'radio-button-unchecked'}
                            size={20}
                            color={choice.is_correct ? '#16A34A' : '#9CA3AF'}
                          />
                          <Text
                            style={[
                              styles.teacherChoiceText,
                              choice.is_correct && styles.teacherChoiceTextCorrect,
                            ]}
                          >
                            {String.fromCharCode(65 + cidx)}. {choice.text}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ))
            ) : (
              <View style={styles.emptyState}>
                <MaterialIcons name="quiz" size={64} color="#9CA3AF" />
                <Text style={styles.emptyText}>لا توجد أسئلة</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Image Modal */}
      <Modal visible={imageModalVisible} transparent animationType="fade" onRequestClose={closeImageModal}>
        <TouchableOpacity style={styles.imageModalOverlay} activeOpacity={1} onPress={closeImageModal}>
          <View style={styles.imageModalContent}>
            {modalImageUri && <Image source={{ uri: modalImageUri }} style={styles.modalImage} contentFit="contain" />}
            <TouchableOpacity style={styles.imageModalClose} onPress={closeImageModal}>
              <MaterialIcons name="close" size={32} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

// ==================== Styles ====================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#F5F7FA',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    color: '#EF4444',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#1E88E5',
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: {
    marginRight: 12,
    padding: 8,
  },
  headerTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  statusTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
    marginTop: 16,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  statusText: {
    fontSize: 16,
    color: '#64748B',
    marginTop: 8,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  dateText: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
    paddingHorizontal: 32,
    paddingVertical: 16,
    backgroundColor: '#10B981',
    borderRadius: 12,
    gap: 8,
  },
  startButtonDisabled: {
    opacity: 0.6,
  },
  startButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  historyContainer: {
    marginTop: 24,
    width: '100%',
    maxWidth: 400,
  },
  historyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 12,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  historyItem: {
    padding: 12,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    marginBottom: 8,
  },
  historyText: {
    fontSize: 14,
    color: '#475569',
    fontFamily: Fonts?.arabic || undefined,
  },
  progressContainer: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    margin: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  timerBox: {
    padding: 16,
    backgroundColor: '#E0F2FE',
    borderRadius: 12,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#0EA5E9',
  },
  timerBoxWarning: {
    backgroundColor: '#FEE2E2',
    borderColor: '#EF4444',
  },
  timerLabel: {
    fontSize: 14,
    color: '#64748B',
    marginBottom: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  timerText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#0EA5E9',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  timerTextWarning: {
    color: '#EF4444',
  },
  timerWarning: {
    fontSize: 12,
    color: '#EF4444',
    marginTop: 4,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  progressInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  progressText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1E293B',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  progressBar: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#1E88E5',
    borderRadius: 4,
  },
  paginationToggle: {
    padding: 8,
    alignItems: 'center',
  },
  paginationToggleText: {
    fontSize: 14,
    color: '#1E88E5',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  paginationContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  paginationButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  paginationButtonActive: {
    backgroundColor: '#1E88E5',
    borderColor: '#1E88E5',
  },
  paginationButtonAnswered: {
    backgroundColor: '#D1FAE5',
    borderColor: '#10B981',
  },
  paginationButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  paginationButtonTextActive: {
    color: '#FFFFFF',
  },
  paginationButtonTextAnswered: {
    color: '#10B981',
  },
  answeredIndicator: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  questionCard: {
    padding: 20,
    backgroundColor: '#FFFFFF',
    margin: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  questionNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 16,
    lineHeight: 28,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  questionImage: {
    width: '100%',
    height: 300,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: '#F1F5F9',
  },
  choicesContainer: {
    gap: 12,
  },
  choiceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E2E8F0',
  },
  choiceButtonSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#1E88E5',
  },
  choiceRadio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  choiceRadioSelected: {
    borderColor: '#1E88E5',
  },
  choiceRadioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#1E88E5',
  },
  choiceText: {
    flex: 1,
    fontSize: 16,
    color: '#475569',
    fontFamily: Fonts?.arabic || undefined,
  },
  choiceTextSelected: {
    color: '#1E88E5',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  navigationContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    gap: 12,
  },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#1E88E5',
    gap: 8,
  },
  navButtonDisabled: {
    opacity: 0.5,
    borderColor: '#E2E8F0',
  },
  navButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1E88E5',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  navButtonTextDisabled: {
    color: '#9CA3AF',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#10B981',
    borderRadius: 12,
    gap: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultContainer: {
    padding: 16,
  },
  resultCard: {
    padding: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  resultTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#10B981',
    marginTop: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultGrade: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#1E293B',
    marginTop: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultPercentage: {
    fontSize: 20,
    color: '#64748B',
    marginTop: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  wrongCount: {
    fontSize: 16,
    color: '#F59E0B',
    marginTop: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  wrongQuestionsContainer: {
    marginTop: 24,
    width: '100%',
  },
  wrongQuestionsTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#F59E0B',
    marginBottom: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  wrongQuestionCard: {
    padding: 16,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: '#FCD34D',
  },
  questionNumberBadge: {
    position: 'absolute',
    top: -10,
    right: -10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F59E0B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  questionNumberText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  wrongQuestionText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#92400E',
    marginBottom: 12,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  answerComparison: {
    gap: 12,
    marginTop: 12,
  },
  yourAnswerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#FCA5A5',
    gap: 8,
  },
  correctAnswerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#D1FAE5',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#86EFAC',
    gap: 8,
  },
  answerLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  yourAnswerText: {
    flex: 1,
    fontSize: 16,
    color: '#DC2626',
    fontFamily: Fonts?.arabic || undefined,
  },
  correctAnswerText: {
    flex: 1,
    fontSize: 16,
    color: '#16A34A',
    fontFamily: Fonts?.arabic || undefined,
  },
  teacherContainer: {
    padding: 16,
  },
  teacherQuestionCard: {
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  teacherQuestionHeader: {
    marginBottom: 16,
  },
  teacherQuestionNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  teacherChoicesContainer: {
    gap: 12,
  },
  teacherChoiceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    gap: 12,
  },
  teacherChoiceItemCorrect: {
    backgroundColor: '#D1FAE5',
  },
  teacherChoiceText: {
    flex: 1,
    fontSize: 16,
    color: '#475569',
    fontFamily: Fonts?.arabic || undefined,
  },
  teacherChoiceTextCorrect: {
    color: '#16A34A',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 18,
    color: '#9CA3AF',
    marginTop: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageModalContent: {
    width: SCREEN_WIDTH - 40,
    height: '80%',
    position: 'relative',
  },
  modalImage: {
    width: '100%',
    height: '100%',
  },
  imageModalClose: {
    position: 'absolute',
    top: 20,
    right: 20,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});




























