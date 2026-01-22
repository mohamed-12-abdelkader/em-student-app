import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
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

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ==================== Types ====================
interface QuestionBank {
  id: number;
  name: string;
  description?: string;
  image_url?: string;
  grade_id: number;
  is_active: boolean;
  created_by: number;
  created_at: string;
  updated_at: string;
}

interface Lesson {
  id: number;
  name: string;
  description?: string;
  chapter_id: number;
  image_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

interface Chapter {
  id: number;
  name: string;
  description?: string;
  subject_id?: number;
  image_url?: string | null;
  lessons?: Lesson[];
  created_at?: string;
  updated_at?: string;
}

interface Subject {
  id: number;
  name: string;
  description?: string;
  image_url?: string;
  question_bank_id: number;
  is_active: boolean;
  created_by: number;
  created_at: string;
  updated_at: string;
  chapters?: Chapter[];
}

interface QuestionBankDetailsResponse {
  success: boolean;
  data: {
    question_bank: QuestionBank;
    subjects: Subject[];
  };
}

// ==================== Main Component ====================
export const options = {
  headerShown: false,
};

export default function QuestionBankDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const questionBankId = useMemo(() => {
    if (!id) return null;
    return Array.isArray(id) ? id[0] : id;
  }, [id]);

  const [questionBank, setQuestionBank] = useState<QuestionBank | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedSubjects, setExpandedSubjects] = useState<Record<number, boolean>>({});
  const [expandedChapters, setExpandedChapters] = useState<Record<number, boolean>>({});
  const subjectAnimations = useRef<Record<number, Animated.Value>>({});
  const chapterAnimations = useRef<Record<number, Animated.Value>>({});

  // Create Subject Modal States
  const [createSubjectModalVisible, setCreateSubjectModalVisible] = useState(false);
  const [subjectFormName, setSubjectFormName] = useState('');
  const [subjectFormDescription, setSubjectFormDescription] = useState('');
  const [subjectFormImage, setSubjectFormImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [creatingSubject, setCreatingSubject] = useState(false);

  // Edit Subject Modal States
  const [editSubjectModalVisible, setEditSubjectModalVisible] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [editSubjectFormName, setEditSubjectFormName] = useState('');
  const [editSubjectFormDescription, setEditSubjectFormDescription] = useState('');
  const [editSubjectFormImage, setEditSubjectFormImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [editSubjectFormImageUrl, setEditSubjectFormImageUrl] = useState<string>('');
  const [updatingSubject, setUpdatingSubject] = useState(false);
  const [deletingSubject, setDeletingSubject] = useState(false);

  // Success Modal States
  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [successTitle, setSuccessTitle] = useState('');

  // Create Chapter Modal States
  const [createChapterModalVisible, setCreateChapterModalVisible] = useState(false);
  const [selectedSubjectForChapter, setSelectedSubjectForChapter] = useState<Subject | null>(null);
  const [chapterFormName, setChapterFormName] = useState('');
  const [chapterFormDescription, setChapterFormDescription] = useState('');
  const [chapterFormImage, setChapterFormImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [creatingChapter, setCreatingChapter] = useState(false);

  // Edit Chapter Modal States
  const [editChapterModalVisible, setEditChapterModalVisible] = useState(false);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [editChapterFormName, setEditChapterFormName] = useState('');
  const [editChapterFormDescription, setEditChapterFormDescription] = useState('');
  const [editChapterFormImage, setEditChapterFormImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [editChapterFormImageUrl, setEditChapterFormImageUrl] = useState<string>('');
  const [updatingChapter, setUpdatingChapter] = useState(false);
  const [deletingChapter, setDeletingChapter] = useState(false);

  // Create Lesson Modal States
  const [createLessonModalVisible, setCreateLessonModalVisible] = useState(false);
  const [selectedChapterForLesson, setSelectedChapterForLesson] = useState<Chapter | null>(null);
  const [lessonFormName, setLessonFormName] = useState('');
  const [lessonFormDescription, setLessonFormDescription] = useState('');
  const [lessonFormImage, setLessonFormImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [creatingLesson, setCreatingLesson] = useState(false);

  // Edit Lesson Modal States
  const [editLessonModalVisible, setEditLessonModalVisible] = useState(false);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [editLessonFormName, setEditLessonFormName] = useState('');
  const [editLessonFormDescription, setEditLessonFormDescription] = useState('');
  const [editLessonFormImage, setEditLessonFormImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [editLessonFormImageUrl, setEditLessonFormImageUrl] = useState<string>('');
  const [updatingLesson, setUpdatingLesson] = useState(false);
  const [deletingLesson, setDeletingLesson] = useState(false);

  // Permission Modal States
  const [selectedSubjectForPermission, setSelectedSubjectForPermission] = useState<Subject | null>(null);

  const [permissionModalVisible, setPermissionModalVisible] = useState(false);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [selectedTeacher, setSelectedTeacher] = useState<string>('');
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [permissionLoading, setPermissionLoading] = useState(false);

  const fetchQuestionBankDetails = useCallback(
    async (showSpinner: boolean = true) => {
      if (!questionBankId) return;

      try {
        if (showSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setError(null);

        const response = await baseUrl.get<QuestionBankDetailsResponse>(
          `/api/question-banks/${questionBankId}/with-subjects`
        );

        if (response.data?.success && response.data.data) {
          setQuestionBank(response.data.data.question_bank);
          setSubjects(response.data.data.subjects || []);
        } else {
          throw new Error('فشل في جلب بيانات بنك الأسئلة');
        }
      } catch (err: any) {
        console.error('Error fetching question bank details:', err);
        const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل بيانات بنك الأسئلة';
        setError(errorMessage);
        if (err.response?.status === 401) {
          router.replace('/login');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [questionBankId, router]
  );

  useEffect(() => {
    fetchQuestionBankDetails(true);
  }, [fetchQuestionBankDetails]);

  const onRefresh = useCallback(() => {
    fetchQuestionBankDetails(false);
  }, [fetchQuestionBankDetails]);

  const formatDate = (dateString: string): string => {
    try {
      return new Date(dateString).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  // Pick image for subject
  const pickSubjectImage = useCallback(async () => {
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
    setSubjectFormImage(result.assets[0]);
  }, []);

  // Pick image for edit subject
  const pickEditSubjectImage = useCallback(async () => {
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
    setEditSubjectFormImage(result.assets[0]);
    setEditSubjectFormImageUrl('');
  }, []);

  // Pick image for chapter
  const pickChapterImage = useCallback(async () => {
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
    setChapterFormImage(result.assets[0]);
  }, []);

  // Open create chapter modal
  const openCreateChapterModal = useCallback((subject: Subject) => {
    setSelectedSubjectForChapter(subject);
    setChapterFormName('');
    setChapterFormDescription('');
    setChapterFormImage(null);
    setCreateChapterModalVisible(true);
  }, []);

  // Close create chapter modal
  const closeCreateChapterModal = useCallback(() => {
    setCreateChapterModalVisible(false);
    setSelectedSubjectForChapter(null);
    setChapterFormName('');
    setChapterFormDescription('');
    setChapterFormImage(null);
  }, []);

  // Create chapter
  const handleCreateChapter = useCallback(async () => {
    if (!selectedSubjectForChapter || !chapterFormName.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال اسم الفصل');
      return;
    }

    setCreatingChapter(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setCreatingChapter(false);
        return;
      }

      const submitFormData = new FormData();
      submitFormData.append('name', chapterFormName.trim());
      submitFormData.append('description', chapterFormDescription.trim() || '');

      if (chapterFormImage?.uri) {
        const name = chapterFormImage.fileName || `chapter-${Date.now()}.jpg`;
        const type = chapterFormImage.mimeType || 'image/jpeg';
        // @ts-ignore - React Native FormData file shape
        submitFormData.append('image', { uri: chapterFormImage.uri, name, type });
      }

      console.log('[Create Chapter] Sending request to:', `/api/subjects/${selectedSubjectForChapter.id}/chapters`);

      const response = await baseUrl.post<{ success: boolean; message: string; data: Chapter }>(
        `/api/subjects/${selectedSubjectForChapter.id}/chapters`,
        submitFormData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      console.log('Create Chapter API Response:', response.data);

      if (response.data?.success) {
        setSuccessTitle('تم الإنشاء بنجاح!');
        setSuccessMessage(response.data.message || 'تم إنشاء الفصل بنجاح.');
        setSuccessModalVisible(true);
        closeCreateChapterModal();
        fetchQuestionBankDetails(false);
      } else {
        throw new Error('فشل في إنشاء الفصل');
      }
    } catch (error: any) {
      console.error('Error creating chapter:', error);
      let errorMessage = error.response?.data?.message || 'حدث خطأ في إنشاء الفصل';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setCreatingChapter(false);
    }
  }, [selectedSubjectForChapter, chapterFormName, chapterFormDescription, chapterFormImage, closeCreateChapterModal, fetchQuestionBankDetails]);

  // Pick image for edit chapter
  const pickEditChapterImage = useCallback(async () => {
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
    setEditChapterFormImage(result.assets[0]);
    setEditChapterFormImageUrl('');
  }, []);

  // Open edit chapter modal
  const openEditChapterModal = useCallback((chapter: Chapter) => {
    setSelectedChapter(chapter);
    setEditChapterFormName(chapter.name);
    setEditChapterFormDescription(chapter.description || '');
    setEditChapterFormImage(null);
    setEditChapterFormImageUrl((chapter.image_url ?? '') || '');
    setEditChapterModalVisible(true);
  }, []);

  // Close edit chapter modal
  const closeEditChapterModal = useCallback(() => {
    setEditChapterModalVisible(false);
    setSelectedChapter(null);
    setEditChapterFormName('');
    setEditChapterFormDescription('');
    setEditChapterFormImage(null);
    setEditChapterFormImageUrl('');
  }, []);

  // Update chapter
  const handleUpdateChapter = useCallback(async () => {
    if (!selectedChapter) return;

    setUpdatingChapter(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setUpdatingChapter(false);
        return;
      }

      const submitFormData = new FormData();
      submitFormData.append('name', editChapterFormName.trim());
      submitFormData.append('description', editChapterFormDescription.trim() || '');

      if (editChapterFormImage?.uri) {
        const name = editChapterFormImage.fileName || `chapter-${Date.now()}.jpg`;
        const type = editChapterFormImage.mimeType || 'image/jpeg';
        // @ts-ignore - React Native FormData file shape
        submitFormData.append('image', { uri: editChapterFormImage.uri, name, type });
      }

      console.log('Updating chapter:', selectedChapter.id);

      const response = await baseUrl.put<{ success: boolean; message: string; data: Chapter }>(
        `/api/chapters/${selectedChapter.id}`,
        submitFormData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      console.log('Update Chapter API Response:', response.data);

      if (response.data?.success) {
        setSuccessTitle('تم تحديث الفصل بنجاح!');
        setSuccessMessage(response.data.message || 'تم تحديث الفصل بنجاح');
        setSuccessModalVisible(true);
        closeEditChapterModal();
        fetchQuestionBankDetails(false);
      } else {
        throw new Error('فشل في تحديث الفصل');
      }
    } catch (error: any) {
      console.error('Error updating chapter:', error);
      const errorMessage = error.response?.data?.message || 'حدث خطأ في تحديث الفصل';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setUpdatingChapter(false);
    }
  }, [selectedChapter, editChapterFormName, editChapterFormDescription, editChapterFormImage, closeEditChapterModal, fetchQuestionBankDetails]);

  // Delete chapter
  const handleDeleteChapter = useCallback(async (chapter: Chapter) => {
    Alert.alert(
      'حذف الفصل',
      `هل أنت متأكد من حذف "${chapter.name}"؟`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            setDeletingChapter(true);
            try {
              const token = await storage.getItem('token');
              if (!token) {
                Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
                setDeletingChapter(false);
                return;
              }

              const response = await baseUrl.delete<{ success: boolean; message: string }>(
                `/api/chapters/${chapter.id}`,
                {
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                }
              );

              console.log('Delete Chapter API Response:', response.data);

              if (response.data?.success) {
                setSuccessTitle('تم حذف الفصل بنجاح!');
                setSuccessMessage(response.data.message || 'تم حذف الفصل بنجاح');
                setSuccessModalVisible(true);
                fetchQuestionBankDetails(false);
              } else {
                throw new Error('فشل في حذف الفصل');
              }
            } catch (error: any) {
              console.error('Error deleting chapter:', error);
              const errorMessage = error.response?.data?.message || 'حدث خطأ في حذف الفصل';
              Alert.alert('خطأ', errorMessage);
            } finally {
              setDeletingChapter(false);
            }
          },
        },
      ]
    );
  }, [fetchQuestionBankDetails]);

  // Pick image for lesson
  const pickLessonImage = useCallback(async () => {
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
    setLessonFormImage(result.assets[0]);
  }, []);

  // Pick image for edit lesson
  const pickEditLessonImage = useCallback(async () => {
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
    setEditLessonFormImage(result.assets[0]);
    setEditLessonFormImageUrl('');
  }, []);

  // Open create lesson modal
  const openCreateLessonModal = useCallback((chapter: Chapter) => {
    setSelectedChapterForLesson(chapter);
    setLessonFormName('');
    setLessonFormDescription('');
    setLessonFormImage(null);
    setCreateLessonModalVisible(true);
  }, []);

  // Close create lesson modal
  const closeCreateLessonModal = useCallback(() => {
    setCreateLessonModalVisible(false);
    setSelectedChapterForLesson(null);
    setLessonFormName('');
    setLessonFormDescription('');
    setLessonFormImage(null);
  }, []);

  // Create lesson
  const handleCreateLesson = useCallback(async () => {
    if (!selectedChapterForLesson || !lessonFormName.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال اسم الدرس');
      return;
    }

    setCreatingLesson(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setCreatingLesson(false);
        return;
      }

      const submitFormData = new FormData();
      submitFormData.append('name', lessonFormName.trim());
      submitFormData.append('description', lessonFormDescription.trim() || '');

      if (lessonFormImage?.uri) {
        const name = lessonFormImage.fileName || `lesson-${Date.now()}.jpg`;
        const type = lessonFormImage.mimeType || 'image/jpeg';
        // @ts-ignore - React Native FormData file shape
        submitFormData.append('image', { uri: lessonFormImage.uri, name, type });
      }

      console.log('[Create Lesson] Sending request to:', `/api/chapters/${selectedChapterForLesson.id}/lessons`);

      const response = await baseUrl.post<{ success: boolean; message: string; data: Lesson }>(
        `/api/chapters/${selectedChapterForLesson.id}/lessons`,
        submitFormData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      console.log('Create Lesson API Response:', response.data);

      if (response.data?.success) {
        setSuccessTitle('تم الإنشاء بنجاح!');
        setSuccessMessage(response.data.message || 'تم إنشاء الدرس بنجاح.');
        setSuccessModalVisible(true);
        closeCreateLessonModal();
        fetchQuestionBankDetails(false);
      } else {
        throw new Error('فشل في إنشاء الدرس');
      }
    } catch (error: any) {
      console.error('Error creating lesson:', error);
      let errorMessage = error.response?.data?.message || 'حدث خطأ في إنشاء الدرس';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setCreatingLesson(false);
    }
  }, [selectedChapterForLesson, lessonFormName, lessonFormDescription, lessonFormImage, closeCreateLessonModal, fetchQuestionBankDetails]);

  // Open edit lesson modal
  const openEditLessonModal = useCallback((lesson: Lesson) => {
    setSelectedLesson(lesson);
    setEditLessonFormName(lesson.name);
    setEditLessonFormDescription(lesson.description || '');
    setEditLessonFormImage(null);
    setEditLessonFormImageUrl((lesson.image_url ?? '') || '');
    setEditLessonModalVisible(true);
  }, []);

  // Close edit lesson modal
  const closeEditLessonModal = useCallback(() => {
    setEditLessonModalVisible(false);
    setSelectedLesson(null);
    setEditLessonFormName('');
    setEditLessonFormDescription('');
    setEditLessonFormImage(null);
    setEditLessonFormImageUrl('');
  }, []);

  // Update lesson
  const handleUpdateLesson = useCallback(async () => {
    if (!selectedLesson) return;

    setUpdatingLesson(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setUpdatingLesson(false);
        return;
      }

      const submitFormData = new FormData();
      submitFormData.append('name', editLessonFormName.trim());
      submitFormData.append('description', editLessonFormDescription.trim() || '');

      if (editLessonFormImage?.uri) {
        const name = editLessonFormImage.fileName || `lesson-${Date.now()}.jpg`;
        const type = editLessonFormImage.mimeType || 'image/jpeg';
        // @ts-ignore - React Native FormData file shape
        submitFormData.append('image', { uri: editLessonFormImage.uri, name, type });
      }

      console.log('Updating lesson:', selectedLesson.id);

      const response = await baseUrl.put<{ success: boolean; message: string; data: Lesson }>(
        `/api/lessons/${selectedLesson.id}`,
        submitFormData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      console.log('Update Lesson API Response:', response.data);

      if (response.data?.success) {
        setSuccessTitle('تم تحديث الدرس بنجاح!');
        setSuccessMessage(response.data.message || 'تم تحديث الدرس بنجاح');
        setSuccessModalVisible(true);
        closeEditLessonModal();
        fetchQuestionBankDetails(false);
      } else {
        throw new Error('فشل في تحديث الدرس');
      }
    } catch (error: any) {
      console.error('Error updating lesson:', error);
      const errorMessage = error.response?.data?.message || 'حدث خطأ في تحديث الدرس';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setUpdatingLesson(false);
    }
  }, [selectedLesson, editLessonFormName, editLessonFormDescription, editLessonFormImage, closeEditLessonModal, fetchQuestionBankDetails]);

  // Delete lesson
  const handleDeleteLesson = useCallback(async (lesson: Lesson) => {
    Alert.alert(
      'حذف الدرس',
      `هل أنت متأكد من حذف "${lesson.name}"؟`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            setDeletingLesson(true);
            try {
              const token = await storage.getItem('token');
              if (!token) {
                Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
                setDeletingLesson(false);
                return;
              }

              const response = await baseUrl.delete<{ success: boolean; message: string }>(
                `/api/lessons/${lesson.id}`,
                {
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                }
              );

              console.log('Delete Lesson API Response:', response.data);

              if (response.data?.success) {
                setSuccessTitle('تم حذف الدرس بنجاح!');
                setSuccessMessage(response.data.message || 'تم حذف الدرس بنجاح');
                setSuccessModalVisible(true);
                fetchQuestionBankDetails(false);
              } else {
                throw new Error('فشل في حذف الدرس');
              }
            } catch (error: any) {
              console.error('Error deleting lesson:', error);
              const errorMessage = error.response?.data?.message || 'حدث خطأ في حذف الدرس';
              Alert.alert('خطأ', errorMessage);
            } finally {
              setDeletingLesson(false);
            }
          },
        },
      ]
    );
  }, [fetchQuestionBankDetails]);

  // Open permission modal
  const openPermissionModal = useCallback(async (subject: Subject) => {
    setSelectedSubjectForPermission(subject);
    setSelectedTeacher('');
    setPermissionModalVisible(true);

    // Fetch teachers
    setTeachersLoading(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setPermissionModalVisible(false);
        return;
      }

      const response = await baseUrl.get<{ teachers: any[] }>('/api/users/teachers', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      console.log('Teachers API Response:', response.data);

      if (response.data?.teachers) {
        setTeachers(response.data.teachers);
      }
    } catch (error: any) {
      console.error('Error fetching teachers:', error);
      const errorMessage = error.response?.data?.message || 'حدث خطأ في جلب المدرسين';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setTeachersLoading(false);
    }
  }, []);

  // Close permission modal
  const closePermissionModal = useCallback(() => {
    setPermissionModalVisible(false);
    setSelectedSubjectForPermission(null);
    setSelectedTeacher('');
  }, []);

  // Assign subject to teacher
  const handleAssignPermission = useCallback(async () => {
    if (!selectedSubjectForPermission || !selectedTeacher) {
      Alert.alert('خطأ', 'يجب اختيار مدرس');
      return;
    }

    setPermissionLoading(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setPermissionLoading(false);
        return;
      }

      const requestData = {
        teacherId: parseInt(selectedTeacher),
        subjectId: selectedSubjectForPermission.id,
      };

      console.log('Assigning subject to teacher:', requestData);

      const response = await baseUrl.post<{ success: boolean; message: string }>(
        '/api/admin/assign-subject',
        requestData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      console.log('Assign Subject API Response:', response.data);

      if (response.data?.success) {
        setSuccessTitle('تم منح الصلاحية بنجاح!');
        setSuccessMessage(response.data.message || 'تم منح الصلاحية للمدرس بنجاح');
        setSuccessModalVisible(true);
        closePermissionModal();
      } else {
        throw new Error('فشل في منح الصلاحية');
      }
    } catch (error: any) {
      console.error('Error assigning subject:', error);
      const errorMessage = error.response?.data?.message || 'حدث خطأ في منح الصلاحية';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setPermissionLoading(false);
    }
  }, [selectedSubjectForPermission, selectedTeacher, closePermissionModal]);

  // Open create subject modal
  const openCreateSubjectModal = useCallback(() => {
    setSubjectFormName('');
    setSubjectFormDescription('');
    setSubjectFormImage(null);
    setCreateSubjectModalVisible(true);
  }, []);

  // Close create subject modal
  const closeCreateSubjectModal = useCallback(() => {
    setCreateSubjectModalVisible(false);
    setSubjectFormName('');
    setSubjectFormDescription('');
    setSubjectFormImage(null);
  }, []);

  // Create subject
  const handleCreateSubject = useCallback(async () => {
    if (!questionBankId || !subjectFormName.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال اسم المادة');
      return;
    }

    setCreatingSubject(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setCreatingSubject(false);
        return;
      }

      const formData = {
        name: subjectFormName.trim(),
        description: subjectFormDescription.trim() || '',
      };

      const submitFormData = new FormData();
      submitFormData.append('name', formData.name);
      submitFormData.append('description', formData.description);

      if (subjectFormImage?.uri) {
        submitFormData.append('image', {
          uri: subjectFormImage.uri,
          type: subjectFormImage.mimeType || 'image/jpeg',
          name: subjectFormImage.fileName || `subject-${Date.now()}.jpg`,
        } as any);
      }

      console.log('Creating subject with data:', formData);

      const response = await baseUrl.post<{ success: boolean; message: string; data: Subject }>(
        `/api/question-banks/${questionBankId}/subjects`,
        submitFormData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      console.log('Create Subject API Response:', response.data);

      if (response.data?.success) {
        setSuccessTitle('تم إنشاء المادة بنجاح!');
        setSuccessMessage(response.data.message || 'تم إنشاء المادة بنجاح');
        setSuccessModalVisible(true);
        closeCreateSubjectModal();
        // Refresh subjects list
        fetchQuestionBankDetails(false);
      } else {
        throw new Error('فشل في إنشاء المادة');
      }
    } catch (error: any) {
      console.error('Error creating subject:', error);

      const errorMessage = error.response?.data?.message || 'حدث خطأ في إنشاء المادة';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setCreatingSubject(false);
    }
  }, [questionBankId, subjectFormName, subjectFormDescription, subjectFormImage, closeCreateSubjectModal, fetchQuestionBankDetails]);

  // Open edit subject modal
  const openEditSubjectModal = useCallback((subject: Subject) => {
    setSelectedSubject(subject);
    setEditSubjectFormName(subject.name);
    setEditSubjectFormDescription(subject.description || '');
    setEditSubjectFormImage(null);
    setEditSubjectFormImageUrl(subject.image_url || '');
    setEditSubjectModalVisible(true);
  }, []);

  // Close edit subject modal
  const closeEditSubjectModal = useCallback(() => {
    setEditSubjectModalVisible(false);
    setSelectedSubject(null);
    setEditSubjectFormName('');
    setEditSubjectFormDescription('');
    setEditSubjectFormImage(null);
    setEditSubjectFormImageUrl('');
  }, []);

  // Update subject
  const handleUpdateSubject = useCallback(async () => {
    if (!selectedSubject) return;

    setUpdatingSubject(true);
    try {
      const token = await storage.getItem('token');
      if (!token) {
        Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
        setUpdatingSubject(false);
        return;
      }

      const formData = {
        name: editSubjectFormName.trim(),
        description: editSubjectFormDescription.trim() || '',
      };

      const submitFormData = new FormData();
      submitFormData.append('name', formData.name);
      submitFormData.append('description', formData.description);

      if (editSubjectFormImage?.uri) {
        submitFormData.append('image', {
          uri: editSubjectFormImage.uri,
          type: editSubjectFormImage.mimeType || 'image/jpeg',
          name: editSubjectFormImage.fileName || `subject-${Date.now()}.jpg`,
        } as any);
      }

      console.log('Updating subject:', selectedSubject.id);

      const response = await baseUrl.put<{ success: boolean; message: string; data: Subject }>(
        `/api/subjects/${selectedSubject.id}`,
        submitFormData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      console.log('Update Subject API Response:', response.data);

      if (response.data?.success) {
        setSuccessTitle('تم تحديث المادة بنجاح!');
        setSuccessMessage(response.data.message || 'تم تحديث المادة بنجاح');
        setSuccessModalVisible(true);
        closeEditSubjectModal();
        // Refresh subjects list
        fetchQuestionBankDetails(false);
      } else {
        throw new Error('فشل في تحديث المادة');
      }
    } catch (error: any) {
      console.error('Error updating subject:', error);

      const errorMessage = error.response?.data?.message || 'حدث خطأ في تحديث المادة';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setUpdatingSubject(false);
    }
  }, [selectedSubject, editSubjectFormName, editSubjectFormDescription, editSubjectFormImage, closeEditSubjectModal, fetchQuestionBankDetails]);

  // Delete subject
  const handleDeleteSubject = useCallback(async (subject: Subject) => {
    Alert.alert(
      'حذف المادة',
      `هل أنت متأكد من حذف "${subject.name}"؟`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            setDeletingSubject(true);
            try {
              const token = await storage.getItem('token');
              if (!token) {
                Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
                setDeletingSubject(false);
                return;
              }

              const response = await baseUrl.delete<{ success: boolean; message: string }>(
                `/api/subjects/${subject.id}`,
                {
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                }
              );

              console.log('Delete Subject API Response:', response.data);

              if (response.data?.success) {
                setSuccessTitle('تم حذف المادة بنجاح!');
                setSuccessMessage(response.data.message || 'تم حذف المادة بنجاح');
                setSuccessModalVisible(true);
                // Refresh subjects list
                fetchQuestionBankDetails(false);
              } else {
                throw new Error('فشل في حذف المادة');
              }
            } catch (error: any) {
              console.error('Error deleting subject:', error);

              const errorMessage = error.response?.data?.message || 'حدث خطأ في حذف المادة';
              Alert.alert('خطأ', errorMessage);
            } finally {
              setDeletingSubject(false);
            }
          },
        },
      ]
    );
  }, [fetchQuestionBankDetails]);

  // Toggle subject expansion
  const toggleSubject = useCallback((subjectId: number) => {
    const isExpanded = expandedSubjects[subjectId] || false;
    setExpandedSubjects((prev) => ({
      ...prev,
      [subjectId]: !isExpanded,
    }));

    // Initialize animation if not exists
    if (!subjectAnimations.current[subjectId]) {
      subjectAnimations.current[subjectId] = new Animated.Value(0);
    }

    // Animate
    Animated.timing(subjectAnimations.current[subjectId], {
      toValue: isExpanded ? 0 : 1,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [expandedSubjects]);

  // Toggle chapter expansion
  const toggleChapter = useCallback((chapterId: number) => {
    const isExpanded = expandedChapters[chapterId] || false;
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterId]: !isExpanded,
    }));

    // Initialize animation if not exists
    if (!chapterAnimations.current[chapterId]) {
      chapterAnimations.current[chapterId] = new Animated.Value(0);
    }

    // Animate
    Animated.timing(chapterAnimations.current[chapterId], {
      toValue: isExpanded ? 0 : 1,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [expandedChapters]);

  // Get total counts
  const totalChapters = useMemo(() => {
    return subjects.reduce((sum, subject) => sum + (subject.chapters?.length || 0), 0);
  }, [subjects]);

  const totalLessons = useMemo(() => {
    return subjects.reduce((sum, subject) => {
      const chaptersLessons = subject.chapters?.reduce((chSum, chapter) =>
        chSum + (chapter.lessons?.length || 0), 0) || 0;
      return sum + chaptersLessons;
    }, 0);
  }, [subjects]);

  if (loading && !questionBank) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.loadingScreen}
      >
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
            <Text style={[styles.loadingSubtitle, { color: colors.secondary }]}>جاري تحميل تفاصيل بنك الأسئلة</Text>
            <View style={styles.loadingSpinnerContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          </LinearGradient>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  if (error && !questionBank) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.container}
      >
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
              onPress={() => fetchQuestionBankDetails(true)}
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
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Header */}


        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Decorative Blobs */}
          <View style={[styles.blob, styles.blobTop, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(59,130,246,0.08)' }]} />
          <View style={[styles.blob, styles.blobBottom, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(168,85,247,0.08)' }]} />

          {questionBank && (
            <>
              {/* Question Bank Card */}
              <LinearGradient
                colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
                style={[styles.bankCard, { borderColor: colors.cardBorder }]}
              >
                <LinearGradient
                  colors={colorScheme === 'dark' ? ['transparent', 'transparent'] : ['rgba(59,130,246,0.03)', 'rgba(139,92,246,0.03)']}
                  style={styles.bankCardGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                />

                {/* Bank Image */}
                <View style={styles.bankImageContainer}>
                  {questionBank.image_url ? (
                    <Image source={{ uri: questionBank.image_url }} style={styles.bankImage} contentFit="cover" />
                  ) : (
                    <LinearGradient
                      colors={[colors.primary + '30', colors.primary + '20']}
                      style={styles.bankImagePlaceholder}
                    >
                      <MaterialIcons name="quiz" size={64} color={colors.primary} />
                    </LinearGradient>
                  )}
                  {questionBank.is_active && (
                    <View style={[styles.activeBadge, { backgroundColor: colors.success }]}>
                      <MaterialIcons name="check-circle" size={18} color="#FFFFFF" />
                      <Text style={styles.activeBadgeText}>نشط</Text>
                    </View>
                  )}
                </View>

                {/* Bank Info */}
                <View style={styles.bankInfo}>
                  <Text style={[styles.bankName, { color: colors.text }]}>{questionBank.name}</Text>
                  {questionBank.description && (
                    <Text style={[styles.bankDescription, { color: colors.secondary }]}>
                      {questionBank.description}
                    </Text>
                  )}
                </View>

                {/* Bank Details */}
                <View style={styles.bankDetails}>
                  <View style={[styles.detailRow, { backgroundColor: colors.surfaceVariant + '40' }]}>
                    <View style={[styles.detailIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                      <MaterialIcons name="calendar-today" size={18} color={colors.primary} />
                    </View>
                    <View style={styles.detailTextWrapper}>
                      <Text style={[styles.detailLabel, { color: colors.secondary }]}>تاريخ الإنشاء</Text>
                      <Text style={[styles.detailValue, { color: colors.text }]}>
                        {formatDate(questionBank.created_at)}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.detailRow, { backgroundColor: colors.surfaceVariant + '40' }]}>
                    <View style={[styles.detailIconWrapper, { backgroundColor: colors.success + '15' }]}>
                      <MaterialIcons name="book" size={18} color={colors.success} />
                    </View>
                    <View style={styles.detailTextWrapper}>
                      <Text style={[styles.detailLabel, { color: colors.secondary }]}>عدد المواد</Text>
                      <Text style={[styles.detailValue, { color: colors.text }]}>
                        {subjects.length} {subjects.length === 1 ? 'مادة' : 'مواد'}
                      </Text>
                    </View>
                  </View>
                </View>
              </LinearGradient>

              {/* Subjects Section */}
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <LinearGradient
                    colors={[colors.primary + '20', colors.primary + '10']}
                    style={styles.sectionIconWrapper}
                  >
                    <MaterialIcons name="menu-book" size={24} color={colors.primary} />
                  </LinearGradient>
                  <View style={styles.sectionTextWrapper}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>المواد الدراسية</Text>
                    <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>
                      {subjects.length} {subjects.length === 1 ? 'مادة' : 'مادة'} • {totalChapters} {totalChapters === 1 ? 'فصل' : 'فصل'} • {totalLessons} {totalLessons === 1 ? 'درس' : 'درس'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={openCreateSubjectModal}
                    style={[styles.addSubjectButton, { backgroundColor: colors.primary }]}
                  >
                    <MaterialIcons name="add" size={20} color="#FFFFFF" />
                    <Text style={styles.addSubjectButtonText}>إضافة مادة</Text>
                  </TouchableOpacity>
                </View>

                {subjects.length === 0 ? (
                  <View style={styles.emptySubjectsContainer}>
                    <LinearGradient
                      colors={[colors.secondary + '20', colors.secondary + '10']}
                      style={styles.emptySubjectsIconWrapper}
                    >
                      <MaterialIcons name="book" size={48} color={colors.secondary} />
                    </LinearGradient>
                    <Text style={[styles.emptySubjectsText, { color: colors.text }]}>لا توجد مواد دراسية حالياً</Text>
                    <Text style={[styles.emptySubjectsSubtext, { color: colors.secondary }]}>
                      لم يتم إضافة أي مواد دراسية لهذا البنك بعد
                    </Text>
                  </View>
                ) : (
                  <View style={styles.subjectsList}>
                    {subjects.map((subject) => {
                      const isExpanded = expandedSubjects[subject.id] || false;
                      const chaptersCount = subject.chapters?.length || 0;
                      const lessonsCount = subject.chapters?.reduce((sum, ch) => sum + (ch.lessons?.length || 0), 0) || 0;

                      // Initialize animation if not exists
                      if (!subjectAnimations.current[subject.id]) {
                        subjectAnimations.current[subject.id] = new Animated.Value(isExpanded ? 1 : 0);
                      }

                      const rotateIcon = subjectAnimations.current[subject.id].interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', '180deg'],
                      });

                      return (
                        <View
                          key={subject.id}
                          style={[
                            styles.subjectCollapsibleCard,
                            {
                              backgroundColor: colors.cardBackground,
                              borderColor: colors.cardBorder,
                            },
                          ]}
                        >
                          <LinearGradient
                            colors={colorScheme === 'dark' ? ['transparent', 'transparent'] : ['rgba(59,130,246,0.02)', 'rgba(139,92,246,0.02)']}
                            style={styles.subjectCardGradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                          />

                          {/* Subject Header */}
                          <TouchableOpacity
                            style={styles.subjectHeader}
                            onPress={() => toggleSubject(subject.id)}
                            activeOpacity={0.7}
                          >
                            <View style={styles.subjectHeaderLeft}>
                              {/* Subject Image */}
                              <View style={styles.subjectHeaderImageContainer}>
                                {subject.image_url ? (
                                  <Image source={{ uri: subject.image_url }} style={styles.subjectHeaderImage} contentFit="cover" />
                                ) : (
                                  <LinearGradient
                                    colors={[colors.primary + '25', colors.primary + '15']}
                                    style={styles.subjectHeaderImagePlaceholder}
                                  >
                                    <MaterialIcons name="book" size={24} color={colors.primary} />
                                  </LinearGradient>
                                )}
                                {subject.is_active && (
                                  <View style={[styles.subjectHeaderActiveBadge, { backgroundColor: colors.success }]}>
                                    <MaterialIcons name="check-circle" size={12} color="#FFFFFF" />
                                  </View>
                                )}
                              </View>

                              {/* Subject Info */}
                              <View style={styles.subjectHeaderInfo}>
                                <Text style={[styles.subjectHeaderName, { color: colors.text }]} numberOfLines={1}>
                                  {subject.name}
                                </Text>
                                <View style={styles.subjectHeaderMeta}>
                                  <View style={[styles.subjectHeaderMetaItem, { backgroundColor: colors.surfaceVariant + '40' }]}>
                                    <MaterialIcons name="menu-book" size={12} color={colors.secondary} />
                                    <Text style={[styles.subjectHeaderMetaText, { color: colors.secondary }]}>
                                      {chaptersCount} {chaptersCount === 1 ? 'فصل' : 'فصول'}
                                    </Text>
                                  </View>
                                  <View style={[styles.subjectHeaderMetaItem, { backgroundColor: colors.surfaceVariant + '40' }]}>
                                    <MaterialIcons name="article" size={12} color={colors.secondary} />
                                    <Text style={[styles.subjectHeaderMetaText, { color: colors.secondary }]}>
                                      {lessonsCount} {lessonsCount === 1 ? 'درس' : 'درس'}
                                    </Text>
                                  </View>
                                </View>
                              </View>
                            </View>

                            <View style={styles.subjectHeaderRight}>
                              <Animated.View style={{ transform: [{ rotate: rotateIcon }] }}>
                                <MaterialIcons name="keyboard-arrow-down" size={28} color={colors.primary} />
                              </Animated.View>
                            </View>
                          </TouchableOpacity>

                          {/* Subject Action Buttons (Always visible) */}
                          <View style={styles.subjectActionButtonsRow}>
                            <TouchableOpacity
                              style={[styles.subjectActionButtonIcon, { backgroundColor: colors.success + '15', borderColor: colors.success }]}
                              onPress={() => openCreateChapterModal(subject)}
                              activeOpacity={0.8}
                            >
                              <MaterialIcons name="add" size={18} color={colors.success} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.subjectActionButtonIcon, { backgroundColor: colors.warning + '15', borderColor: colors.warning }]}
                              onPress={() => openPermissionModal(subject)}
                              activeOpacity={0.8}
                            >
                              <MaterialIcons name="check-circle" size={18} color={colors.warning} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.subjectActionButtonIcon, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                              onPress={() => openEditSubjectModal(subject)}
                              activeOpacity={0.8}
                            >
                              <MaterialIcons name="edit" size={18} color={colors.primary} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.subjectActionButtonIcon, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                              onPress={() => handleDeleteSubject(subject)}
                              disabled={deletingSubject}
                              activeOpacity={0.8}
                            >
                              <MaterialIcons name="delete" size={18} color={colors.error} />
                            </TouchableOpacity>
                          </View>

                          {/* Collapsible Content */}
                          {isExpanded && chaptersCount > 0 && (
                            <Animated.View
                              style={[
                                styles.subjectContent,
                                {
                                  opacity: subjectAnimations.current[subject.id],
                                },
                              ]}
                            >
                              <View style={styles.chaptersList}>
                                {subject.chapters?.map((chapter) => {
                                  const isChapterExpanded = expandedChapters[chapter.id] || false;
                                  const lessons = chapter.lessons || [];

                                  // Initialize animation if not exists
                                  if (!chapterAnimations.current[chapter.id]) {
                                    chapterAnimations.current[chapter.id] = new Animated.Value(isChapterExpanded ? 1 : 0);
                                  }

                                  const chapterRotateIcon = chapterAnimations.current[chapter.id].interpolate({
                                    inputRange: [0, 1],
                                    outputRange: ['0deg', '180deg'],
                                  });

                                  return (
                                    <View
                                      key={chapter.id}
                                      style={[
                                        styles.chapterCard,
                                        {
                                          backgroundColor: colors.surfaceVariant + '20',
                                          borderColor: colors.cardBorder,
                                        },
                                      ]}
                                    >
                                      {/* Chapter Header */}
                                      <TouchableOpacity
                                        style={styles.chapterHeader}
                                        onPress={() => toggleChapter(chapter.id)}
                                        activeOpacity={0.7}
                                      >
                                        <View style={styles.chapterHeaderLeft}>
                                          <View style={[styles.chapterIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                                            <MaterialIcons name="menu-book" size={20} color={colors.primary} />
                                          </View>
                                          <View style={styles.chapterHeaderInfo}>
                                            <Text style={[styles.chapterName, { color: colors.text }]} numberOfLines={1}>
                                              {chapter.name}
                                            </Text>
                                            {chapter.description && (
                                              <Text style={[styles.chapterDescription, { color: colors.secondary }]} numberOfLines={1}>
                                                {chapter.description}
                                              </Text>
                                            )}
                                          </View>
                                        </View>
                                        <View style={styles.chapterHeaderRight}>
                                          <View style={[styles.chapterBadge, { backgroundColor: colors.primary + '15' }]}>
                                            <Text style={[styles.chapterBadgeText, { color: colors.primary }]}>
                                              {lessons.length} {lessons.length === 1 ? 'درس' : 'درس'}
                                            </Text>
                                          </View>
                                          <Animated.View style={{ transform: [{ rotate: chapterRotateIcon }] }}>
                                            <MaterialIcons name="keyboard-arrow-down" size={24} color={colors.secondary} />
                                          </Animated.View>
                                        </View>
                                      </TouchableOpacity>

                                      {/* Chapter Action Buttons */}
                                      <View style={styles.chapterActionButtonsRow}>
                                        <TouchableOpacity
                                          style={[styles.chapterActionButtonIcon, { backgroundColor: colors.success + '15', borderColor: colors.success }]}
                                          onPress={() => openCreateLessonModal(chapter)}
                                          activeOpacity={0.8}
                                        >
                                          <MaterialIcons name="add" size={16} color={colors.success} />
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                          style={[styles.chapterActionButtonIcon, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                                          onPress={() => openEditChapterModal(chapter)}
                                          activeOpacity={0.8}
                                        >
                                          <MaterialIcons name="edit" size={16} color={colors.primary} />
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                          style={[styles.chapterActionButtonIcon, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                                          onPress={() => handleDeleteChapter(chapter)}
                                          disabled={deletingChapter}
                                          activeOpacity={0.8}
                                        >
                                          <MaterialIcons name="delete" size={16} color={colors.error} />
                                        </TouchableOpacity>
                                      </View>

                                      {/* Chapter Content (Lessons) */}
                                      {isChapterExpanded && lessons.length > 0 && (
                                        <Animated.View
                                          style={[
                                            styles.chapterContent,
                                            {
                                              opacity: chapterAnimations.current[chapter.id],
                                            },
                                          ]}
                                        >
                                          <View style={styles.lessonsList}>
                                            {lessons.map((lesson) => (
                                              <View
                                                key={lesson.id}
                                                style={[
                                                  styles.lessonItem,
                                                  {
                                                    backgroundColor: colors.cardBackground,
                                                    borderColor: colors.cardBorder,
                                                  },
                                                ]}
                                              >
                                                <View style={[styles.lessonIconWrapper, { backgroundColor: colors.warning + '15' }]}>
                                                  <MaterialIcons name="article" size={18} color={colors.warning} />
                                                </View>
                                                <TouchableOpacity
                                                  style={styles.lessonInfo}
                                                  onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: lesson.id } })}
                                                  activeOpacity={0.7}
                                                >
                                                  <Text style={[styles.lessonName, { color: colors.text }]} numberOfLines={1}>
                                                    {lesson.name}
                                                  </Text>
                                                  {lesson.description && (
                                                    <Text style={[styles.lessonDescription, { color: colors.secondary }]} numberOfLines={1}>
                                                      {lesson.description}
                                                    </Text>
                                                  )}
                                                </TouchableOpacity>
                                                <View style={styles.lessonActionButtons}>
                                                  <TouchableOpacity
                                                    style={[styles.lessonActionButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                                                    onPress={() => openEditLessonModal(lesson)}
                                                    activeOpacity={0.8}
                                                  >
                                                    <MaterialIcons name="edit" size={12} color={colors.primary} />
                                                  </TouchableOpacity>
                                                  <TouchableOpacity
                                                    style={[styles.lessonActionButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                                                    onPress={() => handleDeleteLesson(lesson)}
                                                    disabled={deletingLesson}
                                                    activeOpacity={0.8}
                                                  >
                                                    <MaterialIcons name="delete" size={12} color={colors.error} />
                                                  </TouchableOpacity>
                                                </View>
                                              </View>
                                            ))}
                                          </View>
                                        </Animated.View>
                                      )}
                                    </View>
                                  );
                                })}
                              </View>
                            </Animated.View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Create Subject Modal */}
      <Modal
        visible={createSubjectModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeCreateSubjectModal}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>إضافة مادة جديدة</Text>
              <TouchableOpacity onPress={closeCreateSubjectModal}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                {/* Name */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>اسم المادة *</Text>
                  <View style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formInputText, { color: colors.text }]}
                      placeholder="أدخل اسم المادة"
                      placeholderTextColor={colors.secondary}
                      value={subjectFormName}
                      onChangeText={setSubjectFormName}
                    />
                  </View>
                </View>

                {/* Description */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الوصف</Text>
                  <View style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formTextAreaText, { color: colors.text }]}
                      placeholder="أدخل وصف المادة"
                      placeholderTextColor={colors.secondary}
                      value={subjectFormDescription}
                      onChangeText={setSubjectFormDescription}
                      multiline
                      numberOfLines={4}
                    />
                  </View>
                </View>

                {/* Image */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>صورة المادة</Text>
                  <View style={styles.imageActions}>
                    <TouchableOpacity
                      onPress={pickSubjectImage}
                      style={[styles.imageButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                    >
                      <MaterialIcons name="image" size={18} color={colors.primary} />
                      <Text style={[styles.imageButtonText, { color: colors.primary }]}>اختيار صورة</Text>
                    </TouchableOpacity>
                    {subjectFormImage && (
                      <TouchableOpacity
                        onPress={() => setSubjectFormImage(null)}
                        style={[styles.imageButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={[styles.imageButtonText, { color: colors.error }]}>إزالة</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {subjectFormImage?.uri && (
                    <View style={[styles.imagePreview, { borderColor: colors.cardBorder }]}>
                      <Image
                        source={{ uri: subjectFormImage.uri }}
                        style={styles.imagePreviewImage}
                        contentFit="cover"
                      />
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
              <TouchableOpacity
                onPress={closeCreateSubjectModal}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreateSubject}
                disabled={creatingSubject}
                style={[styles.modalButton, styles.modalButtonSave, { backgroundColor: colors.primary }]}
              >
                {creatingSubject ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>إنشاء</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Edit Subject Modal */}
      <Modal
        visible={editSubjectModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeEditSubjectModal}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>تعديل المادة</Text>
              <TouchableOpacity onPress={closeEditSubjectModal}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                {/* Name */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>اسم المادة</Text>
                  <View style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formInputText, { color: colors.text }]}
                      placeholder="أدخل اسم المادة"
                      placeholderTextColor={colors.secondary}
                      value={editSubjectFormName}
                      onChangeText={setEditSubjectFormName}
                    />
                  </View>
                </View>

                {/* Description */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الوصف</Text>
                  <View style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formTextAreaText, { color: colors.text }]}
                      placeholder="أدخل وصف المادة"
                      placeholderTextColor={colors.secondary}
                      value={editSubjectFormDescription}
                      onChangeText={setEditSubjectFormDescription}
                      multiline
                      numberOfLines={4}
                    />
                  </View>
                </View>

                {/* Image */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>صورة المادة</Text>
                  <View style={styles.imageActions}>
                    <TouchableOpacity
                      onPress={pickEditSubjectImage}
                      style={[styles.imageButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                    >
                      <MaterialIcons name="image" size={18} color={colors.primary} />
                      <Text style={[styles.imageButtonText, { color: colors.primary }]}>اختيار صورة</Text>
                    </TouchableOpacity>
                    {(editSubjectFormImage || editSubjectFormImageUrl) && (
                      <TouchableOpacity
                        onPress={() => {
                          setEditSubjectFormImage(null);
                          setEditSubjectFormImageUrl('');
                        }}
                        style={[styles.imageButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={[styles.imageButtonText, { color: colors.error }]}>إزالة</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {(editSubjectFormImage?.uri || editSubjectFormImageUrl) && (
                    <View style={[styles.imagePreview, { borderColor: colors.cardBorder }]}>
                      <Image
                        source={{ uri: editSubjectFormImage?.uri || editSubjectFormImageUrl }}
                        style={styles.imagePreviewImage}
                        contentFit="cover"
                      />
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
              <TouchableOpacity
                onPress={closeEditSubjectModal}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleUpdateSubject}
                disabled={updatingSubject}
                style={[styles.modalButton, styles.modalButtonSave, { backgroundColor: colors.primary }]}
              >
                {updatingSubject ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>حفظ</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Create Chapter Modal */}
      <Modal
        visible={createChapterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeCreateChapterModal}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>إضافة فصل جديد</Text>
              <TouchableOpacity onPress={closeCreateChapterModal}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            {selectedSubjectForChapter && (
              <View style={[styles.modalSubjectInfo, { backgroundColor: colors.surfaceVariant + '40' }]}>
                <MaterialIcons name="book" size={20} color={colors.primary} />
                <Text style={[styles.modalSubjectInfoText, { color: colors.text }]}>
                  المادة: {selectedSubjectForChapter.name}
                </Text>
              </View>
            )}

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                {/* Name */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>اسم الفصل *</Text>
                  <View style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formInputText, { color: colors.text }]}
                      placeholder="أدخل اسم الفصل"
                      placeholderTextColor={colors.secondary}
                      value={chapterFormName}
                      onChangeText={setChapterFormName}
                    />
                  </View>
                </View>

                {/* Description */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الوصف</Text>
                  <View style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formTextAreaText, { color: colors.text }]}
                      placeholder="أدخل وصف الفصل"
                      placeholderTextColor={colors.secondary}
                      value={chapterFormDescription}
                      onChangeText={setChapterFormDescription}
                      multiline
                      numberOfLines={4}
                    />
                  </View>
                </View>

                {/* Image */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>صورة الفصل</Text>
                  <View style={styles.imageActions}>
                    <TouchableOpacity
                      onPress={pickChapterImage}
                      style={[styles.imageButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                    >
                      <MaterialIcons name="image" size={18} color={colors.primary} />
                      <Text style={[styles.imageButtonText, { color: colors.primary }]}>اختيار صورة</Text>
                    </TouchableOpacity>
                    {chapterFormImage && (
                      <TouchableOpacity
                        onPress={() => setChapterFormImage(null)}
                        style={[styles.imageButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={[styles.imageButtonText, { color: colors.error }]}>إزالة</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {chapterFormImage?.uri && (
                    <View style={[styles.imagePreview, { borderColor: colors.cardBorder }]}>
                      <Image
                        source={{ uri: chapterFormImage.uri }}
                        style={styles.imagePreviewImage}
                        contentFit="cover"
                      />
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
              <TouchableOpacity
                onPress={closeCreateChapterModal}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreateChapter}
                disabled={creatingChapter}
                style={[styles.modalButton, styles.modalButtonSave, { backgroundColor: colors.primary }]}
              >
                {creatingChapter ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>إنشاء</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Edit Chapter Modal */}
      <Modal
        visible={editChapterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeEditChapterModal}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>تعديل الفصل</Text>
              <TouchableOpacity onPress={closeEditChapterModal}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                {/* Name */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>اسم الفصل</Text>
                  <View style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formInputText, { color: colors.text }]}
                      placeholder="أدخل اسم الفصل"
                      placeholderTextColor={colors.secondary}
                      value={editChapterFormName}
                      onChangeText={setEditChapterFormName}
                    />
                  </View>
                </View>

                {/* Description */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الوصف</Text>
                  <View style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formTextAreaText, { color: colors.text }]}
                      placeholder="أدخل وصف الفصل"
                      placeholderTextColor={colors.secondary}
                      value={editChapterFormDescription}
                      onChangeText={setEditChapterFormDescription}
                      multiline
                      numberOfLines={4}
                    />
                  </View>
                </View>

                {/* Image */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>صورة الفصل</Text>
                  <View style={styles.imageActions}>
                    <TouchableOpacity
                      onPress={pickEditChapterImage}
                      style={[styles.imageButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                    >
                      <MaterialIcons name="image" size={18} color={colors.primary} />
                      <Text style={[styles.imageButtonText, { color: colors.primary }]}>اختيار صورة</Text>
                    </TouchableOpacity>
                    {(editChapterFormImage || editChapterFormImageUrl) && (
                      <TouchableOpacity
                        onPress={() => {
                          setEditChapterFormImage(null);
                          setEditChapterFormImageUrl('');
                        }}
                        style={[styles.imageButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={[styles.imageButtonText, { color: colors.error }]}>إزالة</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {(editChapterFormImage?.uri || editChapterFormImageUrl) && (
                    <View style={[styles.imagePreview, { borderColor: colors.cardBorder }]}>
                      <Image
                        source={{ uri: editChapterFormImage?.uri || editChapterFormImageUrl }}
                        style={styles.imagePreviewImage}
                        contentFit="cover"
                      />
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
              <TouchableOpacity
                onPress={closeEditChapterModal}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleUpdateChapter}
                disabled={updatingChapter}
                style={[styles.modalButton, styles.modalButtonSave, { backgroundColor: colors.primary }]}
              >
                {updatingChapter ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>حفظ</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Create Lesson Modal */}
      <Modal
        visible={createLessonModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeCreateLessonModal}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>إضافة درس جديد</Text>
              <TouchableOpacity onPress={closeCreateLessonModal}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            {selectedChapterForLesson && (
              <View style={[styles.modalSubjectInfo, { backgroundColor: colors.surfaceVariant + '40' }]}>
                <MaterialIcons name="menu-book" size={20} color={colors.primary} />
                <Text style={[styles.modalSubjectInfoText, { color: colors.text }]}>
                  الفصل: {selectedChapterForLesson.name}
                </Text>
              </View>
            )}

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                {/* Name */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>اسم الدرس *</Text>
                  <View style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formInputText, { color: colors.text }]}
                      placeholder="أدخل اسم الدرس"
                      placeholderTextColor={colors.secondary}
                      value={lessonFormName}
                      onChangeText={setLessonFormName}
                    />
                  </View>
                </View>

                {/* Description */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الوصف</Text>
                  <View style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formTextAreaText, { color: colors.text }]}
                      placeholder="أدخل وصف الدرس"
                      placeholderTextColor={colors.secondary}
                      value={lessonFormDescription}
                      onChangeText={setLessonFormDescription}
                      multiline
                      numberOfLines={4}
                    />
                  </View>
                </View>

                {/* Image */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>صورة الدرس</Text>
                  <View style={styles.imageActions}>
                    <TouchableOpacity
                      onPress={pickLessonImage}
                      style={[styles.imageButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                    >
                      <MaterialIcons name="image" size={18} color={colors.primary} />
                      <Text style={[styles.imageButtonText, { color: colors.primary }]}>اختيار صورة</Text>
                    </TouchableOpacity>
                    {lessonFormImage && (
                      <TouchableOpacity
                        onPress={() => setLessonFormImage(null)}
                        style={[styles.imageButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={[styles.imageButtonText, { color: colors.error }]}>إزالة</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {lessonFormImage?.uri && (
                    <View style={[styles.imagePreview, { borderColor: colors.cardBorder }]}>
                      <Image
                        source={{ uri: lessonFormImage.uri }}
                        style={styles.imagePreviewImage}
                        contentFit="cover"
                      />
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
              <TouchableOpacity
                onPress={closeCreateLessonModal}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreateLesson}
                disabled={creatingLesson}
                style={[styles.modalButton, styles.modalButtonSave, { backgroundColor: colors.primary }]}
              >
                {creatingLesson ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>إنشاء</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Edit Lesson Modal */}
      <Modal
        visible={editLessonModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeEditLessonModal}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>تعديل الدرس</Text>
              <TouchableOpacity onPress={closeEditLessonModal}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                {/* Name */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>اسم الدرس</Text>
                  <View style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formInputText, { color: colors.text }]}
                      placeholder="أدخل اسم الدرس"
                      placeholderTextColor={colors.secondary}
                      value={editLessonFormName}
                      onChangeText={setEditLessonFormName}
                    />
                  </View>
                </View>

                {/* Description */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الوصف</Text>
                  <View style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formTextAreaText, { color: colors.text }]}
                      placeholder="أدخل وصف الدرس"
                      placeholderTextColor={colors.secondary}
                      value={editLessonFormDescription}
                      onChangeText={setEditLessonFormDescription}
                      multiline
                      numberOfLines={4}
                    />
                  </View>
                </View>

                {/* Image */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>صورة الدرس</Text>
                  <View style={styles.imageActions}>
                    <TouchableOpacity
                      onPress={pickEditLessonImage}
                      style={[styles.imageButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                    >
                      <MaterialIcons name="image" size={18} color={colors.primary} />
                      <Text style={[styles.imageButtonText, { color: colors.primary }]}>اختيار صورة</Text>
                    </TouchableOpacity>
                    {(editLessonFormImage || editLessonFormImageUrl) && (
                      <TouchableOpacity
                        onPress={() => {
                          setEditLessonFormImage(null);
                          setEditLessonFormImageUrl('');
                        }}
                        style={[styles.imageButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={[styles.imageButtonText, { color: colors.error }]}>إزالة</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {(editLessonFormImage?.uri || editLessonFormImageUrl) && (
                    <View style={[styles.imagePreview, { borderColor: colors.cardBorder }]}>
                      <Image
                        source={{ uri: editLessonFormImage?.uri || editLessonFormImageUrl }}
                        style={styles.imagePreviewImage}
                        contentFit="cover"
                      />
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
              <TouchableOpacity
                onPress={closeEditLessonModal}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleUpdateLesson}
                disabled={updatingLesson}
                style={[styles.modalButton, styles.modalButtonSave, { backgroundColor: colors.primary }]}
              >
                {updatingLesson ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>حفظ</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Permission Modal */}
      <Modal
        visible={permissionModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closePermissionModal}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <View style={styles.modalHeaderLeft}>
                <LinearGradient
                  colors={[colors.primary + '20', colors.primary + '10']}
                  style={styles.modalHeaderIconWrapper}
                >
                  <MaterialIcons name="person-add" size={24} color={colors.primary} />
                </LinearGradient>
                <Text style={[styles.modalTitle, { color: colors.text }]}>منح صلاحية للمدرس</Text>
              </View>
              <TouchableOpacity onPress={closePermissionModal}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            {selectedSubjectForPermission && (
              <View style={[styles.modalSubjectInfo, { backgroundColor: colors.surfaceVariant + '40' }]}>
                <MaterialIcons name="book" size={20} color={colors.primary} />
                <Text style={[styles.modalSubjectInfoText, { color: colors.text }]}>
                  المادة: {selectedSubjectForPermission.name}
                </Text>
              </View>
            )}

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>اختر المدرس *</Text>
                  {teachersLoading ? (
                    <View style={styles.loadingContainer}>
                      <ActivityIndicator size="large" color={colors.primary} />
                      <Text style={[styles.loadingSubtitle, { color: colors.secondary }]}>جاري تحميل المدرسين...</Text>
                    </View>
                  ) : (
                    <ScrollView style={[styles.teachersList, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]} nestedScrollEnabled={true}>
                      {teachers.length === 0 ? (
                        <View style={styles.emptyTeachersContainer}>
                          <MaterialIcons name="person-off" size={48} color={colors.secondary} />
                          <Text style={[styles.emptyTeachersText, { color: colors.secondary }]}>لا يوجد مدرسين متاحين</Text>
                        </View>
                      ) : (
                        teachers.map((teacher) => (
                          <TouchableOpacity
                            key={teacher.id}
                            style={[
                              styles.teacherItem,
                              {
                                backgroundColor: selectedTeacher === String(teacher.id) ? colors.primary + '15' : colors.cardBackground,
                                borderColor: selectedTeacher === String(teacher.id) ? colors.primary : colors.cardBorder,
                              },
                            ]}
                            onPress={() => setSelectedTeacher(String(teacher.id))}
                            activeOpacity={0.7}
                          >
                            <View style={[styles.teacherItemLeft, { backgroundColor: colors.primary + '15' }]}>
                              <MaterialIcons name="person" size={24} color={colors.primary} />
                            </View>
                            <View style={styles.teacherItemInfo}>
                              <Text style={[styles.teacherItemName, { color: colors.text }]}>{teacher.name}</Text>
                              <Text style={[styles.teacherItemEmail, { color: colors.secondary }]}>{teacher.email}</Text>
                              {teacher.subject && (
                                <Text style={[styles.teacherItemSubject, { color: colors.primary }]}>التخصص: {teacher.subject}</Text>
                              )}
                            </View>
                            {selectedTeacher === String(teacher.id) && (
                              <MaterialIcons name="check-circle" size={24} color={colors.primary} />
                            )}
                          </TouchableOpacity>
                        ))
                      )}
                    </ScrollView>
                  )}
                </View>

                {selectedTeacher && (
                  <View style={[styles.selectedTeacherInfo, { backgroundColor: colors.surfaceVariant + '40', borderColor: colors.cardBorder }]}>
                    <Text style={[styles.selectedTeacherInfoTitle, { color: colors.text }]}>المدرس المختار:</Text>
                    {(() => {
                      const teacher = teachers.find((t) => t.id === parseInt(selectedTeacher));
                      if (!teacher) return null;
                      return (
                        <View style={styles.selectedTeacherDetails}>
                          <View style={styles.selectedTeacherDetailRow}>
                            <Text style={[styles.selectedTeacherDetailLabel, { color: colors.secondary }]}>الاسم:</Text>
                            <Text style={[styles.selectedTeacherDetailValue, { color: colors.text }]}>{teacher.name}</Text>
                          </View>
                          <View style={styles.selectedTeacherDetailRow}>
                            <Text style={[styles.selectedTeacherDetailLabel, { color: colors.secondary }]}>البريد:</Text>
                            <Text style={[styles.selectedTeacherDetailValue, { color: colors.text }]}>{teacher.email}</Text>
                          </View>
                          {teacher.subject && (
                            <View style={styles.selectedTeacherDetailRow}>
                              <Text style={[styles.selectedTeacherDetailLabel, { color: colors.secondary }]}>التخصص:</Text>
                              <Text style={[styles.selectedTeacherDetailValue, { color: colors.text }]}>{teacher.subject}</Text>
                            </View>
                          )}
                        </View>
                      );
                    })()}
                  </View>
                )}
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
              <TouchableOpacity
                onPress={closePermissionModal}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleAssignPermission}
                disabled={permissionLoading || !selectedTeacher}
                style={[
                  styles.modalButton,
                  styles.modalButtonSave,
                  { backgroundColor: colors.primary, opacity: !selectedTeacher ? 0.5 : 1 },
                ]}
              >
                {permissionLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>منح الصلاحية</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Success Modal */}
      <Modal
        visible={successModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSuccessModalVisible(false)}
      >
        <View style={styles.successModalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.successModalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={styles.successIconContainer}>
              <LinearGradient
                colors={[colors.success, colors.success + 'DD']}
                style={styles.successIconCircle}
              >
                <MaterialIcons name="check-circle" size={72} color="#FFFFFF" />
              </LinearGradient>
              <View style={styles.successIconCheckmark}>
                <MaterialIcons name="check" size={36} color="#FFFFFF" />
              </View>
              {/* Decorative circles */}
              <View style={[styles.successDecorativeCircle, styles.successCircle1, { backgroundColor: colors.success + '20' }]} />
              <View style={[styles.successDecorativeCircle, styles.successCircle2, { backgroundColor: colors.success + '15' }]} />
              <View style={[styles.successDecorativeCircle, styles.successCircle3, { backgroundColor: colors.success + '10' }]} />
            </View>

            <Text style={[styles.successTitle, { color: colors.text }]}>{successTitle}</Text>
            <Text style={[styles.successMessage, { color: colors.secondary }]}>{successMessage}</Text>

            <TouchableOpacity
              style={[styles.successButton, { backgroundColor: colors.success }]}
              onPress={() => {
                setSuccessModalVisible(false);
                setSuccessMessage('');
                setSuccessTitle('');
              }}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={[colors.success, colors.success + 'DD']}
                style={styles.successButtonGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              >
                <MaterialIcons name="check" size={20} color="#FFFFFF" />
                <Text style={styles.successButtonText}>ممتاز</Text>
              </LinearGradient>
            </TouchableOpacity>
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
  loadingCard: {
    borderRadius: 28,
    borderWidth: 1.5,
    padding: 48,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 12,
    overflow: 'hidden',
  },
  loadingIconWrapper: {
    width: 112,
    height: 112,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  loadingTitle: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  loadingSubtitle: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 32,
    textAlign: 'center',
    opacity: 0.8,
  },
  loadingSpinnerContainer: {
    marginBottom: 20,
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
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    marginRight: 12,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerIconWrapper: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  headerTextWrapper: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 32,
    position: 'relative',
  },
  blob: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    opacity: 0.6,
  },
  blobTop: {
    top: -50,
    right: -50,
  },
  blobBottom: {
    bottom: -50,
    left: -50,
  },
  bankCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 20,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  bankCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 24,
  },
  bankImageContainer: {
    alignItems: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  bankImage: {
    width: '100%',
    height: 200,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
  },
  bankImagePlaceholder: {
    width: '100%',
    height: 200,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  activeBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  bankInfo: {
    marginBottom: 20,
  },
  bankName: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  bankDescription: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.8,
    lineHeight: 22,
  },
  bankDetails: {
    gap: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    gap: 12,
  },
  detailIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailTextWrapper: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  sectionContainer: {
    marginTop: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
  },
  sectionIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionTextWrapper: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  emptySubjectsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 16,
  },
  emptySubjectsIconWrapper: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  emptySubjectsText: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    opacity: 0.8,
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  emptySubjectsSubtext: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.65,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  subjectsList: {
    gap: 16,
  },
  subjectCollapsibleCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    position: 'relative',
  },
  subjectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    gap: 12,
  },
  subjectHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  subjectHeaderImageContainer: {
    width: 56,
    height: 56,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  subjectHeaderImage: {
    width: '100%',
    height: '100%',
  },
  subjectHeaderImagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectHeaderActiveBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectHeaderInfo: {
    flex: 1,
  },
  subjectHeaderName: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
  },
  subjectHeaderMeta: {
    flexDirection: 'row',
    gap: 8,
  },
  subjectHeaderMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  subjectHeaderMetaText: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectHeaderRight: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectActionButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  subjectActionButtonIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  subjectActionButtonSmall: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 6,
  },
  subjectActionButtonTextSmall: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  subjectContent: {
    overflow: 'hidden',
  },
  chaptersList: {
    padding: 12,
    gap: 12,
  },
  chapterCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: 8,
  },
  chapterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    gap: 12,
  },
  chapterHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  chapterIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chapterHeaderInfo: {
    flex: 1,
  },
  chapterName: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  chapterDescription: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.8,
  },
  chapterHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chapterBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  chapterBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  chapterActionButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  chapterActionButtonIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  chapterContent: {
    overflow: 'hidden',
  },
  lessonsList: {
    padding: 12,
    gap: 8,
  },
  lessonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  lessonIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lessonInfo: {
    flex: 1,
  },
  lessonName: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 2,
  },
  lessonDescription: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.7,
  },
  lessonActionButtons: {
    flexDirection: 'row',
    gap: 6,
  },
  lessonActionButton: {
    width: 28,
    height: 28,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  subjectCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 4,
    minHeight: 240,
  },
  subjectCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  subjectImageContainer: {
    alignItems: 'center',
    marginBottom: 12,
    position: 'relative',
  },
  subjectImage: {
    width: '100%',
    height: 100,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
  },
  subjectImagePlaceholder: {
    width: '100%',
    height: 100,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectActiveBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  subjectInfo: {
    marginBottom: 12,
    flex: 1,
  },
  subjectName: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  subjectDescription: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.8,
    lineHeight: 16,
  },
  subjectFooter: {
    marginTop: 'auto',
  },
  subjectDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    gap: 6,
  },
  subjectDate: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectActionButtons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  subjectActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 4,
  },
  subjectActionButtonText: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    opacity: 0.8,
    letterSpacing: 0.3,
    textAlign: 'center',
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
  addSubjectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  addSubjectButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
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
    maxWidth: 500,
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
  modalSubjectInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 8,
    marginTop: 8,
  },
  modalSubjectInfoText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalScrollView: {
    maxHeight: 400,
  },
  modalBody: {
    padding: 20,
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
  },
  formInputText: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
  },
  formTextArea: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 100,
  },
  formTextAreaText: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    textAlignVertical: 'top',
  },
  imageActions: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  imageButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
  },
  imageButtonText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imagePreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  imagePreviewImage: {
    width: '100%',
    height: '100%',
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
  successModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  successModalContent: {
    borderRadius: 28,
    borderWidth: 1.5,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  successIconContainer: {
    position: 'relative',
    marginBottom: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successIconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
    position: 'relative',
    zIndex: 2,
  },
  successIconCheckmark: {
    position: 'absolute',
    top: 42,
    left: 42,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 3,
  },
  successDecorativeCircle: {
    position: 'absolute',
    borderRadius: 999,
  },
  successCircle1: {
    width: 160,
    height: 160,
    top: -20,
    left: -20,
    zIndex: 0,
  },
  successCircle2: {
    width: 140,
    height: 140,
    top: -10,
    right: -10,
    zIndex: 0,
  },
  successCircle3: {
    width: 100,
    height: 100,
    bottom: -5,
    left: 10,
    zIndex: 0,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 12,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  successMessage: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 28,
    opacity: 0.85,
    paddingHorizontal: 8,
  },
  successButton: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  successButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    gap: 8,
  },
  successButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    letterSpacing: 0.3,
  },
  modalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  modalHeaderIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  teachersList: {
    maxHeight: 300,
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 8,
  },
  emptyTeachersContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTeachersText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  teacherItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    marginBottom: 8,
    gap: 12,
  },
  teacherItemLeft: {
    width: 44,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  teacherItemInfo: {
    flex: 1,
  },
  teacherItemName: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  teacherItemEmail: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 2,
  },
  teacherItemSubject: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  selectedTeacherInfo: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    marginTop: 16,
  },
  selectedTeacherInfoTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 12,
  },
  selectedTeacherDetails: {
    gap: 8,
  },
  selectedTeacherDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  selectedTeacherDetailLabel: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  selectedTeacherDetailValue: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
});
