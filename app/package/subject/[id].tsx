import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';

import { Colors, Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';

// ==================== Interfaces ====================
interface Subject {
  id: number;
  package_id: number;
  name: string;
  image?: string;
  created_at: string;
}

interface LessonVideo {
  id: number;
  lesson_id: number;
  name: string;
  link: string;
  platform?: string;
  duration_minutes?: number; // Optional as per spec examples it's not shown but might exist
  order_index?: number;
  created_at: string;
}

interface LessonAssignment {
  id: number;
  lesson_id: number;
  name: string;
  question_count?: number;
  total_marks?: number;
  created_at: string;
  is_visible?: boolean;
}

interface LessonExam {
  id: number;
  name: string;
  duration?: number;
  total_marks?: number;
  question_count?: number;
  is_visible?: boolean;
  is_submitted?: boolean;
  score?: number | null;
  created_at?: string;
}

interface LessonFile {
  id: number;
  subject_id?: number;
  lesson_id?: number;
  title?: string;
  name?: string;
  description?: string;
  file_url?: string;
  url?: string;
  file_size?: number;
  file_type?: string;
  order_index?: number;
  created_at?: string;
}

interface Lesson {
  id: number;
  subject_id: number;
  name: string;
  description?: string; // Optional, might be there
  order_index: number;
  created_by?: number;
  created_at: string;
  videos?: LessonVideo[];
  assignments?: LessonAssignment[];
  exams?: LessonExam[];
  files?: LessonFile[];
  live_sessions?: Array<{
    id: number;
    title: string;
    start_time?: string;
    is_live?: boolean;
    recording_url?: string;
  }>;
  is_visible?: boolean;
}

// Helper to check if lesson has content
const lessonHasVideo = (lesson: Lesson): boolean => {
  return !!lesson.videos?.length;
};

const lessonHasAssignment = (lesson: Lesson): boolean => {
  return !!lesson.assignments?.length;
};

const lessonHasExam = (lesson: Lesson): boolean => {
  return !!lesson.exams?.length;
};

const lessonHasFile = (lesson: Lesson): boolean => {
  return !!lesson.files?.length;
};

const lessonHasLive = (lesson: Lesson): boolean => {
  return !!lesson.live_sessions?.length;
};

interface GroupInfo {
  id: number;
  name: string;
}

interface SubjectResponse {
  item: Subject;
}

interface SubjectContentResponse {
  success: boolean;
  group?: GroupInfo;
  // New backend shape (group-level general content without lesson linkage)
  group_files?: LessonFile[];
  group_exams?: LessonExam[];
  // Backward/alternate shapes
  files?: LessonFile[];
  exams?: LessonExam[];
  lessons?: Lesson[];
  message?: string;
}

interface Teacher {
  id: number;
  name: string;
  email: string;
  avatar?: string;
  subject: string;
}

// ==================== Main Component ====================
export const options = {
  headerShown: false,
};

import storage from '@/utils/storage';
export default function SubjectDetailsScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];
  const styles = useMemo(() => createStyles(theme), [theme]);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const subjectId = useMemo(() => {
    if (!id) return null;
    return Array.isArray(id) ? id[0] : id;
  }, [id]);

  const [subjectData, setSubjectData] = useState<Subject | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [exams, setExams] = useState<Array<LessonExam & { lesson_id?: number; lesson_title?: string }>>([]);
  const [files, setFiles] = useState<Array<LessonFile & { lesson_id?: number; lesson_title?: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [lessonsLoading, setLessonsLoading] = useState(true);
  const [examsLoading, setExamsLoading] = useState(true);
  const [filesLoading, setFilesLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTabs, setActiveTabs] = useState<Record<number, 'video' | 'assignment' | 'exam' | 'file' | 'live'>>({});
  const [expandedLessons, setExpandedLessons] = useState<Record<number, boolean>>({});
  const [mainTab, setMainTab] = useState<'lessons' | 'exams' | 'files'>('lessons');
  const [lessonAnimations] = useState<Record<number, Animated.Value>>({});
  const [searchQuery, setSearchQuery] = useState('');

  // Creator Role State
  const [isCreator, setIsCreator] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [controlPanelVisible, setControlPanelVisible] = useState(false);

  // Lesson Modal State
  const [createLessonModalVisible, setCreateLessonModalVisible] = useState(false);
  const [lessonForm, setLessonForm] = useState({ title: '', description: '' });
  const [creatingLesson, setCreatingLesson] = useState(false);

  // Video/Assignment Modal States
  const [createVideoModalVisible, setCreateVideoModalVisible] = useState(false);
  const [createAssignmentModalVisible, setCreateAssignmentModalVisible] = useState(false);
  const [activeLessonId, setActiveLessonId] = useState<number | null>(null);

  const [videoForm, setVideoForm] = useState({ name: '', link: '' });
  const [assignmentForm, setAssignmentForm] = useState({ name: '', question_count: '', total_marks: '' });
  const [isSubmittingContent, setIsSubmittingContent] = useState(false);

  // Permissions State
  const [permissionsModalVisible, setPermissionsModalVisible] = useState(false);
  const [addPermissionModalVisible, setAddPermissionModalVisible] = useState(false);
  const [permissions, setPermissions] = useState<Teacher[]>([]);
  const [allTeachers, setAllTeachers] = useState<Teacher[]>([]);
  const [permissionsLoading, setPermissionsLoading] = useState(false);
  const [teacherSearchQuery, setTeacherSearchQuery] = useState('');
  const [submittingPermission, setSubmittingPermission] = useState(false);

  // File States
  const [createFileModalVisible, setCreateFileModalVisible] = useState(false);
  const [fileForm, setFileForm] = useState({ name: '', file_url: '' });
  const [creatingFile, setCreatingFile] = useState(false);
  const [activeFileMode, setActiveFileMode] = useState<'subject' | 'lesson'>('subject'); // track if adding to subject or lesson
  const [targetLessonId, setTargetLessonId] = useState<number | null>(null);
  const [editingFile, setEditingFile] = useState<LessonFile | null>(null);

  // Exam States
  const [createExamModalVisible, setCreateExamModalVisible] = useState(false);
  const [examForm, setExamForm] = useState({ name: '', duration: '', total_marks: '', question_count: '' });
  const [creatingExam, setCreatingExam] = useState(false);

  useEffect(() => {
    const checkRole = async () => {
      try {
        const userStr = await storage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          setIsCreator(user.role === 'admin' || user.role === 'teacher');
          setIsAdmin(user.role === 'admin');
        }
      } catch (e) {
        console.log('Error checking role', e);
      }
    };
    checkRole();
  }, []);

  const handleCreateLesson = async () => {
    if (!subjectId || !lessonForm.title.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال عنوان الدرس');
      return;
    }

    try {
      setCreatingLesson(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.post(
        `/api/subjects/${subjectId}/lessons`,
        {
          name: lessonForm.title,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (response.data?.success) {
        Alert.alert('نجاح', 'تم إنشاء الدرس بنجاح');
        setCreateLessonModalVisible(false);
        setLessonForm({ title: '', description: '' });
        fetchSubjectContent(); // Refresh content
      }
    } catch (error: any) {
      const msg = error.response?.data?.message || 'فشل إنشاء الدرس';
      Alert.alert('خطأ', msg);
    } finally {
      setCreatingLesson(false);
    }
  };

  const handleConfirmAddVideo = async () => {
    if (!activeLessonId || !videoForm.name.trim() || !videoForm.link.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال جميع البيانات المطلوبة');
      return;
    }

    try {
      setIsSubmittingContent(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        `/api/subjects/lessons/${activeLessonId}/videos`,
        {
          name: videoForm.name,
          link: videoForm.link,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      Alert.alert('نجاح', 'تم إضافة الفيديو بنجاح');
      setCreateVideoModalVisible(false);
      setVideoForm({ name: '', link: '' });
      fetchSubjectContent();
    } catch (error: any) {
      Alert.alert('خطأ', error.response?.data?.message || 'فشل إضافة الفيديو');
    } finally {
      setIsSubmittingContent(false);
    }
  };

  const handleConfirmAddAssignment = async () => {
    if (!activeLessonId || !assignmentForm.name.trim() || !assignmentForm.question_count.trim() || !assignmentForm.total_marks.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال جميع البيانات المطلوبة');
      return;
    }

    try {
      setIsSubmittingContent(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        `/api/subjects/lessons/${activeLessonId}/assignments`,
        {
          name: assignmentForm.name,
          question_count: parseInt(assignmentForm.question_count),
          total_marks: parseInt(assignmentForm.total_marks),
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      Alert.alert('نجاح', 'تم إضافة الواجب بنجاح');
      setCreateAssignmentModalVisible(false);
      setAssignmentForm({ name: '', question_count: '', total_marks: '' });
      fetchSubjectContent();
    } catch (error: any) {
      Alert.alert('خطأ', error.response?.data?.message || 'فشل إضافة الواجب');
    } finally {
      setIsSubmittingContent(false);
    }
  };

  const fetchExams = async () => {
    if (!subjectId) return;
    try {
      setExamsLoading(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.get<{ exams: LessonExam[] }>(`/api/package-subjects/${subjectId}/exams`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setExams(response.data.exams || []);
    } catch (error) {
      console.log('Error fetching exams:', error);
    } finally {
      setExamsLoading(false);
    }
  };

  const handleCreateExam = async () => {
    if (!subjectId || !examForm.name.trim() || !examForm.duration.trim() || !examForm.total_marks.trim() || !examForm.question_count.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال جميع البيانات المطلوبة');
      return;
    }

    try {
      setCreatingExam(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        `/api/package-subjects/${subjectId}/exams`,
        {
          name: examForm.name,
          duration: parseInt(examForm.duration),
          total_marks: parseInt(examForm.total_marks),
          question_count: parseInt(examForm.question_count)
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      Alert.alert('نجاح', 'تم إنشاء الامتحان بنجاح');
      setCreateExamModalVisible(false);
      setExamForm({ name: '', duration: '', total_marks: '', question_count: '' });
      fetchExams();
    } catch (error: any) {
      Alert.alert('خطأ', error.response?.data?.message || 'فشل إنشاء الامتحان');
    } finally {
      setCreatingExam(false);
    }
  };

  const handleToggleExamVisibility = async (exam: LessonExam) => {
    try {
      const newVisibility = !exam.is_visible;
      // Optimistic update
      setExams(prev => prev.map(e => e.id === exam.id ? { ...e, is_visible: newVisibility } : e));

      const token = await storage.getItem('token');
      await baseUrl.put(
        `/api/package-subjects/exams/${exam.id}/visibility`,
        { is_visible: newVisibility },
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (error: any) {
      // Revert
      setExams(prev => prev.map(e => e.id === exam.id ? { ...e, is_visible: exam.is_visible } : e));
      Alert.alert('خطأ', error.response?.data?.message || 'فشل تغيير حالة الظهور');
    }
  };

  const fetchPermissions = async () => {
    if (!subjectId) return;
    try {
      setPermissionsLoading(true);
      const response = await baseUrl.get(`/api/packages/subjects/${subjectId}/permissions`);
      setPermissions(response.data.permissions || []);
    } catch (error) {
      console.error('Error fetching permissions:', error);
      Alert.alert('خطأ', 'فشل في تحميل قائمة الصلاحيات');
    } finally {
      setPermissionsLoading(false);
    }
  };



  const fetchSubjectFiles = async () => {
    if (!subjectId) return;
    try {
      setFilesLoading(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.get<{ files: LessonFile[] }>(`/api/package-subjects/${subjectId}/files`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setFiles(response.data.files || []);
    } catch (error) {
      console.log('Error fetching files:', error);
    } finally {
      setFilesLoading(false);
    }
  };

  const handleCreateFile = async () => {
    if (!fileForm.name.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال اسم الملف');
      return;
    }

    try {
      setCreatingFile(true);
      const token = await storage.getItem('token');

      // If Editing
      if (editingFile) {
        let url = '';
        if (activeFileMode === 'subject') {
          url = `/api/package-subjects/files/${editingFile.id}`;
        } else {
          // Lesson file update
          url = `/api/files/${editingFile.id}`;
        }

        const body: any = {};
        // Subject file fields: name, file_url, order_index
        // Lesson file fields: title, file_url, order_index
        // We map form 'name' to 'title' for lesson files if needed by API, but Update API usually takes optional fields.
        // Doc says for Subject Update: name, file_url, order_index
        // Doc says for Lesson Update: title, file_url, order_index

        if (activeFileMode === 'subject') {
          body.name = fileForm.name;
        } else {
          body.title = fileForm.name;
        }

        if (fileForm.file_url && fileForm.file_url.trim()) {
          body.file_url = fileForm.file_url;
        }

        await baseUrl.put(url, body, { headers: { Authorization: `Bearer ${token}` } });
        Alert.alert('نجاح', 'تم تحديث الملف بنجاح');
      } else {
        // Creating
        let url = '';
        let body = {};

        if (activeFileMode === 'subject' && subjectId) {
          url = `/api/package-subjects/${subjectId}/files`;
          body = { name: fileForm.name, file_url: fileForm.file_url, order_index: 0 };
        } else if (activeFileMode === 'lesson' && targetLessonId) {
          url = `/api/lessons/${targetLessonId}/files`;
          body = { title: fileForm.name, file_url: fileForm.file_url, order_index: 0 };
        } else {
          return;
        }
        await baseUrl.post(url, body, { headers: { Authorization: `Bearer ${token}` } });
        Alert.alert('نجاح', 'تم إضافة الملف بنجاح');
      }

      setCreateFileModalVisible(false);
      setFileForm({ name: '', file_url: '' });
      setEditingFile(null);

      if (activeFileMode === 'subject') {
        fetchSubjectFiles();
      } else {
        fetchSubjectContent();
      }
    } catch (error: any) {
      Alert.alert('خطأ', error.response?.data?.message || 'فشل حفظ الملف');
    } finally {
      setCreatingFile(false);
    }
  };

  const openAddFileModal = (mode: 'subject' | 'lesson', lessonId?: number) => {
    setEditingFile(null);
    setFileForm({ name: '', file_url: '' });
    setActiveFileMode(mode);
    if (lessonId) setTargetLessonId(lessonId);
    setCreateFileModalVisible(true);
  };

  const openEditFileModal = (file: LessonFile, mode: 'subject' | 'lesson') => {
    setEditingFile(file);
    // For lesson files, the name property might be 'title' in the object, but the interface says 'title' or 'name'.
    // We check what we have.
    const name = file.name || file.title || '';
    const url = file.file_url || file.url || '';

    setFileForm({ name, file_url: url });
    setActiveFileMode(mode);
    setCreateFileModalVisible(true);
  };

  const handleDeleteFile = async (fileId: number, type: 'subject' | 'lesson') => {
    Alert.alert(
      'حذف الملف',
      'هل أنت متأكد من حذف هذا الملف؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await storage.getItem('token');
              const url = type === 'subject'
                ? `/api/package-subjects/files/${fileId}`
                : `/api/files/${fileId}`;

              await baseUrl.delete(url, { headers: { Authorization: `Bearer ${token}` } });

              if (type === 'subject') {
                setFiles(prev => prev.filter(f => f.id !== fileId));
              } else {
                fetchSubjectContent();
              }
              Alert.alert('نجاح', 'تم حذف الملف بنجاح');
            } catch (error: any) {
              Alert.alert('خطأ', error.response?.data?.message || 'فشل حذف الملف');
            }
          }
        }
      ]
    );
  };

  const fetchAllTeachers = async () => {
    try {
      setPermissionsLoading(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.get('/api/users/teachers', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAllTeachers(response.data.teachers || []);
    } catch (error) {
      console.error('Error fetching teachers:', error);
      Alert.alert('خطأ', 'فشل في تحميل قائمة المدرسين');
    } finally {
      setPermissionsLoading(false);
    }
  };

  const handleAddPermission = async (teacherId: number) => {
    if (!subjectId) return;
    try {
      setSubmittingPermission(true);
      await baseUrl.post(`/api/packages/subjects/${subjectId}/permissions`, { teacherId });
      Alert.alert('نجح', 'تم منح الصلاحية للمدرس بنجاح');
      setAddPermissionModalVisible(false);
      fetchPermissions(); // Refresh list
    } catch (error: any) {
      console.error('Error adding permission:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'فشل في منح الصلاحية للمدرس');
    } finally {
      setSubmittingPermission(false);
    }
  };

  const handleRevokePermission = async (teacherId: number) => {
    if (!subjectId) return;
    Alert.alert(
      'تأكيد',
      'هل أنت متأكد من إلغاء صلاحية هذا المدرس؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'نعم، إلغاء',
          style: 'destructive',
          onPress: async () => {
            try {
              setSubmittingPermission(true);
              await baseUrl.delete(`/api/packages/subjects/${subjectId}/permissions/${teacherId}`);
              Alert.alert('نجح', 'تم إلغاء الصلاحية بنجاح');
              setPermissions(prev => prev.filter(p => p.id !== teacherId));
            } catch (error: any) {
              console.error('Error revoking permission:', error);
              Alert.alert('خطأ', 'فشل في إلغاء الصلاحية');
            } finally {
              setSubmittingPermission(false);
            }
          }
        }
      ]
    );
  };

  const filteredTeachers = useMemo(() => {
    if (!teacherSearchQuery) return allTeachers;
    return allTeachers.filter(t =>
      t.name.toLowerCase().includes(teacherSearchQuery.toLowerCase()) ||
      t.email.toLowerCase().includes(teacherSearchQuery.toLowerCase())
    );
  }, [allTeachers, teacherSearchQuery]);

  const handleEditLesson = async (lesson: Lesson) => {
    Alert.prompt(
      'تعديل اسم الدرس',
      'أدخل الاسم الجديد للدرس:',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حفظ',
          onPress: async (newName) => {
            if (newName && newName.trim() !== lesson.name) {
              try {
                const token = await storage.getItem('token');
                await baseUrl.put(
                  `/api/subjects/lessons/${lesson.id}`,
                  { name: newName },
                  { headers: { Authorization: `Bearer ${token}` } }
                );
                Alert.alert('نجاح', 'تم تعديل الدرس بنجاح');
                fetchSubjectContent();
              } catch (e: any) {
                Alert.alert('خطأ', e.response?.data?.message || 'فشل تعديل الدرس');
              }
            }
          }
        }
      ],
      'plain-text',
      lesson.name
    );
  };

  const handleDeleteLesson = (lessonId: number) => {
    Alert.alert(
      'حذف الدرس',
      'هل أنت متأكد من حذف هذا الدرس؟ سيتم حذف جميع محتوياته.',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await storage.getItem('token');
              await baseUrl.delete(`/api/subjects/lessons/${lessonId}`, {
                headers: { Authorization: `Bearer ${token}` },
              });
              Alert.alert('نجاح', 'تم حذف الدرس بنجاح');
              fetchSubjectContent();
            } catch (err: any) {
              Alert.alert('خطأ', err.response?.data?.message || 'فشل حذف الدرس');
            }
          },
        },
      ]
    );
  };

  const handleDeleteVideo = (videoId: number) => {
    Alert.alert(
      'حذف الفيديو',
      'هل أنت متأكد من حذف هذا الفيديو؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await storage.getItem('token');
              await baseUrl.delete(`/api/subjects/videos/${videoId}`, {
                headers: { Authorization: `Bearer ${token}` },
              });
              Alert.alert('نجاح', 'تم حذف الفيديو بنجاح');
              fetchSubjectContent();
            } catch (err: any) {
              Alert.alert('خطأ', err.response?.data?.message || 'فشل حذف الفيديو');
            }
          },
        },
      ]
    );
  };

  const handleDeleteAssignment = (assignmentId: number) => {
    Alert.alert(
      'حذف الواجب',
      'هل أنت متأكد من حذف هذا الواجب؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await storage.getItem('token');
              await baseUrl.delete(`/api/subjects/assignments/${assignmentId}`, {
                headers: { Authorization: `Bearer ${token}` },
              });
              Alert.alert('نجاح', 'تم حذف الواجب بنجاح');
              fetchSubjectContent();
            } catch (err: any) {
              Alert.alert('خطأ', err.response?.data?.message || 'فشل حذف الواجب');
            }
          },
        },
      ]
    );
  };

  const handleAddVideo = (lessonId: number) => {
    setActiveLessonId(lessonId);
    setVideoForm({ name: '', link: '' });
    setCreateVideoModalVisible(true);
  };

  const handleAddAssignment = (lessonId: number) => {
    setActiveLessonId(lessonId);
    setAssignmentForm({ name: '', question_count: '', total_marks: '' });
    setCreateAssignmentModalVisible(true);
  };

  const handleToggleLessonVisibility = async (lesson: Lesson) => {
    try {
      const newVisibility = !lesson.is_visible;
      // Optimistic update
      setLessons(prev => prev.map(l => l.id === lesson.id ? { ...l, is_visible: newVisibility } : l));

      const token = await storage.getItem('token');
      await baseUrl.put(
        `/api/subjects/lessons/${lesson.id}/visibility`,
        { is_visible: newVisibility },
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (error: any) {
      // Revert on error
      setLessons(prev => prev.map(l => l.id === lesson.id ? { ...l, is_visible: lesson.is_visible } : l));
      Alert.alert('خطأ', error.response?.data?.message || 'فشل تغيير حالة الظهور');
    }
  };

  const handleToggleAssignmentVisibility = async (assignment: LessonAssignment, lessonId: number) => {
    try {
      const newVisibility = !assignment.is_visible;
      // Optimistic update
      setLessons(prev => prev.map(l => {
        if (l.id === lessonId) {
          return {
            ...l,
            assignments: l.assignments?.map(a => a.id === assignment.id ? { ...a, is_visible: newVisibility } : a)
          };
        }
        return l;
      }));

      const token = await storage.getItem('token');
      await baseUrl.put(
        `/api/subjects/assignments/${assignment.id}/visibility`,
        { is_visible: newVisibility },
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (error: any) {
      // Revert
      fetchSubjectContent(); // Simpler to just refetch or complex revert logic
      Alert.alert('خطأ', error.response?.data?.message || 'فشل تغيير حالة الظهور');
    }
  };

  const isWaitingListError = useMemo(() => {
    const msg = (error || '').trim();
    if (!msg) return false;
    // Backend message variants we want to map into "waiting list" UX
    return (
      msg.includes('لم يتم إضافتك') ||
      msg.includes('لم يتم اضافتك') ||
      (msg.includes('مجموعة') && msg.includes('المادة'))
    );
  }, [error]);

  const fetchSubjectDetails = useCallback(async (showSpinner = true) => {
    if (!subjectId) return;

    try {
      if (showSpinner) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);
      const response = await baseUrl.get<SubjectResponse>(`/api/package-subjects/${subjectId}`);

      setSubjectData(response.data.item || null);
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل تفاصيل المادة';
      setError(errorMessage);
      setSubjectData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [subjectId]);

  const fetchSubjectContent = useCallback(async () => {
    if (!subjectId) return;

    try {
      setLessonsLoading(true);
      setExamsLoading(true);
      setFilesLoading(true);

      const token = await storage.getItem('token');
      const response = await baseUrl.get<{ lessons: Lesson[] }>(
        `/api/subjects/${subjectId}/lessons`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      const nextLessons = response.data.lessons || [];
      setLessons(nextLessons);

      setExams([]);
      setFiles([]);
      setGroup(null);

      // Set default active tab
      const defaultTabs: Record<number, 'video' | 'assignment' | 'exam' | 'file' | 'live'> = {};
      nextLessons.forEach((lesson) => {
        if (lessonHasVideo(lesson)) defaultTabs[lesson.id] = 'video';
        else if (lessonHasAssignment(lesson)) defaultTabs[lesson.id] = 'assignment';
        else if (lessonHasExam(lesson)) defaultTabs[lesson.id] = 'exam';
        else if (lessonHasFile(lesson)) defaultTabs[lesson.id] = 'file';
        else if (lessonHasLive(lesson)) defaultTabs[lesson.id] = 'live';
      });
      setActiveTabs(defaultTabs);

    } catch (err: any) {
      console.error('Error fetching subject content:', err);
      const errorMessage =
        err.response?.data?.message ||
        'حدث خطأ أثناء تحميل محتوى المادة';
      setError(errorMessage);
      setLessons([]);
      setGroup(null);
      setExams([]);
      setFiles([]);
    } finally {
      setLessonsLoading(false);
      setExamsLoading(false);
      setFilesLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    fetchSubjectDetails();
    fetchSubjectContent();
  }, [fetchSubjectDetails, fetchSubjectContent]);

  const onRefresh = useCallback(() => {
    fetchSubjectDetails(false);
    fetchSubjectContent();
  }, [fetchSubjectDetails, fetchSubjectContent]);

  const handleOpenFile = useCallback(async (url?: string) => {
    const safeUrl = url?.trim();
    if (!safeUrl) {
      Alert.alert('الرابط غير متاح', 'لا يوجد رابط صالح لهذا الملف.');
      return;
    }
    try {
      const isSupported = await Linking.canOpenURL(safeUrl);
      if (!isSupported) throw new Error('unsupported');
      await Linking.openURL(safeUrl);
    } catch {
      Alert.alert('لا يمكن فتح الرابط', 'يرجى التحقق من صحة الرابط أو المحاولة لاحقاً.');
    }
  }, []);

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

  // Filter lessons based on search query
  const filteredLessons = useMemo(() => {
    if (!searchQuery.trim()) {
      return lessons;
    }
    const query = searchQuery.toLowerCase().trim();
    return lessons.filter(lesson => {
      const titleMatch = lesson.name?.toLowerCase().includes(query);
      const descriptionMatch = lesson.description?.toLowerCase().includes(query);
      return titleMatch || descriptionMatch;
    });
  }, [lessons, searchQuery]);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={styles.loadingText}>جاري تحميل تفاصيل المادة...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerContainer}>
        {isWaitingListError ? (
          <View style={styles.waitingCard}>
            <View style={styles.waitingIconWrap}>
              <MaterialIcons name="hourglass-top" size={40} color={theme.warning} />
            </View>
            <Text style={styles.waitingTitle}>أنت الآن على قائمة الانتظار</Text>
            <Text style={styles.waitingText}>
              لم يتم إضافتك إلى مجموعة داخل هذه المادة بعد.
            </Text>
            <Text style={styles.waitingText}>
              سيتم إضافتك إلى مجموعة خلال ساعات قليلة.
            </Text>
            <Text style={styles.waitingHint}>
              لو واجهتك أي مشكلة، تواصل مع الدعم الفني وسنساعدك فوراً.
            </Text>

            <View style={styles.waitingActionsRow}>
              <TouchableOpacity
                style={styles.waitingPrimaryButton}
                onPress={() => router.push('/support' as never)}
              >
                <MaterialIcons name="support-agent" size={18} color="#FFFFFF" />
                <Text style={styles.waitingPrimaryButtonText}>الدعم الفني</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.waitingSecondaryButton}
                onPress={() => onRefresh()}
              >
                <MaterialIcons name="refresh" size={18} color={theme.warning} />
                <Text style={styles.waitingSecondaryButtonText}>تحديث</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <MaterialIcons name="error-outline" size={64} color={theme.error} />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={() => fetchSubjectDetails()}>
              <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  if (!subjectData) {
    return (
      <View style={styles.centerContainer}>
        <MaterialIcons name="book" size={64} color={theme.icon} />
        <Text style={styles.errorText}>المادة غير موجودة</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => router.back()}>
          <Text style={styles.retryButtonText}>رجوع</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Subject Info Card */}
        <View style={styles.infoCard}>
          <View style={styles.subjectHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <View style={styles.subjectIconContainer}>
                <MaterialIcons name="menu-book" size={28} color={theme.primary} />
              </View>
              <View style={styles.subjectHeaderText}>
                <Text style={styles.subjectName}>{subjectData.name}</Text>
                {subjectData.created_at && (
                  <View style={styles.dateRow}>
                    <MaterialIcons name="calendar-today" size={14} color={theme.secondary} />
                    <Text style={styles.dateText}>{formatDate(subjectData.created_at)}</Text>
                  </View>
                )}
              </View>
            </View>
            {isAdmin ? (
              <TouchableOpacity
                style={styles.addLessonButton}
                onPress={() => setControlPanelVisible(true)}
              >
                <MaterialIcons name="dashboard" size={20} color="white" />
                <Text style={styles.addLessonButtonText}>لوحة التحكم</Text>
              </TouchableOpacity>
            ) : isCreator ? (
              <TouchableOpacity
                style={styles.addLessonButton}
                onPress={() => setCreateLessonModalVisible(true)}
              >
                <MaterialIcons name="add" size={20} color="white" />
                <Text style={styles.addLessonButtonText}>إضافة درس</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Main Tabs */}
        <View style={styles.mainTabsContainer}>
          <TouchableOpacity
            style={[styles.mainTab, mainTab === 'lessons' && styles.mainTabActive]}
            onPress={() => setMainTab('lessons')}
          >
            <MaterialIcons
              name="video-library"
              size={20}
              color={mainTab === 'lessons' ? '#FFFFFF' : theme.primary}
            />
            <Text style={[styles.mainTabText, mainTab === 'lessons' && styles.mainTabTextActive]}>
              الدروس
            </Text>
            {lessons.length > 0 && (
              <View style={[styles.mainTabBadge, mainTab === 'lessons' && styles.mainTabBadgeActive]}>
                <Text style={[styles.mainTabBadgeText, mainTab === 'lessons' && styles.mainTabBadgeTextActive]}>
                  {lessons.length}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTab, mainTab === 'exams' && styles.mainTabActiveExams]}
            onPress={() => setMainTab('exams')}
          >
            <MaterialIcons
              name="quiz"
              size={20}
              color={mainTab === 'exams' ? '#FFFFFF' : '#8B5CF6'}
            />
            <Text style={[styles.mainTabText, mainTab === 'exams' && styles.mainTabTextActive]}>
              الامتحانات
            </Text>
            {exams.length > 0 && (
              <View style={[styles.mainTabBadge, mainTab === 'exams' && styles.mainTabBadgeActive]}>
                <Text style={[styles.mainTabBadgeText, mainTab === 'exams' && styles.mainTabBadgeTextActive]}>
                  {exams.length}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTab, mainTab === 'files' && styles.mainTabActiveNotes]}
            onPress={() => setMainTab('files')}
          >
            <MaterialIcons
              name="attach-file"
              size={20}
              color={mainTab === 'files' ? '#FFFFFF' : theme.success}
            />
            <Text style={[styles.mainTabText, mainTab === 'files' && styles.mainTabTextActive]}>
              الملفات
            </Text>
            {files.length > 0 && (
              <View style={[styles.mainTabBadge, mainTab === 'files' && styles.mainTabBadgeActive]}>
                <Text style={[styles.mainTabBadgeText, mainTab === 'files' && styles.mainTabBadgeTextActive]}>
                  {files.length}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Group Badge */}
        {group?.name && (
          <View style={styles.groupBadgeContainer}>
            <MaterialIcons name="groups" size={18} color={theme.primary} />
            <Text style={styles.groupBadgeText}>مجموعة الطالب: {group.name}</Text>
          </View>
        )}

        {/* Content Based on Main Tab */}
        {mainTab === 'lessons' && (
          <View style={styles.section}>
            {lessonsLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={theme.primary} />
                <Text style={styles.loadingText}>جاري تحميل الدروس...</Text>
              </View>
            ) : lessons.length > 0 ? (
              <>
                {/* Search Bar */}
                <View style={styles.searchContainer}>
                  <View style={styles.searchInputContainer}>
                    <MaterialIcons name="search" size={20} color={theme.secondary} />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="ابحث في الدروس..."
                      placeholderTextColor={theme.secondary}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      returnKeyType="search"
                    />
                    {searchQuery.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setSearchQuery('')}
                        style={styles.clearButton}
                      >
                        <MaterialIcons name="close" size={20} color={theme.secondary} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Search Results Info */}
                {searchQuery.trim() && (
                  <View style={styles.searchResultsInfo}>
                    <Text style={styles.searchResultsText}>
                      {filteredLessons.length > 0
                        ? `تم العثور على ${filteredLessons.length} ${filteredLessons.length === 1 ? 'درس' : 'درس'}`
                        : 'لا توجد نتائج للبحث'
                      }
                    </Text>
                  </View>
                )}

                <View style={styles.itemsList}>
                  {filteredLessons.length > 0 ? (
                    filteredLessons.map((lesson) => {
                      const activeTab =
                        activeTabs[lesson.id] ||
                        (lessonHasVideo(lesson)
                          ? 'video'
                          : lessonHasAssignment(lesson)
                            ? 'assignment'
                            : lessonHasExam(lesson)
                              ? 'exam'
                              : lessonHasFile(lesson)
                                ? 'file'
                                : lessonHasLive(lesson)
                                  ? 'live'
                                  : isCreator ? 'video' : undefined);
                      const isExpanded = expandedLessons[lesson.id] || false;

                      // Initialize animation if not exists
                      if (!lessonAnimations[lesson.id]) {
                        lessonAnimations[lesson.id] = new Animated.Value(0);
                      }
                      const animation = lessonAnimations[lesson.id];

                      const toggleLesson = () => {
                        const newExpanded = !isExpanded;
                        setExpandedLessons(prev => ({ ...prev, [lesson.id]: newExpanded }));

                        Animated.timing(animation, {
                          toValue: newExpanded ? 1 : 0,
                          duration: 300,
                          useNativeDriver: false,
                        }).start();
                      };

                      return (
                        <View key={lesson.id} style={styles.lessonCard}>
                          {/* Lesson Header - Collapsible */}
                          <View style={styles.lessonHeaderContainer}>
                            <TouchableOpacity
                              style={styles.lessonHeader}
                              onPress={toggleLesson}
                              activeOpacity={0.7}
                            >
                              <View style={styles.lessonNumber}>
                                <Text style={styles.lessonNumberText}>{lesson.order_index + 1 || lesson.id}</Text>
                              </View>
                              <View style={styles.lessonTitleContainer}>
                                <Text style={styles.lessonTitle} numberOfLines={2}>
                                  {lesson.name}
                                </Text>
                                {lesson.description && (
                                  <Text style={styles.lessonDescription} numberOfLines={1}>
                                    {lesson.description}
                                  </Text>
                                )}
                              </View>
                              <Animated.View
                                style={{
                                  transform: [{
                                    rotate: animation.interpolate({
                                      inputRange: [0, 1],
                                      outputRange: ['0deg', '180deg'],
                                    }),
                                  }],
                                }}
                              >
                                <MaterialIcons name="expand-more" size={24} color={theme.secondary} />
                              </Animated.View>
                            </TouchableOpacity>

                            {/* Admin Actions for Lesson */}
                            {isCreator && (
                              <View style={styles.lessonAdminActions}>
                                <TouchableOpacity
                                  onPress={() => handleToggleLessonVisibility(lesson)}
                                  style={[styles.adminActionIcon, !lesson.is_visible && { backgroundColor: theme.error + '15' }]}
                                >
                                  <MaterialIcons
                                    name={lesson.is_visible ? "visibility" : "visibility-off"}
                                    size={20}
                                    color={lesson.is_visible ? theme.primary : theme.error}
                                  />
                                </TouchableOpacity>
                                <TouchableOpacity onPress={() => handleEditLesson(lesson)} style={styles.adminActionIcon}>
                                  <MaterialIcons name="edit" size={20} color={theme.primary} />
                                </TouchableOpacity>
                                <TouchableOpacity onPress={() => handleDeleteLesson(lesson.id)} style={styles.adminActionIcon}>
                                  <MaterialIcons name="delete" size={20} color={theme.error} />
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>

                          {/* Tabs and Content - Collapsible */}
                          <Animated.View
                            style={{
                              maxHeight: animation.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0, 1000],
                              }),
                              opacity: animation,
                              overflow: 'hidden',
                            }}
                          >
                            {/* Tabs */}
                            <View style={styles.tabsContainer}>
                              {(lessonHasVideo(lesson) || isCreator) && (
                                <TouchableOpacity
                                  style={[styles.tab, activeTab === 'video' && styles.tabActive]}
                                  onPress={() => setActiveTabs(prev => ({ ...prev, [lesson.id]: 'video' }))}
                                >
                                  <MaterialIcons
                                    name="ondemand-video"
                                    size={18}
                                    color={activeTab === 'video' ? '#FFFFFF' : theme.primary}
                                  />
                                  <Text style={[styles.tabText, activeTab === 'video' && styles.tabTextActive]}>
                                    فيديوهات
                                  </Text>
                                  {lesson.videos && lesson.videos.length > 0 && (
                                    <View style={[styles.tabBadge, activeTab === 'video' && styles.tabBadgeActive]}>
                                      <Text style={[styles.tabBadgeText, activeTab === 'video' && styles.tabBadgeTextActive]}>
                                        {lesson.videos.length}
                                      </Text>
                                    </View>
                                  )}
                                </TouchableOpacity>
                              )}

                              {(lessonHasAssignment(lesson) || isCreator) && (
                                <TouchableOpacity
                                  style={[styles.tab, activeTab === 'assignment' && styles.tabActiveAssignment]}
                                  onPress={() => setActiveTabs(prev => ({ ...prev, [lesson.id]: 'assignment' }))}
                                >
                                  <MaterialIcons
                                    name="assignment"
                                    size={18}
                                    color={activeTab === 'assignment' ? '#FFFFFF' : theme.warning}
                                  />
                                  <Text style={[styles.tabText, activeTab === 'assignment' && styles.tabTextActive]}>
                                    واجبات
                                  </Text>
                                  {lesson.assignments && lesson.assignments.length > 0 && (
                                    <View style={[styles.tabBadge, activeTab === 'assignment' && styles.tabBadgeActive]}>
                                      <Text style={[styles.tabBadgeText, activeTab === 'assignment' && styles.tabBadgeTextActive]}>
                                        {lesson.assignments.length}
                                      </Text>
                                    </View>
                                  )}
                                </TouchableOpacity>
                              )}

                              {(lessonHasExam(lesson) || isCreator) && (
                                <TouchableOpacity
                                  style={[styles.tab, activeTab === 'exam' && styles.tabActiveExams]}
                                  onPress={() => setActiveTabs(prev => ({ ...prev, [lesson.id]: 'exam' }))}
                                >
                                  <MaterialIcons
                                    name="quiz"
                                    size={18}
                                    color={activeTab === 'exam' ? '#FFFFFF' : '#8B5CF6'}
                                  />
                                  <Text style={[styles.tabText, activeTab === 'exam' && styles.tabTextActive]}>
                                    امتحانات
                                  </Text>
                                  {lesson.exams && lesson.exams.length > 0 && (
                                    <View style={[styles.tabBadge, activeTab === 'exam' && styles.tabBadgeActive]}>
                                      <Text style={[styles.tabBadgeText, activeTab === 'exam' && styles.tabBadgeTextActive]}>
                                        {lesson.exams.length}
                                      </Text>
                                    </View>
                                  )}
                                </TouchableOpacity>
                              )}

                              {lessonHasFile(lesson) && (
                                <TouchableOpacity
                                  style={[styles.tab, activeTab === 'file' && styles.tabActiveFiles]}
                                  onPress={() => setActiveTabs(prev => ({ ...prev, [lesson.id]: 'file' }))}
                                >
                                  <MaterialIcons
                                    name="attach-file"
                                    size={18}
                                    color={activeTab === 'file' ? '#FFFFFF' : theme.success}
                                  />
                                  <Text style={[styles.tabText, activeTab === 'file' && styles.tabTextActive]}>
                                    ملفات
                                  </Text>
                                  {lesson.files && lesson.files.length > 0 && (
                                    <View style={[styles.tabBadge, activeTab === 'file' && styles.tabBadgeActive]}>
                                      <Text style={[styles.tabBadgeText, activeTab === 'file' && styles.tabBadgeTextActive]}>
                                        {lesson.files.length}
                                      </Text>
                                    </View>
                                  )}
                                </TouchableOpacity>
                              )}

                              {lessonHasLive(lesson) && (
                                <TouchableOpacity
                                  style={[styles.tab, activeTab === 'live' && styles.tabActiveLive]}
                                  onPress={() => setActiveTabs(prev => ({ ...prev, [lesson.id]: 'live' }))}
                                >
                                  <MaterialIcons
                                    name="live-tv"
                                    size={18}
                                    color={activeTab === 'live' ? '#FFFFFF' : theme.error}
                                  />
                                  <Text style={[styles.tabText, activeTab === 'live' && styles.tabTextActive]}>
                                    بث مباشر
                                  </Text>
                                  {lesson.live_sessions && lesson.live_sessions.length > 0 && (
                                    <View style={[styles.tabBadge, activeTab === 'live' && styles.tabBadgeActive]}>
                                      <Text style={[styles.tabBadgeText, activeTab === 'live' && styles.tabBadgeTextActive]}>
                                        {lesson.live_sessions.length}
                                      </Text>
                                    </View>
                                  )}
                                </TouchableOpacity>
                              )}
                            </View>

                            {/* Tab Content */}
                            <View style={styles.tabContent}>
                              {activeTab === 'video' && (lessonHasVideo(lesson) || isCreator) && (
                                <View style={styles.tabContentList}>
                                  {lesson.videos && lesson.videos.length > 0 ? (
                                    lesson.videos.map((video) => (
                                      <View key={video.id} style={[styles.contentItem, { padding: 0 }]}>
                                        <TouchableOpacity
                                          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12 }}
                                          onPress={() => {
                                            router.push(`/video/${video.id}` as never);
                                          }}
                                        >
                                          <View style={styles.contentItemIcon}>
                                            <MaterialIcons name="play-circle-filled" size={24} color={theme.primary} />
                                          </View>
                                          <View style={styles.contentItemInfo}>
                                            <Text style={styles.contentItemTitle} numberOfLines={1}>
                                              {video.name}
                                            </Text>
                                            {video.duration_minutes && (
                                              <Text style={styles.contentItemMeta}>
                                                {Math.floor(video.duration_minutes / 60)}:{(video.duration_minutes % 60).toString().padStart(2, '0')}
                                              </Text>
                                            )}
                                          </View>
                                          {!isCreator && <MaterialIcons name="arrow-forward" size={20} color={theme.secondary} />}
                                        </TouchableOpacity>
                                        {isCreator && (
                                          <TouchableOpacity
                                            style={styles.deleteActionBtn}
                                            onPress={() => handleDeleteVideo(video.id)}
                                          >
                                            <MaterialIcons name="delete-outline" size={22} color={theme.error} />
                                          </TouchableOpacity>
                                        )}
                                      </View>
                                    ))
                                  ) : (
                                    <Text style={styles.emptyTabContent}>لا توجد فيديوهات متاحة</Text>
                                  )}
                                  {isCreator && (
                                    <TouchableOpacity style={styles.addItemButton} onPress={() => handleAddVideo(lesson.id)}>
                                      <MaterialIcons name="add-circle-outline" size={20} color={theme.primary} />
                                      <Text style={styles.addItemButtonText}>إضافة فيديو</Text>
                                    </TouchableOpacity>
                                  )}
                                </View>
                              )}

                              {activeTab === 'assignment' && (lessonHasAssignment(lesson) || isCreator) && (
                                <View style={styles.tabContentList}>
                                  {lesson.assignments && lesson.assignments.length > 0 ? (
                                    lesson.assignments.map((assignment) => (
                                      <View key={assignment.id} style={[styles.contentItem, { padding: 0 }]}>
                                        <TouchableOpacity
                                          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12 }}
                                          onPress={() => {
                                            router.push(`/package/assignment/${assignment.id}` as never);
                                          }}
                                        >
                                          <View style={[styles.contentItemIcon, styles.assignmentIcon]}>
                                            <MaterialIcons name="assignment" size={24} color={theme.warning} />
                                          </View>
                                          <View style={styles.contentItemInfo}>
                                            <Text style={styles.contentItemTitle} numberOfLines={1}>
                                              {assignment.name}
                                            </Text>
                                            <View style={styles.contentItemMetaRow}>
                                              {assignment.question_count !== undefined && (
                                                <Text style={styles.contentItemMeta}>
                                                  {assignment.question_count} سؤال
                                                </Text>
                                              )}
                                              {assignment.total_marks !== undefined && (
                                                <Text style={styles.contentItemMeta}>
                                                  {assignment.total_marks} درجة
                                                </Text>
                                              )}
                                            </View>
                                          </View>
                                          {!isCreator && <MaterialIcons name="arrow-forward" size={20} color={theme.secondary} />}
                                        </TouchableOpacity>
                                        {isCreator && (
                                          <View style={{ flexDirection: 'row', gap: 4 }}>
                                            <TouchableOpacity
                                              style={[styles.deleteActionBtn, { padding: 6 }]}
                                              onPress={() => handleToggleAssignmentVisibility(assignment, lesson.id)}
                                            >
                                              <MaterialIcons
                                                name={assignment.is_visible ? "visibility" : "visibility-off"}
                                                size={22}
                                                color={assignment.is_visible ? theme.primary : theme.error}
                                              />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                              style={styles.deleteActionBtn}
                                              onPress={() => handleDeleteAssignment(assignment.id)}
                                            >
                                              <MaterialIcons name="delete-outline" size={22} color={theme.error} />
                                            </TouchableOpacity>
                                          </View>
                                        )}
                                      </View>
                                    ))
                                  ) : (
                                    <Text style={styles.emptyTabContent}>لا توجد واجبات متاحة</Text>
                                  )}
                                  {isCreator && (
                                    <TouchableOpacity style={styles.addItemButton} onPress={() => handleAddAssignment(lesson.id)}>
                                      <MaterialIcons name="add-circle-outline" size={20} color={theme.warning} />
                                      <Text style={[styles.addItemButtonText, { color: theme.warning }]}>إضافة واجب</Text>
                                    </TouchableOpacity>
                                  )}
                                </View>
                              )}

                              {activeTab === 'exam' && (lessonHasExam(lesson) || isCreator) && (
                                <View style={styles.tabContentList}>
                                  {lesson.exams && lesson.exams.length > 0 ? (
                                    lesson.exams.map((exam) => (
                                      <View key={exam.id} style={[styles.contentItem, { padding: 0 }]}>
                                        <TouchableOpacity
                                          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12 }}
                                          onPress={() => {
                                            router.push(`/exam/${exam.id}` as never);
                                          }}
                                        >
                                          <View style={[styles.contentItemIcon, styles.examIcon]}>
                                            <MaterialIcons name="quiz" size={24} color="#8B5CF6" />
                                          </View>
                                          <View style={styles.contentItemInfo}>
                                            <Text style={styles.contentItemTitle} numberOfLines={1}>
                                              {exam.name || exam.title}
                                            </Text>
                                            {(exam.duration_minutes || exam.duration) && (
                                              <Text style={styles.contentItemMeta}>
                                                {(exam.duration_minutes ?? exam.duration)} دقيقة
                                              </Text>
                                            )}
                                          </View>
                                          {!isCreator && <MaterialIcons name="arrow-forward" size={20} color={theme.secondary} />}
                                        </TouchableOpacity>
                                        {isCreator && (
                                          <View style={{ flexDirection: 'row', gap: 4 }}>
                                            <TouchableOpacity
                                              style={[styles.deleteActionBtn, { padding: 6 }]}
                                              onPress={() => handleToggleExamVisibility(exam)}
                                            >
                                              <MaterialIcons
                                                name={exam.is_visible ? "visibility" : "visibility-off"}
                                                size={22}
                                                color={exam.is_visible ? theme.primary : theme.error}
                                              />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                              style={styles.deleteActionBtn}
                                              onPress={() => handleDeleteExam(exam.id)}
                                            >
                                              <MaterialIcons name="delete-outline" size={22} color={theme.error} />
                                            </TouchableOpacity>
                                          </View>
                                        )}
                                      </View>
                                    ))
                                  ) : (
                                    <Text style={styles.emptyTabContent}>لا توجد امتحانات متاحة</Text>
                                  )}
                                  {isCreator && (
                                    <TouchableOpacity style={styles.addItemButton} onPress={() => handleAddExam(lesson.id)}>
                                      <MaterialIcons name="add-circle-outline" size={20} color="#8B5CF6" />
                                      <Text style={[styles.addItemButtonText, { color: '#8B5CF6' }]}>إضافة امتحان</Text>
                                    </TouchableOpacity>
                                  )}
                                </View>
                              )}

                              {activeTab === 'file' && (lessonHasFile(lesson) || isCreator) && (
                                <View style={styles.tabContentList}>
                                  {lesson.files && lesson.files.length > 0 ? (
                                    lesson.files.map((file) => {
                                      const title = file.title || file.name || 'ملف';
                                      const url = file.file_url || file.url;
                                      return (
                                        <View key={file.id} style={[styles.contentItem, { padding: 0 }]}>
                                          <TouchableOpacity
                                            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12 }}
                                            onPress={() => {
                                              if (url) Linking.openURL(url);
                                            }}
                                          >
                                            <View style={[styles.contentItemIcon, styles.fileIcon]}>
                                              <MaterialIcons name="insert-drive-file" size={24} color="#10B981" />
                                            </View>
                                            <View style={styles.contentItemInfo}>
                                              <Text style={styles.contentItemTitle} numberOfLines={1}>
                                                {title}
                                              </Text>
                                              <Text style={styles.contentItemMeta}>اضغط للتحميل</Text>
                                            </View>
                                            {!isCreator && <MaterialIcons name="arrow-forward" size={20} color={theme.secondary} />}
                                          </TouchableOpacity>
                                          {isCreator && (
                                            <View style={{ flexDirection: 'row', gap: 4 }}>
                                              <TouchableOpacity
                                                style={[styles.deleteActionBtn, { padding: 6 }]}
                                                onPress={() => openEditFileModal(file, 'lesson')}
                                              >
                                                <MaterialIcons name="edit" size={22} color={theme.primary} />
                                              </TouchableOpacity>
                                              <TouchableOpacity
                                                style={styles.deleteActionBtn}
                                                onPress={() => handleDeleteFile(file.id, 'lesson')}
                                              >
                                                <MaterialIcons name="delete-outline" size={22} color={theme.error} />
                                              </TouchableOpacity>
                                            </View>
                                          )}
                                        </View>
                                      );
                                    })
                                  ) : (
                                    <Text style={styles.emptyTabContent}>لا توجد ملفات متاحة</Text>
                                  )}
                                  {isCreator && (
                                    <TouchableOpacity
                                      style={styles.addItemButton}
                                      onPress={() => openAddFileModal('lesson', lesson.id)}
                                    >
                                      <MaterialIcons name="add-circle-outline" size={20} color="#10B981" />
                                      <Text style={[styles.addItemButtonText, { color: '#10B981' }]}>إضافة ملف</Text>
                                    </TouchableOpacity>
                                  )}
                                </View>
                              )}

                              {activeTab === 'live' && lessonHasLive(lesson) && (
                                <View style={styles.tabContentList}>
                                  {lesson.live_sessions && lesson.live_sessions.length > 0 ? (
                                    lesson.live_sessions.map((live) => (
                                      <TouchableOpacity
                                        key={live.id}
                                        style={styles.contentItem}
                                        onPress={() => {
                                          // Navigate to live session
                                          // router.push(`/live/${live.id}` as never);
                                        }}
                                      >
                                        <View style={[styles.contentItemIcon, styles.liveIcon]}>
                                          <MaterialIcons name="live-tv" size={24} color={theme.error} />
                                        </View>
                                        <View style={styles.contentItemInfo}>
                                          <Text style={styles.contentItemTitle} numberOfLines={1}>
                                            {live.title}
                                          </Text>
                                          {live.start_time && (
                                            <Text style={styles.contentItemMeta}>
                                              {formatDate(live.start_time)}
                                            </Text>
                                          )}
                                          {live.is_live && (
                                            <View style={styles.liveBadge}>
                                              <View style={styles.liveIndicator} />
                                              <Text style={styles.liveBadgeText}>مباشر الآن</Text>
                                            </View>
                                          )}
                                        </View>
                                        <MaterialIcons name="arrow-forward" size={20} color={theme.secondary} />
                                      </TouchableOpacity>
                                    ))
                                  ) : (
                                    <Text style={styles.emptyTabContent}>لا توجد حصص مباشرة متاحة</Text>
                                  )}
                                </View>
                              )}
                            </View>
                          </Animated.View>
                        </View>
                      );
                    })
                  ) : searchQuery.trim() ? (
                    <View style={styles.emptyContainer}>
                      <MaterialIcons name="search-off" size={48} color={theme.icon} />
                      <Text style={styles.emptyText}>لا توجد نتائج للبحث</Text>
                      <Text style={styles.emptySubtext}>جرب البحث بكلمات مختلفة</Text>
                    </View>
                  ) : null}
                </View>
              </>
            ) : (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="video-library" size={48} color={theme.icon} />
                <Text style={styles.emptyText}>لا توجد دروس متاحة</Text>
              </View>
            )}
          </View>
        )}

        {mainTab === 'exams' && (
          <View style={styles.section}>
            {examsLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={theme.primary} />
                <Text style={styles.loadingText}>جاري تحميل الامتحانات...</Text>
              </View>
            ) : exams.length > 0 ? (
              <View style={styles.itemsList}>
                {isCreator && (
                  <TouchableOpacity
                    style={[styles.createButton, { marginBottom: 16 }]}
                    onPress={() => setCreateExamModalVisible(true)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                      <MaterialIcons name="add-task" size={22} color="white" />
                      <Text style={styles.createButtonText}>إنشاء امتحان جديد</Text>
                    </View>
                  </TouchableOpacity>
                )}
                {exams.map((exam) => (
                  <TouchableOpacity
                    key={exam.id}
                    style={[styles.examCard, !exam.is_visible && isCreator && { opacity: 0.7, backgroundColor: theme.surfaceVariant }]}
                    activeOpacity={0.9}
                    onPress={() => {
                      // Handle exam press - e.g. start exam or view details
                    }}
                  >
                    <View style={styles.examContent}>
                      <View style={[styles.examIconContainer, { backgroundColor: exam.is_submitted ? theme.success + '20' : theme.surfaceVariant, borderColor: exam.is_submitted ? theme.success : theme.cardBorder }]}>
                        <MaterialIcons
                          name={exam.is_submitted ? "check-circle" : "assignment"}
                          size={28}
                          color={exam.is_submitted ? theme.success : theme.primary}
                        />
                      </View>
                      <View style={styles.examInfo}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.examTitle}>{exam.name}</Text>
                          </View>
                          {isCreator && (
                            <TouchableOpacity
                              onPress={() => handleToggleExamVisibility(exam)}
                              style={{ padding: 4 }}
                            >
                              <MaterialIcons
                                name={exam.is_visible ? "visibility" : "visibility-off"}
                                size={22}
                                color={exam.is_visible ? theme.primary : theme.error}
                              />
                            </TouchableOpacity>
                          )}
                        </View>

                        <View style={styles.examMeta}>
                          <View style={styles.examMetaItem}>
                            <MaterialIcons name="timer" size={14} color={theme.secondary} />
                            <Text style={styles.examMetaText}>{exam.duration} دقيقة</Text>
                          </View>
                          <View style={styles.examMetaItem}>
                            <MaterialIcons name="star" size={14} color={theme.warning} />
                            <Text style={[styles.examMetaText, { color: theme.warning }]}>{exam.total_marks} درجة</Text>
                          </View>
                          {exam.is_submitted && (
                            <View style={styles.examMetaItem}>
                              <Text style={[styles.examMetaText, { color: theme.success, fontWeight: 'bold' }]}>
                                الدرجة: {exam.score} / {exam.total_marks}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                {isCreator && (
                  <TouchableOpacity
                    style={[styles.createButton, { marginBottom: 16, width: '100%' }]}
                    onPress={() => setCreateExamModalVisible(true)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                      <MaterialIcons name="add-task" size={22} color="white" />
                      <Text style={styles.createButtonText}>إنشاء امتحان جديد</Text>
                    </View>
                  </TouchableOpacity>
                )}
                <MaterialIcons name="assignment" size={48} color={theme.icon} />
                <Text style={styles.emptyText}>لا توجد امتحانات متاحة حالياً</Text>
              </View>
            )}
          </View>
        )}

        {mainTab === 'files' && (
          <View style={styles.section}>
            {filesLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={theme.success} />
                <Text style={styles.loadingText}>جاري تحميل الملفات...</Text>
              </View>
            ) : files.length > 0 ? (
              <View style={styles.itemsList}>
                {isCreator && (
                  <TouchableOpacity
                    style={[styles.createButton, { marginBottom: 16 }]}
                    onPress={() => openAddFileModal('subject')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                      <MaterialIcons name="upload-file" size={22} color="white" />
                      <Text style={styles.createButtonText}>إضافة ملف جديد</Text>
                    </View>
                  </TouchableOpacity>
                )}
                {files.map((file) => {
                  const title = file.title || file.name || 'ملف';
                  const url = file.file_url || file.url;
                  return (
                    <View key={file.id} style={styles.noteCard}>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                        activeOpacity={0.8}
                        onPress={() => {
                          handleOpenFile(url);
                        }}
                      >
                        <View style={styles.noteContent}>
                          <View style={styles.noteIconContainer}>
                            <MaterialIcons name="attach-file" size={28} color={theme.success} />
                          </View>
                          <View style={styles.noteInfo}>
                            <Text style={styles.noteTitle} numberOfLines={2}>
                              {title}
                            </Text>
                            {file.lesson_title && (
                              <Text style={styles.noteDescription} numberOfLines={1}>
                                {file.lesson_title}
                              </Text>
                            )}
                            {file.description && (
                              <Text style={styles.noteDescription} numberOfLines={1}>
                                {file.description}
                              </Text>
                            )}
                          </View>
                          {url && (
                            <MaterialIcons name="download" size={24} color={theme.success} />
                          )}
                        </View>
                      </TouchableOpacity>
                      {isCreator && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: theme.cardBorder, marginTop: 10, paddingTop: 10 }}>
                          <TouchableOpacity
                            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                            onPress={() => openEditFileModal(file, 'subject')}
                          >
                            <MaterialIcons name="edit" size={20} color={theme.primary} />
                            <Text style={{ color: theme.primary, fontFamily: Fonts?.arabic }}>تعديل</Text>
                          </TouchableOpacity>
                          <View style={{ width: 1, height: 20, backgroundColor: theme.cardBorder }} />
                          <TouchableOpacity
                            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                            onPress={() => handleDeleteFile(file.id, 'subject')}
                          >
                            <MaterialIcons name="delete-outline" size={20} color={theme.error} />
                            <Text style={{ color: theme.error, fontFamily: Fonts?.arabic }}>حذف</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  )
                })}
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                {isCreator && (
                  <TouchableOpacity
                    style={[styles.createButton, { marginBottom: 16 }]}
                    onPress={() => openAddFileModal('subject')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                      <MaterialIcons name="upload-file" size={22} color="white" />
                      <Text style={styles.createButtonText}>إضافة ملف جديد</Text>
                    </View>
                  </TouchableOpacity>
                )}
                <MaterialIcons name="attach-file" size={48} color={theme.icon} />
                <Text style={styles.emptyText}>لا توجد ملفات متاحة</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Control Panel Modal */}
      <Modal
        visible={controlPanelVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setControlPanelVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setControlPanelVisible(false)}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setControlPanelVisible(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="close" size={24} color={theme.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>لوحة التحكم</Text>
            </View>

            <View style={{ gap: 16, marginTop: 10 }}>
              {/* Add Lesson Action Card */}
              <TouchableOpacity
                style={styles.controlPanelActionCard}
                activeOpacity={0.8}
                onPress={() => {
                  setControlPanelVisible(false);
                  setTimeout(() => setCreateLessonModalVisible(true), 200);
                }}
              >
                <View style={[styles.controlActionIconContainer, { backgroundColor: theme.primary + '15' }]}>
                  <MaterialIcons name="library-add" size={28} color={theme.primary} />
                </View>
                <View style={styles.controlActionInfo}>
                  <Text style={styles.controlActionTitle}>إضافة درس جديد</Text>
                  <Text style={styles.controlActionSubtitle}>إنشاء درس وإضافة محتوى تعليمي</Text>
                </View>
                <MaterialIcons name="arrow-forward-ios" size={16} color={theme.secondary} />
              </TouchableOpacity>

              {/* Permissions Action Card */}
              <TouchableOpacity
                style={styles.controlPanelActionCard}
                activeOpacity={0.8}
                onPress={() => {
                  setControlPanelVisible(false);
                  setTimeout(() => {
                    setPermissionsModalVisible(true);
                    fetchPermissions();
                  }, 200);
                }}
              >
                <View style={[styles.controlActionIconContainer, { backgroundColor: theme.warning + '15' }]}>
                  <MaterialIcons name="admin-panel-settings" size={28} color={theme.warning} />
                </View>
                <View style={styles.controlActionInfo}>
                  <Text style={styles.controlActionTitle}>صلاحيات المدرسين</Text>
                  <Text style={styles.controlActionSubtitle}>إدارة المدرسين المسموح لهم بالوصول</Text>
                </View>
                <MaterialIcons name="arrow-forward-ios" size={16} color={theme.secondary} />
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
      <Modal
        visible={createLessonModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setCreateLessonModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setCreateLessonModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="close" size={24} color={theme.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>إضافة درس جديد</Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>عنوان الدرس <Text style={{ color: theme.error }}>*</Text></Text>
              <TextInput
                style={styles.input}
                placeholderTextColor={theme.secondary}
                placeholder="مثال: الدرس الأول: مقدمة"
                value={lessonForm.title}
                onChangeText={(text) => setLessonForm({ ...lessonForm, title: text })}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>وصف الدرس (اختياري)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholderTextColor={theme.secondary}
                placeholder="أضف وصفاً مختصراً لمحتوى الدرس..."
                value={lessonForm.description}
                onChangeText={(text) => setLessonForm({ ...lessonForm, description: text })}
                multiline
                numberOfLines={4}
              />
            </View>

            <TouchableOpacity
              style={styles.createButton}
              onPress={handleCreateLesson}
              disabled={creatingLesson}
            >
              {creatingLesson ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.createButtonText}>إنشاء الدرس</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Create Video Modal */}
      <Modal
        visible={createVideoModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setCreateVideoModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setCreateVideoModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="close" size={24} color={theme.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>إضافة فيديو جديد</Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>عنوان الفيديو <Text style={{ color: theme.error }}>*</Text></Text>
              <TextInput
                style={styles.input}
                placeholderTextColor={theme.secondary}
                placeholder="مثال: شرح الدرس الأول"
                value={videoForm.name}
                onChangeText={(text) => setVideoForm({ ...videoForm, name: text })}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>رابط الفيديو <Text style={{ color: theme.error }}>*</Text></Text>
              <TextInput
                style={styles.input}
                placeholderTextColor={theme.secondary}
                placeholder="https://youtu.be/..."
                value={videoForm.link}
                onChangeText={(text) => setVideoForm({ ...videoForm, link: text })}
                autoCapitalize="none"
              />
            </View>

            <TouchableOpacity
              style={styles.createButton}
              onPress={handleConfirmAddVideo}
              disabled={isSubmittingContent}
            >
              {isSubmittingContent ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.createButtonText}>إضافة الفيديو</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Create Assignment Modal */}
      <Modal
        visible={createAssignmentModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setCreateAssignmentModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setCreateAssignmentModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="close" size={24} color={theme.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>إضافة واجب جديد</Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>عنوان الواجب <Text style={{ color: theme.error }}>*</Text></Text>
              <TextInput
                style={styles.input}
                placeholderTextColor={theme.secondary}
                placeholder="مثال: واجب الدرس الأول"
                value={assignmentForm.name}
                onChangeText={(text) => setAssignmentForm({ ...assignmentForm, name: text })}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={styles.label}>عدد الأسئلة <Text style={{ color: theme.error }}>*</Text></Text>
                <TextInput
                  style={styles.input}
                  placeholderTextColor={theme.secondary}
                  placeholder="10"
                  value={assignmentForm.question_count}
                  onChangeText={(text) => setAssignmentForm({ ...assignmentForm, question_count: text.replace(/[^0-9]/g, '') })}
                  keyboardType="numeric"
                />
              </View>

              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={styles.label}>الدرجة الكلية <Text style={{ color: theme.error }}>*</Text></Text>
                <TextInput
                  style={styles.input}
                  placeholderTextColor={theme.secondary}
                  placeholder="50"
                  value={assignmentForm.total_marks}
                  onChangeText={(text) => setAssignmentForm({ ...assignmentForm, total_marks: text.replace(/[^0-9]/g, '') })}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <TouchableOpacity
              style={styles.createButton}
              onPress={handleConfirmAddAssignment}
              disabled={isSubmittingContent}
            >
              {isSubmittingContent ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.createButtonText}>إضافة الواجب</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Create/Edit File Modal */}
      <Modal
        visible={createFileModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setCreateFileModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setCreateFileModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="close" size={24} color={theme.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>{editingFile ? 'تعديل الملف' : 'إضافة ملف جديد'}</Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>اسم الملف <Text style={{ color: theme.error }}>*</Text></Text>
              <TextInput
                style={styles.input}
                placeholderTextColor={theme.secondary}
                placeholder="مثال: مذكرة شرح الفصل الأول"
                value={fileForm.name}
                onChangeText={(text) => setFileForm({ ...fileForm, name: text })}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>رابط الملف <Text style={{ color: theme.error }}>*</Text></Text>
              <TextInput
                style={styles.input}
                placeholderTextColor={theme.secondary}
                placeholder="https://..."
                value={fileForm.file_url}
                onChangeText={(text) => setFileForm({ ...fileForm, file_url: text })}
                autoCapitalize="none"
              />
            </View>

            <TouchableOpacity
              style={styles.createButton}
              onPress={handleCreateFile}
              disabled={creatingFile}
            >
              {creatingFile ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.createButtonText}>{editingFile ? 'حفظ التعديلات' : 'إضافة الملف'}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Permissions Management Modal */}
      <Modal
        visible={permissionsModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setPermissionsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '85%' }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setPermissionsModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="close" size={24} color={theme.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>المدرسين المصرح لهم</Text>
            </View>

            {/* Header Summary */}
            <View style={[styles.permissionHeaderCard, { backgroundColor: theme.primary + '10', borderColor: theme.primary + '30' }]}>
              <View style={[styles.permissionHeaderIcon, { backgroundColor: theme.primary + '20' }]}>
                <MaterialIcons name="groups" size={24} color={theme.primary} />
              </View>
              <View>
                <Text style={styles.permissionHeaderTitle}>المدرسين الحاليين</Text>
                <Text style={styles.permissionHeaderSubtitle}>
                  {permissions.length} مدرس لديه صلاحية الوصول
                </Text>
              </View>
            </View>

            {permissionsLoading ? (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color={theme.primary} />
              </View>
            ) : permissions.length > 0 ? (
              <ScrollView
                style={{ marginBottom: 16 }}
                contentContainerStyle={{ gap: 10 }}
                showsVerticalScrollIndicator={false}
              >
                {permissions.map((teacher) => (
                  <View key={teacher.id} style={styles.permissionCard}>
                    <View style={styles.permissionRow}>
                      <View style={styles.permissionAvatarContainer}>
                        {teacher.avatar ? (
                          <Image
                            source={{ uri: teacher.avatar.startsWith('http') ? teacher.avatar : `http://localhost:8000/${teacher.avatar}` }}
                            style={styles.permissionAvatar}
                          />
                        ) : (
                          <View style={[styles.permissionAvatarPlaceholder, { backgroundColor: theme.surfaceVariant }]}>
                            <MaterialIcons name="person" size={24} color={theme.secondary} />
                          </View>
                        )}
                      </View>
                      <View style={styles.permissionInfo}>
                        <Text style={styles.permissionName} numberOfLines={1}>{teacher.name}</Text>
                        <Text style={styles.permissionEmail} numberOfLines={1}>{teacher.email}</Text>
                        <View style={[styles.permissionBadge, { backgroundColor: theme.success + '15' }]}>
                          <Text style={[styles.permissionBadgeText, { color: theme.success }]}>نشط</Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.permissionActions}>
                      <TouchableOpacity
                        style={styles.revokeButtonOutlined}
                        onPress={() => handleRevokePermission(teacher.id)}
                        disabled={submittingPermission}
                      >
                        <MaterialIcons name="remove-circle-outline" size={18} color={theme.error} />
                        <Text style={styles.revokeButtonText}>إلغاء الصلاحية</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <View style={styles.emptyContainer}>
                <View style={[styles.emptyIconContainer, { backgroundColor: theme.surfaceVariant }]}>
                  <MaterialIcons name="security" size={48} color={theme.secondary} />
                </View>
                <Text style={styles.emptyText}>لا يوجد مدرسين مصرح لهم</Text>
                <Text style={styles.emptySubtext}>قم بإضافة مدرسين للسماح لهم بإدارة المادة</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.createButton}
              onPress={() => {
                setPermissionsModalVisible(false);
                setAddPermissionModalVisible(true);
                fetchAllTeachers();
              }}
            >
              <MaterialIcons name="person-add" size={20} color="white" style={{ marginRight: 8 }} />
              <Text style={styles.createButtonText}>إضافة صلاحية جديدة</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add Permission Modal (Select Teacher) */}
      <Modal
        visible={addPermissionModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setAddPermissionModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setAddPermissionModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="close" size={24} color={theme.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>اختر مدرس</Text>
            </View>

            <View style={styles.searchInputContainer}>
              <MaterialIcons name="search" size={20} color={theme.secondary} />
              <TextInput
                style={styles.searchInput}
                placeholder="بحث بالاسم أو البريد الإلكتروني..."
                placeholderTextColor={theme.secondary}
                value={teacherSearchQuery}
                onChangeText={setTeacherSearchQuery}
              />
            </View>

            {permissionsLoading ? (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color={theme.primary} />
              </View>
            ) : (
              <ScrollView
                style={{ marginTop: 10 }}
                contentContainerStyle={{ gap: 10 }}
                showsVerticalScrollIndicator={false}
              >
                {filteredTeachers.map((teacher) => {
                  const isAlreadyPermitted = permissions.some(p => p.id === teacher.id);
                  return (
                    <TouchableOpacity
                      key={teacher.id}
                      style={[
                        styles.permissionCard,
                        isAlreadyPermitted && { opacity: 0.7, backgroundColor: theme.surfaceVariant }
                      ]}
                      onPress={() => !isAlreadyPermitted && handleAddPermission(teacher.id)}
                      disabled={isAlreadyPermitted || submittingPermission}
                    >
                      <View style={styles.permissionRow}>
                        <View style={styles.permissionAvatarContainer}>
                          {teacher.avatar ? (
                            <Image
                              source={{ uri: teacher.avatar.startsWith('http') ? teacher.avatar : `http://localhost:8000/${teacher.avatar}` }}
                              style={styles.permissionAvatar}
                            />
                          ) : (
                            <View style={[styles.permissionAvatarPlaceholder, { backgroundColor: theme.surfaceVariant }]}>
                              <MaterialIcons name="person" size={24} color={theme.secondary} />
                            </View>
                          )}
                        </View>
                        <View style={styles.permissionInfo}>
                          <Text style={styles.permissionName} numberOfLines={1}>{teacher.name}</Text>
                          <Text style={styles.permissionEmail} numberOfLines={1}>{teacher.email}</Text>
                        </View>

                        <View style={[
                          styles.actionIconContainer,
                          { backgroundColor: isAlreadyPermitted ? theme.success + '15' : theme.primary + '15' }
                        ]}>
                          {isAlreadyPermitted ? (
                            <MaterialIcons name="check" size={20} color={theme.success} />
                          ) : (
                            <MaterialIcons name="add" size={20} color={theme.primary} />
                          )}
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <TouchableOpacity
              style={[styles.createButton, { backgroundColor: theme.surfaceVariant, marginTop: 10 }]}
              onPress={() => {
                setAddPermissionModalVisible(false);
                setPermissionsModalVisible(true);
              }}
            >
              <Text style={[styles.createButtonText, { color: theme.text }]}>رجوع</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Create Exam Modal */}
      <Modal
        visible={createExamModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setCreateExamModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setCreateExamModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="close" size={24} color={theme.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>إنشاء امتحان جديد</Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>اسم الامتحان <Text style={{ color: theme.error }}>*</Text></Text>
              <TextInput
                style={styles.input}
                placeholderTextColor={theme.secondary}
                placeholder="مثال: امتحان منتصف الفصل"
                value={examForm.name}
                onChangeText={(text) => setExamForm({ ...examForm, name: text })}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={styles.label}>المدة (دقيقة) <Text style={{ color: theme.error }}>*</Text></Text>
                <TextInput
                  style={styles.input}
                  placeholderTextColor={theme.secondary}
                  placeholder="45"
                  value={examForm.duration}
                  onChangeText={(text) => setExamForm({ ...examForm, duration: text.replace(/[^0-9]/g, '') })}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={styles.label}>عدد الأسئلة <Text style={{ color: theme.error }}>*</Text></Text>
                <TextInput
                  style={styles.input}
                  placeholderTextColor={theme.secondary}
                  placeholder="10"
                  value={examForm.question_count}
                  onChangeText={(text) => setExamForm({ ...examForm, question_count: text.replace(/[^0-9]/g, '') })}
                  keyboardType="numeric"
                />
              </View>
              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={styles.label}>الدرجة الكلية <Text style={{ color: theme.error }}>*</Text></Text>
                <TextInput
                  style={styles.input}
                  placeholderTextColor={theme.secondary}
                  placeholder="20"
                  value={examForm.total_marks}
                  onChangeText={(text) => setExamForm({ ...examForm, total_marks: text.replace(/[^0-9]/g, '') })}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <TouchableOpacity
              style={styles.createButton}
              onPress={handleCreateExam}
              disabled={creatingExam}
            >
              {creatingExam ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.createButtonText}>إنشاء الامتحان</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}



// ==================== Styles ====================
const createStyles = (theme: typeof Colors.light) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: theme.background,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: theme.secondary,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    color: theme.error,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  waitingCard: {
    width: '100%',
    backgroundColor: theme.cardBackground,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.warning, // Using warning color for waiting state border
    shadowColor: theme.warning,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  waitingIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: theme.surfaceVariant, // or a light orange tint if available, falling back to surface
    borderColor: theme.warning,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  waitingTitle: {
    fontSize: 20,
    color: theme.text,
    textAlign: 'center',
    marginBottom: 10,
    fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined,
  },
  waitingText: {
    fontSize: 15,
    color: theme.text,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 6,
    fontFamily: Fonts?.arabic || undefined,
  },
  waitingHint: {
    fontSize: 14,
    color: theme.secondary,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
    marginBottom: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  waitingActionsRow: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
  },
  waitingPrimaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: theme.warning,
    borderWidth: 1,
    borderColor: theme.warning,
    flex: 1,
  },
  waitingPrimaryButtonText: {
    color: '#FFFFFF', // Text on colored button usually white
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  waitingSecondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: theme.background,
    borderWidth: 1,
    borderColor: theme.warning,
    flex: 1,
  },
  waitingSecondaryButtonText: {
    color: theme.warning,
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  retryButton: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: theme.primary,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF', // Main button text
    fontSize: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  infoCard: {
    backgroundColor: theme.cardBackground,
    margin: 16,
    marginTop: 16,
    padding: 24,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  subjectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  subjectIconContainer: {
    width: 72,
    height: 72,
    borderRadius: 18,
    backgroundColor: theme.surfaceVariant, // Icon container bg
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: theme.cardBorder,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  subjectHeaderText: {
    flex: 1,
  },
  subjectName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: theme.text,
    marginBottom: 8,
    textAlign: 'right',
    lineHeight: 32,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 14,
    color: theme.secondary,
    fontFamily: Fonts?.arabic || undefined,
  },
  // Main Tabs Styles
  mainTabsContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 16,
    gap: 8,
  },
  mainTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    gap: 6,
  },
  mainTabActive: {
    backgroundColor: theme.primary,
    borderColor: '#1E88E5',
  },
  mainTabActiveExams: {
    backgroundColor: '#8B5CF6',
    borderColor: '#8B5CF6',
  },
  mainTabActiveNotes: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  mainTabText: {
    fontSize: 14,
    color: theme.secondary,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  mainTabTextActive: {
    color: '#FFFFFF',
  },
  mainTabBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: theme.cardBorder, // Badge background
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  mainTabBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  mainTabBadgeText: {
    fontSize: 11,
    color: theme.secondary,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  mainTabBadgeTextActive: {
    color: '#FFFFFF',
  },
  section: {
    margin: 16,
    marginTop: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: theme.text,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  countBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surfaceVariant,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: theme.cardBorder,
  },
  examBadge: {
    backgroundColor: '#F3E8FF',
    borderColor: '#E9D5FF',
  },
  noteBadge: {
    backgroundColor: '#D1FAE5',
    borderColor: '#A7F3D0',
  },
  countText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: theme.primary,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemsList: {
    gap: 14,
  },
  // Lesson Card Styles
  lessonCard: {
    backgroundColor: theme.cardBackground,
    borderRadius: 18,
    // Removed padding to control it via children
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 12,
    overflow: 'hidden', // Ensure animation content doesn't bleed
  },
  lessonContent: {
    gap: 12,
  },
  lessonHeader: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingBottom: 12,
  },
  lessonNumber: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: theme.surfaceVariant,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: theme.cardBorder,
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  lessonNumberText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: theme.primary,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  lessonTitleContainer: {
    flex: 1,
  },
  lessonTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: theme.text,
    marginBottom: 6,
    textAlign: 'right',
    lineHeight: 26,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  lessonDescription: {
    fontSize: 14,
    color: theme.secondary,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  // Tabs Styles
  tabsContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    paddingHorizontal: 16, // Add horizontal padding
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    gap: 6,
  },
  tabActive: {
    backgroundColor: theme.primary,
    borderColor: '#1E88E5',
  },
  tabActiveAssignment: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  tabActiveExams: {
    backgroundColor: '#8B5CF6',
    borderColor: '#8B5CF6',
  },
  tabActiveFiles: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  tabActiveLive: {
    backgroundColor: '#EF4444',
    borderColor: '#EF4444',
  },
  tabText: {
    fontSize: 13,
    color: theme.secondary,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  tabBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.cardBorder, // Badge background
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  tabBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  tabBadgeText: {
    fontSize: 11,
    color: theme.secondary,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  tabBadgeTextActive: {
    color: '#FFFFFF',
  },
  tabContent: {
    marginTop: 8,
    paddingHorizontal: 16, // Add horizontal padding
    paddingBottom: 16, // Add bottom padding for content
  },
  tabContentList: {
    gap: 10,
  },
  contentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 12,
  },
  contentItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.surfaceVariant,
    justifyContent: 'center',
    alignItems: 'center',
  },
  assignmentIcon: {
    backgroundColor: '#FEF3C7',
  },
  examIcon: {
    backgroundColor: '#F3E8FF',
  },
  fileIcon: {
    backgroundColor: '#D1FAE5',
  },
  liveIcon: {
    backgroundColor: '#FEE2E2',
  },
  contentItemInfo: {
    flex: 1,
  },
  contentItemTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.text,
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  contentItemMeta: {
    fontSize: 12,
    color: theme.secondary,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  contentItemMetaRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 2,
  },
  emptyTabContent: {
    fontSize: 14,
    color: theme.secondary,
    textAlign: 'center',
    padding: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 6,
  },
  liveIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  liveBadgeText: {
    fontSize: 12,
    color: theme.error,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  // Exam Card Styles
  examCard: {
    backgroundColor: theme.cardBackground,
    borderRadius: 18,
    padding: 18,
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
    borderWidth: 1.5,
    borderColor: '#E9D5FF',
    marginBottom: 2,
  },
  examContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  examIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: theme.surfaceVariant, // Exam icon bg (maybe keep purple tint or use generic)
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: theme.cardBorder, // Using border color instead of purple tint for neutrality or keep purple
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  examInfo: {
    flex: 1,
  },
  examTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.text,
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examDescription: {
    fontSize: 14,
    color: theme.secondary,
    marginBottom: 8,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  examMeta: {
    flexDirection: 'row',
    gap: 12,
  },
  examMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  examMetaText: {
    fontSize: 13,
    color: '#8B5CF6',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  // Note Card Styles
  noteCard: {
    backgroundColor: theme.cardBackground,
    borderRadius: 18,
    padding: 18,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    marginBottom: 2,
  },
  noteContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  noteIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: theme.surfaceVariant,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: theme.cardBorder,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  noteInfo: {
    flex: 1,
  },
  noteTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.text,
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  noteDescription: {
    fontSize: 14,
    color: theme.secondary,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: theme.secondary,
    marginTop: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  emptySubtext: {
    fontSize: 14,
    color: theme.secondary,
    marginTop: 8,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  searchContainer: {
    marginBottom: 16,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: theme.text,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
    padding: 0,
  },
  clearButton: {
    padding: 4,
  },
  searchResultsInfo: {
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  searchResultsText: {
    fontSize: 14,
    color: theme.secondary,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  groupBadgeContainer: {
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: theme.cardBackground,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  groupBadgeText: {
    flex: 1,
    fontSize: 14,
    color: theme.text,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  addLessonButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  addLessonButtonText: {
    color: 'white',
    fontFamily: Fonts?.arabicBold,
    fontSize: 12,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    width: '100%',
    maxWidth: 500,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.text,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalCloseButton: {
    padding: 4,
  },
  formGroup: {
    marginBottom: 16,
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: 'bold',
    color: theme.text,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  input: {
    backgroundColor: theme.inputBackground,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: theme.text,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  createButton: {
    backgroundColor: theme.primary,
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  createButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  lessonHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16, // Add padding here since it was removed from card
    paddingLeft: 8,
  },
  lessonSeparator: {
    height: 1,
    backgroundColor: theme.cardBorder,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  lessonAdminActions: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 10,
  },
  adminActionIcon: {
    padding: 6,
    backgroundColor: theme.surfaceVariant,
    borderRadius: 8,
  },
  deleteActionBtn: {
    padding: 8,
    marginLeft: 8,
  },
  addItemButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: theme.cardBorder,
    borderRadius: 12,
    gap: 8,
  },
  addItemButtonText: {
    fontSize: 14,
    color: theme.primary,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  controlPanelActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 16,
  },
  controlActionIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlActionInfo: {
    flex: 1,
    gap: 4,
  },
  controlActionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  controlActionSubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  // Permission Card Styles
  permissionHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 12,
  },
  permissionHeaderIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  permissionHeaderTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  permissionHeaderSubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  permissionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 4,
  },
  permissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  permissionAvatarContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
  },
  permissionAvatar: {
    width: '100%',
    height: '100%',
  },
  permissionAvatarPlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  permissionInfo: {
    flex: 1,
    gap: 4,
  },
  permissionName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  permissionEmail: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  permissionBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  permissionBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  permissionActions: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  revokeButtonOutlined: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    backgroundColor: '#FEF2F2',
    gap: 4,
  },
  revokeButtonText: {
    fontSize: 12,
    color: '#EF4444',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  actionIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
});
