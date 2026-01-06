import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Animated,
    Linking,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';

import { Fonts } from '@/constants/theme';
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
  title: string;
  video_url: string;
  duration_minutes?: number;
  order_index: number;
  created_at: string;
  updated_at: string;
}

interface LessonAssignment {
  id: number;
  lesson_id: number;
  name: string;
  questions_count?: number;
  duration_minutes?: number;
  created_at: string;
  updated_at: string;
}

interface LessonExam {
  id: number;
  title: string;
  description?: string;
  total_grade?: number;
  duration?: number;
  duration_minutes?: number;
  created_at?: string;
}

interface LessonFile {
  id: number;
  title?: string;
  name?: string;
  description?: string;
  file_url?: string;
  url?: string;
  created_at?: string;
}

interface Lesson {
  id: number;
  package_subject_item_id: number;
  title: string;
  description?: string;
  order_index: number;
  created_by: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  videos?: LessonVideo[];
  assignments?: LessonAssignment[];
  exams?: LessonExam[];
  files?: LessonFile[];
  // keep optional in case backend still returns it
  live_sessions?: Array<{
    id: number;
    title: string;
    start_time?: string;
    end_time?: string;
    is_live?: boolean;
    recording_url?: string;
  }>;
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

// ==================== Main Component ====================
export const options = {
  headerShown: false,
};

export default function SubjectDetailsScreen() {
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

      const response = await baseUrl.get<SubjectContentResponse>(`/api/subjects/${subjectId}/content`);

      if (!response.data?.success) {
        const message =
          response.data?.message ||
          'غير مسموح الوصول إلى محتوى هذه المادة حالياً';
        setError(message);
        setLessons([]);
        setGroup(null);
        setExams([]);
        setFiles([]);
        return;
      }

      const nextLessons = response.data.lessons || [];
      setGroup(response.data.group || null);
      setLessons(nextLessons);

      // Group-level files/exams (general content for the student's group)
      const groupFilesRaw = response.data.group_files || response.data.files || [];
      const groupExamsRaw = response.data.group_exams || response.data.exams || [];

      // Flatten lesson-linked exams/files for main tabs
      const flatExams: Array<LessonExam & { lesson_id?: number; lesson_title?: string }> = [];
      const flatFiles: Array<LessonFile & { lesson_id?: number; lesson_title?: string }> = [];
      nextLessons.forEach((lesson) => {
        (lesson.exams || []).forEach((exam) =>
          flatExams.push({ ...exam, lesson_id: lesson.id, lesson_title: lesson.title })
        );
        (lesson.files || []).forEach((file) =>
          flatFiles.push({ ...file, lesson_id: lesson.id, lesson_title: lesson.title })
        );
      });

      const groupName = response.data.group?.name;
      const groupFiles: Array<LessonFile & { lesson_id?: number; lesson_title?: string }> = groupFilesRaw.map(
        (file) => ({
          ...file,
          lesson_id: undefined,
          lesson_title: groupName ? `ملفات المجموعة: ${groupName}` : 'ملفات المجموعة',
        })
      );
      const groupExams: Array<LessonExam & { lesson_id?: number; lesson_title?: string }> = groupExamsRaw.map(
        (exam) => ({
          ...exam,
          lesson_id: undefined,
          lesson_title: groupName ? `امتحانات المجموعة: ${groupName}` : 'امتحانات المجموعة',
        })
      );

      // Merge + de-dupe by id (group content may overlap with lesson content depending on backend)
      const mergedExams = [...groupExams, ...flatExams].filter(
        (item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx
      );
      const mergedFiles = [...groupFiles, ...flatFiles].filter(
        (item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx
      );

      setExams(mergedExams);
      setFiles(mergedFiles);

      // Set default active tab for each lesson (priority order)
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
      const titleMatch = lesson.title?.toLowerCase().includes(query);
      const descriptionMatch = lesson.description?.toLowerCase().includes(query);
      return titleMatch || descriptionMatch;
    });
  }, [lessons, searchQuery]);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1E88E5" />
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
              <MaterialIcons name="hourglass-top" size={40} color="#EA580C" />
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
                <MaterialIcons name="refresh" size={18} color="#EA580C" />
                <Text style={styles.waitingSecondaryButtonText}>تحديث</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <MaterialIcons name="error-outline" size={64} color="#EF4444" />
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
        <MaterialIcons name="book" size={64} color="#9CA3AF" />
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
            <View style={styles.subjectIconContainer}>
              <MaterialIcons name="menu-book" size={28} color="#1E88E5" />
            </View>
            <View style={styles.subjectHeaderText}>
              <Text style={styles.subjectName}>{subjectData.name}</Text>
              {subjectData.created_at && (
                <View style={styles.dateRow}>
                  <MaterialIcons name="calendar-today" size={14} color="#64748B" />
                  <Text style={styles.dateText}>{formatDate(subjectData.created_at)}</Text>
                </View>
              )}
            </View>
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
              color={mainTab === 'lessons' ? '#FFFFFF' : '#1E88E5'} 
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
              color={mainTab === 'files' ? '#FFFFFF' : '#10B981'} 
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
            <MaterialIcons name="groups" size={18} color="#1E88E5" />
            <Text style={styles.groupBadgeText}>مجموعة الطالب: {group.name}</Text>
          </View>
        )}

        {/* Content Based on Main Tab */}
        {mainTab === 'lessons' && (
          <View style={styles.section}>
            {lessonsLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#1E88E5" />
                <Text style={styles.loadingText}>جاري تحميل الدروس...</Text>
              </View>
            ) : lessons.length > 0 ? (
              <>
                {/* Search Bar */}
                <View style={styles.searchContainer}>
                  <View style={styles.searchInputContainer}>
                    <MaterialIcons name="search" size={20} color="#64748B" />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="ابحث في الدروس..."
                      placeholderTextColor="#94A3B8"
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      returnKeyType="search"
                    />
                    {searchQuery.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setSearchQuery('')}
                        style={styles.clearButton}
                      >
                        <MaterialIcons name="close" size={20} color="#64748B" />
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
                            : 'live');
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
                            {lesson.title}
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
                          <MaterialIcons name="expand-more" size={24} color="#64748B" />
                        </Animated.View>
                      </TouchableOpacity>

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
                          {lessonHasVideo(lesson) && (
                            <TouchableOpacity
                              style={[styles.tab, activeTab === 'video' && styles.tabActive]}
                              onPress={() => setActiveTabs(prev => ({ ...prev, [lesson.id]: 'video' }))}
                            >
                              <MaterialIcons 
                                name="ondemand-video" 
                                size={18} 
                                color={activeTab === 'video' ? '#FFFFFF' : '#1E88E5'} 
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
                          
                          {lessonHasAssignment(lesson) && (
                            <TouchableOpacity
                              style={[styles.tab, activeTab === 'assignment' && styles.tabActiveAssignment]}
                              onPress={() => setActiveTabs(prev => ({ ...prev, [lesson.id]: 'assignment' }))}
                            >
                              <MaterialIcons 
                                name="assignment" 
                                size={18} 
                                color={activeTab === 'assignment' ? '#FFFFFF' : '#F59E0B'} 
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

                          {lessonHasExam(lesson) && (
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
                                color={activeTab === 'file' ? '#FFFFFF' : '#10B981'}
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
                                color={activeTab === 'live' ? '#FFFFFF' : '#EF4444'} 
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
                          {activeTab === 'video' && lessonHasVideo(lesson) && (
                            <View style={styles.tabContentList}>
                              {lesson.videos && lesson.videos.length > 0 ? (
                            lesson.videos.map((video) => (
                              <TouchableOpacity
                                key={video.id}
                                style={styles.contentItem}
                                onPress={() => {
                                  router.push(`/video/${video.id}` as never);
                                }}
                              >
                                <View style={styles.contentItemIcon}>
                                  <MaterialIcons name="play-circle-filled" size={24} color="#1E88E5" />
                                </View>
                                <View style={styles.contentItemInfo}>
                                  <Text style={styles.contentItemTitle} numberOfLines={1}>
                                    {video.title}
                                  </Text>
                                  {video.duration_minutes && (
                                    <Text style={styles.contentItemMeta}>
                                      {Math.floor(video.duration_minutes / 60)}:{(video.duration_minutes % 60).toString().padStart(2, '0')}
                                    </Text>
                                  )}
                                </View>
                                <MaterialIcons name="arrow-forward" size={20} color="#64748B" />
                              </TouchableOpacity>
                            ))
                          ) : (
                            <Text style={styles.emptyTabContent}>لا توجد فيديوهات متاحة</Text>
                          )}
                        </View>
                      )}

                      {activeTab === 'assignment' && lessonHasAssignment(lesson) && (
                        <View style={styles.tabContentList}>
                          {lesson.assignments && lesson.assignments.length > 0 ? (
                            lesson.assignments.map((assignment) => (
                              <TouchableOpacity
                                key={assignment.id}
                                style={styles.contentItem}
                                onPress={() => {
                                  router.push(`/package/assignment/${assignment.id}` as never);
                                }}
                              >
                                <View style={[styles.contentItemIcon, styles.assignmentIcon]}>
                                  <MaterialIcons name="assignment" size={24} color="#F59E0B" />
                                </View>
                                <View style={styles.contentItemInfo}>
                                  <Text style={styles.contentItemTitle} numberOfLines={1}>
                                    {assignment.name}
                                  </Text>
                                  <View style={styles.contentItemMetaRow}>
                                    {assignment.questions_count && (
                                      <Text style={styles.contentItemMeta}>
                                        {assignment.questions_count} سؤال
                                      </Text>
                                    )}
                                    {assignment.duration_minutes && (
                                      <Text style={styles.contentItemMeta}>
                                        {assignment.duration_minutes} دقيقة
                                      </Text>
                                    )}
                                  </View>
                                </View>
                                <MaterialIcons name="arrow-forward" size={20} color="#64748B" />
                              </TouchableOpacity>
                            ))
                          ) : (
                            <Text style={styles.emptyTabContent}>لا توجد واجبات متاحة</Text>
                          )}
                        </View>
                      )}

                      {activeTab === 'exam' && lessonHasExam(lesson) && (
                        <View style={styles.tabContentList}>
                          {lesson.exams && lesson.exams.length > 0 ? (
                            lesson.exams.map((exam) => (
                              <TouchableOpacity
                                key={exam.id}
                                style={styles.contentItem}
                                onPress={() => {
                                  router.push(`/exam/${exam.id}` as never);
                                }}
                              >
                                <View style={[styles.contentItemIcon, styles.examIcon]}>
                                  <MaterialIcons name="quiz" size={24} color="#8B5CF6" />
                                </View>
                                <View style={styles.contentItemInfo}>
                                  <Text style={styles.contentItemTitle} numberOfLines={1}>
                                    {exam.title}
                                  </Text>
                                  {(exam.duration_minutes || exam.duration) && (
                                    <Text style={styles.contentItemMeta}>
                                      {(exam.duration_minutes ?? exam.duration)} دقيقة
                                    </Text>
                                  )}
                                </View>
                                <MaterialIcons name="arrow-forward" size={20} color="#64748B" />
                              </TouchableOpacity>
                            ))
                          ) : (
                            <Text style={styles.emptyTabContent}>لا توجد امتحانات متاحة</Text>
                          )}
                        </View>
                      )}

                      {activeTab === 'file' && lessonHasFile(lesson) && (
                        <View style={styles.tabContentList}>
                          {lesson.files && lesson.files.length > 0 ? (
                            lesson.files.map((file) => {
                              const title = file.title || file.name || 'ملف';
                              const url = file.file_url || file.url;
                              return (
                                <TouchableOpacity
                                  key={file.id}
                                  style={styles.contentItem}
                                  onPress={() => handleOpenFile(url)}
                                >
                                  <View style={[styles.contentItemIcon, styles.fileIcon]}>
                                    <MaterialIcons name="attach-file" size={24} color="#10B981" />
                                  </View>
                                  <View style={styles.contentItemInfo}>
                                    <Text style={styles.contentItemTitle} numberOfLines={1}>
                                      {title}
                                    </Text>
                                    {file.description ? (
                                      <Text style={styles.contentItemMeta} numberOfLines={1}>
                                        {file.description}
                                      </Text>
                                    ) : null}
                                  </View>
                                  <MaterialIcons name="download" size={20} color="#10B981" />
                                </TouchableOpacity>
                              );
                            })
                          ) : (
                            <Text style={styles.emptyTabContent}>لا توجد ملفات متاحة</Text>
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
                                  <MaterialIcons name="live-tv" size={24} color="#EF4444" />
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
                                <MaterialIcons name="arrow-forward" size={20} color="#64748B" />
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
                      <MaterialIcons name="search-off" size={48} color="#9CA3AF" />
                      <Text style={styles.emptyText}>لا توجد نتائج للبحث</Text>
                      <Text style={styles.emptySubtext}>جرب البحث بكلمات مختلفة</Text>
                    </View>
                  ) : null}
                </View>
              </>
            ) : (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="video-library" size={48} color="#9CA3AF" />
                <Text style={styles.emptyText}>لا توجد دروس متاحة</Text>
              </View>
            )}
          </View>
        )}

        {mainTab === 'exams' && (
          <View style={styles.section}>
            {examsLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#8B5CF6" />
                <Text style={styles.loadingText}>جاري تحميل الامتحانات...</Text>
              </View>
            ) : exams.length > 0 ? (
              <View style={styles.itemsList}>
                {exams.map((exam) => (
                  <TouchableOpacity
                    key={exam.id}
                    style={styles.examCard}
                    activeOpacity={0.8}
                    onPress={() => {
                      router.push(`/exam/${exam.id}` as never);
                    }}
                  >
                    <View style={styles.examContent}>
                      <View style={styles.examIconContainer}>
                        <MaterialIcons name="quiz" size={28} color="#8B5CF6" />
                      </View>
                      <View style={styles.examInfo}>
                        <Text style={styles.examTitle} numberOfLines={2}>
                          {exam.title}
                        </Text>
                        {exam.lesson_title && (
                          <Text style={styles.examDescription} numberOfLines={1}>
                            {exam.lesson_title}
                          </Text>
                        )}
                        {exam.description && (
                          <Text style={styles.examDescription} numberOfLines={1}>
                            {exam.description}
                          </Text>
                        )}
                        <View style={styles.examMeta}>
                          {exam.total_grade && (
                            <View style={styles.examMetaItem}>
                              <MaterialIcons name="star" size={14} color="#8B5CF6" />
                              <Text style={styles.examMetaText}>{exam.total_grade} درجة</Text>
                            </View>
                          )}
                          {(exam.duration_minutes ?? exam.duration) && (
                            <View style={styles.examMetaItem}>
                              <MaterialIcons name="schedule" size={14} color="#8B5CF6" />
                              <Text style={styles.examMetaText}>{exam.duration_minutes ?? exam.duration} دقيقة</Text>
                            </View>
                          )}
                        </View>
                      </View>
                      <MaterialIcons name="arrow-forward" size={24} color="#8B5CF6" />
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="quiz" size={48} color="#9CA3AF" />
                <Text style={styles.emptyText}>لا توجد امتحانات متاحة</Text>
              </View>
            )}
          </View>
        )}

        {mainTab === 'files' && (
          <View style={styles.section}>
            {filesLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#10B981" />
                <Text style={styles.loadingText}>جاري تحميل الملفات...</Text>
              </View>
            ) : files.length > 0 ? (
              <View style={styles.itemsList}>
                {files.map((file) => {
                  const title = file.title || file.name || 'ملف';
                  const url = file.file_url || file.url;
                  return (
                  <TouchableOpacity
                    key={file.id}
                    style={styles.noteCard}
                    activeOpacity={0.8}
                    onPress={() => {
                      handleOpenFile(url);
                    }}
                  >
                    <View style={styles.noteContent}>
                      <View style={styles.noteIconContainer}>
                        <MaterialIcons name="attach-file" size={28} color="#10B981" />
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
                        <MaterialIcons name="download" size={24} color="#10B981" />
                      )}
                    </View>
                  </TouchableOpacity>
                )})}
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="attach-file" size={48} color="#9CA3AF" />
                <Text style={styles.emptyText}>لا توجد ملفات متاحة</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

// ==================== Styles ====================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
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
  waitingCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#FED7AA',
    shadowColor: '#EA580C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  waitingIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: '#FFF7ED',
    borderWidth: 2,
    borderColor: '#FED7AA',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  waitingTitle: {
    fontSize: 20,
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 10,
    fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined,
  },
  waitingText: {
    fontSize: 15,
    color: '#334155',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 6,
    fontFamily: Fonts?.arabic || undefined,
  },
  waitingHint: {
    fontSize: 14,
    color: '#64748B',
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
    backgroundColor: '#EA580C',
    borderWidth: 1,
    borderColor: '#EA580C',
    flex: 1,
  },
  waitingPrimaryButtonText: {
    color: '#FFFFFF',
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
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    flex: 1,
  },
  waitingSecondaryButtonText: {
    color: '#EA580C',
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || undefined,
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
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
    borderColor: '#E2E8F0',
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
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#BBDEFB',
    shadowColor: '#1E88E5',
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
    color: '#1E293B',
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
    color: '#64748B',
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
    borderColor: '#E2E8F0',
    gap: 6,
  },
  mainTabActive: {
    backgroundColor: '#1E88E5',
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
    color: '#64748B',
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
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  mainTabBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  mainTabBadgeText: {
    fontSize: 11,
    color: '#64748B',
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
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  countBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#BBDEFB',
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
    color: '#1E88E5',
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
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 2,
  },
  lessonContent: {
    gap: 12,
  },
  lessonHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  lessonNumber: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#BBDEFB',
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  lessonNumberText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E88E5',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  lessonTitleContainer: {
    flex: 1,
  },
  lessonTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 6,
    textAlign: 'right',
    lineHeight: 26,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  lessonDescription: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  // Tabs Styles
  tabsContainer: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
    marginBottom: 12,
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
    borderColor: '#E2E8F0',
    gap: 6,
  },
  tabActive: {
    backgroundColor: '#1E88E5',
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
    color: '#64748B',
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
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  tabBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  tabBadgeText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  tabBadgeTextActive: {
    color: '#FFFFFF',
  },
  tabContent: {
    marginTop: 8,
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
    borderColor: '#E2E8F0',
    gap: 12,
  },
  contentItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#E3F2FD',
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
    color: '#1E293B',
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  contentItemMeta: {
    fontSize: 12,
    color: '#64748B',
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
    color: '#9CA3AF',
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
    color: '#EF4444',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  // Exam Card Styles
  examCard: {
    backgroundColor: '#FFFFFF',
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
    backgroundColor: '#F3E8FF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#E9D5FF',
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
    color: '#1E293B',
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  examDescription: {
    fontSize: 14,
    color: '#64748B',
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
    backgroundColor: '#FFFFFF',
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
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#A7F3D0',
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
    color: '#1E293B',
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  noteDescription: {
    fontSize: 14,
    color: '#64748B',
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
    color: '#64748B',
    marginTop: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#94A3B8',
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
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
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
    color: '#1E293B',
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
    color: '#64748B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  groupBadgeContainer: {
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  groupBadgeText: {
    flex: 1,
    fontSize: 14,
    color: '#1E293B',
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
});
