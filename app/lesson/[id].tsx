import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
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
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ==================== Types ====================
interface Option {
  id: number;
  question_id: number;
  option_index: number;
  option_type: 'text' | 'image';
  text_content: string | null;
  image_url: string | null;
  created_at: string;
}

interface Media {
  id: number;
  question_id: number;
  media_type: 'image' | 'video';
  media_url: string;
  media_name: string;
  media_size: number;
  uploaded_by: number;
  created_at: string;
}

interface Question {
  id: number;
  question_text: string;
  question_type: 'text_only' | 'text_with_image' | 'image_choices';
  lesson_id: number;
  teacher_id: number;
  correct_answer_index: number;
  explanation: string;
  difficulty_level: 'easy' | 'medium' | 'hard';
  points: number;
  status: string;
  approved_by: number | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  options: Option[];
  media: Media | null;
}

interface LessonQuestionsResponse {
  success: boolean;
  data: {
    questions: Question[];
    total: number;
  };
}

// ==================== Main Component ====================
export const options = {
  headerShown: false,
};

export default function LessonQuestionsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const lessonId = id ? (Array.isArray(id) ? id[0] : id) : null;

  // Responsive dimensions
  const [dimensions, setDimensions] = useState({ width: SCREEN_WIDTH, height: SCREEN_HEIGHT });

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setDimensions({ width: window.width, height: window.height });
    });
    return () => subscription?.remove();
  }, []);

  // Determine device type
  const isTablet = useMemo(() => dimensions.width >= 768, [dimensions.width]);
  const isSmallPhone = useMemo(() => dimensions.width < 375, [dimensions.width]);

  // Responsive values
  const responsiveValues = useMemo(() => ({
    // Font sizes
    titleSize: isTablet ? 24 : isSmallPhone ? 16 : 18,
    subtitleSize: isTablet ? 14 : isSmallPhone ? 11 : 12,
    questionTextSize: isTablet ? 22 : isSmallPhone ? 16 : 18,
    optionTextSize: isTablet ? 17 : isSmallPhone ? 14 : 15,
    explanationTextSize: isTablet ? 16 : isSmallPhone ? 13 : 14,

    // Spacing
    padding: isTablet ? 24 : isSmallPhone ? 12 : 16,
    cardPadding: isTablet ? 28 : isSmallPhone ? 16 : 20,
    gap: isTablet ? 24 : isSmallPhone ? 12 : 20,
    smallGap: isTablet ? 16 : isSmallPhone ? 8 : 12,

    // Sizes
    iconSize: isTablet ? 28 : isSmallPhone ? 20 : 24,
    buttonHeight: isTablet ? 52 : isSmallPhone ? 40 : 44,
    modalMaxWidth: isTablet ? 700 : dimensions.width - 40,
    modalMaxHeight: isTablet ? dimensions.height * 0.85 : dimensions.height * 0.90,

    // Image choices grid
    imageChoiceWidth: isTablet
      ? (dimensions.width - 120) / 2
      : isSmallPhone
        ? (dimensions.width - 60) / 2
        : (dimensions.width - 80) / 2,
    imageChoiceHeight: isTablet ? 160 : isSmallPhone ? 100 : 120,
  }), [dimensions.width, dimensions.height, isTablet, isSmallPhone]);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [showAnswers, setShowAnswers] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Admin Dashboard States
  const [bulkTextModalVisible, setBulkTextModalVisible] = useState(false);
  const [imageChoicesModalVisible, setImageChoicesModalVisible] = useState(false);
  const [addMediaModalVisible, setAddMediaModalVisible] = useState(false);
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [selectedQuestionForAction, setSelectedQuestionForAction] = useState<Question | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Bulk Text Form States
  const [bulkQuestions, setBulkQuestions] = useState<any[]>([]);
  const [bulkTextLoading, setBulkTextLoading] = useState(false);

  // Image Choices Form States
  const [imageChoicesForm, setImageChoicesForm] = useState({
    question_text: '',
    correct_answer_index: 0,
    explanation: '',
    difficulty_level: 'medium' as 'easy' | 'medium' | 'hard',
    points: 1,
  });
  const [imageChoicesOptions, setImageChoicesOptions] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [imageChoicesLoading, setImageChoicesLoading] = useState(false);

  // Add Media States
  const [questionMedia, setQuestionMedia] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [addMediaLoading, setAddMediaLoading] = useState(false);

  // Action States
  const [approvingQuestion, setApprovingQuestion] = useState(false);
  const [rejectingQuestion, setRejectingQuestion] = useState(false);
  const [deletingQuestion, setDeletingQuestion] = useState(false);

  const fetchQuestions = useCallback(
    async (showSpinner: boolean = true) => {
      if (!lessonId) return;

      try {
        if (showSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setError(null);

        const token = await storage.getItem('token');
        if (!token) {
          setError('يرجى تسجيل الدخول أولاً');
          return;
        }

        const response = await baseUrl.get<LessonQuestionsResponse>(
          `/api/question-bank-v2/lesson/${lessonId}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );

        if (response.data?.success && response.data.data) {
          setQuestions(response.data.data.questions || []);
        } else {
          throw new Error('فشل في جلب أسئلة الدرس');
        }
      } catch (err: any) {
        console.error('Error fetching lesson questions:', err);
        const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل أسئلة الدرس';
        setError(errorMessage);
        if (err.response?.status === 401) {
          router.replace('/login');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [lessonId, router]
  );

  // Check user role
  useEffect(() => {
    const checkUserRole = async () => {
      try {
        const userStr = await storage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          setIsAdmin(user?.role === 'admin');
        }
      } catch (err) {
        console.error('Error checking user role:', err);
      }
    };
    checkUserRole();
  }, []);

  useEffect(() => {
    fetchQuestions(true);
  }, [fetchQuestions]);

  const onRefresh = useCallback(() => {
    fetchQuestions(false);
  }, [fetchQuestions]);

  const handleSelectAnswer = (questionId: number, optionIndex: number) => {
    if (showAnswers) return; // Don't allow changes after showing answers
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: optionIndex,
    }));
  };

  const toggleShowAnswers = () => {
    setShowAnswers((prev) => !prev);
  };

  const getDifficultyColor = (level: string) => {
    switch (level) {
      case 'easy':
        return colors.success;
      case 'medium':
        return colors.warning;
      case 'hard':
        return colors.error;
      default:
        return colors.secondary;
    }
  };

  const getDifficultyText = (level: string) => {
    switch (level) {
      case 'easy':
        return 'سهل';
      case 'medium':
        return 'متوسط';
      case 'hard':
        return 'صعب';
      default:
        return level;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return colors.success;
      case 'rejected':
        return colors.error;
      case 'pending':
        return colors.warning;
      default:
        return colors.secondary;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'approved':
        return 'موافق عليه';
      case 'rejected':
        return 'مرفوض';
      case 'pending':
        return 'قيد المراجعة';
      default:
        return status;
    }
  };

  // Add new question to bulk form
  const addBulkQuestion = () => {
    setBulkQuestions([
      ...bulkQuestions,
      {
        question_text: '',
        options: [
          { option_index: 0, option_type: 'text', text_content: '' },
          { option_index: 1, option_type: 'text', text_content: '' },
          { option_index: 2, option_type: 'text', text_content: '' },
          { option_index: 3, option_type: 'text', text_content: '' },
        ],
        correct_answer_index: 0,
        explanation: '',
        difficulty_level: 'medium',
        points: 1,
      },
    ]);
  };

  // Remove question from bulk form
  const removeBulkQuestion = (index: number) => {
    setBulkQuestions(bulkQuestions.filter((_, i) => i !== index));
  };

  // Update bulk question
  const updateBulkQuestion = (index: number, field: string, value: any) => {
    const newQuestions = [...bulkQuestions];
    if (field.startsWith('option_')) {
      const optionIndex = parseInt(field.split('_')[1]);
      newQuestions[index].options[optionIndex].text_content = value;
    } else {
      newQuestions[index][field] = value;
    }
    setBulkQuestions(newQuestions);
  };

  // Submit bulk text questions
  const handleBulkTextSubmit = useCallback(async () => {
    if (!lessonId || bulkQuestions.length === 0) {
      Alert.alert('خطأ', 'يرجى إضافة سؤال واحد على الأقل');
      return;
    }

    // Validate all questions
    for (let i = 0; i < bulkQuestions.length; i++) {
      const q = bulkQuestions[i];
      if (!q.question_text.trim()) {
        Alert.alert('خطأ', `يرجى إدخال نص السؤال ${i + 1}`);
        return;
      }
      for (let j = 0; j < 4; j++) {
        if (!q.options[j]?.text_content?.trim()) {
          Alert.alert('خطأ', `يرجى إدخال جميع الخيارات للسؤال ${i + 1}`);
          return;
        }
      }
    }

    setBulkTextLoading(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setBulkTextLoading(false);
        return;
      }

      const response = await baseUrl.post<{ success: boolean; message: string; data: Question[] }>(
        '/api/question-bank-v2/bulk-text',
        {
          lesson_id: parseInt(lessonId),
          questions: bulkQuestions.map((q) => ({
            question_text: q.question_text.trim(),
            options: q.options.map((opt: any) => ({
              option_index: opt.option_index,
              option_type: 'text',
              text_content: opt.text_content.trim(),
            })),
            correct_answer_index: q.correct_answer_index,
            explanation: q.explanation?.trim() || '',
            difficulty_level: q.difficulty_level,
            points: q.points,
          })),
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.data?.success) {
        Alert.alert('نجح', response.data.message || 'تم إضافة الأسئلة بنجاح');
        setBulkTextModalVisible(false);
        setBulkQuestions([]);
        fetchQuestions(false);
      } else {
        throw new Error('فشل في إضافة الأسئلة');
      }
    } catch (error: any) {
      console.error('Error adding bulk questions:', error);
      const errorMessage = error.response?.data?.message || 'حدث خطأ في إضافة الأسئلة';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setBulkTextLoading(false);
    }
  }, [lessonId, bulkQuestions, fetchQuestions]);

  // Pick image for image choices
  const pickImageChoice = useCallback(async (index: number) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('الصلاحيات', 'نحتاج إذن للوصول للصور.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.length) return;
    const newOptions = [...imageChoicesOptions];
    newOptions[index] = result.assets[0];
    setImageChoicesOptions(newOptions);
  }, [imageChoicesOptions]);

  // Submit image choices question
  const handleImageChoicesSubmit = useCallback(async () => {
    if (!lessonId || !imageChoicesForm.question_text.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال نص السؤال');
      return;
    }

    if (imageChoicesOptions.length !== 4 || imageChoicesOptions.some((opt) => !opt)) {
      Alert.alert('خطأ', 'يرجى رفع 4 صور للخيارات');
      return;
    }

    setImageChoicesLoading(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setImageChoicesLoading(false);
        return;
      }

      const submitFormData = new FormData();
      submitFormData.append('question_text', imageChoicesForm.question_text.trim());
      submitFormData.append('lesson_id', lessonId);
      submitFormData.append('correct_answer_index', imageChoicesForm.correct_answer_index.toString());
      submitFormData.append('explanation', imageChoicesForm.explanation?.trim() || '');
      submitFormData.append('difficulty_level', imageChoicesForm.difficulty_level);
      submitFormData.append('points', imageChoicesForm.points.toString());

      for (let i = 0; i < 4; i++) {
        if (imageChoicesOptions[i]?.uri) {
          const name = imageChoicesOptions[i].fileName || `option_${i}_${Date.now()}.jpg`;
          const type = imageChoicesOptions[i].mimeType || 'image/jpeg';
          // @ts-ignore - React Native FormData file shape
          submitFormData.append(`option_${i}`, { uri: imageChoicesOptions[i].uri, name, type });
        }
      }

      const response = await baseUrl.post<{ success: boolean; message: string; data: Question }>(
        '/api/question-bank-v2/image-choices',
        submitFormData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      if (response.data?.success) {
        Alert.alert('نجح', response.data.message || 'تم إضافة السؤال بنجاح');
        setImageChoicesModalVisible(false);
        setImageChoicesForm({
          question_text: '',
          correct_answer_index: 0,
          explanation: '',
          difficulty_level: 'medium',
          points: 1,
        });
        setImageChoicesOptions([]);
        fetchQuestions(false);
      } else {
        throw new Error('فشل في إضافة السؤال');
      }
    } catch (error: any) {
      console.error('Error adding image choices question:', error);
      const errorMessage = error.response?.data?.message || 'حدث خطأ في إضافة السؤال';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setImageChoicesLoading(false);
    }
  }, [lessonId, imageChoicesForm, imageChoicesOptions, fetchQuestions]);

  // Pick image for question media
  const pickQuestionMedia = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('الصلاحيات', 'نحتاج إذن للوصول للصور.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.length) return;
    setQuestionMedia(result.assets[0]);
  }, []);

  // Submit question media
  const handleAddMediaSubmit = useCallback(async () => {
    if (!selectedQuestionForAction || !questionMedia) {
      Alert.alert('خطأ', 'يرجى اختيار صورة');
      return;
    }

    setAddMediaLoading(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setAddMediaLoading(false);
        return;
      }

      const submitFormData = new FormData();
      const name = questionMedia.fileName || `question-media-${Date.now()}.jpg`;
      const type = questionMedia.mimeType || 'image/jpeg';
      // @ts-ignore - React Native FormData file shape
      submitFormData.append('media', { uri: questionMedia.uri, name, type });
      submitFormData.append('media_type', 'image');

      const response = await baseUrl.post<{ success: boolean; message: string; data: Media }>(
        `/api/question-bank-v2/${selectedQuestionForAction.id}/media`,
        submitFormData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      if (response.data?.success) {
        Alert.alert('نجح', response.data.message || 'تم إضافة الصورة بنجاح');
        setAddMediaModalVisible(false);
        setSelectedQuestionForAction(null);
        setQuestionMedia(null);
        fetchQuestions(false);
      } else {
        throw new Error('فشل في إضافة الصورة');
      }
    } catch (error: any) {
      console.error('Error adding question media:', error);
      const errorMessage = error.response?.data?.message || 'حدث خطأ في إضافة الصورة';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setAddMediaLoading(false);
    }
  }, [selectedQuestionForAction, questionMedia, fetchQuestions]);

  // Approve question
  const handleApproveQuestion = useCallback(async (question: Question) => {
    setApprovingQuestion(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setApprovingQuestion(false);
        return;
      }

      const response = await baseUrl.put<{ success: boolean; message: string; data: Question }>(
        `/api/question-bank-v2/${question.id}/status`,
        { status: 'approved' },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.data?.success) {
        Alert.alert('نجح', response.data.message || 'تمت الموافقة على السؤال');
        fetchQuestions(false);
      } else {
        throw new Error('فشل في الموافقة على السؤال');
      }
    } catch (error: any) {
      console.error('Error approving question:', error);
      const errorMessage = error.response?.data?.message || 'حدث خطأ في الموافقة على السؤال';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setApprovingQuestion(false);
    }
  }, [fetchQuestions]);

  // Reject question
  const handleRejectQuestion = useCallback(async () => {
    if (!selectedQuestionForAction || !rejectionReason.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال سبب الرفض');
      return;
    }

    setRejectingQuestion(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setRejectingQuestion(false);
        return;
      }

      const response = await baseUrl.put<{ success: boolean; message: string; data: Question }>(
        `/api/question-bank-v2/${selectedQuestionForAction.id}/status`,
        {
          status: 'rejected',
          rejection_reason: rejectionReason.trim(),
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.data?.success) {
        Alert.alert('نجح', response.data.message || 'تم رفض السؤال');
        setRejectModalVisible(false);
        setSelectedQuestionForAction(null);
        setRejectionReason('');
        fetchQuestions(false);
      } else {
        throw new Error('فشل في رفض السؤال');
      }
    } catch (error: any) {
      console.error('Error rejecting question:', error);
      const errorMessage = error.response?.data?.message || 'حدث خطأ في رفض السؤال';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setRejectingQuestion(false);
    }
  }, [selectedQuestionForAction, rejectionReason, fetchQuestions]);

  // Delete question
  const handleDeleteQuestion = useCallback(async (question: Question) => {
    Alert.alert(
      'حذف السؤال',
      `هل أنت متأكد من حذف هذا السؤال؟`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            setDeletingQuestion(true);
            try {
              const token = await storage.getItem('token');
              if (!token) {
                Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
                setDeletingQuestion(false);
                return;
              }

              const response = await baseUrl.delete<{ success: boolean; message: string }>(
                `/api/question-bank-v2/${question.id}`,
                {
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                }
              );

              if (response.data?.success) {
                Alert.alert('نجح', response.data.message || 'تم حذف السؤال بنجاح');
                fetchQuestions(false);
              } else {
                throw new Error('فشل في حذف السؤال');
              }
            } catch (error: any) {
              console.error('Error deleting question:', error);
              const errorMessage = error.response?.data?.message || 'حدث خطأ في حذف السؤال';
              Alert.alert('خطأ', errorMessage);
            } finally {
              setDeletingQuestion(false);
            }
          },
        },
      ]
    );
  }, [fetchQuestions]);

  if (loading && questions.length === 0) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.loadingScreen}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <SafeAreaView style={styles.loadingContainer} edges={['top']}>
          <View style={[styles.loadingBlob, styles.loadingBlob1, { backgroundColor: colorScheme === 'dark' ? colors.primary + '15' : 'rgba(59,130,246,0.1)' }]} />
          <View style={[styles.loadingBlob, styles.loadingBlob2, { backgroundColor: colorScheme === 'dark' ? '#8B5CF6' + '15' : 'rgba(139,92,246,0.1)' }]} />

          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.loadingCard, { borderColor: colors.cardBorder }]}
          >
            <LinearGradient
              colors={[colors.primary + '20', colors.primary + '10']}
              style={styles.loadingIconWrapper}
            >
              <MaterialIcons name="quiz" size={64} color={colors.primary} />
            </LinearGradient>
            <Text style={[styles.loadingTitle, { color: colors.text }]}>جاري التحميل...</Text>
            <Text style={[styles.loadingSubtitle, { color: colors.secondary }]}>جاري تحميل أسئلة الدرس</Text>
            <View style={styles.loadingSpinnerContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          </LinearGradient>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  if (error && questions.length === 0) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.container}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={[styles.backButton, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}
            >
              <MaterialIcons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>
          <View style={styles.emptyContainer}>
            <LinearGradient
              colors={[colors.error + '20', colors.error + '10']}
              style={styles.emptyIconWrapper}
            >
              <MaterialIcons name="error-outline" size={64} color={colors.error} />
            </LinearGradient>
            <Text style={[styles.emptyText, { color: colors.text }]}>{error}</Text>
            <TouchableOpacity
              onPress={() => fetchQuestions(true)}
              style={[styles.retryButton, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
      style={styles.container}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.cardBackground, borderBottomColor: colors.cardBorder, paddingHorizontal: responsiveValues.padding, paddingVertical: isTablet ? 16 : 12 }]}>
          {/* Top Row: Back Button + Title */}
          <View style={styles.headerTopRow}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={[styles.backButton, { backgroundColor: colors.surfaceVariant + '40', borderColor: colors.cardBorder, width: responsiveValues.buttonHeight, height: responsiveValues.buttonHeight }]}
              activeOpacity={0.7}
            >
              <MaterialIcons name="arrow-back" size={responsiveValues.iconSize} color={colors.text} />
            </TouchableOpacity>
            <View style={[styles.headerContent, { flex: 1, marginLeft: responsiveValues.smallGap }]}>
              <LinearGradient
                colors={[colors.primary + '20', colors.primary + '10']}
                style={[styles.headerIconWrapper, { width: responsiveValues.buttonHeight, height: responsiveValues.buttonHeight }]}
              >
                <MaterialIcons name="quiz" size={responsiveValues.iconSize} color={colors.primary} />
              </LinearGradient>
              <View style={styles.headerTextWrapper}>
                <Text style={[styles.headerTitle, { color: colors.text, fontSize: responsiveValues.titleSize }]} numberOfLines={1}>
                  أسئلة الدرس
                </Text>
                <Text style={[styles.headerSubtitle, { color: colors.secondary, fontSize: responsiveValues.subtitleSize }]} numberOfLines={1}>
                  {questions.length} {questions.length === 1 ? 'سؤال' : 'سؤال'}
                </Text>
              </View>
            </View>
          </View>

          {/* Bottom Row: Action Buttons */}
          {(questions.length > 0 || isAdmin) && (
            <View style={[styles.headerBottomRow, { marginTop: isTablet ? 12 : 10, gap: isTablet ? 10 : 8 }]}>
              {questions.length > 0 && (
                <TouchableOpacity
                  onPress={toggleShowAnswers}
                  style={[styles.showAnswersButton, {
                    backgroundColor: showAnswers ? colors.success : colors.primary,
                    paddingHorizontal: isTablet ? 16 : isSmallPhone ? 10 : 12,
                    paddingVertical: isTablet ? 10 : isSmallPhone ? 7 : 8,
                    borderRadius: isTablet ? 12 : 10,
                    flex: isAdmin ? 0 : 1,
                  }]}
                  activeOpacity={0.8}
                >
                  <MaterialIcons name={showAnswers ? 'visibility-off' : 'visibility'} size={isTablet ? 22 : isSmallPhone ? 16 : 18} color="#FFFFFF" />
                  {!isSmallPhone && (
                    <Text style={[styles.showAnswersButtonText, { fontSize: isTablet ? 14 : 12, marginLeft: 6 }]}>
                      {showAnswers ? 'إخفاء الإجابات' : 'عرض الإجابات'}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
              {isAdmin && (
                <View style={[styles.adminActions, { flex: 1, gap: isTablet ? 10 : 8 }]}>
                  <TouchableOpacity
                    onPress={() => setBulkTextModalVisible(true)}
                    style={[styles.adminActionButton, {
                      backgroundColor: colors.primary,
                      paddingHorizontal: isTablet ? 14 : isSmallPhone ? 8 : 10,
                      paddingVertical: isTablet ? 10 : isSmallPhone ? 7 : 8,
                      borderRadius: isTablet ? 12 : 10,
                      flex: 1,
                    }]}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons name="add" size={isTablet ? 20 : isSmallPhone ? 14 : 16} color="#FFFFFF" />
                    {!isSmallPhone && (
                      <Text style={[styles.adminActionButtonText, { fontSize: isTablet ? 13 : 10, marginLeft: 4 }]}>نصية</Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setImageChoicesModalVisible(true)}
                    style={[styles.adminActionButton, {
                      backgroundColor: colors.warning,
                      paddingHorizontal: isTablet ? 14 : isSmallPhone ? 8 : 10,
                      paddingVertical: isTablet ? 10 : isSmallPhone ? 7 : 8,
                      borderRadius: isTablet ? 12 : 10,
                      flex: 1,
                    }]}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons name="image" size={isTablet ? 20 : isSmallPhone ? 14 : 16} color="#FFFFFF" />
                    {!isSmallPhone && (
                      <Text style={[styles.adminActionButtonText, { fontSize: isTablet ? 13 : 10, marginLeft: 4 }]}>صور</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[styles.scrollContent, { padding: responsiveValues.padding, paddingBottom: responsiveValues.padding * 2 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Decorative Blobs */}
          <View style={[styles.blob, styles.blobTop, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(59,130,246,0.08)' }]} />
          <View style={[styles.blob, styles.blobBottom, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(168,85,247,0.08)' }]} />

          {questions.length === 0 ? (
            <View style={styles.emptyContainer}>
              <LinearGradient
                colors={[colors.secondary + '20', colors.secondary + '10']}
                style={styles.emptyIconWrapper}
              >
                <MaterialIcons name="quiz" size={64} color={colors.secondary} />
              </LinearGradient>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد أسئلة</Text>
              <Text style={[styles.emptySubtitle, { color: colors.secondary }]}>
                لم يتم إضافة أي أسئلة لهذا الدرس بعد
              </Text>
            </View>
          ) : (
            <View style={[styles.questionsList, { gap: responsiveValues.gap }]}>
              {questions.map((question, index) => {
                const selectedAnswer = selectedAnswers[question.id];
                const isCorrect = selectedAnswer === question.correct_answer_index;
                const showResult = showAnswers && selectedAnswer !== undefined;

                return (
                  <View
                    key={question.id}
                    style={[
                      styles.questionCard,
                      {
                        backgroundColor: colors.cardBackground,
                        borderColor: colors.cardBorder,
                        padding: responsiveValues.cardPadding,
                        borderRadius: isTablet ? 24 : 20,
                      },
                    ]}
                  >
                    <LinearGradient
                      colors={colorScheme === 'dark' ? ['transparent', 'transparent'] : ['rgba(59,130,246,0.02)', 'rgba(139,92,246,0.02)']}
                      style={styles.questionCardGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    />

                    {/* Question Header */}
                    <View style={[styles.questionHeader, { marginBottom: responsiveValues.smallGap }]}>
                      <View style={styles.questionNumberWrapper}>
                        <LinearGradient
                          colors={[colors.primary + '20', colors.primary + '10']}
                          style={[styles.questionNumberCircle, { width: isTablet ? 48 : isSmallPhone ? 36 : 40, height: isTablet ? 48 : isSmallPhone ? 36 : 40 }]}
                        >
                          <Text style={[styles.questionNumber, { color: colors.primary, fontSize: isTablet ? 20 : isSmallPhone ? 16 : 18 }]}>{index + 1}</Text>
                        </LinearGradient>
                      </View>
                      <View style={[styles.questionMeta, { gap: isTablet ? 10 : 8, flexWrap: isSmallPhone ? 'wrap' : 'nowrap' }]}>
                        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(question.status) + '15', paddingHorizontal: isTablet ? 12 : 10, paddingVertical: isTablet ? 6 : 4 }]}>
                          <Text style={[styles.statusText, { color: getStatusColor(question.status), fontSize: isTablet ? 12 : isSmallPhone ? 10 : 11 }]}>
                            {getStatusText(question.status)}
                          </Text>
                        </View>
                        <View style={[styles.difficultyBadge, { backgroundColor: getDifficultyColor(question.difficulty_level) + '15', paddingHorizontal: isTablet ? 12 : 10, paddingVertical: isTablet ? 6 : 4 }]}>
                          <Text style={[styles.difficultyText, { color: getDifficultyColor(question.difficulty_level), fontSize: isTablet ? 12 : isSmallPhone ? 10 : 11 }]}>
                            {getDifficultyText(question.difficulty_level)}
                          </Text>
                        </View>
                        <View style={[styles.pointsBadge, { backgroundColor: colors.warning + '15', paddingHorizontal: isTablet ? 12 : 10, paddingVertical: isTablet ? 6 : 4 }]}>
                          <MaterialIcons name="star" size={isTablet ? 16 : isSmallPhone ? 12 : 14} color={colors.warning} />
                          <Text style={[styles.pointsText, { color: colors.warning, fontSize: isTablet ? 12 : isSmallPhone ? 10 : 11 }]}>{question.points} نقطة</Text>
                        </View>
                      </View>
                    </View>

                    {/* Admin Actions */}
                    {isAdmin && (
                      <View style={[styles.questionAdminActions, { borderTopColor: colors.cardBorder, gap: isTablet ? 10 : 8, paddingTop: responsiveValues.smallGap }]}>
                        {question.status === 'pending' && (
                          <>
                            <TouchableOpacity
                              style={[styles.adminActionIcon, { backgroundColor: colors.success + '15', borderColor: colors.success, width: isTablet ? 48 : isSmallPhone ? 36 : 40, height: isTablet ? 48 : isSmallPhone ? 36 : 40 }]}
                              onPress={() => handleApproveQuestion(question)}
                              disabled={approvingQuestion}
                              activeOpacity={0.8}
                            >
                              <MaterialIcons name="check-circle" size={isTablet ? 22 : isSmallPhone ? 16 : 18} color={colors.success} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.adminActionIcon, { backgroundColor: colors.error + '15', borderColor: colors.error, width: isTablet ? 48 : isSmallPhone ? 36 : 40, height: isTablet ? 48 : isSmallPhone ? 36 : 40 }]}
                              onPress={() => {
                                setSelectedQuestionForAction(question);
                                setRejectionReason('');
                                setRejectModalVisible(true);
                              }}
                              disabled={rejectingQuestion}
                              activeOpacity={0.8}
                            >
                              <MaterialIcons name="cancel" size={isTablet ? 22 : isSmallPhone ? 16 : 18} color={colors.error} />
                            </TouchableOpacity>
                          </>
                        )}
                        {!question.media && (
                          <TouchableOpacity
                            style={[styles.adminActionIcon, { backgroundColor: colors.primary + '15', borderColor: colors.primary, width: isTablet ? 48 : isSmallPhone ? 36 : 40, height: isTablet ? 48 : isSmallPhone ? 36 : 40 }]}
                            onPress={() => {
                              setSelectedQuestionForAction(question);
                              setQuestionMedia(null);
                              setAddMediaModalVisible(true);
                            }}
                            activeOpacity={0.8}
                          >
                            <MaterialIcons name="add-photo-alternate" size={isTablet ? 22 : isSmallPhone ? 16 : 18} color={colors.primary} />
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={[styles.adminActionIcon, { backgroundColor: colors.error + '15', borderColor: colors.error, width: isTablet ? 48 : isSmallPhone ? 36 : 40, height: isTablet ? 48 : isSmallPhone ? 36 : 40 }]}
                          onPress={() => handleDeleteQuestion(question)}
                          disabled={deletingQuestion}
                          activeOpacity={0.8}
                        >
                          <MaterialIcons name="delete" size={isTablet ? 22 : isSmallPhone ? 16 : 18} color={colors.error} />
                        </TouchableOpacity>
                      </View>
                    )}

                    {/* Rejection Reason */}
                    {question.status === 'rejected' && question.rejection_reason && (
                      <View style={[styles.rejectionReasonContainer, { backgroundColor: colors.error + '10', borderColor: colors.error, padding: isTablet ? 16 : 12, borderRadius: isTablet ? 14 : 12, marginTop: responsiveValues.smallGap }]}>
                        <View style={[styles.rejectionReasonHeader, { gap: isTablet ? 8 : 6, marginBottom: isTablet ? 8 : 6 }]}>
                          <MaterialIcons name="error-outline" size={isTablet ? 20 : isSmallPhone ? 14 : 16} color={colors.error} />
                          <Text style={[styles.rejectionReasonTitle, { color: colors.error, fontSize: isTablet ? 15 : isSmallPhone ? 12 : 13 }]}>سبب الرفض:</Text>
                        </View>
                        <Text style={[styles.rejectionReasonText, { color: colors.text, fontSize: isTablet ? 15 : isSmallPhone ? 12 : 13, lineHeight: isTablet ? 24 : isSmallPhone ? 18 : 20 }]}>{question.rejection_reason}</Text>
                      </View>
                    )}

                    {/* Question Media */}
                    {question.media && question.media.media_type === 'image' && (
                      <View style={[styles.questionMediaContainer, { height: isTablet ? 280 : isSmallPhone ? 160 : 200, marginBottom: responsiveValues.smallGap }]}>
                        <Image
                          source={{ uri: question.media.media_url }}
                          style={styles.questionMedia}
                          contentFit="cover"
                        />
                      </View>
                    )}

                    {/* Question Text */}
                    <View style={[styles.questionTextContainer, { marginBottom: responsiveValues.smallGap }]}>
                      <Text style={[styles.questionText, { color: colors.text, fontSize: responsiveValues.questionTextSize, lineHeight: isTablet ? 32 : isSmallPhone ? 24 : 28 }]}>{question.question_text}</Text>
                    </View>

                    {/* Options */}
                    <View style={[styles.optionsContainer, { gap: responsiveValues.smallGap, marginBottom: responsiveValues.smallGap }]}>
                      {question.options
                        .sort((a, b) => a.option_index - b.option_index)
                        .map((option) => {
                          const isSelected = selectedAnswer === option.option_index;
                          const isCorrectAnswer = option.option_index === question.correct_answer_index;
                          const showCorrect = showAnswers && isCorrectAnswer;
                          const showWrong = showAnswers && isSelected && !isCorrectAnswer;

                          let optionBackgroundColor = colors.cardBackground;
                          let optionBorderColor = colors.cardBorder;
                          let optionBorderWidth = 1.5;
                          if (isSelected) {
                            optionBackgroundColor = colors.primary + '15';
                            optionBorderColor = colors.primary;
                            optionBorderWidth = 2;
                          }
                          if (showCorrect) {
                            optionBackgroundColor = colors.success + '15';
                            optionBorderColor = colors.success;
                            optionBorderWidth = 2;
                          }
                          if (showWrong) {
                            optionBackgroundColor = colors.error + '15';
                            optionBorderColor = colors.error;
                            optionBorderWidth = 2;
                          }

                          return (
                            <TouchableOpacity
                              key={option.id}
                              style={[
                                styles.optionItem,
                                {
                                  backgroundColor: optionBackgroundColor,
                                  borderColor: optionBorderColor,
                                  borderWidth: optionBorderWidth,
                                  padding: isTablet ? 18 : isSmallPhone ? 12 : 14,
                                  minHeight: isTablet ? 64 : isSmallPhone ? 48 : 56,
                                  borderRadius: isTablet ? 14 : 12,
                                },
                              ]}
                              onPress={() => handleSelectAnswer(question.id, option.option_index)}
                              disabled={showAnswers}
                              activeOpacity={0.7}
                            >
                              <View style={[styles.optionContent, { gap: isTablet ? 14 : 12 }]}>
                                <View style={[styles.optionIndex, { backgroundColor: colors.surfaceVariant + '40', width: isTablet ? 36 : isSmallPhone ? 28 : 32, height: isTablet ? 36 : isSmallPhone ? 28 : 32 }]}>
                                  <Text style={[styles.optionIndexText, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 12 : 14 }]}>
                                    {String.fromCharCode(65 + option.option_index)}
                                  </Text>
                                </View>
                                {option.option_type === 'text' ? (
                                  <Text style={[styles.optionText, { color: colors.text, fontSize: responsiveValues.optionTextSize, lineHeight: isTablet ? 26 : isSmallPhone ? 20 : 22 }]}>{option.text_content}</Text>
                                ) : (
                                  <View style={[styles.optionImageContainer, { height: isTablet ? 100 : isSmallPhone ? 60 : 80 }]}>
                                    {option.image_url ? (
                                      <Image
                                        source={{ uri: option.image_url }}
                                        style={styles.optionImage}
                                        contentFit="cover"
                                      />
                                    ) : (
                                      <View style={[styles.optionImagePlaceholder, { backgroundColor: colors.surfaceVariant + '40' }]}>
                                        <MaterialIcons name="image" size={isTablet ? 28 : isSmallPhone ? 20 : 24} color={colors.secondary} />
                                      </View>
                                    )}
                                  </View>
                                )}
                                {isSelected && !showAnswers && (
                                  <MaterialIcons name="radio-button-checked" size={isTablet ? 24 : isSmallPhone ? 18 : 20} color={colors.primary} />
                                )}
                                {showCorrect && (
                                  <MaterialIcons name="check-circle" size={isTablet ? 24 : isSmallPhone ? 18 : 20} color={colors.success} />
                                )}
                                {showWrong && (
                                  <MaterialIcons name="cancel" size={isTablet ? 24 : isSmallPhone ? 18 : 20} color={colors.error} />
                                )}
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                    </View>

                    {/* Explanation */}
                    {showAnswers && question.explanation && (
                      <View style={[styles.explanationContainer, { backgroundColor: colors.primary + '10', borderColor: colors.primary, padding: isTablet ? 20 : 16, borderRadius: isTablet ? 14 : 12 }]}>
                        <View style={[styles.explanationHeader, { gap: isTablet ? 10 : 8, marginBottom: isTablet ? 10 : 8 }]}>
                          <MaterialIcons name="lightbulb" size={isTablet ? 24 : isSmallPhone ? 18 : 20} color={colors.primary} />
                          <Text style={[styles.explanationTitle, { color: colors.primary, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14 }]}>التوضيح</Text>
                        </View>
                        <Text style={[styles.explanationText, { color: colors.text, fontSize: responsiveValues.explanationTextSize, lineHeight: isTablet ? 26 : isSmallPhone ? 20 : 22 }]}>{question.explanation}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Bulk Text Questions Modal */}
      <Modal
        visible={bulkTextModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBulkTextModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder, maxWidth: responsiveValues.modalMaxWidth, maxHeight: responsiveValues.modalMaxHeight }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder, padding: isTablet ? 24 : 20 }]}>
              <Text style={[styles.modalTitle, { color: colors.text, fontSize: isTablet ? 24 : isSmallPhone ? 18 : 20 }]}>إضافة أسئلة نصية جماعية</Text>
              <TouchableOpacity onPress={() => setBulkTextModalVisible(false)}>
                <MaterialIcons name="close" size={isTablet ? 28 : isSmallPhone ? 22 : 24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={[styles.modalScrollView, { maxHeight: isTablet ? 600 : 500 }]} showsVerticalScrollIndicator={false}>
              <View style={[styles.modalBody, { padding: isTablet ? 24 : 20 }]}>
                <View style={[styles.bulkQuestionsList, { gap: isTablet ? 24 : 20 }]}>
                  {bulkQuestions.map((question, qIndex) => (
                    <View key={qIndex} style={[styles.bulkQuestionCard, { backgroundColor: colors.surfaceVariant + '20', borderColor: colors.cardBorder, padding: isTablet ? 20 : 16, borderRadius: isTablet ? 18 : 16 }]}>
                      <View style={[styles.bulkQuestionHeader, { marginBottom: isTablet ? 20 : 16 }]}>
                        <Text style={[styles.bulkQuestionNumber, { color: colors.text, fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16 }]}>سؤال {qIndex + 1}</Text>
                        {bulkQuestions.length > 1 && (
                          <TouchableOpacity
                            onPress={() => removeBulkQuestion(qIndex)}
                            style={[styles.removeQuestionButton, { backgroundColor: colors.error + '15', width: isTablet ? 40 : isSmallPhone ? 28 : 32, height: isTablet ? 40 : isSmallPhone ? 28 : 32 }]}
                          >
                            <MaterialIcons name="delete" size={isTablet ? 22 : isSmallPhone ? 16 : 18} color={colors.error} />
                          </TouchableOpacity>
                        )}
                      </View>

                      <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                        <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>نص السؤال *</Text>
                        <TextInput
                          style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                          placeholder="أدخل نص السؤال"
                          placeholderTextColor={colors.secondary}
                          value={question.question_text}
                          onChangeText={(text) => updateBulkQuestion(qIndex, 'question_text', text)}
                          multiline
                        />
                      </View>

                      <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                        <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>الخيارات *</Text>
                        {question.options.map((option: any, optIndex: number) => (
                          <View key={optIndex} style={[styles.optionInputRow, { gap: isTablet ? 10 : 8, marginBottom: isTablet ? 14 : 12 }]}>
                            <View style={[styles.optionIndexBadge, { backgroundColor: colors.primary + '15', width: isTablet ? 36 : isSmallPhone ? 28 : 32, height: isTablet ? 36 : isSmallPhone ? 28 : 32 }]}>
                              <Text style={[styles.optionIndexBadgeText, { color: colors.primary, fontSize: isTablet ? 16 : isSmallPhone ? 12 : 14 }]}>
                                {String.fromCharCode(65 + optIndex)}
                              </Text>
                            </View>
                            <TextInput
                              style={[styles.optionInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 14 : 12, paddingVertical: isTablet ? 12 : 10, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, borderRadius: isTablet ? 12 : 10 }]}
                              placeholder={`الخيار ${String.fromCharCode(65 + optIndex)}`}
                              placeholderTextColor={colors.secondary}
                              value={option.text_content}
                              onChangeText={(text) => updateBulkQuestion(qIndex, `option_${optIndex}`, text)}
                            />
                            <TouchableOpacity
                              style={[styles.correctAnswerButton, { backgroundColor: question.correct_answer_index === optIndex ? colors.success : colors.surfaceVariant + '40', borderColor: question.correct_answer_index === optIndex ? colors.success : colors.cardBorder, width: isTablet ? 40 : isSmallPhone ? 32 : 36, height: isTablet ? 40 : isSmallPhone ? 32 : 36 }]}
                              onPress={() => updateBulkQuestion(qIndex, 'correct_answer_index', optIndex)}
                            >
                              <MaterialIcons
                                name={question.correct_answer_index === optIndex ? 'check-circle' : 'radio-button-unchecked'}
                                size={isTablet ? 24 : isSmallPhone ? 18 : 20}
                                color={question.correct_answer_index === optIndex ? '#FFFFFF' : colors.secondary}
                              />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>

                      <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                        <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>التوضيح</Text>
                        <TextInput
                          style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, minHeight: isTablet ? 120 : 100, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                          placeholder="أدخل توضيح الإجابة (اختياري)"
                          placeholderTextColor={colors.secondary}
                          value={question.explanation}
                          onChangeText={(text) => updateBulkQuestion(qIndex, 'explanation', text)}
                          multiline
                          numberOfLines={3}
                        />
                      </View>

                      <View style={[styles.formRow, { gap: isTablet ? 16 : 12 }]}>
                        <View style={[styles.formGroup, { flex: 1 }]}>
                          <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>مستوى الصعوبة</Text>
                          <View style={[styles.difficultyButtons, { gap: isTablet ? 10 : 8 }]}>
                            {['easy', 'medium', 'hard'].map((level) => (
                              <TouchableOpacity
                                key={level}
                                style={[
                                  styles.difficultyButton,
                                  {
                                    backgroundColor: question.difficulty_level === level ? getDifficultyColor(level) : colors.surfaceVariant + '40',
                                    borderColor: question.difficulty_level === level ? getDifficultyColor(level) : colors.cardBorder,
                                    paddingVertical: isTablet ? 12 : 10,
                                    borderRadius: isTablet ? 12 : 10,
                                  },
                                ]}
                                onPress={() => updateBulkQuestion(qIndex, 'difficulty_level', level)}
                              >
                                <Text
                                  style={[
                                    styles.difficultyButtonText,
                                    { color: question.difficulty_level === level ? '#FFFFFF' : colors.text, fontSize: isTablet ? 14 : isSmallPhone ? 11 : 13 },
                                  ]}
                                >
                                  {getDifficultyText(level)}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                        <View style={[styles.formGroup, { flex: 1 }]}>
                          <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>النقاط</Text>
                          <TextInput
                            style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                            placeholder="1"
                            placeholderTextColor={colors.secondary}
                            value={question.points?.toString() || '1'}
                            onChangeText={(text) => updateBulkQuestion(qIndex, 'points', parseInt(text) || 1)}
                            keyboardType="numeric"
                          />
                        </View>
                      </View>
                    </View>
                  ))}
                </View>

                {bulkQuestions.length === 0 && (
                  <View style={[styles.emptyBulkQuestions, { paddingVertical: isTablet ? 50 : 40 }]}>
                    <MaterialIcons name="quiz" size={isTablet ? 64 : isSmallPhone ? 40 : 48} color={colors.secondary} />
                    <Text style={[styles.emptyBulkQuestionsText, { color: colors.secondary, fontSize: isTablet ? 16 : isSmallPhone ? 12 : 14, marginTop: isTablet ? 16 : 12 }]}>لا توجد أسئلة</Text>
                  </View>
                )}

                <TouchableOpacity
                  onPress={addBulkQuestion}
                  style={[styles.addQuestionButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12, gap: isTablet ? 10 : 8 }]}
                >
                  <MaterialIcons name="add" size={isTablet ? 24 : isSmallPhone ? 18 : 20} color={colors.primary} />
                  <Text style={[styles.addQuestionButtonText, { color: colors.primary, fontSize: isTablet ? 17 : isSmallPhone ? 13 : 15 }]}>إضافة سؤال</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder, padding: isTablet ? 24 : 20, gap: isTablet ? 16 : 12 }]}>
              <TouchableOpacity
                onPress={() => {
                  setBulkTextModalVisible(false);
                  setBulkQuestions([]);
                }}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12 }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text, fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16 }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleBulkTextSubmit}
                disabled={bulkTextLoading || bulkQuestions.length === 0}
                style={[
                  styles.modalButton,
                  styles.modalButtonSave,
                  { backgroundColor: colors.primary, opacity: bulkQuestions.length === 0 ? 0.5 : 1, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12 },
                ]}
              >
                {bulkTextLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF', fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16 }]}>إضافة الأسئلة</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Image Choices Question Modal */}
      <Modal
        visible={imageChoicesModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setImageChoicesModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder, maxWidth: responsiveValues.modalMaxWidth, maxHeight: responsiveValues.modalMaxHeight }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder, padding: isTablet ? 24 : 20 }]}>
              <Text style={[styles.modalTitle, { color: colors.text, fontSize: isTablet ? 24 : isSmallPhone ? 18 : 20 }]}>إضافة سؤال باختيارات صور</Text>
              <TouchableOpacity onPress={() => setImageChoicesModalVisible(false)}>
                <MaterialIcons name="close" size={isTablet ? 28 : isSmallPhone ? 22 : 24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={[styles.modalScrollView, { maxHeight: isTablet ? 600 : 500 }]} showsVerticalScrollIndicator={false}>
              <View style={[styles.modalBody, { padding: isTablet ? 24 : 20 }]}>
                <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                  <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>نص السؤال *</Text>
                  <TextInput
                    style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                    placeholder="أدخل نص السؤال"
                    placeholderTextColor={colors.secondary}
                    value={imageChoicesForm.question_text}
                    onChangeText={(text) => setImageChoicesForm({ ...imageChoicesForm, question_text: text })}
                    multiline
                  />
                </View>

                <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                  <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>صور الخيارات * (4 صور)</Text>
                  <View style={[styles.imageChoicesGrid, { gap: isTablet ? 16 : 12 }]}>
                    {[0, 1, 2, 3].map((index) => (
                      <View key={index} style={[styles.imageChoiceItem, { width: responsiveValues.imageChoiceWidth }]}>
                        <TouchableOpacity
                          style={[styles.imageChoiceButton, { backgroundColor: colors.surfaceVariant + '40', borderColor: colors.cardBorder, height: responsiveValues.imageChoiceHeight, borderRadius: isTablet ? 14 : 12 }]}
                          onPress={() => pickImageChoice(index)}
                        >
                          {imageChoicesOptions[index] ? (
                            <Image source={{ uri: imageChoicesOptions[index].uri }} style={styles.imageChoicePreview} contentFit="cover" />
                          ) : (
                            <View style={styles.imageChoicePlaceholder}>
                              <MaterialIcons name="add-photo-alternate" size={isTablet ? 40 : isSmallPhone ? 28 : 32} color={colors.secondary} />
                              <Text style={[styles.imageChoicePlaceholderText, { color: colors.secondary, fontSize: isTablet ? 20 : isSmallPhone ? 14 : 16 }]}>
                                {String.fromCharCode(65 + index)}
                              </Text>
                            </View>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.correctAnswerButton, { backgroundColor: imageChoicesForm.correct_answer_index === index ? colors.success : colors.surfaceVariant + '40', borderColor: imageChoicesForm.correct_answer_index === index ? colors.success : colors.cardBorder, width: isTablet ? 40 : isSmallPhone ? 32 : 36, height: isTablet ? 40 : isSmallPhone ? 32 : 36, position: 'absolute', bottom: isTablet ? 8 : 6, right: isTablet ? 8 : 6 }]}
                          onPress={() => setImageChoicesForm({ ...imageChoicesForm, correct_answer_index: index })}
                        >
                          <MaterialIcons
                            name={imageChoicesForm.correct_answer_index === index ? 'check-circle' : 'radio-button-unchecked'}
                            size={isTablet ? 20 : isSmallPhone ? 14 : 16}
                            color={imageChoicesForm.correct_answer_index === index ? '#FFFFFF' : colors.secondary}
                          />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                  <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>التوضيح</Text>
                  <TextInput
                    style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, minHeight: isTablet ? 120 : 100, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                    placeholder="أدخل توضيح الإجابة (اختياري)"
                    placeholderTextColor={colors.secondary}
                    value={imageChoicesForm.explanation}
                    onChangeText={(text) => setImageChoicesForm({ ...imageChoicesForm, explanation: text })}
                    multiline
                    numberOfLines={3}
                  />
                </View>

                <View style={[styles.formRow, { gap: isTablet ? 16 : 12 }]}>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>مستوى الصعوبة</Text>
                    <View style={[styles.difficultyButtons, { gap: isTablet ? 10 : 8 }]}>
                      {['easy', 'medium', 'hard'].map((level) => (
                        <TouchableOpacity
                          key={level}
                          style={[
                            styles.difficultyButton,
                            {
                              backgroundColor: imageChoicesForm.difficulty_level === level ? getDifficultyColor(level) : colors.surfaceVariant + '40',
                              borderColor: imageChoicesForm.difficulty_level === level ? getDifficultyColor(level) : colors.cardBorder,
                              paddingVertical: isTablet ? 12 : 10,
                              borderRadius: isTablet ? 12 : 10,
                            },
                          ]}
                          onPress={() => setImageChoicesForm({ ...imageChoicesForm, difficulty_level: level as any })}
                        >
                          <Text
                            style={[
                              styles.difficultyButtonText,
                              { color: imageChoicesForm.difficulty_level === level ? '#FFFFFF' : colors.text, fontSize: isTablet ? 14 : isSmallPhone ? 11 : 13 },
                            ]}
                          >
                            {getDifficultyText(level)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>النقاط</Text>
                    <TextInput
                      style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                      placeholder="1"
                      placeholderTextColor={colors.secondary}
                      value={imageChoicesForm.points.toString()}
                      onChangeText={(text) => setImageChoicesForm({ ...imageChoicesForm, points: parseInt(text) || 1 })}
                      keyboardType="numeric"
                    />
                  </View>
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder, padding: isTablet ? 24 : 20, gap: isTablet ? 16 : 12 }]}>
              <TouchableOpacity
                onPress={() => {
                  setImageChoicesModalVisible(false);
                  setImageChoicesForm({
                    question_text: '',
                    correct_answer_index: 0,
                    explanation: '',
                    difficulty_level: 'medium',
                    points: 1,
                  });
                  setImageChoicesOptions([]);
                }}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12 }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text, fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16 }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleImageChoicesSubmit}
                disabled={imageChoicesLoading || !imageChoicesForm.question_text.trim() || imageChoicesOptions.length !== 4}
                style={[
                  styles.modalButton,
                  styles.modalButtonSave,
                  { backgroundColor: colors.warning, opacity: !imageChoicesForm.question_text.trim() || imageChoicesOptions.length !== 4 ? 0.5 : 1, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12 },
                ]}
              >
                {imageChoicesLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF', fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16 }]}>إضافة السؤال</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Add Media Modal */}
      <Modal
        visible={addMediaModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddMediaModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder, maxWidth: responsiveValues.modalMaxWidth, maxHeight: responsiveValues.modalMaxHeight }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder, padding: isTablet ? 24 : 20 }]}>
              <Text style={[styles.modalTitle, { color: colors.text, fontSize: isTablet ? 24 : isSmallPhone ? 18 : 20 }]}>إضافة صورة للسؤال</Text>
              <TouchableOpacity onPress={() => setAddMediaModalVisible(false)}>
                <MaterialIcons name="close" size={isTablet ? 28 : isSmallPhone ? 22 : 24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={[styles.modalScrollView, { maxHeight: isTablet ? 600 : 500 }]} showsVerticalScrollIndicator={false}>
              <View style={[styles.modalBody, { padding: isTablet ? 24 : 20 }]}>
                {selectedQuestionForAction && (
                  <View style={[styles.modalQuestionInfo, { backgroundColor: colors.surfaceVariant + '40', padding: isTablet ? 16 : 12, borderRadius: isTablet ? 14 : 12, marginBottom: isTablet ? 20 : 16, gap: isTablet ? 10 : 8 }]}>
                    <MaterialIcons name="quiz" size={isTablet ? 24 : isSmallPhone ? 18 : 20} color={colors.primary} />
                    <Text style={[styles.modalQuestionInfoText, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14 }]} numberOfLines={2}>
                      {selectedQuestionForAction.question_text}
                    </Text>
                  </View>
                )}

                <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                  <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>صورة السؤال *</Text>
                  <TouchableOpacity
                    style={[styles.imagePickerButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12, gap: isTablet ? 10 : 8, marginBottom: isTablet ? 16 : 12 }]}
                    onPress={pickQuestionMedia}
                  >
                    <MaterialIcons name="add-photo-alternate" size={isTablet ? 28 : isSmallPhone ? 20 : 24} color={colors.primary} />
                    <Text style={[styles.imagePickerButtonText, { color: colors.primary, fontSize: isTablet ? 17 : isSmallPhone ? 13 : 15 }]}>اختيار صورة</Text>
                  </TouchableOpacity>
                  {questionMedia && (
                    <View style={[styles.imagePreview, { borderColor: colors.cardBorder, height: isTablet ? 280 : isSmallPhone ? 180 : 200, borderRadius: isTablet ? 14 : 12 }]}>
                      <Image source={{ uri: questionMedia.uri }} style={styles.imagePreviewImage} contentFit="cover" />
                      <TouchableOpacity
                        style={[styles.removeImageButton, { backgroundColor: colors.error, width: isTablet ? 40 : isSmallPhone ? 28 : 32, height: isTablet ? 40 : isSmallPhone ? 28 : 32 }]}
                        onPress={() => setQuestionMedia(null)}
                      >
                        <MaterialIcons name="close" size={isTablet ? 24 : isSmallPhone ? 18 : 20} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder, padding: isTablet ? 24 : 20, gap: isTablet ? 16 : 12 }]}>
              <TouchableOpacity
                onPress={() => {
                  setAddMediaModalVisible(false);
                  setSelectedQuestionForAction(null);
                  setQuestionMedia(null);
                }}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12 }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text, fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16 }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleAddMediaSubmit}
                disabled={addMediaLoading || !questionMedia}
                style={[
                  styles.modalButton,
                  styles.modalButtonSave,
                  { backgroundColor: colors.primary, opacity: !questionMedia ? 0.5 : 1, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12 },
                ]}
              >
                {addMediaLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF', fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16 }]}>إضافة الصورة</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Reject Question Modal */}
      <Modal
        visible={rejectModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRejectModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder, maxWidth: responsiveValues.modalMaxWidth, maxHeight: responsiveValues.modalMaxHeight }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder, padding: isTablet ? 24 : 20 }]}>
              <Text style={[styles.modalTitle, { color: colors.text, fontSize: isTablet ? 24 : isSmallPhone ? 18 : 20 }]}>رفض السؤال</Text>
              <TouchableOpacity onPress={() => setRejectModalVisible(false)}>
                <MaterialIcons name="close" size={isTablet ? 28 : isSmallPhone ? 22 : 24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={[styles.modalScrollView, { maxHeight: isTablet ? 600 : 500 }]} showsVerticalScrollIndicator={false}>
              <View style={[styles.modalBody, { padding: isTablet ? 24 : 20 }]}>
                {selectedQuestionForAction && (
                  <View style={[styles.modalQuestionInfo, { backgroundColor: colors.surfaceVariant + '40', padding: isTablet ? 16 : 12, borderRadius: isTablet ? 14 : 12, marginBottom: isTablet ? 20 : 16, gap: isTablet ? 10 : 8 }]}>
                    <MaterialIcons name="quiz" size={isTablet ? 24 : isSmallPhone ? 18 : 20} color={colors.primary} />
                    <Text style={[styles.modalQuestionInfoText, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14 }]} numberOfLines={2}>
                      {selectedQuestionForAction.question_text}
                    </Text>
                  </View>
                )}

                <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                  <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>سبب الرفض *</Text>
                  <TextInput
                    style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, minHeight: isTablet ? 140 : 120, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                    placeholder="أدخل سبب رفض السؤال"
                    placeholderTextColor={colors.secondary}
                    value={rejectionReason}
                    onChangeText={setRejectionReason}
                    multiline
                    numberOfLines={4}
                  />
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder, padding: isTablet ? 24 : 20, gap: isTablet ? 16 : 12 }]}>
              <TouchableOpacity
                onPress={() => {
                  setRejectModalVisible(false);
                  setSelectedQuestionForAction(null);
                  setRejectionReason('');
                }}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12 }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text, fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16 }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleRejectQuestion}
                disabled={rejectingQuestion || !rejectionReason.trim()}
                style={[
                  styles.modalButton,
                  styles.modalButtonSave,
                  { backgroundColor: colors.error, opacity: !rejectionReason.trim() ? 0.5 : 1, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12 },
                ]}
              >
                {rejectingQuestion ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF', fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16 }]}>رفض السؤال</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>
    </LinearGradient>
  );
}

// ==================== Styles ====================
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingScreen: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingBlob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.4,
  },
  loadingBlob1: {
    width: 300,
    height: 300,
    top: -100,
    right: -100,
  },
  loadingBlob2: {
    width: 250,
    height: 250,
    bottom: -80,
    left: -80,
  },
  loadingCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 48,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  loadingIconWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  loadingTitle: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    textAlign: 'center',
  },
  loadingSubtitle: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    marginBottom: 24,
  },
  loadingSpinnerContainer: {
    marginTop: 8,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    borderBottomWidth: 1.5,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  backButton: {
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIconWrapper: {
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextWrapper: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 2,
  },
  headerSubtitle: {
    fontFamily: Fonts?.arabic || undefined,
  },
  headerBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    flexWrap: 'wrap',
  },
  showAnswersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  showAnswersButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    position: 'relative',
  },
  blob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.4,
  },
  blobTop: {
    width: 200,
    height: 200,
    top: -50,
    right: -50,
  },
  blobBottom: {
    width: 150,
    height: 150,
    bottom: -30,
    left: -30,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 100,
    gap: 20,
  },
  emptyIconWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    opacity: 0.8,
    textAlign: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    lineHeight: 22,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  questionsList: {
    gap: 20,
  },
  questionCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  questionCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  questionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  questionNumberWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  questionNumberCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  questionNumber: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  questionMeta: {
    flexDirection: 'row',
    gap: 8,
  },
  difficultyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  difficultyText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  pointsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  pointsText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  questionMediaContainer: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 16,
  },
  questionMedia: {
    width: '100%',
    height: '100%',
  },
  questionTextContainer: {
    marginBottom: 20,
  },
  questionText: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    lineHeight: 28,
  },
  optionsContainer: {
    gap: 12,
    marginBottom: 16,
  },
  optionItem: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 14,
    minHeight: 56,
  },
  optionItemSelected: {
    borderWidth: 2,
  },
  optionItemCorrect: {
    borderWidth: 2,
  },
  optionItemWrong: {
    borderWidth: 2,
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionIndex: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionIndexText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  optionText: {
    flex: 1,
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    lineHeight: 22,
  },
  optionImageContainer: {
    flex: 1,
    height: 80,
    borderRadius: 8,
    overflow: 'hidden',
  },
  optionImage: {
    width: '100%',
    height: '100%',
  },
  optionImagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  explanationContainer: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 16,
    marginTop: 8,
  },
  explanationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  explanationTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  explanationText: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
    lineHeight: 22,
  },
  adminActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  adminActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  adminActionButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  questionAdminActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  adminActionIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  rejectionReasonContainer: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 12,
    marginTop: 12,
  },
  rejectionReasonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  rejectionReasonTitle: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  rejectionReasonText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    lineHeight: 20,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    borderRadius: 24,
    borderWidth: 1.5,
    width: '100%',
    maxWidth: 600,
    maxHeight: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1.5,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalScrollView: {
    maxHeight: 500,
  },
  modalBody: {
    padding: 20,
  },
  modalFooter: {
    flexDirection: 'row',
    padding: 20,
    borderTopWidth: 1.5,
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalButtonCancel: {
    borderWidth: 1.5,
  },
  modalButtonSave: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalQuestionInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    gap: 8,
    marginBottom: 16,
  },
  modalQuestionInfoText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  formGroup: {
    marginBottom: 20,
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 8,
  },
  formInput: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
  },
  formTextArea: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 100,
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    textAlignVertical: 'top',
  },
  formRow: {
    flexDirection: 'row',
    gap: 12,
  },
  bulkQuestionsList: {
    gap: 20,
    marginBottom: 20,
  },
  bulkQuestionCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
  },
  bulkQuestionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  bulkQuestionNumber: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  removeQuestionButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  optionIndexBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionIndexBadgeText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  optionInput: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  correctAnswerButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  difficultyButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  difficultyButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyButtonText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyBulkQuestions: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyBulkQuestionsText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  addQuestionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
  },
  addQuestionButtonText: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imageChoicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  imageChoiceItem: {
    position: 'relative',
  },
  imageChoiceButton: {
    width: '100%',
    borderWidth: 1.5,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageChoicePreview: {
    width: '100%',
    height: '100%',
  },
  imageChoicePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  imageChoicePlaceholderText: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  imagePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
    marginBottom: 12,
  },
  imagePickerButtonText: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imagePreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  imagePreviewImage: {
    width: '100%',
    height: '100%',
  },
  removeImageButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

