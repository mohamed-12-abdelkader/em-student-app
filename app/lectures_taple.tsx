import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';

interface Video {
  id: number;
  title: string;
  video_url: string;
  is_watched: boolean;
}

interface Statistics {
  watched_videos: number;
  remaining_videos: number;
  watch_percentage: number;
}

interface Lecture {
  id: number;
  title: string;
  position: number;
  course?: {
    id: number;
    title: string;
    avatar?: string;
  };
  teacher?: {
    id: number;
    name: string;
    avatar?: string;
  };
  videos?: Video[];
  statistics?: Statistics;
}

export default function LecturesTable() {
  const router = useRouter();
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedLectures, setExpandedLectures] = useState<Record<number, boolean>>({});
  const [activeTab, setActiveTab] = useState<'pending' | 'completed' | 'all'>('pending');
  const [totalLectures, setTotalLectures] = useState(0);
  const [totalCourses, setTotalCourses] = useState(0);

  useEffect(() => {
    fetchLectures();
  }, []);

  const fetchLectures = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await AsyncStorage.getItem('token');
      
      const response = await baseUrl.get('/api/student/my-lectures', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      if (response.data?.success) {
        setLectures(response.data.lectures || []);
        setTotalLectures(response.data.total_lectures || 0);
        setTotalCourses(response.data.total_courses || 0);
      } else {
        setLectures([]);
      }
    } catch (err: any) {
      console.error('Error fetching lectures:', err);
      setError('حدث خطأ في تحميل المحاضرات');
      setLectures([]);
    } finally {
      setLoading(false);
    }
  };

  const toggleLecture = (lectureId: number) => {
    setExpandedLectures(prev => ({
      ...prev,
      [lectureId]: !prev[lectureId]
    }));
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  const getYouTubeThumbnail = (url: string) => {
    if (!url) return '';
    const videoId = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/)?.[1];
    return videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : '';
  };

  // Filter lectures
  const completedLectures = lectures.filter(lecture => {
    const remaining = lecture.statistics?.remaining_videos || 0;
    const watchPercentage = lecture.statistics?.watch_percentage || 0;
    return remaining === 0 && watchPercentage === 100;
  });

  const pendingLectures = lectures.filter(lecture => {
    const remaining = lecture.statistics?.remaining_videos || 0;
    const watchPercentage = lecture.statistics?.watch_percentage || 0;
    return remaining > 0 || watchPercentage < 100;
  });

  const sortedPendingLectures = [...pendingLectures].sort((a, b) => {
    const remainingA = a.statistics?.remaining_videos || 0;
    const remainingB = b.statistics?.remaining_videos || 0;
    return remainingB - remainingA;
  });

  // Calculate statistics
  const totalPendingVideos = pendingLectures.reduce((sum, lecture) => 
    sum + (lecture.statistics?.remaining_videos || 0), 0
  );

  const totalWatchedVideos = lectures.reduce((sum, lecture) => 
    sum + (lecture.statistics?.watched_videos || 0), 0
  );

  const getDisplayLectures = () => {
    switch (activeTab) {
      case 'pending':
        return sortedPendingLectures;
      case 'completed':
        return completedLectures;
      default:
        return lectures;
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.loadingCard}>
          <View style={styles.loadingIconContainer}>
            <MaterialIcons name="schedule" size={48} color="#FFFFFF" />
          </View>
          <Text style={styles.loadingTitle}>جاري تحميل المحاضرات</Text>
          <Text style={styles.loadingSubtitle}>نضبط جدولك التعليمي...</Text>
          <ActivityIndicator size="large" color="#FFFFFF" style={styles.loadingSpinner} />
        </View>
        {/* Skeleton Loaders */}
        {Array.from({ length: 2 }).map((_, index) => (
          <View key={index} style={styles.skeletonCard}>
            <View style={styles.skeletonHeader}>
              <View style={styles.skeletonBadge} />
              <View style={styles.skeletonTitle} />
            </View>
            <View style={styles.skeletonProgress} />
          </View>
        ))}
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <MaterialIcons name="error-outline" size={64} color="#F44336" />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchLectures}>
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Modern Header with Gradient */}
      <View style={styles.headerWrapper}>
        <View style={styles.headerGradient}>
          <View style={styles.headerContent}>
            <View style={styles.headerTop}>
              <View style={styles.headerIconWrapper}>
                <MaterialIcons name="schedule" size={36} color="#FFFFFF" />
              </View>
              <View style={styles.headerTextWrapper}>
                <Text style={styles.headerTitle}>جدول المحاضرات</Text>
                <Text style={styles.headerSubtitle}>تابع تقدمك التعليمي خطوة بخطوة</Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      <ScrollView 
        style={styles.scrollView} 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Modern Stats Cards */}
        <View style={styles.statsSection}>
          <Text style={styles.sectionTitle}>📊 نظرة سريعة</Text>
          <View style={styles.statsGrid}>
            <View style={[styles.statCard, styles.statCardPrimary]}>
              <View style={styles.statIconWrapper}>
                <MaterialIcons name="menu-book" size={28} color="#3B82F6" />
              </View>
              <Text style={styles.statValue}>{totalCourses}</Text>
              <Text style={styles.statLabel}>كورس</Text>
            </View>
            <View style={[styles.statCard, styles.statCardPurple]}>
              <View style={styles.statIconWrapper}>
                <MaterialIcons name="schedule" size={28} color="#9333EA" />
              </View>
              <Text style={styles.statValue}>{totalLectures}</Text>
              <Text style={styles.statLabel}>محاضرة</Text>
            </View>
            <View style={[styles.statCard, styles.statCardSuccess]}>
              <View style={styles.statIconWrapper}>
                <MaterialIcons name="check-circle" size={28} color="#10B981" />
              </View>
              <Text style={styles.statValue}>{totalWatchedVideos}</Text>
              <Text style={styles.statLabel}>تمت مشاهدتها</Text>
            </View>
            {totalPendingVideos > 0 ? (
              <View style={[styles.statCard, styles.statCardWarning]}>
                <View style={styles.statIconWrapper}>
                  <MaterialIcons name="warning" size={28} color="#F59E0B" />
                </View>
                <Text style={styles.statValue}>{totalPendingVideos}</Text>
                <Text style={styles.statLabel}>متراكمة</Text>
              </View>
            ) : (
              <View style={[styles.statCard, styles.statCardSuccess]}>
                <View style={styles.statIconWrapper}>
                  <MaterialIcons name="emoji-events" size={28} color="#10B981" />
                </View>
                <Text style={styles.statValue}>0</Text>
                <Text style={styles.statLabel}>لا توجد متراكمة</Text>
              </View>
            )}
          </View>
        </View>

        {/* Modern Tabs */}
        {lectures.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconContainer}>
              <MaterialIcons name="schedule" size={100} color="#3B82F6" />
            </View>
            <Text style={styles.emptyTitle}>لا توجد محاضرات متاحة</Text>
            <Text style={styles.emptyText}>
              لم يتم العثور على أي محاضرات في جدولك. تأكد من الاشتراك في الكورسات أولاً.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.tabsSection}>
              <Text style={styles.sectionTitle}>📚 المحاضرات</Text>
              <View style={styles.tabsContainer}>
                <TouchableOpacity
                  style={[styles.tabButton, activeTab === 'pending' && styles.tabButtonActive]}
                  onPress={() => setActiveTab('pending')}
                >
                  <MaterialIcons 
                    name="warning" 
                    size={20} 
                    color={activeTab === 'pending' ? '#FFFFFF' : '#F59E0B'} 
                  />
                  <Text style={[styles.tabButtonText, activeTab === 'pending' && styles.tabButtonTextActive]}>
                    المتراكمة
                  </Text>
                  {pendingLectures.length > 0 && (
                    <View style={[styles.tabBadge, activeTab === 'pending' && styles.tabBadgeActive]}>
                      <Text style={[styles.tabBadgeText, activeTab === 'pending' && styles.tabBadgeTextActive]}>
                        {pendingLectures.length}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.tabButton, activeTab === 'completed' && styles.tabButtonActiveCompleted]}
                  onPress={() => setActiveTab('completed')}
                >
                  <MaterialIcons 
                    name="check-circle" 
                    size={20} 
                    color={activeTab === 'completed' ? '#FFFFFF' : '#10B981'} 
                  />
                  <Text style={[styles.tabButtonText, activeTab === 'completed' && styles.tabButtonTextActive]}>
                    المكتملة
                  </Text>
                  {completedLectures.length > 0 && (
                    <View style={[styles.tabBadge, activeTab === 'completed' && styles.tabBadgeActiveCompleted]}>
                      <Text style={[styles.tabBadgeText, activeTab === 'completed' && styles.tabBadgeTextActive]}>
                        {completedLectures.length}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.tabButton, activeTab === 'all' && styles.tabButtonActiveAll]}
                  onPress={() => setActiveTab('all')}
                >
                  <MaterialIcons 
                    name="list" 
                    size={20} 
                    color={activeTab === 'all' ? '#FFFFFF' : '#3B82F6'} 
                  />
                  <Text style={[styles.tabButtonText, activeTab === 'all' && styles.tabButtonTextActive]}>
                    الكل
                  </Text>
                  <View style={[styles.tabBadge, activeTab === 'all' && styles.tabBadgeActiveAll]}>
                    <Text style={[styles.tabBadgeText, activeTab === 'all' && styles.tabBadgeTextActive]}>
                      {lectures.length}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            {/* Lectures List */}
            <View style={styles.lecturesSection}>
              {getDisplayLectures().length === 0 ? (
                <View style={styles.emptyTabState}>
                  <View style={styles.emptyTabIcon}>
                    <MaterialIcons 
                      name={activeTab === 'pending' ? 'emoji-events' : 'rocket-launch'} 
                      size={80} 
                      color={activeTab === 'pending' ? '#10B981' : '#3B82F6'} 
                    />
                  </View>
                  <Text style={styles.emptyTabTitle}>
                    {activeTab === 'pending' 
                      ? '🎉 ممتاز! لا توجد محاضرات متراكمة'
                      : '🚀 ابدأ رحلتك التعليمية الآن!'}
                  </Text>
                  <Text style={styles.emptyTabText}>
                    {activeTab === 'pending'
                      ? 'رائع! لقد أكملت جميع محاضراتك بنجاح. استمر في التقدم وواصل التعلم!'
                      : 'لم تكمل أي محاضرة بعد. ابدأ بمشاهدة المحاضرات المتراكمة لتحقيق تقدم رائع!'}
                  </Text>
                </View>
              ) : (
                getDisplayLectures().map((lecture) => (
                  <LectureCard
                    key={lecture.id}
                    lecture={lecture}
                    expanded={expandedLectures[lecture.id] || false}
                    onToggle={() => toggleLecture(lecture.id)}
                    getYouTubeThumbnail={getYouTubeThumbnail}
                    onVideoPress={(videoId) => router.push(`/video/${videoId}` as never)}
                  />
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

interface LectureCardProps {
  lecture: Lecture;
  expanded: boolean;
  onToggle: () => void;
  getYouTubeThumbnail: (url: string) => string;
  onVideoPress: (videoId: number) => void;
}

function LectureCard({ lecture, expanded, onToggle, getYouTubeThumbnail, onVideoPress }: LectureCardProps) {
  const remaining = lecture.statistics?.remaining_videos || 0;
  const watchPercentage = lecture.statistics?.watch_percentage || 0;
  const isPending = remaining > 0 || watchPercentage < 100;

  return (
    <View style={[styles.lectureCard, isPending ? styles.lectureCardPending : styles.lectureCardCompleted]}>
      <View style={styles.lectureCardContent}>
        {/* Header */}
        <View style={styles.lectureHeader}>
          <View style={styles.lectureHeaderLeft}>
            <View style={styles.lectureBadges}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>#{lecture.position}</Text>
              </View>
              {isPending ? (
                <View style={[styles.badge, styles.badgeOrange]}>
                  <MaterialIcons name="warning" size={12} color="#FFFFFF" />
                  <Text style={[styles.badgeText, styles.badgeTextWhite]}>متراكمة</Text>
                </View>
              ) : (
                <View style={[styles.badge, styles.badgeGreen]}>
                  <MaterialIcons name="check-circle" size={12} color="#FFFFFF" />
                  <Text style={[styles.badgeText, styles.badgeTextWhite]}>مكتملة</Text>
                </View>
              )}
              {isPending && remaining > 0 && (
                <View style={[styles.badge, styles.badgeRed]}>
                  <Text style={[styles.badgeText, styles.badgeTextWhite]}>{remaining} متبقي</Text>
                </View>
              )}
            </View>
            <Text style={styles.lectureTitle}>{lecture.title}</Text>
          </View>
          <TouchableOpacity style={styles.expandButton} onPress={onToggle}>
            <MaterialIcons 
              name={expanded ? 'expand-less' : 'expand-more'} 
              size={24} 
              color="#3B82F6" 
            />
            <Text style={styles.expandButtonText}>{expanded ? 'إخفاء' : 'تفاصيل'}</Text>
          </TouchableOpacity>
        </View>

        {/* Course & Teacher */}
        <View style={styles.lectureInfo}>
          <View style={styles.lectureInfoItem}>
            <Image
              source={{ uri: lecture.course?.avatar || 'https://via.placeholder.com/40' }}
              style={styles.courseImage}
              contentFit="cover"
            />
            <View style={styles.lectureInfoText}>
              <Text style={styles.lectureInfoLabel}>الكورس</Text>
              <Text style={styles.lectureInfoValue} numberOfLines={1}>
                {lecture.course?.title || 'غير محدد'}
              </Text>
            </View>
          </View>
          <View style={styles.lectureInfoItem}>
            <View style={styles.teacherAvatar}>
              <Text style={styles.teacherAvatarText}>
                {lecture.teacher?.name?.[0] || '?'}
              </Text>
            </View>
            <View style={styles.lectureInfoText}>
              <Text style={styles.lectureInfoLabel}>المحاضر</Text>
              <Text style={styles.lectureInfoValue} numberOfLines={1}>
                {lecture.teacher?.name || 'غير محدد'}
              </Text>
            </View>
          </View>
        </View>

        {/* Progress */}
        <View style={styles.progressContainer}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel}>التقدم</Text>
            <View style={styles.progressStats}>
              <Text style={styles.progressStatGreen}>
                {lecture.statistics?.watched_videos || 0} تمت
              </Text>
              <Text style={[styles.progressStat, isPending && styles.progressStatOrange]}>
                {remaining} متبقي
              </Text>
            </View>
          </View>
          <View style={styles.progressBar}>
            <View 
              style={[
                styles.progressBarFill, 
                { 
                  width: `${watchPercentage}%`,
                  backgroundColor: isPending ? '#F59E0B' : '#10B981'
                }
              ]} 
            />
          </View>
        </View>

        {/* Videos - Collapsible */}
        {expanded && (
          <View style={styles.videosContainer}>
            <Text style={styles.videosTitle}>
              الفيديوهات ({lecture.videos?.length || 0})
            </Text>
            {lecture.videos && lecture.videos.length > 0 ? (
              <View style={styles.videosGrid}>
                {lecture.videos.map((video) => (
                  <TouchableOpacity
                    key={video.id}
                    style={[
                      styles.videoCard,
                      video.is_watched && styles.videoCardWatched
                    ]}
                    onPress={() => onVideoPress(video.id)}
                  >
                    <View style={styles.videoThumbnailContainer}>
                      <Image
                        source={{ uri: getYouTubeThumbnail(video.video_url) }}
                        style={styles.videoThumbnail}
                        contentFit="cover"
                      />
                      <View style={styles.videoPlayButton}>
                        <MaterialIcons name="play-arrow" size={24} color="#FFFFFF" />
                      </View>
                      {video.is_watched && (
                        <View style={styles.videoWatchedBadge}>
                          <MaterialIcons name="check-circle" size={18} color="#10B981" />
                        </View>
                      )}
                    </View>
                    <View style={styles.videoInfo}>
                      <Text style={styles.videoTitle} numberOfLines={2}>
                        {video.title}
                      </Text>
                      {!video.is_watched && (
                        <View style={styles.videoPendingBadge}>
                          <Text style={styles.videoPendingBadgeText}>لم يتم المشاهدة</Text>
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <Text style={styles.noVideosText}>لا توجد فيديوهات متاحة</Text>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  headerWrapper: {
    backgroundColor: '#FFFFFF',
    paddingBottom: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  headerGradient: {
    backgroundColor: '#3B82F6',
    paddingTop: 20,
    paddingBottom: 32,
    paddingHorizontal: 20,
  },
  headerContent: {
    maxWidth: '100%',
  },
  headerTop: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 16,
  },
  headerIconWrapper: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  headerTextWrapper: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.15)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.95)',
    fontFamily: Fonts?.arabic || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 16,
    fontFamily: Fonts?.arabicBold || undefined,
    paddingHorizontal: 20,
  },
  statsSection: {
    marginTop: 24,
    marginBottom: 8,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: '47%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 2,
  },
  statCardPrimary: {
    borderColor: '#DBEAFE',
    backgroundColor: '#EFF6FF',
  },
  statCardPurple: {
    borderColor: '#E9D5FF',
    backgroundColor: '#F5F3FF',
  },
  statCardSuccess: {
    borderColor: '#D1FAE5',
    backgroundColor: '#ECFDF5',
  },
  statCardWarning: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  statIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 4,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  statLabel: {
    fontSize: 13,
    color: '#64748B',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  tabsSection: {
    marginTop: 24,
    marginBottom: 8,
  },
  tabsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 10,
    marginBottom: 20,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  tabButtonActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
    shadowColor: '#F59E0B',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  tabButtonActiveCompleted: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
    shadowColor: '#10B981',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  tabButtonActiveAll: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
    shadowColor: '#3B82F6',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  tabButtonTextActive: {
    color: '#FFFFFF',
  },
  tabBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 28,
    alignItems: 'center',
  },
  tabBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  tabBadgeActiveCompleted: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  tabBadgeActiveAll: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  tabBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#64748B',
  },
  tabBadgeTextActive: {
    color: '#FFFFFF',
  },
  lecturesSection: {
    paddingHorizontal: 20,
    gap: 16,
  },
  lectureCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
    borderLeftWidth: 6,
    overflow: 'hidden',
  },
  lectureCardPending: {
    borderLeftColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  lectureCardCompleted: {
    borderLeftColor: '#10B981',
    backgroundColor: '#ECFDF5',
  },
  lectureCardContent: {
    padding: 20,
  },
  lectureHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  lectureHeaderLeft: {
    flex: 1,
  },
  lectureBadges: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  badge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  badgeOrange: {
    backgroundColor: '#F59E0B',
  },
  badgeGreen: {
    backgroundColor: '#10B981',
  },
  badgeRed: {
    backgroundColor: '#EF4444',
  },
  badgeText: {
    fontSize: 11,
    color: '#3B82F6',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  badgeTextWhite: {
    color: '#FFFFFF',
  },
  lectureTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
    marginTop: 6,
    lineHeight: 26,
  },
  expandButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    padding: 4,
  },
  expandButtonText: {
    fontSize: 12,
    color: '#3B82F6',
    fontFamily: Fonts?.arabic || undefined,
  },
  lectureInfo: {
    flexDirection: 'row-reverse',
    gap: 16,
    marginBottom: 16,
  },
  lectureInfoItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  courseImage: {
    width: 40,
    height: 40,
    borderRadius: 8,
  },
  teacherAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
  },
  teacherAvatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  lectureInfoText: {
    flex: 1,
  },
  lectureInfoLabel: {
    fontSize: 11,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  lectureInfoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  progressContainer: {
    marginBottom: 12,
  },
  progressHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressLabel: {
    fontSize: 12,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  progressStats: {
    flexDirection: 'row-reverse',
    gap: 12,
  },
  progressStat: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  progressStatGreen: {
    color: '#10B981',
  },
  progressStatOrange: {
    color: '#F59E0B',
  },
  progressBar: {
    height: 10,
    backgroundColor: '#E2E8F0',
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 5,
  },
  videosContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  videosTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 12,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  videosGrid: {
    gap: 12,
  },
  videoCard: {
    flexDirection: 'row-reverse',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    borderWidth: 2,
    borderColor: '#F59E0B',
    gap: 14,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  videoCardWatched: {
    borderColor: '#10B981',
    backgroundColor: '#ECFDF5',
    shadowColor: '#10B981',
    opacity: 0.9,
  },
  videoThumbnailContainer: {
    position: 'relative',
    width: 140,
    height: 80,
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  videoThumbnail: {
    width: '100%',
    height: '100%',
  },
  videoPlayButton: {
    position: 'absolute',
    top: 20,
    left: 50,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    borderRadius: 24,
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  videoWatchedBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 2,
  },
  videoInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  videoTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 6,
    fontFamily: Fonts?.arabicSemiBold || undefined,
    lineHeight: 20,
  },
  videoPendingBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  videoPendingBadgeText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontFamily: Fonts?.arabic || undefined,
  },
  noVideosText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    paddingVertical: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  emptyState: {
    paddingVertical: 80,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  emptyIconContainer: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyText: {
    fontSize: 16,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  emptyTabState: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  emptyTabIcon: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  emptyTabTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyTabText: {
    fontSize: 15,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 22,
    fontFamily: Fonts?.arabic || undefined,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: 20,
  },
  loadingCard: {
    backgroundColor: '#3B82F6',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    marginBottom: 24,
    marginHorizontal: 20,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  loadingIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  loadingTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  loadingSubtitle: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  loadingSpinner: {
    marginTop: 8,
  },
  skeletonCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    marginHorizontal: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  skeletonHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  skeletonBadge: {
    width: 60,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  skeletonTitle: {
    flex: 1,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  skeletonProgress: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 20,
  },
  errorText: {
    marginTop: 16,
    fontSize: 18,
    color: '#F44336',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
});

