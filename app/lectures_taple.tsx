import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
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

  const getYouTubeThumbnail = (url: string) => {
    if (!url) return '';
    const videoId = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/)?.[1];
    return videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : '';
  };

  // Helper stats
  const totalWatched = lectures.reduce((sum, l) => sum + (l.statistics?.watched_videos || 0), 0);
  const totalPending = lectures.reduce((sum, l) => sum + (l.statistics?.remaining_videos || 0), 0);

  // --- Components ---

  const StatCard = ({ label, value, icon, gradient }: any) => (
    <View style={[styles.statCard, { backgroundColor: colors.cardBackground }]}>
      <LinearGradient colors={gradient} style={styles.statIconBox}>
        <MaterialIcons name={icon} size={20} color="white" />
      </LinearGradient>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.secondary }]}>{label}</Text>
    </View>
  );

  const LectureTimelineItem = ({ lecture, index, isLast }: any) => {
    const remaining = lecture.statistics?.remaining_videos || 0;
    const watchPercentage = lecture.statistics?.watch_percentage || 0;
    const isCompleted = remaining === 0 && watchPercentage === 100;
    const isPending = !isCompleted;

    const expanded = expandedLectures[lecture.id] || false;
    const statusColor = isCompleted ? '#10B981' : '#F59E0B';

    return (
      <View style={styles.timelineRow}>
        {/* Timeline Line & Dot */}
        <View style={styles.timelineColumn}>
          <View style={[styles.timelineDot, { backgroundColor: statusColor, borderColor: colors.background }]} />
          {!isLast && <View style={[styles.timelineLine, { backgroundColor: colors.cardBorder }]} />}
        </View>

        {/* Content Card */}
        <View style={{ flex: 1, paddingBottom: 24 }}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => toggleLecture(lecture.id)}
            style={[styles.lectureCard, { backgroundColor: colors.cardBackground, borderColor: expanded ? statusColor : 'transparent' }]}
          >
            <View style={styles.lectureHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.lectureTitle, { color: colors.text }]}>{lecture.title}</Text>
                <Text style={[styles.lectureCourse, { color: colors.secondary }]}>
                  {lecture.course?.title} • {lecture.teacher?.name}
                </Text>
              </View>

              {/* Status Badge */}
              <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
                <Text style={[styles.statusText, { color: statusColor }]}>
                  {isCompleted ? 'مكتمل' : `${remaining} متبقي`}
                </Text>
              </View>
            </View>

            {/* Progress Bar */}
            <View style={styles.progressContainer}>
              <View style={[styles.progressBarBg, { backgroundColor: colors.surfaceVariant }]}>
                <View style={[styles.progressBarFill, { width: `${watchPercentage}%`, backgroundColor: statusColor }]} />
              </View>
            </View>

            {/* Expanded Videos */}
            {expanded && (
              <View style={styles.videosList}>
                {lecture.videos?.map((video, idx) => (
                  <TouchableOpacity
                    key={video.id}
                    style={styles.videoItem}
                    onPress={() => router.push(`/video/${video.id}` as never)}
                  >
                    <Image
                      source={{ uri: getYouTubeThumbnail(video.video_url) }}
                      style={styles.videoThumb}
                    />
                    <View style={{ flex: 1, justifyContent: 'center' }}>
                      <Text style={[styles.videoTitle, { color: colors.text }]} numberOfLines={2}>{video.title}</Text>
                    </View>
                    <MaterialIcons
                      name={video.is_watched ? "check-circle" : "play-circle-outline"}
                      size={24}
                      color={video.is_watched ? "#10B981" : colors.primary}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  if (loading) return <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}><ActivityIndicator size="large" color={colors.primary} /></View>;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>

      {/* 1. Header */}
      <View style={[styles.headerContainer, { backgroundColor: colors.cardBackground }]}>
        <LinearGradient
          colors={[colors.primary, '#4F46E5']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={styles.headerGradient}
        >
          <View style={styles.headerContent}>
            <View>
              <Text style={styles.headerTitle}>جدول المحاضرات 📅</Text>
              <Text style={styles.headerSubtitle}>استمر في التقدم، كل محاضرة تقربك خطوة!</Text>
            </View>
          </View>
        </LinearGradient>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* 2. Stats Scroll */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statsScroll}>
          <StatCard label="المحاضرات" value={totalLectures} icon="menu-book" gradient={['#3B82F6', '#2563EB']} />
          <StatCard label="تمت مشاهدتها" value={totalWatched} icon="check-circle" gradient={['#10B981', '#059669']} />
          <StatCard label="قيد الانتظار" value={totalPending} icon="hourglass-empty" gradient={['#F59E0B', '#D97706']} />
        </ScrollView>

        {/* 3. Timeline */}
        <View style={styles.timelineSection}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>مسار التعلم</Text>

          {lectures.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={{ color: colors.secondary }}>لا توجد محاضرات حالياً</Text>
            </View>
          ) : (
            lectures.map((lecture, i) => (
              <LectureTimelineItem
                key={lecture.id}
                lecture={lecture}
                index={i}
                isLast={i === lectures.length - 1}
              />
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1, direction: "ltr"
  },
  headerContainer: {
    height: 140,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
    elevation: 5,
    marginBottom: 20,
  },
  headerGradient: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  headerContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 4,
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  statsScroll: {
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    width: 130,
    padding: 14,
    borderRadius: 16,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  statIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  statValue: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 11,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginHorizontal: 24,
    marginBottom: 16,
    textAlign: 'right',
  },
  timelineSection: {
    paddingHorizontal: 20,
  },
  timelineRow: {
    flexDirection: 'row-reverse', // RTL
  },
  timelineColumn: {
    width: 40,
    alignItems: 'center',
  },
  timelineDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    zIndex: 10,
    marginTop: 20, // Align with card top
  },
  timelineLine: {
    width: 2,
    flex: 1,
    marginTop: -2, // Connect to dot
    marginBottom: -10, // Extend to next
  },
  lectureCard: {
    borderRadius: 16,
    padding: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 5,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  lectureHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  lectureTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  lectureCourse: {
    fontSize: 12,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  progressContainer: {
    marginTop: 8,
  },
  progressBarBg: {
    height: 4,
    borderRadius: 2,
    width: '100%',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
  },
  videosList: {
    marginTop: 16,
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  videoItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  videoThumb: {
    width: 60,
    height: 40,
    borderRadius: 6,
    backgroundColor: '#ddd',
  },
  videoTitle: {
    fontSize: 13,
    flex: 1,
  },
  emptyState: {
    alignItems: 'center',
    padding: 20,
  }
});
