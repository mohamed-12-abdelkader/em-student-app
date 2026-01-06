import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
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

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ==================== Interfaces ====================
interface QuestionImage {
  id: number;
  image_url: string;
  order_index: number;
}

interface QuestionOption {
  id: number;
  option_text: string;
  option_letter: 'a' | 'b' | 'c' | 'd';
  order_index: number;
}

interface Question {
  id: number;
  assignment_id: number;
  question_type: 'text' | 'image';
  question_text: string | null;
  order_index: number;
  options: QuestionOption[];
  images: QuestionImage[];
  created_at?: string;
  updated_at?: string;
}

interface QuestionsResponse {
  success: boolean;
  assignment_id: number;
  questions: Question[];
  total: number;
  has_submitted: boolean;
}

interface SubmitAnswer {
  question_id: number;
  option_id: number;
}

interface SubmitRequest {
  answers: SubmitAnswer[];
}

interface Submission {
  id: number;
  assignment_id: number;
  total_questions: number;
  correct_answers: number;
  wrong_answers: number;
  score: string | number;
  submitted_at: string;
  answers?: SubmissionAnswer[];
}

interface SubmitResponse {
  success: boolean;
  message: string;
  submission: Submission;
}

interface SubmissionAnswer {
  question_id: number;
  question_type: 'text' | 'image';
  question_text: string | null;
  order_index: number;
  options: QuestionOption[];
  images: QuestionImage[];
  student_option_id: number;
  student_answer: 'a' | 'b' | 'c' | 'd';
  student_option: QuestionOption;
  correct_option_id: number;
  correct_answer: 'a' | 'b' | 'c' | 'd';
  correct_option: QuestionOption;
  is_correct: boolean;
  error?: {
    message: string;
    your_option_id: number;
    your_answer: 'a' | 'b' | 'c' | 'd';
    your_option_text: string;
    correct_option_id: number;
    correct_answer: 'a' | 'b' | 'c' | 'd';
    correct_option_text: string;
  };
}

interface SubmissionResponse {
  success: boolean;
  submission: Submission;
}

interface ReviewWrongAnswer {
  question_id: number;
  question_type: 'text' | 'image';
  question_text: string | null;
  images: QuestionImage[];
  options: QuestionOption[];
  student_option: QuestionOption;
  correct_option: QuestionOption;
}

interface ReviewData {
  wrong_count: number;
  wrong_answers: ReviewWrongAnswer[];
}

// ==================== Helper Functions ====================
const getOptionLabel = (option: 'a' | 'b' | 'c' | 'd'): string => {
  const labels: Record<'a' | 'b' | 'c' | 'd', string> = {
    a: 'أ',
    b: 'ب',
    c: 'ج',
    d: 'د',
  };
  return labels[option];
};

// Sort options by order_index
const getSortedOptions = (options: QuestionOption[]): QuestionOption[] => {
  return [...options].sort((a, b) => a.order_index - b.order_index);
};

