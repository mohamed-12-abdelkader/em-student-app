import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import Animated, { FadeInDown, Layout } from 'react-native-reanimated';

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
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const theme = Colors[colorScheme];

  const [questions, setQuestions] = useState<MatchQuestion[]>([]);
  const [matchDetails, setMatchDetails] = useState<MatchDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [showImageModal, setShowImageModal] = useState(false);
  const [modalImageUrl, setModalImageUrl] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [result, setResult] = useState<{
    score: number;
    total_questions: number;
    correct_answers: number;
    wrong_answers: number;
  } | null>(null);
  const [alreadyStarted, setAlreadyStarted] = useState(false);
  const [studentResult, setStudentResult] = useState<StudentResult | null>(null);
  const [durationMinutes, setDurationMinutes] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [matchStartedAt, setMatchStartedAt] = useState<Date | null>(null);
  const scrollViewRef = React.useRef<ScrollView>(null);

  useEffect(() => {
    if (id) {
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

  const fetchMatchDetails = async () => {
    if (!id) return;
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.get<MatchDetails>(`/api/leagues/matches/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      setMatchDetails(response.data);
    } catch (err: any) {
      console.error('Error fetching match details:', err);
    }
  };

  interface AnswerDetails {
    question_id: number;
    question_text: string;
    options: string[];
    selected_answer: string;
    correct_answer: string;
    is_correct: boolean;
    points: number;
    image: string | null;
  }

  interface StudentResult {
    score: number;
    total_questions: number;
    correct_answers: number;
    wrong_answers: number;
    answers: AnswerDetails[];
  }

  const fetchStudentResult = async () => {
    if (!id) return;
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.get<StudentResult>(`/api/leagues/matches/${id}/student-result`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      setStudentResult(response.data);
      setAlreadyStarted(true);
      setLoading(false);
    } catch (err) {
      console.error('Error fetching student result:', err);
      // Fallback or error state
    }
  };

  const startMatch = async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const token = await storage.getItem('token');

      const response = await baseUrl.post<any>(`/api/leagues/matches/${id}/start`, {}, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      if (response.data.previous_result) {
        // User has played before -> Fetch full details
        fetchStudentResult();
        // We don't need to set questions/etc here as we'll show the result view
      } else if (response.data.questions && response.data.questions.length > 0) {
        setAlreadyStarted(false);
        setPreviousResult(null);
        setStudentResult(null);

        const formattedQuestions: MatchQuestion[] = response.data.questions.map((q: any) => ({
          ...q,
          match_id: response.data.match_id || parseInt(id || '0'),
          correct_answer: null,
          created_at: '',
          updated_at: '',
        }));

        setQuestions(formattedQuestions);
        setDurationMinutes(response.data.duration_minutes || null);
        setMatchStartedAt(new Date());
        if (response.data.duration_minutes) {
          setRemainingSeconds(response.data.duration_minutes * 60);
        }
        setMatchName(response.data.match_name);
        setLoading(false);
      } else {
        setError('لم يتم العثور على أسئلة للمباراة');
        setLoading(false);
      }
    } catch (err: any) {
      console.error('Error starting match:', err);
      if (err.response?.status === 409 && err.response?.data?.previous_result) {
        // 409 means already started/finished
        fetchStudentResult();
      } else {
        setError(err.response?.data?.message || 'حدث خطأ في بدء المباراة');
        setLoading(false);
      }
    }
  };

  const setMatchName = (name?: string) => {
    if (name) {
      setMatchDetails(prev => prev || {
        id: parseInt(id as string),
        league_id: 0,
        name: name,
        is_visible: true,
        start_date: '',
        start_time: '',
        end_time: '',
        is_ended: false,
        created_at: '',
      });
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

  const getOptionLetterEnglish = (index: number) => ['A', 'B', 'C', 'D'][index] || '';

  const isAllQuestionsAnswered = () => {
    return questions.length > 0 && questions.every(q => selectedAnswers[q.id] !== undefined);
  };

  // ... handleSubmit update
  const handleSubmit = async () => {
    if (!id || !isAllQuestionsAnswered()) return;

    try {
      setSubmitting(true);
      const token = await storage.getItem('token');
      const answers = questions.map(q => ({
        question_id: q.id,
        selected_answer: getOptionLetterEnglish(selectedAnswers[q.id])
      }));

      await baseUrl.post<any>(`/api/leagues/matches/${id}/solve`, { answers }, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      // After solve, fetch result immediately
      await fetchStudentResult();

    } catch (err: any) {
      console.error('Error submitting answers:', err);
      Alert.alert('خطأ', err?.response?.data?.message || 'فشل في تسليم الحل.');
    } finally {
      setSubmitting(false);
    }
  };

  const getOptionText = (letter: string, options: string[]) => {
    const idx = ['A', 'B', 'C', 'D'].indexOf(letter);
    if (idx !== -1 && options[idx]) return options[idx];
    return letter; // Fallback
  };

  const goToQuestion = (index: number) => {
    if (index >= 0 && index < questions.length) {
      setCurrentQuestionIndex(index);
      // Scroll to top when changing questions
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // --- Styles derivation ---
  const bgColor = theme.background;
  const textColor = theme.text;
  const cardBg = theme.cardBackground;
  const cardBorder = theme.cardBorder;

  if (loading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: bgColor }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.statusText, { color: textColor }]}>جاري التحميل...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: bgColor }]}>
        <MaterialIcons name="error-outline" size={64} color={theme.error} />
        <Text style={[styles.statusText, { color: textColor }]}>{error}</Text>
        <TouchableOpacity style={[styles.actionButton, { backgroundColor: theme.primary }]} onPress={() => window.location.reload()}>
          <Text style={styles.actionButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // --- Previous Result ---
  // --- Render Result View ---
  if (alreadyStarted && studentResult) {
    const wrongAnswers = studentResult.answers?.filter(a => !a.is_correct) || [];

    return (
      <View style={[styles.container, { backgroundColor: bgColor }]}>
        <View style={[styles.headerSimple, { borderBottomColor: cardBorder }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.simpleBackBtn}>
            <MaterialIcons name="arrow-back" size={24} color={textColor} />
          </TouchableOpacity>
          <Text style={[styles.headerTitleSimple, { color: textColor }]}>النتيجة النهائية</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.resultScrollContent}>
          {/* Score Card */}
          <View style={[styles.resultCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <View style={styles.scoreCircle}>
              <Text style={[styles.scoreValue, { color: theme.primary }]}>{studentResult.score}</Text>
              <Text style={[styles.scoreLabel, { color: theme.secondary }]}>من {studentResult.total_questions * 5}</Text>
            </View>
            <Text style={[styles.resultMessage, { color: textColor }]}>
              {studentResult.score >= (studentResult.total_questions * 2.5) ? 'أداء جيد!' : 'حاول مرة أخرى'}
            </Text>

            <View style={styles.statRow}>
              <Text style={[styles.statText, { color: theme.success }]}>✓ {studentResult.correct_answers} صحيحة</Text>
              <Text style={[styles.statText, { color: theme.error }]}>✕ {studentResult.wrong_answers} خاطئة</Text>
            </View>
          </View>

          {/* Mistakes Section */}
          {wrongAnswers.length > 0 && (
            <View style={styles.mistakesSection}>
              <View style={styles.sectionHeader}>
                <MaterialIcons name="error-outline" size={24} color={theme.error} />
                <Text style={[styles.sectionTitle, { color: textColor }]}>إجابات تحتاج مراجعة</Text>
              </View>

              {wrongAnswers.map((ans, idx) => (
                <View key={idx} style={[styles.mistakeCard, { backgroundColor: cardBg, borderColor: theme.error }]}>
                  {/* Answer Image if available */}
                  {ans.image && (
                    <View style={styles.mistakeImageContainer}>
                      <Image source={{ uri: ans.image }} style={styles.mistakeImage} contentFit="contain" />
                    </View>
                  )}

                  <Text style={[styles.mistakeQuestion, { color: textColor }]}>{ans.question_text || 'سؤال #' + ans.question_id}</Text>

                  <View style={styles.correctionRow}>
                    <View style={styles.correctionItem}>
                      <Text style={[styles.correctionLabel, { color: theme.error }]}>إجابتك:</Text>
                      <Text style={[styles.correctionValue, { color: theme.error }]}>
                        {getOptionText(ans.selected_answer, ans.options)}
                      </Text>
                    </View>

                    <View style={[styles.correctionDivider, { backgroundColor: cardBorder }]} />

                    <View style={styles.correctionItem}>
                      <Text style={[styles.correctionLabel, { color: theme.success }]}>الإجابة الصحيحة:</Text>
                      <Text style={[styles.correctionValue, { color: theme.success }]}>
                        {getOptionText(ans.correct_answer, ans.options)}
                      </Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </View>
    )
  }

  // --- Main Match View (Refined Design) ---
  const currentQuestion = questions[currentQuestionIndex];
  const progressPercent = ((currentQuestionIndex + 1) / questions.length) * 100;

  return (
    <View style={[styles.container, { backgroundColor: bgColor }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* NEW: Clean Header */}
      <View style={[styles.cleanHeader, { backgroundColor: bgColor, borderBottomColor: cardBorder }]}>
        <View style={styles.headerRow}>
          {/* Timer (Left) */}
          <View style={[styles.timerBadge, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FFF7ED' }]}>
            <MaterialIcons name="timer" size={16} color={theme.warning} />
            <Text style={[styles.timerText, { color: theme.warning }]}>{remainingSeconds ? formatTime(remainingSeconds) : '--:--'}</Text>
          </View>

          {/* Title (Center) */}
          <Text style={[styles.cleanHeaderTitle, { color: textColor }]} numberOfLines={1}>
            {matchDetails?.name || 'مباراة'}
          </Text>

          {/* Close (Right) */}
          <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}>
            <MaterialIcons name="close" size={24} color={theme.secondary} />
          </TouchableOpacity>
        </View>

        {/* Progress Line */}
        <View style={styles.progressLineBg}>
          <Animated.View
            layout={Layout.springify()}
            style={[styles.progressLineFill, { width: `${progressPercent}%`, backgroundColor: theme.primary }]}
          />
        </View>
      </View>

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContentPadded}
        showsVerticalScrollIndicator={false}
      >
        {currentQuestion && (
          <Animated.View
            key={currentQuestion.id}
            entering={FadeInDown.duration(400).springify()}
          >
            {/* Question Image */}
            {currentQuestion.image && (
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => handleImagePress(currentQuestion.image!)}
                style={[styles.imageWrapper, { borderColor: cardBorder, backgroundColor: isDark ? '#1E293B' : '#F8FAFC' }]}
              >
                <Image source={{ uri: currentQuestion.image }} style={styles.img} contentFit="contain" />
                <View style={styles.zoomInd}>
                  <MaterialIcons name="zoom-in" size={18} color="#FFF" />
                </View>
              </TouchableOpacity>
            )}

            {/* Question Text - Big & Bold */}
            <Text style={[styles.qText, { color: textColor }]}>{currentQuestion.text}</Text>

            {/* Options */}
            <View style={styles.optStack}>
              {currentQuestion.options.map((option, idx) => {
                const isSelected = selectedAnswers[currentQuestion.id] === idx;
                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => handleAnswerSelect(currentQuestion.id, idx)}
                    activeOpacity={0.7}
                    style={[
                      styles.optCard,
                      {
                        backgroundColor: isSelected ? (isDark ? 'rgba(59, 130, 246, 0.2)' : '#EFF6FF') : cardBg,
                        borderColor: isSelected ? theme.primary : cardBorder
                      }
                    ]}
                  >
                    <View style={[styles.optLetter, { backgroundColor: isSelected ? theme.primary : (isDark ? '#334155' : '#F1F5F9') }]}>
                      <Text style={[styles.optLetterText, { color: isSelected ? '#FFF' : theme.secondary }]}>
                        {getOptionLetter(idx)}
                      </Text>
                    </View>
                    <Text style={[styles.optText, { color: isSelected ? theme.primary : textColor }]}>{option}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* NEW: Inline Finish Button (Last Question Only) */}
            {currentQuestionIndex === questions.length - 1 && (
              <TouchableOpacity
                style={[styles.inlineFinishBtn, { backgroundColor: theme.primary, opacity: isAllQuestionsAnswered() ? 1 : 0.6 }]}
                onPress={handleSubmit}
                disabled={submitting || !isAllQuestionsAnswered()}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <Text style={styles.inlineFinishText}>إنهاء المباراة</Text>
                    <MaterialIcons name="check-circle" size={20} color="#FFF" />
                  </>
                )}
              </TouchableOpacity>
            )}
          </Animated.View>
        )}
      </ScrollView>

      {/* NEW: Wide Action Dock Pagination */}
      <View style={styles.floatingDockContainer}>
        <View style={[styles.navDock, { backgroundColor: cardBg, borderColor: cardBorder, shadowColor: theme.shadow }]}>

          {/* Previous Button - Subtle */}
          <TouchableOpacity
            disabled={currentQuestionIndex === 0}
            onPress={() => goToQuestion(currentQuestionIndex - 1)}
            style={[styles.dockBtnPrev, currentQuestionIndex === 0 && styles.dockBtnDisabled]}
          >
            <MaterialIcons name="arrow-forward" size={18} color={currentQuestionIndex === 0 ? theme.secondary : textColor} />
            <Text style={[styles.dockBtnTextPrev, { color: currentQuestionIndex === 0 ? theme.secondary : textColor }]}>السابق</Text>
          </TouchableOpacity>

          {/* Counter - Central */}
          <View style={styles.dockCounter}>
            <Text style={[styles.dockCounterText, { color: textColor }]}>
              {currentQuestionIndex + 1} <Text style={{ color: theme.secondary, fontSize: 14 }}>/ {questions.length}</Text>
            </Text>
          </View>

          {/* Next / Submit Button - Prominent */}
          {currentQuestionIndex === questions.length - 1 ? (
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={submitting || !isAllQuestionsAnswered()}
              style={[styles.dockBtnNext, { backgroundColor: theme.primary, opacity: (!isAllQuestionsAnswered() || submitting) ? 0.6 : 1 }]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <>
                  <Text style={styles.dockBtnTextNext}>إنهاء</Text>
                  <MaterialIcons name="check" size={18} color="#FFF" />
                </>
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => goToQuestion(currentQuestionIndex + 1)}
              style={[styles.dockBtnNext, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.dockBtnTextNext}>التالي</Text>
              <MaterialIcons name="arrow-back" size={18} color="#FFF" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Image Modal */}
      <Modal visible={showImageModal} transparent animationType="fade" onRequestClose={() => setShowImageModal(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.closeModal} onPress={() => setShowImageModal(false)}>
            <MaterialIcons name="close" size={32} color="#FFF" />
          </TouchableOpacity>
          <Image source={{ uri: modalImageUrl }} style={styles.modalImage} contentFit="contain" />
        </View>
      </Modal>

      {/* Result Modal */}
      <Modal visible={showResultModal} transparent animationType="slide" onRequestClose={() => { setShowResultModal(false); router.back(); }}>
        <View style={styles.resultModalOverlay}>
          <View style={[styles.resultPopup, { backgroundColor: cardBg }]}>
            <View style={styles.trophyIcon}>
              <MaterialIcons name="emoji-events" size={64} color="#F59E0B" />
            </View>
            <Text style={[styles.resultTitle, { color: textColor }]}>انتهت المباراة!</Text>

            {result && (
              <View style={styles.resultDetails}>
                <Text style={[styles.resultScore, { color: theme.primary }]}>{result.score}</Text>
                <Text style={[styles.resultLabel, { color: theme.secondary }]}>النتيجة النهائية</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.closeResultButton, { backgroundColor: theme.primary }]}
              onPress={() => { setShowResultModal(false); router.back(); }}
            >
              <Text style={styles.closeResultText}>العودة</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  statusText: { marginTop: 16, fontFamily: Fonts?.arabic, fontSize: 16 },
  actionButton: { marginTop: 20, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  actionButtonText: { color: '#FFF', fontFamily: Fonts?.arabicBold },
  container: { flex: 1 },

  // Header Simple (Previous Result)
  headerSimple: { padding: 20, paddingTop: 50, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1 },
  simpleBackBtn: { padding: 4 },
  headerTitleSimple: { fontSize: 18, fontFamily: Fonts?.arabicBold },

  // NEW: Clean Header
  cleanHeader: { paddingTop: (StatusBar.currentHeight || 0) + 10, borderBottomWidth: 1 },
  headerRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 16 },
  iconButton: { padding: 4 },
  cleanHeaderTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontFamily: Fonts?.arabicBold, paddingHorizontal: 12 },
  timerBadge: { flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, gap: 6 },
  timerText: { fontSize: 14, fontFamily: Fonts?.arabicBold, fontVariant: ['tabular-nums'] },
  progressLineBg: { height: 3, backgroundColor: 'transparent', width: '100%' },
  progressLineFill: { height: '100%' },

  // Content
  scrollContentPadded: { padding: 20, paddingBottom: 120 },
  imageWrapper: { width: '100%', height: 220, borderRadius: 20, borderWidth: 1, overflow: 'hidden', marginBottom: 24 },
  img: { width: '100%', height: '100%' },
  zoomInd: { position: 'absolute', bottom: 12, right: 12, backgroundColor: 'rgba(0,0,0,0.6)', padding: 6, borderRadius: 8 },
  qText: { fontSize: 22, fontFamily: Fonts?.arabicSemiBold, textAlign: 'right', marginBottom: 32, lineHeight: 36 },
  optStack: { gap: 14 },
  optCard: { flexDirection: 'row-reverse', alignItems: 'center', padding: 18, borderRadius: 16, borderWidth: 1, gap: 16 },
  optLetter: { width: 36, height: 36, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  optLetterText: { fontFamily: Fonts?.arabicBold, fontSize: 16 },
  optText: { flex: 1, fontSize: 17, fontFamily: Fonts?.arabic, textAlign: 'right' },

  // NEW: Inline Finish Button
  inlineFinishBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 32,
    marginBottom: 40,
    paddingVertical: 16,
    borderRadius: 16,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  inlineFinishText: { color: '#FFF', fontFamily: Fonts?.arabicBold, fontSize: 18 },

  // NEW: Wide Floating Dock
  floatingDockContainer: { position: 'absolute', bottom: 24, left: 0, right: 0, alignItems: 'center', zIndex: 100, paddingHorizontal: 20 },
  navDock: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 500, padding: 8, borderRadius: 24, borderWidth: 1, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.15, shadowRadius: 20, elevation: 10 },

  dockBtnPrev: { flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, gap: 8 },
  dockBtnDisabled: { opacity: 0.4 },
  dockBtnTextPrev: { fontFamily: Fonts?.arabicSemiBold, fontSize: 15 },

  dockCounter: { alignItems: 'center' },
  dockCounterText: { fontFamily: Fonts?.arabicBold, fontSize: 18, fontVariant: ['tabular-nums'] },

  dockBtnNext: { flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 16, gap: 8, minWidth: 110, justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 3 },
  dockBtnTextNext: { color: '#FFF', fontFamily: Fonts?.arabicBold, fontSize: 15 },

  // Modals (kept same)
  modalOverlay: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  closeModal: { position: 'absolute', top: 50, right: 30, zIndex: 10 },
  modalImage: { width: '100%', height: '80%' },
  resultModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 },
  resultPopup: { borderRadius: 24, padding: 32, alignItems: 'center' },
  trophyIcon: { marginBottom: 16 },
  resultTitle: { fontSize: 24, fontFamily: Fonts?.arabicBold, marginBottom: 24 },
  resultDetails: { alignItems: 'center', width: '100%', marginBottom: 32 },
  resultScore: { fontSize: 56, fontFamily: Fonts?.arabicBold, marginBottom: 4 },
  resultLabel: { fontSize: 16, fontFamily: Fonts?.arabic },
  closeResultButton: { width: '100%', paddingVertical: 16, borderRadius: 16, alignItems: 'center' },
  closeResultText: { color: '#FFF', fontFamily: Fonts?.arabicBold, fontSize: 16 },

  // Previous Result
  resultScrollContent: { padding: 20, paddingBottom: 40 },
  resultCard: { padding: 32, borderRadius: 24, alignItems: 'center', borderWidth: 1, marginBottom: 24 },
  scoreCircle: { alignItems: 'center', marginBottom: 16 },
  scoreValue: { fontSize: 48, fontFamily: Fonts?.arabicBold },
  scoreLabel: { fontSize: 14, fontFamily: Fonts?.arabic },
  resultMessage: { fontSize: 16, fontFamily: Fonts?.arabic, marginBottom: 8 },

  mistakesSection: { gap: 16 },
  sectionHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginBottom: 8 },
  sectionTitle: { fontSize: 18, fontFamily: Fonts?.arabicBold },
  mistakeCard: { padding: 20, borderRadius: 20, borderWidth: 1, gap: 16 },
  mistakeImageContainer: { width: '100%', height: 150, borderRadius: 12, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.03)' },
  mistakeImage: { width: '100%', height: '100%' },
  mistakeQuestion: { fontSize: 16, fontFamily: Fonts?.arabicSemiBold, textAlign: 'right', lineHeight: 26 },
  correctionRow: { flexDirection: 'row-reverse', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.03)', borderRadius: 12, padding: 12 },
  correctionItem: { flex: 1, alignItems: 'center' },
  correctionLabel: { fontSize: 12, fontFamily: Fonts?.arabic, marginBottom: 4 },
  correctionValue: { fontSize: 16, fontFamily: Fonts?.arabicBold },
  correctionDivider: { width: 1, height: '80%', marginHorizontal: 8 },
});
