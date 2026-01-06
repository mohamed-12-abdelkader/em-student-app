import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import storage from '@/utils/storage';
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
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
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
      const token = await storage.getItem('token');
      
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
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.loadingCard, { backgroundColor: colors.primary, shadowColor: colors.primary }]}>
          <View style={[styles.loadingIconContainer, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(255, 255, 255, 0.25)' }]}>
            <MaterialIcons name="schedule" size={48} color="#FFFFFF" />
          </View>
          <Text style={styles.loadingTitle}>جاري تحميل المحاضرات</Text>
          <Text style={styles.loadingSubtitle}>نضبط جدولك التعليمي...</Text>
          <ActivityIndicator size="large" color="#FFFFFF" style={styles.loadingSpinner} />
        </View>
        {/* Skeleton Loaders */}
        {Array.from({ length: 2 }).map((_, index) => (
          <View key={index} style={[styles.skeletonCard, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
            <View style={styles.skeletonHeader}>
              <View style={[styles.skeletonBadge, { backgroundColor: colors.surfaceVariant }]} />
              <View style={[styles.skeletonTitle, { backgroundColor: colors.surfaceVariant }]} />
            </View>
            <View style={[styles.skeletonProgress, { backgroundColor: colors.surfaceVariant }]} />
          </View>
        ))}
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.errorContainer, { backgroundColor: colors.background }]}>
        <MaterialIcons name="error-outline" size={64} color={colors.error} />
        <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
        <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={fetchLectures}>
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Modern Header with Gradient */}
      <View style={[styles.headerWrapper, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
        <View style={[styles.headerGradient, { backgroundColor: colors.primary }]}>
          <View style={styles.headerContent}>
            <View style={styles.headerTop}>
              <View style={[styles.headerIconWrapper, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(255, 255, 255, 0.2)' }]}>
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
          <Text style={[styles.sectionTitle, { color: colors.text }]}>📊 نظرة سريعة</Text>
          <View style={styles.statsGrid}>
            <View style={[
              styles.statCard, 
              { 
                backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EFF6FF', 
                borderColor: colors.primary,
                shadowColor: colors.shadow
              }
            ]}>
              <View style={[styles.statIconWrapper, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
                <MaterialIcons name="menu-book" size={28} color={colors.primary} />
              </View>
              <Text style={[styles.statValue, { color: colors.text }]}>{totalCourses}</Text>
              <Text style={[styles.statLabel, { color: colors.secondary }]}>كورس</Text>
            </View>
            <View style={[
              styles.statCard, 
              { 
                backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#F5F3FF', 
                borderColor: colors.tint,
                shadowColor: colors.shadow
              }
            ]}>
              <View style={[styles.statIconWrapper, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
                <MaterialIcons name="schedule" size={28} color={colors.tint} />
              </View>
              <Text style={[styles.statValue, { color: colors.text }]}>{totalLectures}</Text>
              <Text style={[styles.statLabel, { color: colors.secondary }]}>محاضرة</Text>
            </View>
            <View style={[
              styles.statCard, 
              { 
                backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#ECFDF5', 
                borderColor: colors.success,
                shadowColor: colors.shadow
              }
            ]}>
              <View style={[styles.statIconWrapper, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
                <MaterialIcons name="check-circle" size={28} color={colors.success} />
              </View>
              <Text style={[styles.statValue, { color: colors.text }]}>{totalWatchedVideos}</Text>
              <Text style={[styles.statLabel, { color: colors.secondary }]}>تمت مشاهدتها</Text>
            </View>
            {totalPendingVideos > 0 ? (
              <View style={[
                styles.statCard, 
                { 
                  backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FFFBEB', 
                  borderColor: colors.warning,
                  shadowColor: colors.shadow
                }
              ]}>
                <View style={[styles.statIconWrapper, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
                  <MaterialIcons name="warning" size={28} color={colors.warning} />
                </View>
                <Text style={[styles.statValue, { color: colors.text }]}>{totalPendingVideos}</Text>
                <Text style={[styles.statLabel, { color: colors.secondary }]}>متراكمة</Text>
              </View>
            ) : (
              <View style={[
                styles.statCard, 
                { 
                  backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#ECFDF5', 
                  borderColor: colors.success,
                  shadowColor: colors.shadow
                }
              ]}>
                <View style={[styles.statIconWrapper, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
                  <MaterialIcons name="emoji-events" size={28} color={colors.success} />
                </View>
                <Text style={[styles.statValue, { color: colors.text }]}>0</Text>
                <Text style={[styles.statLabel, { color: colors.secondary }]}>لا توجد متراكمة</Text>
              </View>
            )}
          </View>
        </View>

        {/* Modern Tabs */}
        {lectures.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={[styles.emptyIconContainer, { backgroundColor: colors.primary, shadowColor: colors.primary }]}>
              <MaterialIcons name="schedule" size={100} color="#FFFFFF" />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد محاضرات متاحة</Text>
            <Text style={[styles.emptyText, { color: colors.secondary }]}>
              لم يتم العثور على أي محاضرات في جدولك. تأكد من الاشتراك في الكورسات أولاً.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.tabsSection}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>📚 المحاضرات</Text>
              <View style={styles.tabsContainer}>
                <TouchableOpacity
                  style={[
                    styles.tabButton, 
                    { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, shadowColor: colors.shadow },
                    activeTab === 'pending' && { backgroundColor: colors.warning, borderColor: colors.warning, shadowColor: colors.warning }
                  ]}
                  onPress={() => setActiveTab('pending')}
                >
                  <MaterialIcons 
                    name="warning" 
                    size={20} 
                    color={activeTab === 'pending' ? '#FFFFFF' : colors.warning} 
                  />
                  <Text style={[
                    styles.tabButtonText, 
                    { color: colors.secondary },
                    activeTab === 'pending' && styles.tabButtonTextActive
                  ]}>
                    المتراكمة
                  </Text>
                  {pendingLectures.length > 0 && (
                    <View style={[
                      styles.tabBadge, 
                      { backgroundColor: colors.surfaceVariant },
                      activeTab === 'pending' && { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(255, 255, 255, 0.3)' }
                    ]}>
                      <Text style={[
                        styles.tabBadgeText, 
                        { color: colors.secondary },
                        activeTab === 'pending' && styles.tabBadgeTextActive
                      ]}>
                        {pendingLectures.length}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.tabButton, 
                    { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, shadowColor: colors.shadow },
                    activeTab === 'completed' && { backgroundColor: colors.success, borderColor: colors.success, shadowColor: colors.success }
                  ]}
                  onPress={() => setActiveTab('completed')}
                >
                  <MaterialIcons 
                    name="check-circle" 
                    size={20} 
                    color={activeTab === 'completed' ? '#FFFFFF' : colors.success} 
                  />
                  <Text style={[
                    styles.tabButtonText, 
                    { color: colors.secondary },
                    activeTab === 'completed' && styles.tabButtonTextActive
                  ]}>
                    المكتملة
                  </Text>
                  {completedLectures.length > 0 && (
                    <View style={[
                      styles.tabBadge, 
                      { backgroundColor: colors.surfaceVariant },
                      activeTab === 'completed' && { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(255, 255, 255, 0.3)' }
                    ]}>
                      <Text style={[
                        styles.tabBadgeText, 
                        { color: colors.secondary },
                        activeTab === 'completed' && styles.tabBadgeTextActive
                      ]}>
                        {completedLectures.length}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.tabButton, 
                    { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, shadowColor: colors.shadow },
                    activeTab === 'all' && { backgroundColor: colors.primary, borderColor: colors.primary, shadowColor: colors.primary }
                  ]}
                  onPress={() => setActiveTab('all')}
                >
                  <MaterialIcons 
                    name="list" 
                    size={20} 
                    color={activeTab === 'all' ? '#FFFFFF' : colors.primary} 
                  />
                  <Text style={[
                    styles.tabButtonText, 
                    { color: colors.secondary },
                    activeTab === 'all' && styles.tabButtonTextActive
                  ]}>
                    الكل
                  </Text>
                  <View style={[
                    styles.tabBadge, 
                    { backgroundColor: colors.surfaceVariant },
                    activeTab === 'all' && { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(255, 255, 255, 0.3)' }
                  ]}>
                    <Text style={[
                      styles.tabBadgeText, 
                      { color: colors.secondary },
                      activeTab === 'all' && styles.tabBadgeTextActive
                    ]}>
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
                  <View style={[styles.emptyTabIcon, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD', shadowColor: colors.primary }]}>
                    <MaterialIcons 
                      name={activeTab === 'pending' ? 'emoji-events' : 'rocket-launch'} 
                      size={80} 
                      color={activeTab === 'pending' ? colors.success : colors.primary} 
                    />
                  </View>
                  <Text style={[styles.emptyTabTitle, { color: colors.text }]}>
                    {activeTab === 'pending' 
                      ? '🎉 ممتاز! لا توجد محاضرات متراكمة'
                      : '🚀 ابدأ رحلتك التعليمية الآن!'}
                  </Text>
                  <Text style={[styles.emptyTabText, { color: colors.secondary }]}>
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
                    colorScheme={colorScheme}
                    colors={colors}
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
  colorScheme: 'light' | 'dark';
  colors: any;
}

function LectureCard({ lecture, expanded, onToggle, getYouTubeThumbnail, onVideoPress, colorScheme, colors }: LectureCardProps) {
  const remaining = lecture.statistics?.remaining_videos || 0;
  const watchPercentage = lecture.statistics?.watch_percentage || 0;
  const isPending = remaining > 0 || watchPercentage < 100;

  return (
    <View style={[
      styles.lectureCard, 
      { 
        backgroundColor: isPending 
          ? (colorScheme === 'dark' ? colors.surfaceVariant : '#FFFBEB')
          : (colorScheme === 'dark' ? colors.surfaceVariant : '#ECFDF5'),
        borderLeftColor: isPending ? colors.warning : colors.success,
        shadowColor: colors.shadow
      }
    ]}>
      <View style={styles.lectureCardContent}>
        {/* Header */}
        <View style={styles.lectureHeader}>
          <View style={styles.lectureHeaderLeft}>
            <View style={styles.lectureBadges}>
              <View style={[styles.badge, { backgroundColor: colors.surfaceVariant }]}>
                <Text style={[styles.badgeText, { color: colors.primary }]}>#{lecture.position}</Text>
              </View>
              {isPending ? (
                <View style={[styles.badge, { backgroundColor: colors.warning }]}>
                  <MaterialIcons name="warning" size={12} color="#FFFFFF" />
                  <Text style={[styles.badgeText, styles.badgeTextWhite]}>متراكمة</Text>
                </View>
              ) : (
                <View style={[styles.badge, { backgroundColor: colors.success }]}>
                  <MaterialIcons name="check-circle" size={12} color="#FFFFFF" />
                  <Text style={[styles.badgeText, styles.badgeTextWhite]}>مكتملة</Text>
                </View>
              )}
              {isPending && remaining > 0 && (
                <View style={[styles.badge, { backgroundColor: colors.error }]}>
                  <Text style={[styles.badgeText, styles.badgeTextWhite]}>{remaining} متبقي</Text>
                </View>
              )}
            </View>
            <Text style={[styles.lectureTitle, { color: colors.text }]}>{lecture.title}</Text>
          </View>
          <TouchableOpacity style={styles.expandButton} onPress={onToggle}>
            <MaterialIcons 
              name={expanded ? 'expand-less' : 'expand-more'} 
              size={24} 
              color={colors.primary} 
            />
            <Text style={[styles.expandButtonText, { color: colors.primary }]}>{expanded ? 'إخفاء' : 'تفاصيل'}</Text>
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
              <Text style={[styles.lectureInfoLabel, { color: colors.secondary }]}>الكورس</Text>
              <Text style={[styles.lectureInfoValue, { color: colors.text }]} numberOfLines={1}>
                {lecture.course?.title || 'غير محدد'}
              </Text>
            </View>
          </View>
          <View style={styles.lectureInfoItem}>
            <View style={[styles.teacherAvatar, { backgroundColor: colors.success }]}>
              <Text style={styles.teacherAvatarText}>
                {lecture.teacher?.name?.[0] || '?'}
              </Text>
            </View>
            <View style={styles.lectureInfoText}>
              <Text style={[styles.lectureInfoLabel, { color: colors.secondary }]}>المحاضر</Text>
              <Text style={[styles.lectureInfoValue, { color: colors.text }]} numberOfLines={1}>
                {lecture.teacher?.name || 'غير محدد'}
              </Text>
            </View>
          </View>
        </View>

        {/* Progress */}
        <View style={styles.progressContainer}>
          <View style={styles.progressHeader}>
            <Text style={[styles.progressLabel, { color: colors.secondary }]}>التقدم</Text>
            <View style={styles.progressStats}>
              <Text style={[styles.progressStat, { color: colors.success }]}>
                {lecture.statistics?.watched_videos || 0} تمت
              </Text>
              <Text style={[styles.progressStat, { color: isPending ? colors.warning : colors.secondary }]}>
                {remaining} متبقي
              </Text>
            </View>
          </View>
          <View style={[styles.progressBar, { backgroundColor: colors.surfaceVariant }]}>
            <View 
              style={[
                styles.progressBarFill, 
                { 
                  width: `${watchPercentage}%`,
                  backgroundColor: isPending ? colors.warning : colors.success
                }
              ]} 
            />
          </View>
        </View>

        {/* Videos - Collapsible */}
        {expanded && (
          <View style={[styles.videosContainer, { borderTopColor: colors.cardBorder }]}>
            <Text style={[styles.videosTitle, { color: colors.text }]}>
              الفيديوهات ({lecture.videos?.length || 0})
            </Text>
            {lecture.videos && lecture.videos.length > 0 ? (
              <View style={styles.videosGrid}>
                {lecture.videos.map((video) => (
                  <TouchableOpacity
                    key={video.id}
                    style={[
                      styles.videoCard,
                      { 
                        backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#F8FAFC',
                        borderColor: video.is_watched ? colors.success : colors.warning,
                        shadowColor: video.is_watched ? colors.success : colors.warning
                      },
                      video.is_watched && { 
                        borderColor: colors.success,
                        backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#ECFDF5',
                        shadowColor: colors.success
                      }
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
                        <View style={[styles.videoWatchedBadge, { backgroundColor: colors.cardBackground }]}>
                          <MaterialIcons name="check-circle" size={18} color={colors.success} />
                        </View>
                      )}
                    </View>
                    <View style={styles.videoInfo}>
                      <Text style={[styles.videoTitle, { color: colors.text }]} numberOfLines={2}>
                        {video.title}
                      </Text>
                      {!video.is_watched && (
                        <View style={[styles.videoPendingBadge, { backgroundColor: colors.warning }]}>
                          <Text style={styles.videoPendingBadgeText}>لم يتم المشاهدة</Text>
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <Text style={[styles.noVideosText, { color: colors.secondary }]}>لا توجد فيديوهات متاحة</Text>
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
  },
  headerWrapper: {
    paddingBottom: 0,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  headerGradient: {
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
    justifyContent: 'center',
    alignItems: 'center',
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
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 2,
  },
  statIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statValue: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 4,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  statLabel: {
    fontSize: 13,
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
    borderWidth: 2,
    gap: 8,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  tabButtonTextActive: {
    color: '#FFFFFF',
  },
  tabBadge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 28,
    alignItems: 'center',
  },
  tabBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  tabBadgeTextActive: {
    color: '#FFFFFF',
  },
  lecturesSection: {
    paddingHorizontal: 20,
    gap: 16,
  },
  lectureCard: {
    borderRadius: 24,
    marginBottom: 16,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
    borderLeftWidth: 6,
    overflow: 'hidden',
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  badgeTextWhite: {
    color: '#FFFFFF',
  },
  lectureTitle: {
    fontSize: 19,
    fontWeight: 'bold',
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
    fontFamily: Fonts?.arabic || undefined,
  },
  lectureInfoValue: {
    fontSize: 13,
    fontWeight: '600',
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
    fontFamily: Fonts?.arabic || undefined,
  },
  progressStats: {
    flexDirection: 'row-reverse',
    gap: 12,
  },
  progressStat: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  progressBar: {
    height: 10,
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
  },
  videosTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 12,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  videosGrid: {
    gap: 12,
  },
  videoCard: {
    flexDirection: 'row-reverse',
    borderRadius: 16,
    padding: 14,
    borderWidth: 2,
    gap: 14,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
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
    marginBottom: 6,
    fontFamily: Fonts?.arabicSemiBold || undefined,
    lineHeight: 20,
  },
  videoPendingBadge: {
    alignSelf: 'flex-start',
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
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyText: {
    fontSize: 16,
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
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  emptyTabTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyTabText: {
    fontSize: 15,
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 22,
    fontFamily: Fonts?.arabic || undefined,
  },
  loadingContainer: {
    flex: 1,
    paddingTop: 20,
  },
  loadingCard: {
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    marginBottom: 24,
    marginHorizontal: 20,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  loadingIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 24,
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
    borderRadius: 20,
    padding: 20,
    marginHorizontal: 20,
    marginBottom: 16,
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
  },
  skeletonTitle: {
    flex: 1,
    height: 20,
    borderRadius: 10,
  },
  skeletonProgress: {
    height: 8,
    borderRadius: 4,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    marginTop: 16,
    fontSize: 18,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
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