const formatDate = (dateString: string): string => {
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

export default function PackageAssignmentScreen() {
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
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [studentAnswers, setStudentAnswers] = useState<Record<number, number>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showPagination, setShowPagination] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submission, setSubmission] = useState<SubmissionResponse['submission'] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [imageModalVisible, setImageModalVisible] = useState(false);
  const [modalImageUri, setModalImageUri] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'questions' | 'results'>('questions');
  const [resultModalVisible, setResultModalVisible] = useState(false);
  const [submitResult, setSubmitResult] = useState<SubmitResponse | null>(null);
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [errorDetails, setErrorDetails] = useState<{
    message: string;
    status?: number;
    data?: any;
  } | null>(null);
  const [reviewData, setReviewData] = useState<ReviewData | null>(null);

  // ==================== Functions ====================
  const fetchResult = useCallback(async () => {
    if (!assignmentId) return;

    try {
      const { data } = await baseUrl.get<{
        success: boolean;
        assignment_id: number;
        has_submitted: boolean;
        submission: Submission;
        review: ReviewData;
      }>(`/api/student/assignments/${assignmentId}/result`);

      if (data.submission) {
        setSubmission(data.submission);
        setViewMode('results');
      }

      if (data.review) {
        setReviewData(data.review);
      }

      setHasSubmitted(data.has_submitted ?? false);
    } catch (err) {
      console.error('Error fetching review data:', err);
    }
  }, [assignmentId]);

  const fetchQuestions = useCallback(async () => {
    if (!assignmentId) return;

    try {
      setLoading(true);
      setError(null);

      const { data } = await baseUrl.get<QuestionsResponse>(`api/student/assignments/${assignmentId}/questions`);

      setQuestions(data.questions || []);
      setHasSubmitted(data.has_submitted || false);

      // If already submitted, fetch submission details
      if (data.has_submitted) {
        await fetchResult();
      }
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل أسئلة الواجب';
      setError(errorMessage);
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [assignmentId, fetchResult]);

  const fetchSubmission = useCallback(async () => {
    await fetchResult();
  }, [fetchResult]);

  useEffect(() => {
    if (assignmentId) {
      fetchQuestions();
    }
  }, [assignmentId, fetchQuestions]);

  const handleAnswerSelect = (questionId: number, optionId: number) => {
    if (hasSubmitted || submission) return;
    setStudentAnswers((prev) => ({ ...prev, [questionId]: optionId }));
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

  const handleSubmit = async () => {
    if (!assignmentId) return;

    // Validate that all questions are answered
    if (Object.keys(studentAnswers).length !== questions.length) {
      Alert.alert('تنبيه', `يجب الإجابة على جميع الأسئلة (${questions.length} سؤال)`);
      return;
    }

    // Validate that all option_ids are valid
    const invalidAnswers = questions.filter((q) => {
      const answerOptionId = studentAnswers[q.id];
      return !answerOptionId || answerOptionId <= 0;
    });

    if (invalidAnswers.length > 0) {
      Alert.alert('خطأ', 'يوجد إجابات غير صحيحة. يرجى المحاولة مرة أخرى.');
      return;
    }

    setSubmitLoading(true);
    try {
      // Build answers array sorted by question order_index
      const answers: SubmitAnswer[] = questions
        .sort((a, b) => a.order_index - b.order_index)
        .map((question) => {
          const optionId = studentAnswers[question.id];
          if (!optionId) {
            throw new Error(`Missing answer for question ${question.id}`);
          }
          return {
            question_id: Number(question.id), // ✅ Ensure it's a number
            option_id: Number(optionId), // ✅ Ensure it's a number
          };
        });

      // Log the request body for debugging
      console.log('=== SUBMITTING ASSIGNMENT ===');
      console.log('Assignment ID:', assignmentId);
      console.log('Request Body:', JSON.stringify({ answers }, null, 2));

      const response = await baseUrl.post<SubmitResponse>(`/api/student/assignments/${assignmentId}/submit`, {
        answers,
      } as SubmitRequest);

      // Log the response
      console.log('=== RESPONSE SUCCESS ===');
      console.log('Status:', response.status);
      console.log('Response Data:', JSON.stringify(response.data, null, 2));

      // Store the result and show modal
      setSubmitResult(response.data);
      setHasSubmitted(true);
      setResultModalVisible(true);
      
      // Fetch submission details for the results view
      await fetchSubmission();
    } catch (err: any) {
      // Log detailed error information
      console.log('=== ERROR RESPONSE ===');
      console.log('Error Object:', err);
      console.log('Error Response:', err.response);
      console.log('Error Status:', err.response?.status);
      console.log('Error Data:', JSON.stringify(err.response?.data, null, 2));
      console.log('Error Message:', err.response?.data?.message);
      console.log('Full Error:', JSON.stringify(err, null, 2));

      // Show detailed error in modal
      const errorStatus = err.response?.status;
      const errorData = err.response?.data;
      const errorMessage = errorData?.message || errorData?.error || 'حدث خطأ أثناء تسليم الواجب';

      setErrorDetails({
        message: errorMessage,
        status: errorStatus,
        data: errorData,
      });
      setErrorModalVisible(true);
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
    await fetchQuestions();
    setRefreshing(false);
  }, [fetchQuestions]);

  // ==================== Render Functions ====================
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#1E88E5" />
          <Text style={styles.loadingText}>جاري تحميل أسئلة الواجب...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <MaterialIcons name="error-outline" size={64} color="#EF4444" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchQuestions}>
            <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (questions.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <MaterialIcons name="quiz" size={64} color="#9CA3AF" />
          <Text style={styles.errorText}>لا توجد أسئلة متاحة</Text>
        </View>
      </SafeAreaView>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  const allAnswered = Object.keys(studentAnswers).length === questions.length;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <MaterialIcons name="arrow-back" size={24} color="#1E88E5" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>الواجب</Text>
          {hasSubmitted && (
            <TouchableOpacity
              style={styles.resultsButton}
              onPress={() => setViewMode(viewMode === 'questions' ? 'results' : 'questions')}
            >
              <Text style={styles.resultsButtonText}>
                {viewMode === 'questions' ? 'عرض النتيجة' : 'عرض الأسئلة'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Results View */}
        {viewMode === 'results' && submission && (
          <View style={styles.resultsContainer}>
            <View style={styles.resultCard}>
              <MaterialIcons name="emoji-events" size={48} color="#10B981" />
              <Text style={styles.resultTitle}>نتيجتك النهائية</Text>
              <Text style={styles.resultScore}>
                {submission.correct_answers} / {submission.total_questions}
              </Text>
              <Text style={styles.resultPercentage}>
                ({submission.score}%)
              </Text>
              <View style={styles.resultStats}>
                <View style={styles.statItem}>
                  <MaterialIcons name="check-circle" size={24} color="#10B981" />
                  <Text style={styles.statText}>صحيح: {submission.correct_answers}</Text>
                </View>
                <View style={styles.statItem}>
                  <MaterialIcons name="cancel" size={24} color="#EF4444" />
                  <Text style={styles.statText}>خاطئ: {submission.wrong_answers}</Text>
                </View>
              </View>
              <Text style={styles.submittedAt}>تم التسليم: {formatDate(submission.submitted_at)}</Text>
            </View>

            {reviewData && (
              <View style={styles.reviewContainer}>
                <Text style={styles.reviewTitle}>ملاحظات المراجعة</Text>
                <Text style={styles.reviewSummary}>
                  عدد الأخطاء بحسب المراجعة: {reviewData.wrong_count}
                </Text>
                {reviewData.wrong_answers.length === 0 ? (
                  <Text style={styles.reviewEmptyText}>لا توجد أخطاء إضافية حسب المراجعة.</Text>
                ) : (
                  reviewData.wrong_answers.map((answer) => (
                    <View key={`${answer.question_id}-${answer.student_option.id}`} style={styles.reviewWrongCard}>
                      <Text style={styles.reviewQuestionText}>
                        {answer.question_text || 'سؤال بصورة'}
                      </Text>
                      {answer.question_type === 'image' && answer.images && answer.images.length > 0 && (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          style={styles.reviewQuestionImagesContainer}
                        >
                          {answer.images.map((img) => (
                            <View key={img.id} style={styles.reviewImageWrapper}>
                              <Image source={{ uri: img.image_url }} style={styles.reviewQuestionImage} contentFit="cover" />
                            </View>
                          ))}
                        </ScrollView>
                      )}
                      <View style={styles.reviewOptionRow}>
                        <Text style={styles.reviewOptionLabel}>إجابتك</Text>
                        <Text style={styles.reviewOptionText}>
                          {getOptionLabel(answer.student_option.option_letter)}. {answer.student_option.option_text}
                        </Text>
                      </View>
                      <View style={styles.reviewOptionRow}>
                        <Text style={styles.reviewOptionLabel}>الإجابة الصحيحة</Text>
                        <Text style={styles.reviewOptionText}>
                          {getOptionLabel(answer.correct_option.option_letter)}. {answer.correct_option.option_text}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* Answers Review */}
            {submission.answers && submission.answers.length > 0 && (
              <View style={styles.answersReviewContainer}>
                <Text style={styles.answersReviewTitle}>مراجعة الإجابات</Text>
                {submission.answers.map((answer, index) => (
                  <View
                    key={answer.question_id}
                    style={[
                      styles.answerCard,
                      answer.is_correct ? styles.answerCardCorrect : styles.answerCardWrong,
                    ]}
                  >
                    <View style={styles.answerCardHeader}>
                      <View style={styles.questionNumberBadge}>
                        <Text style={styles.questionNumberText}>{index + 1}</Text>
                      </View>
                      {answer.is_correct ? (
                        <MaterialIcons name="check-circle" size={24} color="#10B981" />
                      ) : (
                        <MaterialIcons name="cancel" size={24} color="#EF4444" />
                      )}
                    </View>

                    {/* Question Text or Images */}
                    {answer.question_type === 'text' && answer.question_text && (
                      <Text style={styles.questionText}>{answer.question_text}</Text>
                    )}
                    {answer.question_type === 'image' && answer.images && answer.images.length > 0 && (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.questionImagesContainer}>
                        {answer.images.map((img) => (
                          <TouchableOpacity
                            key={img.id}
                            onPress={() => openImageModal(img.image_url)}
                            style={styles.questionImageWrapper}
                          >
                            <Image source={{ uri: img.image_url }} style={styles.questionImage} contentFit="cover" />
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    )}

                    {/* Options */}
                    <View style={styles.optionsContainer}>
                      {getSortedOptions(answer.options).map((option) => {
                        const isStudentAnswer = answer.student_option_id === option.id;
                        const isCorrectAnswer = answer.correct_option_id === option.id;
                        const isWrong = !answer.is_correct && isStudentAnswer;

                        return (
                          <View
                            key={option.id}
                            style={[
                              styles.optionItem,
                              isCorrectAnswer && styles.optionItemCorrect,
                              isWrong && styles.optionItemWrong,
                            ]}
                          >
                            <View style={styles.optionHeader}>
                              <Text style={styles.optionLabel}>{getOptionLabel(option.option_letter)}</Text>
                              {isCorrectAnswer && <MaterialIcons name="check-circle" size={20} color="#10B981" />}
                              {isWrong && <MaterialIcons name="cancel" size={20} color="#EF4444" />}
                            </View>
                            <Text style={styles.optionText}>{option.option_text}</Text>
                          </View>
                        );
                      })}
                    </View>

                    {/* Error Details */}
                    {answer.error && (
                      <View style={styles.errorDetails}>
                        <Text style={styles.errorMessage}>{answer.error.message}</Text>
                        <View style={styles.errorComparison}>
                          <View style={styles.errorBox}>
                            <Text style={styles.errorLabel}>إجابتك:</Text>
                            <Text style={styles.errorValue}>{answer.error.your_option_text}</Text>
                          </View>
                          <View style={styles.errorBox}>
                            <Text style={styles.errorLabel}>الإجابة الصحيحة:</Text>
                            <Text style={styles.errorValue}>{answer.error.correct_option_text}</Text>
                          </View>
                        </View>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Questions View */}
        {viewMode === 'questions' && (
          <>
            {/* Progress Bar */}
            <View style={styles.progressContainer}>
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
                        <Text
                          style={[
                            styles.paginationButtonText,
                            isCurrent && styles.paginationButtonTextActive,
                            isAnswered && !isCurrent && styles.paginationButtonTextAnswered,
                          ]}
                        >
                          {index + 1}
                        </Text>
                        {isAnswered && !isCurrent && <View style={styles.answeredIndicator} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Current Question */}
            <View style={styles.questionCard}>
              <Text style={styles.questionNumber}>
                {currentQuestionIndex + 1}. {currentQuestion.question_text || 'سؤال بصورة'}
              </Text>

              {/* Question Images */}
              {currentQuestion.images && currentQuestion.images.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.questionImagesContainer}>
                  {currentQuestion.images.map((img) => (
                    <TouchableOpacity
                      key={img.id}
                      onPress={() => openImageModal(img.image_url)}
                      style={styles.questionImageWrapper}
                    >
                      <Image source={{ uri: img.image_url }} style={styles.questionImage} contentFit="cover" />
                      <View style={styles.imageOverlay}>
                        <MaterialIcons name="zoom-in" size={24} color="#FFFFFF" />
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {/* Options */}
              <View style={styles.choicesContainer}>
                {getSortedOptions(currentQuestion.options).map((option) => {
                  const isSelected = studentAnswers[currentQuestion.id] === option.id;

                  return (
                    <TouchableOpacity
                      key={option.id}
                      style={[styles.choiceButton, isSelected && styles.choiceButtonSelected]}
                      onPress={() => handleAnswerSelect(currentQuestion.id, option.id)}
                      disabled={hasSubmitted || !!submission}
                    >
                      <View style={[styles.choiceRadio, isSelected && styles.choiceRadioSelected]}>
                        {isSelected && <View style={styles.choiceRadioInner} />}
                      </View>
                      <Text style={[styles.choiceText, isSelected && styles.choiceTextSelected]}>
                        {getOptionLabel(option.option_letter)}. {option.option_text}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Navigation Buttons */}
            <View style={styles.navigationContainer}>
              <TouchableOpacity
                style={[styles.navButton, currentQuestionIndex === 0 && styles.navButtonDisabled]}
                onPress={goToPreviousQuestion}
                disabled={currentQuestionIndex === 0}
              >
                <MaterialIcons
                  name="arrow-forward"
                  size={20}
                  color={currentQuestionIndex === 0 ? '#9CA3AF' : '#1E88E5'}
                />
                <Text style={[styles.navButtonText, currentQuestionIndex === 0 && styles.navButtonTextDisabled]}>
                  السابق
                </Text>
              </TouchableOpacity>

              {allAnswered && !hasSubmitted && !submission && (
                <TouchableOpacity
                  style={[styles.submitButton, submitLoading && styles.submitButtonDisabled]}
                  onPress={handleSubmit}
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
                style={[styles.navButton, currentQuestionIndex === questions.length - 1 && styles.navButtonDisabled]}
                onPress={goToNextQuestion}
                disabled={currentQuestionIndex === questions.length - 1}
              >
                <Text
                  style={[
                    styles.navButtonText,
                    currentQuestionIndex === questions.length - 1 && styles.navButtonTextDisabled,
                  ]}
                >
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
        )}
      </ScrollView>

      {/* Image Modal */}
      <Modal
        visible={imageModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeImageModal}
      >
        <TouchableOpacity style={styles.imageModalOverlay} activeOpacity={1} onPress={closeImageModal}>
          <View style={styles.imageModalContent}>
            {modalImageUri && (
              <Image source={{ uri: modalImageUri }} style={styles.modalImage} contentFit="contain" />
            )}
            <TouchableOpacity style={styles.imageModalClose} onPress={closeImageModal}>
              <MaterialIcons name="close" size={32} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Result Modal */}
      <Modal
        visible={resultModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setResultModalVisible(false)}
      >
        <View style={styles.resultModalOverlay}>
          <View style={styles.resultModalContent}>
            <View style={styles.resultModalHeader}>
              <MaterialIcons name="emoji-events" size={48} color="#10B981" />
              <Text style={styles.resultModalTitle}>تم التسليم بنجاح!</Text>
            </View>

            {submitResult && (
              <View style={styles.resultModalBody}>
                <Text style={styles.resultModalMessage}>{submitResult.message || 'تم تسليم الواجب بنجاح'}</Text>
                
                <View style={styles.resultModalStats}>
                  <View style={styles.resultModalStatItem}>
                    <Text style={styles.resultModalStatLabel}>الدرجة</Text>
                    <Text style={styles.resultModalStatValue}>
                      {submitResult.submission.correct_answers} / {submitResult.submission.total_questions}
                    </Text>
                  </View>
                  <View style={styles.resultModalStatItem}>
                    <Text style={styles.resultModalStatLabel}>النسبة</Text>
                    <Text style={styles.resultModalStatValue}>
                      {typeof submitResult.submission.score === 'string' 
                        ? submitResult.submission.score 
                        : `${submitResult.submission.score}%`}
                    </Text>
                  </View>
                </View>

                <View style={styles.resultModalDetails}>
                  <View style={styles.resultModalDetailRow}>
                    <MaterialIcons name="check-circle" size={20} color="#10B981" />
                    <Text style={styles.resultModalDetailText}>
                      الإجابات الصحيحة: {submitResult.submission.correct_answers}
                    </Text>
                  </View>
                  <View style={styles.resultModalDetailRow}>
                    <MaterialIcons name="cancel" size={20} color="#EF4444" />
                    <Text style={styles.resultModalDetailText}>
                      الإجابات الخاطئة: {submitResult.submission.wrong_answers}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            <TouchableOpacity
              style={styles.resultModalButton}
              onPress={() => {
                setResultModalVisible(false);
                setViewMode('results');
              }}
            >
              <Text style={styles.resultModalButtonText}>عرض التفاصيل</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Error Modal */}
      <Modal
        visible={errorModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setErrorModalVisible(false)}
      >
        <View style={styles.errorModalOverlay}>
          <View style={styles.errorModalContent}>
            <View style={styles.errorModalHeader}>
              <MaterialIcons name="error-outline" size={48} color="#EF4444" />
              <Text style={styles.errorModalTitle}>خطأ في التسليم</Text>
            </View>

            {errorDetails && (
              <ScrollView style={styles.errorModalBody} showsVerticalScrollIndicator={true}>
                <View style={styles.errorModalSection}>
                  <Text style={styles.errorModalSectionTitle}>الرسالة:</Text>
                  <Text style={styles.errorModalText}>{errorDetails.message}</Text>
                </View>

                {errorDetails.status && (
                  <View style={styles.errorModalSection}>
                    <Text style={styles.errorModalSectionTitle}>Status Code:</Text>
                    <Text style={styles.errorModalText}>{errorDetails.status}</Text>
                  </View>
                )}

                {errorDetails.data && (
                  <View style={styles.errorModalSection}>
                    <Text style={styles.errorModalSectionTitle}>Response Data:</Text>
                    <Text style={styles.errorModalCode}>
                      {JSON.stringify(errorDetails.data, null, 2)}
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}

            <View style={styles.errorModalFooter}>
              <TouchableOpacity
                style={styles.errorModalButton}
                onPress={() => {
                  setErrorModalVisible(false);
                  console.log('=== FULL ERROR IN CONSOLE ===');
                  console.log(JSON.stringify(errorDetails, null, 2));
                }}
              >
                <Text style={styles.errorModalButtonText}>إغلاق</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ==================== Styles ====================
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  container: {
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
  resultsButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#1E88E5',
    borderRadius: 8,
  },
  resultsButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || undefined,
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
  questionText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 16,
    lineHeight: 26,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  questionImagesContainer: {
    marginBottom: 16,
  },
  questionImageWrapper: {
    marginRight: 12,
    position: 'relative',
  },
  questionImage: {
    width: 300,
    height: 200,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  imageOverlay: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 20,
    padding: 10,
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
  resultsContainer: {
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
    marginBottom: 24,
  },
  reviewContainer: {
    marginBottom: 24,
    padding: 16,
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reviewTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  reviewSummary: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 12,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  reviewEmptyText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  reviewWrongCard: {
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  reviewQuestionText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 8,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  reviewOptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 6,
  },
  reviewOptionLabel: {
    fontSize: 13,
    color: '#475569',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  reviewOptionText: {
    flex: 1,
    fontSize: 14,
    color: '#1E293B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  reviewQuestionImagesContainer: {
    marginTop: 12,
    marginBottom: 8,
  },
  reviewImageWrapper: {
    marginRight: 12,
    borderRadius: 12,
    overflow: 'hidden',
    width: 180,
    height: 120,
    backgroundColor: '#E0E7FF',
  },
  reviewQuestionImage: {
    width: '100%',
    height: '100%',
  },
  resultTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#10B981',
    marginTop: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultScore: {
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
  resultStats: {
    flexDirection: 'row',
    gap: 24,
    marginTop: 24,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statText: {
    fontSize: 16,
    color: '#475569',
    fontFamily: Fonts?.arabic || undefined,
  },
  submittedAt: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  answersReviewContainer: {
    gap: 16,
  },
  answersReviewTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  answerCard: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  answerCardCorrect: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF4',
  },
  answerCardWrong: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  answerCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  questionNumberBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1E88E5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  questionNumberText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  optionsContainer: {
    gap: 8,
    marginTop: 12,
  },
  optionItem: {
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  optionItemCorrect: {
    backgroundColor: '#D1FAE5',
    borderColor: '#10B981',
  },
  optionItemWrong: {
    backgroundColor: '#FEE2E2',
    borderColor: '#EF4444',
  },
  optionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  optionLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  optionText: {
    fontSize: 15,
    color: '#475569',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorDetails: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  errorMessage: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#92400E',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  errorComparison: {
    flexDirection: 'row',
    gap: 12,
  },
  errorBox: {
    flex: 1,
    padding: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
  },
  errorLabel: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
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
  resultModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  resultModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    width: '100%',
    maxWidth: 400,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  resultModalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  resultModalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
    marginTop: 12,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultModalBody: {
    marginBottom: 20,
  },
  resultModalMessage: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  resultModalStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
    paddingVertical: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
  },
  resultModalStatItem: {
    alignItems: 'center',
  },
  resultModalStatLabel: {
    fontSize: 14,
    color: '#64748B',
    marginBottom: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  resultModalStatValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultModalDetails: {
    gap: 12,
  },
  resultModalDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultModalDetailText: {
    fontSize: 15,
    color: '#475569',
    fontFamily: Fonts?.arabic || undefined,
  },
  resultModalButton: {
    backgroundColor: '#1E88E5',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  resultModalButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  errorModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  errorModalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  errorModalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#EF4444',
    marginTop: 12,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  errorModalBody: {
    maxHeight: 400,
    marginBottom: 20,
  },
  errorModalSection: {
    marginBottom: 16,
  },
  errorModalSectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  errorModalText: {
    fontSize: 15,
    color: '#475569',
    lineHeight: 22,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorModalCode: {
    fontSize: 12,
    color: '#1E293B',
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 8,
    fontFamily: 'monospace',
    textAlign: 'left',
  },
  errorModalFooter: {
    marginTop: 10,
  },
  errorModalButton: {
    backgroundColor: '#EF4444',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  errorModalButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
});

