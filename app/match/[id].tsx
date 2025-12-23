import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

interface MatchQuestion {
  id: number;
  match_id: number;
  text: string;
  options: string[];
  correct_answer: string | null;
  image?: string | null;
  created_at: string;
  updated_at: string;
}

interface MatchDetails {
  id: number;
  league_id: number;
  name: string;
  description?: string;
  image_url?: string | null;
  is_visible: boolean;
  start_date: string;
  start_time: string;
  end_time: string;
  is_ended: boolean;
  created_at: string;
}

export default function MatchScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [questions, setQuestions] = useState<MatchQuestion[]>([]);
  const [matchDetails, setMatchDetails] = useState<MatchDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [showImageModal, setShowImageModal] = useState(false);
  const [modalImageUrl, setModalImageUrl] = useState<string>('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);
  const [submitting, setSubmitting] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [result, setResult] = useState<{
    score: number;
    total_questions: number;
    correct_answers: number;
    wrong_answers: number;
  } | null>(null);
  const [alreadyStarted, setAlreadyStarted] = useState(false);
  const [previousResult, setPreviousResult] = useState<{
    score: number;
    total_questions: number;
    correct_answers: number;
    wrong_answers: number;
    answers?: Array<{
      question_id: number;
      question_text?: string;
      options: string[];
      selected_answer: string;
      correct_answer: string;
      is_correct: boolean;
      points: number;
      image?: string | null;
    }>;
  } | null>(null);
  const [durationMinutes, setDurationMinutes] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [matchStartedAt, setMatchStartedAt] = useState<Date | null>(null);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenWidth(window.width);
    });
    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    if (id) {
      checkUserRole();
      fetchMatchDetails();
      startMatch();
    }
  }, [id]);

  useEffect(() => {
    if (durationMinutes && matchStartedAt && !alreadyStarted) {
      const interval = setInterval(() => {
        const now = new Date();
        const elapsed = Math.floor((now.getTime() - matchStartedAt.getTime()) / 1000);
        const totalSeconds = durationMinutes * 60;
        const remaining = Math.max(0, totalSeconds - elapsed);
        
        setRemainingSeconds(remaining);
        
        if (remaining === 0) {
          clearInterval(interval);
          Alert.alert('انتهى الوقت', 'انتهى وقت المباراة. يرجى تسليم الحل.');
        }
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [durationMinutes, matchStartedAt, alreadyStarted]);

  const checkUserRole = async () => {
    try {
      const userStr = await AsyncStorage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        setIsAdmin(user?.role === 'admin' || user?.role === 'teacher');
      }
    } catch (err) {
      console.error('Error checking user role:', err);
    }
  };

  const fetchMatchDetails = async () => {
    if (!id) return;
    
    try {
      const token = await AsyncStorage.getItem('token');
      const response = await baseUrl.get<MatchDetails>(`/api/leagues/matches/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      setMatchDetails(response.data);
    } catch (err: any) {
      console.error('Error fetching match details:', err);
    }
  };

  const startMatch = async () => {
    if (!id) return;
    
    try {
      setLoading(true);
      setError(null);
      const token = await AsyncStorage.getItem('token');
      
      const response = await baseUrl.post<{
        message: string;
        already_started?: boolean;
        match_id?: number;
        match_name?: string;
        duration_minutes?: number;
        questions?: Array<{
          id: number;
          text: string;
          options: string[];
          image?: string | null;
        }>;
        total_questions?: number;
        previous_result?: {
          score: number;
          total_questions: number;
          correct_answers: number;
          wrong_answers: number;
          answers?: Array<{
            question_id: number;
            question_text?: string;
            options: string[];
            selected_answer: string;
            correct_answer: string;
            is_correct: boolean;
            points: number;
            image?: string | null;
          }>;
        };
      }>(`/api/leagues/matches/${id}/start`, {}, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      // Check if already started (has previous_result)
      if (response.data.previous_result) {
        // Already started - show previous result
        setAlreadyStarted(true);
        setPreviousResult(response.data.previous_result);
        setQuestions([]);
        
        // Update match details if available
        if (response.data.match_name || response.data.match_id) {
          setMatchDetails(prev => prev || {
            id: response.data.match_id || parseInt(id || '0'),
            league_id: 0,
            name: response.data.match_name || 'المباراة',
            is_visible: true,
            start_date: '',
            start_time: '',
            end_time: '',
            is_ended: false,
            created_at: '',
          });
        }
      } else if (response.data.questions && Array.isArray(response.data.questions) && response.data.questions.length > 0) {
        // First time - start the match (already_started: false)
        setAlreadyStarted(false);
        setPreviousResult(null);
        
        // Convert questions to MatchQuestion format
        // Note: API returns questions without correct_answer for students
        const formattedQuestions: MatchQuestion[] = response.data.questions.map(q => ({
          id: q.id,
          match_id: response.data.match_id || parseInt(id || '0'),
          text: q.text,
          options: q.options,
          correct_answer: null, // Hidden for students
          image: q.image || null,
          created_at: '',
          updated_at: '',
        }));
        
        setQuestions(formattedQuestions);
        setDurationMinutes(response.data.duration_minutes || null);
        setMatchStartedAt(new Date());
        
        // Initialize timer
        if (response.data.duration_minutes) {
          setRemainingSeconds(response.data.duration_minutes * 60);
        }
        
        // Update match details if available
        if (response.data.match_name || response.data.match_id) {
          setMatchDetails(prev => prev || {
            id: response.data.match_id || parseInt(id || '0'),
            league_id: 0,
            name: response.data.match_name || 'المباراة',
            is_visible: true,
            start_date: '',
            start_time: '',
            end_time: '',
            is_ended: false,
            created_at: '',
          });
        }
      } else {
        // No questions returned or invalid response
        setError('لم يتم العثور على أسئلة للمباراة');
      }
    } catch (err: any) {
      console.error('Error starting match:', err);
      
      // Handle 409 Conflict - Already started
      if (err.response?.status === 409 && err.response?.data?.previous_result) {
        // Already started - show previous result from error response
        setAlreadyStarted(true);
        setPreviousResult(err.response.data.previous_result);
        setQuestions([]);
        
        // Update match details if available
        if (err.response.data.match_name || err.response.data.match_id) {
          setMatchDetails(prev => prev || {
            id: err.response.data.match_id || parseInt(id || '0'),
            league_id: 0,
            name: err.response.data.match_name || 'المباراة',
            is_visible: true,
            start_date: '',
            start_time: '',
            end_time: '',
            is_ended: false,
            created_at: '',
          });
        }
      } else if (err.response?.status === 404) {
        setError('المباراة غير موجودة');
      } else if (err.response?.status === 403) {
        setError('غير مصرح لك بالوصول إلى هذه المباراة');
      } else if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else {
        setError('حدث خطأ في بدء المباراة');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerSelect = (questionId: number, optionIndex: number) => {
    setSelectedAnswers(prev => ({
      ...prev,
      [questionId]: optionIndex
    }));
  };

  const handleImagePress = (imageUrl: string) => {
    setModalImageUrl(imageUrl);
    setShowImageModal(true);
  };

  const getOptionLetter = (index: number) => {
    const letters = ['أ', 'ب', 'ج', 'د'];
    return letters[index] || '';
  };

  const getOptionLetterEnglish = (index: number) => {
    const letters = ['A', 'B', 'C', 'D'];
    return letters[index] || '';
  };

  const isAllQuestionsAnswered = () => {
    return questions.length > 0 && questions.every(q => selectedAnswers[q.id] !== undefined);
  };

  const handleSubmit = async () => {
    if (!id || !isAllQuestionsAnswered()) return;

    try {
      setSubmitting(true);
      const token = await AsyncStorage.getItem('token');

      // Prepare answers array
      const answers = questions.map(q => ({
        question_id: q.id,
        selected_answer: getOptionLetterEnglish(selectedAnswers[q.id])
      }));

      const response = await baseUrl.post<{
        message: string;
        result: {
          score: number;
          total_questions: number;
          correct_answers: number;
          wrong_answers: number;
        };
      }>(`/api/leagues/matches/${id}/solve`, {
        answers
      }, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      setResult(response.data.result);
      setShowResultModal(true);
    } catch (err: any) {
      console.error('Error submitting answers:', err);
      Alert.alert(
        'خطأ',
        err?.response?.data?.message || 'فشل في تسليم الحل. يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const goToQuestion = (index: number) => {
    if (index >= 0 && index < questions.length) {
      setCurrentQuestionIndex(index);
    }
  };

  const formatDateTime = (dateStr: string, timeStr?: string) => {
    if (!dateStr) return '';
    try {
      if (timeStr) {
        const d = new Date(`${dateStr}T${timeStr}:00`);
        return d.toLocaleString('ar-EG', { 
          dateStyle: 'medium', 
          timeStyle: 'short' 
        });
      }
      const d = new Date(dateStr);
      return d.toLocaleDateString('ar-EG', { 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
      });
    } catch {
      return dateStr;
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getEnglishToArabicLetter = (letter: string) => {
    const map: Record<string, string> = {
      'A': 'أ',
      'B': 'ب',
      'C': 'ج',
      'D': 'د',
    };
    return map[letter.toUpperCase()] || letter;
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <View style={styles.loadingCard}>
            <View style={styles.loadingIconContainer}>
              <MaterialIcons name="sports-soccer" size={64} color="#FFFFFF" />
            </View>
            <Text style={styles.loadingTitle}>جاري تحميل المباراة</Text>
            <Text style={styles.loadingSubtitle}>نحضر لك الأسئلة...</Text>
            <ActivityIndicator size="large" color="#FFFFFF" style={styles.loadingSpinner} />
          </View>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>المباراة</Text>
        </View>
        
        <View style={styles.errorState}>
          <View style={styles.errorIconContainer}>
            <MaterialIcons name="error-outline" size={80} color="#EF4444" />
          </View>
          <Text style={styles.errorTitle}>حدث خطأ</Text>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity 
            style={styles.retryButton} 
            onPress={startMatch}
            activeOpacity={0.8}
          >
            <MaterialIcons name="refresh" size={20} color="#FFFFFF" />
            <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (alreadyStarted && previousResult) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerContent}>
            <View style={styles.headerIconWrapper}>
              <MaterialIcons name="sports-soccer" size={28} color="#FFFFFF" />
            </View>
            <View style={styles.headerTextWrapper}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {matchDetails?.name || 'المباراة'}
              </Text>
              <Text style={styles.headerSubtitle}>تم بدء المباراة من قبل</Text>
            </View>
          </View>
        </View>

        <ScrollView 
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.previousResultCard}>
            <View style={styles.previousResultIconContainer}>
              <MaterialIcons name="info" size={48} color="#F59E0B" />
            </View>
            <Text style={styles.previousResultTitle}>لقد قمت ببدء هذه المباراة من قبل</Text>
            <Text style={styles.previousResultMessage}>
              يمكنك عرض نتيجة محاولتك السابقة أدناه
            </Text>

            <View style={styles.resultScoreCard}>
              <Text style={styles.resultScoreLabel}>النتيجة</Text>
              <Text style={styles.resultScoreValue}>
                {previousResult.score} / {previousResult.total_questions}
              </Text>
            </View>

            <View style={styles.resultStatsContainer}>
              <View style={styles.resultStatCard}>
                <View style={styles.resultStatIconGreen}>
                  <MaterialIcons name="check-circle" size={32} color="#10B981" />
                </View>
                <Text style={styles.resultStatValue}>{previousResult.correct_answers}</Text>
                <Text style={styles.resultStatLabel}>إجابة صحيحة</Text>
              </View>

              <View style={styles.resultStatCard}>
                <View style={styles.resultStatIconRed}>
                  <MaterialIcons name="cancel" size={32} color="#EF4444" />
                </View>
                <Text style={styles.resultStatValue}>{previousResult.wrong_answers}</Text>
                <Text style={styles.resultStatLabel}>إجابة خاطئة</Text>
              </View>
            </View>

            <View style={styles.resultPercentageCard}>
              <Text style={styles.resultPercentageLabel}>النسبة المئوية</Text>
              <Text style={styles.resultPercentageValue}>
                {Math.round((previousResult.score / previousResult.total_questions) * 100)}%
              </Text>
            </View>

            {/* Answers Details */}
            {previousResult.answers && previousResult.answers.length > 0 && (
              <View style={styles.answersSection}>
                <Text style={styles.answersSectionTitle}>تفاصيل الإجابات</Text>
                {previousResult.answers.map((answer, index) => (
                  <View key={answer.question_id} style={styles.answerCard}>
                    <View style={styles.answerHeader}>
                      <View style={styles.answerNumberBadge}>
                        <Text style={styles.answerNumberText}>سؤال {index + 1}</Text>
                      </View>
                      <View style={[
                        styles.answerStatusBadge,
                        answer.is_correct ? styles.answerStatusCorrect : styles.answerStatusWrong
                      ]}>
                        <MaterialIcons 
                          name={answer.is_correct ? "check-circle" : "cancel"} 
                          size={16} 
                          color="#FFFFFF" 
                        />
                        <Text style={styles.answerStatusText}>
                          {answer.is_correct ? 'صحيح' : 'خاطئ'}
                        </Text>
                      </View>
                      <View style={[
                        styles.answerPointsBadge,
                        answer.points >= 0 ? styles.answerPointsPositive : styles.answerPointsNegative
                      ]}>
                        <Text style={[
                          styles.answerPointsText,
                          answer.points >= 0 ? styles.answerPointsTextPositive : styles.answerPointsTextNegative
                        ]}>
                          {answer.points > 0 ? '+' : ''}{answer.points} نقطة
                        </Text>
                      </View>
                    </View>

                    {/* Question Image */}
                    {answer.image && (
                      <TouchableOpacity
                        style={styles.answerImageContainer}
                        onPress={() => handleImagePress(answer.image!)}
                        activeOpacity={0.9}
                      >
                        <Image
                          source={{ uri: answer.image }}
                          style={styles.answerImage}
                          contentFit="cover"
                        />
                        <View style={styles.imageZoomHint}>
                          <MaterialIcons name="zoom-in" size={16} color="#FFFFFF" />
                          <Text style={styles.imageZoomHintText}>اضغط للتكبير</Text>
                        </View>
                      </TouchableOpacity>
                    )}

                    {/* Question Text */}
                    {answer.question_text && (
                      <Text style={styles.answerQuestionText}>{answer.question_text}</Text>
                    )}

                    {/* Options */}
                    <View style={styles.answerOptionsContainer}>
                      {answer.options.map((option, optIndex) => {
                        const optionLetter = getOptionLetter(optIndex);
                        const englishLetter = getOptionLetterEnglish(optIndex);
                        const isSelected = answer.selected_answer === englishLetter;
                        const isCorrect = answer.correct_answer === englishLetter;

                        return (
                          <View
                            key={optIndex}
                            style={[
                              styles.answerOptionItem,
                              isSelected && styles.answerOptionSelected,
                              isCorrect && styles.answerOptionCorrect
                            ]}
                          >
                            <View style={styles.answerOptionContent}>
                              <Text style={styles.answerOptionLetter}>{optionLetter}</Text>
                              <Text style={styles.answerOptionText}>{option}</Text>
                            </View>
                            {isSelected && (
                              <View style={styles.answerOptionIndicator}>
                                <MaterialIcons 
                                  name="radio-button-checked" 
                                  size={20} 
                                  color={isCorrect ? "#10B981" : "#EF4444"} 
                                />
                                <Text style={[
                                  styles.answerOptionLabel,
                                  isCorrect ? styles.answerOptionLabelCorrect : styles.answerOptionLabelWrong
                                ]}>
                                  إجابتك
                                </Text>
                              </View>
                            )}
                            {isCorrect && !isSelected && (
                              <View style={styles.answerOptionIndicator}>
                                <MaterialIcons name="check-circle" size={20} color="#10B981" />
                                <Text style={styles.answerOptionLabelCorrect}>الإجابة الصحيحة</Text>
                              </View>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  if (questions.length === 0 && !loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>المباراة</Text>
        </View>
        
        <View style={styles.errorState}>
          <View style={styles.emptyIconContainer}>
            <MaterialIcons name="quiz" size={80} color="#3B82F6" />
          </View>
          <Text style={styles.errorTitle}>لا توجد أسئلة حالياً</Text>
          <Text style={styles.errorText}>
            سيتم إضافة الأسئلة قريباً
          </Text>
        </View>
      </View>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  const selectedAnswer = selectedAnswers[currentQuestion.id];

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <View style={styles.headerIconWrapper}>
            <MaterialIcons name="sports-soccer" size={28} color="#FFFFFF" />
          </View>
          <View style={styles.headerTextWrapper}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {matchDetails?.name || 'المباراة'}
            </Text>
            <Text style={styles.headerSubtitle}>
              {remainingSeconds !== null ? (
                `سؤال ${currentQuestionIndex + 1} من ${questions.length} • ${formatTime(remainingSeconds)}`
              ) : (
                `سؤال ${currentQuestionIndex + 1} من ${questions.length}`
              )}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Question Navigation */}
        <View style={styles.questionNavContainer}>
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.questionNavContent}
          >
            {questions.map((q, index) => (
              <TouchableOpacity
                key={q.id}
                style={[
                  styles.questionNavItem,
                  index === currentQuestionIndex && styles.questionNavItemActive,
                  selectedAnswers[q.id] !== undefined && styles.questionNavItemAnswered
                ]}
                onPress={() => goToQuestion(index)}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.questionNavText,
                  index === currentQuestionIndex && styles.questionNavTextActive,
                  selectedAnswers[q.id] !== undefined && styles.questionNavTextAnswered
                ]}>
                  {index + 1}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Question Card */}
        <View style={styles.questionCard}>
          {/* Question Number */}
          <View style={styles.questionHeader}>
            <View style={styles.questionNumberBadge}>
              <Text style={styles.questionNumberText}>سؤال {currentQuestionIndex + 1}</Text>
            </View>
            {isAdmin && currentQuestion.correct_answer && (
              <View style={styles.correctAnswerBadge}>
                <MaterialIcons name="check-circle" size={16} color="#10B981" />
                <Text style={styles.correctAnswerText}>
                  الإجابة الصحيحة: {currentQuestion.correct_answer}
                </Text>
              </View>
            )}
          </View>

          {/* Question Image */}
          {currentQuestion.image && (
            <TouchableOpacity
              style={styles.questionImageContainer}
              onPress={() => handleImagePress(currentQuestion.image!)}
              activeOpacity={0.9}
            >
              <Image
                source={{ uri: currentQuestion.image }}
                style={styles.questionImage}
                contentFit="cover"
              />
              <View style={styles.imageZoomHint}>
                <MaterialIcons name="zoom-in" size={20} color="#FFFFFF" />
                <Text style={styles.imageZoomHintText}>اضغط للتكبير</Text>
              </View>
            </TouchableOpacity>
          )}

          {/* Question Text */}
          <Text style={styles.questionText}>{currentQuestion.text}</Text>

          {/* Options */}
          <View style={styles.optionsContainer}>
            {currentQuestion.options.map((option, index) => {
              const isSelected = selectedAnswer === index;
              const optionLetter = getOptionLetter(index);
              
              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.optionButton,
                    isSelected && styles.optionButtonSelected
                  ]}
                  onPress={() => handleAnswerSelect(currentQuestion.id, index)}
                  activeOpacity={0.7}
                >
                  <View style={[
                    styles.optionRadio,
                    isSelected && styles.optionRadioSelected
                  ]}>
                    {isSelected ? (
                      <MaterialIcons name="radio-button-checked" size={24} color="#3B82F6" />
                    ) : (
                      <MaterialIcons name="radio-button-unchecked" size={24} color="#94A3B8" />
                    )}
                  </View>
                  <View style={styles.optionContent}>
                    <Text style={styles.optionLetter}>{optionLetter}</Text>
                    <Text style={[
                      styles.optionText,
                      isSelected && styles.optionTextSelected
                    ]}>
                      {option}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Navigation Buttons */}
        <View style={styles.navigationButtons}>
          <TouchableOpacity
            style={[
              styles.navButton,
              currentQuestionIndex === 0 && styles.navButtonDisabled
            ]}
            onPress={() => goToQuestion(currentQuestionIndex - 1)}
            disabled={currentQuestionIndex === 0}
            activeOpacity={0.7}
          >
            <MaterialIcons 
              name="arrow-forward" 
              size={20} 
              color={currentQuestionIndex === 0 ? "#94A3B8" : "#3B82F6"} 
            />
            <Text style={[
              styles.navButtonText,
              currentQuestionIndex === 0 && styles.navButtonTextDisabled
            ]}>
              السابق
            </Text>
          </TouchableOpacity>

          <View style={styles.questionCounter}>
            <Text style={styles.questionCounterText}>
              {currentQuestionIndex + 1} / {questions.length}
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.navButton,
              currentQuestionIndex === questions.length - 1 && styles.navButtonDisabled
            ]}
            onPress={() => goToQuestion(currentQuestionIndex + 1)}
            disabled={currentQuestionIndex === questions.length - 1}
            activeOpacity={0.7}
          >
            <Text style={[
              styles.navButtonText,
              currentQuestionIndex === questions.length - 1 && styles.navButtonTextDisabled
            ]}>
              التالي
            </Text>
            <MaterialIcons 
              name="arrow-back" 
              size={20} 
              color={currentQuestionIndex === questions.length - 1 ? "#94A3B8" : "#3B82F6"} 
            />
          </TouchableOpacity>
        </View>

        {/* Submit Button */}
        {isAllQuestionsAnswered() && (
          <View style={styles.submitContainer}>
            <TouchableOpacity
              style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="send" size={22} color="#FFFFFF" />
                  <Text style={styles.submitButtonText}>تسليم الحل</Text>
                </>
              )}
            </TouchableOpacity>
            <Text style={styles.submitHint}>
              تم حل جميع الأسئلة. يمكنك الآن تسليم الحل
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Image Modal */}
      <Modal
        visible={showImageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowImageModal(false)}
      >
        <View style={styles.imageModalOverlay}>
          <TouchableOpacity
            style={styles.imageModalClose}
            onPress={() => setShowImageModal(false)}
            activeOpacity={0.7}
          >
            <MaterialIcons name="close" size={32} color="#FFFFFF" />
          </TouchableOpacity>
          <Image
            source={{ uri: modalImageUrl }}
            style={styles.imageModalImage}
            contentFit="contain"
          />
        </View>
      </Modal>

      {/* Result Modal */}
      <Modal
        visible={showResultModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowResultModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.resultModalContent}>
            <View style={styles.resultIconContainer}>
              <View style={styles.resultIconCircle}>
                <MaterialIcons name="emoji-events" size={64} color="#F59E0B" />
              </View>
            </View>

            <Text style={styles.resultTitle}>تم تسليم الحل بنجاح!</Text>

            {result && (
              <>
                <View style={styles.resultScoreCard}>
                  <Text style={styles.resultScoreLabel}>النتيجة</Text>
                  <Text style={styles.resultScoreValue}>
                    {result.score} / {result.total_questions}
                  </Text>
                </View>

                <View style={styles.resultStatsContainer}>
                  <View style={styles.resultStatCard}>
                    <View style={styles.resultStatIconGreen}>
                      <MaterialIcons name="check-circle" size={32} color="#10B981" />
                    </View>
                    <Text style={styles.resultStatValue}>{result.correct_answers}</Text>
                    <Text style={styles.resultStatLabel}>إجابة صحيحة</Text>
                  </View>

                  <View style={styles.resultStatCard}>
                    <View style={styles.resultStatIconRed}>
                      <MaterialIcons name="cancel" size={32} color="#EF4444" />
                    </View>
                    <Text style={styles.resultStatValue}>{result.wrong_answers}</Text>
                    <Text style={styles.resultStatLabel}>إجابة خاطئة</Text>
                  </View>
                </View>

                <View style={styles.resultPercentageCard}>
                  <Text style={styles.resultPercentageLabel}>النسبة المئوية</Text>
                  <Text style={styles.resultPercentageValue}>
                    {Math.round((result.score / result.total_questions) * 100)}%
                  </Text>
                </View>
              </>
            )}

            <View style={styles.resultModalButtons}>
              <TouchableOpacity
                style={styles.resultCloseButton}
                onPress={() => {
                  setShowResultModal(false);
                  router.back();
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.resultCloseButtonText}>العودة</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  loadingCard: {
    backgroundColor: '#3B82F6',
    borderRadius: 28,
    padding: 40,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 12,
  },
  loadingIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  loadingTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  loadingSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  loadingSpinner: {
    marginTop: 8,
  },
  header: {
    backgroundColor: '#3B82F6',
    paddingTop: 12,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerContent: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  headerIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextWrapper: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerSubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  questionNavContainer: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  questionNavContent: {
    gap: 8,
  },
  questionNavItem: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  questionNavItemActive: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  questionNavItemAnswered: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  questionNavText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#64748B',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  questionNavTextActive: {
    color: '#FFFFFF',
  },
  questionNavTextAnswered: {
    color: '#FFFFFF',
  },
  questionCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 20,
    padding: 24,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 1,
    borderColor: '#E0F2FE',
  },
  questionHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  questionNumberBadge: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  questionNumberText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  correctAnswerBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: '#10B981',
  },
  correctAnswerText: {
    color: '#065F46',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  questionImageContainer: {
    width: '100%',
    height: 250,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 20,
    backgroundColor: '#EFF6FF',
    position: 'relative',
  },
  questionImage: {
    width: '100%',
    height: '100%',
  },
  imageZoomHint: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 6,
  },
  imageZoomHintText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  questionText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 24,
    lineHeight: 28,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  optionsContainer: {
    gap: 12,
  },
  optionButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  optionButtonSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
  },
  optionRadio: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionRadioSelected: {
    // Already handled by icon color
  },
  optionContent: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  optionLetter: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#3B82F6',
    width: 28,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  optionText: {
    flex: 1,
    fontSize: 16,
    color: '#0F172A',
    fontFamily: Fonts?.arabic || undefined,
  },
  optionTextSelected: {
    color: '#1E40AF',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  navigationButtons: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 20,
    marginTop: 24,
    paddingVertical: 16,
  },
  navButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  navButtonDisabled: {
    opacity: 0.5,
  },
  navButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#3B82F6',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  navButtonTextDisabled: {
    color: '#94A3B8',
  },
  questionCounter: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  questionCounterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E40AF',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageModalClose: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageModalImage: {
    width: Dimensions.get('window').width - 40,
    height: '80%',
  },
  errorState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 60,
  },
  errorIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 12,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  errorText: {
    fontSize: 16,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  submitContainer: {
    marginHorizontal: 20,
    marginTop: 24,
    marginBottom: 20,
  },
  submitButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    paddingVertical: 18,
    borderRadius: 16,
    gap: 10,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  submitHint: {
    marginTop: 12,
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  resultModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 32,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.3,
    shadowRadius: 30,
    elevation: 20,
  },
  resultIconContainer: {
    marginBottom: 24,
  },
  resultIconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#F59E0B',
  },
  resultTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 24,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
  },
  resultScoreCard: {
    width: '100%',
    backgroundColor: '#3B82F6',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
  },
  resultScoreLabel: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  resultScoreValue: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultStatsContainer: {
    flexDirection: 'row-reverse',
    width: '100%',
    gap: 12,
    marginBottom: 20,
  },
  resultStatCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  resultStatIconGreen: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  resultStatIconRed: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  resultStatValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 4,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultStatLabel: {
    fontSize: 13,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  resultPercentageCard: {
    width: '100%',
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    marginBottom: 24,
  },
  resultPercentageLabel: {
    fontSize: 14,
    color: '#64748B',
    marginBottom: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  resultPercentageValue: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#1E40AF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  resultModalButtons: {
    width: '100%',
  },
  resultCloseButton: {
    width: '100%',
    backgroundColor: '#3B82F6',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultCloseButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  previousResultCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 20,
    padding: 24,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 1,
    borderColor: '#E0F2FE',
  },
  previousResultIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    alignSelf: 'center',
  },
  previousResultTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  previousResultMessage: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  answersSection: {
    width: '100%',
    marginTop: 24,
  },
  answersSectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  answerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  answerHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  answerNumberBadge: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  answerNumberText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  answerStatusBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  answerStatusCorrect: {
    backgroundColor: '#10B981',
  },
  answerStatusWrong: {
    backgroundColor: '#EF4444',
  },
  answerStatusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  answerPointsBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  answerPointsPositive: {
    backgroundColor: '#ECFDF5',
  },
  answerPointsNegative: {
    backgroundColor: '#FEE2E2',
  },
  answerPointsText: {
    fontSize: 12,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  answerImageContainer: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 16,
    backgroundColor: '#EFF6FF',
  },
  answerImage: {
    width: '100%',
    height: '100%',
  },
  answerQuestionText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 16,
    lineHeight: 24,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  answerOptionsContainer: {
    gap: 10,
  },
  answerOptionItem: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    borderWidth: 2,
    borderColor: '#E2E8F0',
  },
  answerOptionSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
  },
  answerOptionCorrect: {
    borderColor: '#10B981',
  },
  answerOptionContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  answerOptionLetter: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#3B82F6',
    width: 24,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  answerOptionText: {
    flex: 1,
    fontSize: 15,
    color: '#0F172A',
    fontFamily: Fonts?.arabic || undefined,
  },
  answerOptionIndicator: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
  },
  answerOptionLabel: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  answerOptionLabelCorrect: {
    color: '#10B981',
  },
  answerOptionLabelWrong: {
    color: '#EF4444',
  },
});

