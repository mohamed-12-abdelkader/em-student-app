import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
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

interface LessonLive {
  id: number;
  title: string;
  start_time?: string;
  end_time?: string;
  is_live?: boolean;
  recording_url?: string;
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
  live_sessions?: LessonLive[];
}

// Helper to check if lesson has content
const lessonHasVideo = (lesson: Lesson): boolean => {
  return lesson.videos && lesson.videos.length > 0;
};

const lessonHasAssignment = (lesson: Lesson): boolean => {
  return lesson.assignments && lesson.assignments.length > 0;
};

const lessonHasLive = (lesson: Lesson): boolean => {
  return lesson.live_sessions && lesson.live_sessions.length > 0;
};

interface Exam {
  id: number;
  title: string;
  description?: string;
  total_grade?: number;
  duration?: number;
  created_at: string;
}

interface Note {
  id: number;
  title: string;
  description?: string;
  file_url?: string;
  created_at: string;
}

interface SubjectResponse {
  item: Subject;
}

interface LessonsResponse {
  success: boolean;
  lessons: Lesson[];
  total: number;
}

interface ExamsResponse {
  exams: Exam[];
  total: number;
}

interface NotesResponse {
  notes: Note[];
  total: number;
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
  const [exams, setExams] = useState<Exam[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [lessonsLoading, setLessonsLoading] = useState(true);
  const [examsLoading, setExamsLoading] = useState(true);
  const [notesLoading, setNotesLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTabs, setActiveTabs] = useState<Record<number, 'video' | 'assignment' | 'live'>>({});
  const [expandedLessons, setExpandedLessons] = useState<Record<number, boolean>>({});
  const [mainTab, setMainTab] = useState<'lessons' | 'exams' | 'notes'>('lessons');
  const [lessonAnimations] = useState<Record<number, Animated.Value>>({});
  const [searchQuery, setSearchQuery] = useState('');

  const fetchSubjectDetails = useCallback(async (showSpinner = true) => {
    if (!subjectId) return;
    
    try {
      if (showSpinner) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      const token = await AsyncStorage.getItem('token');
      const response = await baseUrl.get<SubjectResponse>(
        `/api/package-subjects/${subjectId}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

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

  const fetchLessons = useCallback(async () => {
    if (!subjectId) return;
    
    try {
      setLessonsLoading(true);
      const token = await AsyncStorage.getItem('token');
      const response = await baseUrl.get<LessonsResponse>(
        `/api/subjects/${subjectId}/lessons`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );
      
      if (response.data.success && response.data.lessons) {
        const lessons = response.data.lessons;
        setLessons(lessons);
        
        // Set default active tab for each lesson
        const defaultTabs: Record<number, 'video' | 'assignment' | 'live'> = {};
        lessons.forEach(lesson => {
          if (lessonHasVideo(lesson)) {
            defaultTabs[lesson.id] = 'video';
          } else if (lessonHasAssignment(lesson)) {
            defaultTabs[lesson.id] = 'assignment';
          } else if (lessonHasLive(lesson)) {
            defaultTabs[lesson.id] = 'live';
          }
        });
        setActiveTabs(defaultTabs);
      } else {
        setLessons([]);
      }
    } catch (err: any) {
      console.error('Error fetching lessons:', err);
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل الدروس';
      console.error('Error message:', errorMessage);
      setLessons([]);
    } finally {
      setLessonsLoading(false);
    }
  }, [subjectId]);

  const fetchExams = useCallback(async () => {
    if (!subjectId) return;
    
    try {
      setExamsLoading(true);
      const token = await AsyncStorage.getItem('token');
      // TODO: Replace with actual API endpoint
      // const response = await baseUrl.get<ExamsResponse>(
      //   `/api/packages/subjects/${subjectId}/exams`,
      //   token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      // );
      // setExams(response.data.exams || []);
      
      // Temporary mock data
      setTimeout(() => {
        setExams([
          {
            id: 1,
            title: 'امتحان الفصل الأول',
            description: 'امتحان شامل على الفصل الأول',
            total_grade: 50,
            duration: 60,
            created_at: new Date().toISOString(),
          },
          {
            id: 2,
            title: 'امتحان منتصف الفصل الدراسي',
            description: 'امتحان شامل على النصف الأول من المنهج',
            total_grade: 100,
            duration: 120,
            created_at: new Date().toISOString(),
          },
          {
            id: 3,
            title: 'امتحان نهائي',
            description: 'امتحان شامل على كامل المنهج',
            total_grade: 150,
            duration: 180,
            created_at: new Date().toISOString(),
          },
        ]);
        setExamsLoading(false);
      }, 500);
    } catch (err: any) {
      console.error('Error fetching exams:', err);
      setExams([]);
      setExamsLoading(false);
    }
  }, [subjectId]);

  const fetchNotes = useCallback(async () => {
    if (!subjectId) return;
    
    try {
      setNotesLoading(true);
      const token = await AsyncStorage.getItem('token');
      // TODO: Replace with actual API endpoint
      // const response = await baseUrl.get<NotesResponse>(
      //   `/api/packages/subjects/${subjectId}/notes`,
      //   token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      // );
      // setNotes(response.data.notes || []);
      
      // Temporary mock data
      setTimeout(() => {
        setNotes([
          {
            id: 1,
            title: 'ملخص الفصل الأول',
            description: 'ملخص شامل لجميع مفاهيم الفصل الأول',
            file_url: 'https://example.com/notes/chapter1.pdf',
            created_at: new Date().toISOString(),
          },
          {
            id: 2,
            title: 'مذكرة المراجعة النهائية',
            description: 'مذكرة شاملة للمراجعة قبل الامتحان',
            file_url: 'https://example.com/notes/final-review.pdf',
            created_at: new Date().toISOString(),
          },
          {
            id: 3,
            title: 'قوانين ومعادلات مهمة',
            description: 'جميع القوانين والمعادلات التي تحتاجها',
            file_url: 'https://example.com/notes/formulas.pdf',
            created_at: new Date().toISOString(),
          },
        ]);
        setNotesLoading(false);
      }, 500);
    } catch (err: any) {
      console.error('Error fetching notes:', err);
      setNotes([]);
      setNotesLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    fetchSubjectDetails();
    fetchLessons();
    fetchExams();
    fetchNotes();
  }, [fetchSubjectDetails, fetchLessons, fetchExams, fetchNotes]);

  const onRefresh = useCallback(() => {
    fetchSubjectDetails(false);
    fetchLessons();
    fetchExams();
    fetchNotes();
  }, [fetchSubjectDetails, fetchLessons, fetchExams, fetchNotes]);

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
        <MaterialIcons name="error-outline" size={64} color="#EF4444" />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => fetchSubjectDetails()}>
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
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
            style={[styles.mainTab, mainTab === 'notes' && styles.mainTabActiveNotes]}
            onPress={() => setMainTab('notes')}
          >
            <MaterialIcons 
              name="description" 
              size={20} 
              color={mainTab === 'notes' ? '#FFFFFF' : '#10B981'} 
            />
            <Text style={[styles.mainTabText, mainTab === 'notes' && styles.mainTabTextActive]}>
              المذكرات
            </Text>
            {notes.length > 0 && (
              <View style={[styles.mainTabBadge, mainTab === 'notes' && styles.mainTabBadgeActive]}>
                <Text style={[styles.mainTabBadgeText, mainTab === 'notes' && styles.mainTabBadgeTextActive]}>
                  {notes.length}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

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
                  const activeTab = activeTabs[lesson.id] || (lessonHasVideo(lesson) ? 'video' : lessonHasAssignment(lesson) ? 'assignment' : 'live');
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
                                  // Navigate to video player
                                  // router.push(`/video/${video.id}` as never);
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
                          {exam.duration && (
                            <View style={styles.examMetaItem}>
                              <MaterialIcons name="schedule" size={14} color="#8B5CF6" />
                              <Text style={styles.examMetaText}>{exam.duration} دقيقة</Text>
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

        {mainTab === 'notes' && (
          <View style={styles.section}>
            {notesLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#10B981" />
                <Text style={styles.loadingText}>جاري تحميل المذكرات...</Text>
              </View>
            ) : notes.length > 0 ? (
              <View style={styles.itemsList}>
                {notes.map((note) => (
                  <TouchableOpacity
                    key={note.id}
                    style={styles.noteCard}
                    activeOpacity={0.8}
                    onPress={() => {
                      // Open note file or navigate to note details
                      if (note.file_url) {
                        // Handle file opening
                      }
                    }}
                  >
                    <View style={styles.noteContent}>
                      <View style={styles.noteIconContainer}>
                        <MaterialIcons name="description" size={28} color="#10B981" />
                      </View>
                      <View style={styles.noteInfo}>
                        <Text style={styles.noteTitle} numberOfLines={2}>
                          {note.title}
                        </Text>
                        {note.description && (
                          <Text style={styles.noteDescription} numberOfLines={1}>
                            {note.description}
                          </Text>
                        )}
                      </View>
                      {note.file_url && (
                        <MaterialIcons name="download" size={24} color="#10B981" />
                      )}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="description" size={48} color="#9CA3AF" />
                <Text style={styles.emptyText}>لا توجد مذكرات متاحة</Text>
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
});
