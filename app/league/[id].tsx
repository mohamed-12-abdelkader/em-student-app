import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';

interface LeagueDetails {
  id: number;
  name: string;
  grade_id: number;
  grade_name: string;
  image_url?: string;
  matches_count: number;
  start_date: string;
  end_date: string;
  description?: string;
  price: number | null;
  created_at: string;
  updated_at: string;
}

interface Match {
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

// Simple Tab Type
type TabType = 'overview' | 'matches' | 'leaderboard';

export default function LeagueDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  // Theme
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const isDark = colorScheme === 'dark';

  const [league, setLeague] = useState<LeagueDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);

  // Matches
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [matchesError, setMatchesError] = useState<string | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);

  // Tabs State
  const [activeTab, setActiveTab] = useState<TabType>('matches');

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenWidth(window.width);
    });
    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    if (id) {
      checkUserRole();
      fetchLeagueDetails();
    }
  }, [id]);

  useEffect(() => {
    if (id && league) {
      fetchMatches();
    }
  }, [id, league]);

  const checkUserRole = async () => {
    try {
      const userStr = await storage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        setIsAdmin(user?.role === 'admin' || user?.role === 'teacher');
      }
    } catch (err) {
      console.error('Error checking user role:', err);
    }
  };

  const fetchLeagueDetails = async () => {
    if (!id) return;

    try {
      setLoading(true);
      setError(null);
      const token = await storage.getItem('token');

      const response = await baseUrl.get<LeagueDetails>(`/api/leagues/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      setLeague(response.data);
    } catch (err: any) {
      console.error('Error fetching league details:', err);

      if (err.response?.status === 404) {
        setError('الدوري غير موجود');
      } else if (err.response?.status === 403) {
        setError('غير مصرح لك بالوصول إلى هذا الدوري. يجب أن تكون مشتركاً في الدوري أولاً.');
      } else if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else {
        setError('حدث خطأ في تحميل تفاصيل الدوري');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchMatches = async () => {
    if (!id) return;

    try {
      setMatchesLoading(true);
      setMatchesError(null);
      const token = await storage.getItem('token');

      const response = await baseUrl.get<Match[]>(`/api/leagues/${id}/matches`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      const matchesList = Array.isArray(response.data) ? response.data : [];
      setMatches(matchesList);
    } catch (err: any) {
      console.error('Error fetching matches:', err);

      if (err.response?.status === 403) {
        setMatchesError('غير مصرح لك بعرض المباريات');
      } else if (err.response?.data?.message) {
        setMatchesError(err.response.data.message);
      } else {
        setMatchesError('حدث خطأ في تحميل المباريات');
      }
    } finally {
      setMatchesLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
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

  const formatPrice = (value: number | null) => {
    if (value === null || value === undefined) return 'مجاني';
    return `${value.toLocaleString('ar-EG')} ج.م`;
  };

  const isMatchAvailableNow = (match: Match) => {
    try {
      if (!match.start_date || !match.start_time || !match.end_time) return false;
      const now = new Date();
      const start = new Date(`${match.start_date}T${match.start_time}:00`);
      const end = new Date(`${match.start_date}T${match.end_time}:00`);
      return now >= start && now <= end;
    } catch {
      return false;
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingTitle, { color: colors.text, marginTop: 20 }]}>جاري تحميل البيانات...</Text>
        </View>
      </View>
    );
  }

  if (error || !league) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.cardBackground }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>
        <View style={styles.errorState}>
          <MaterialIcons name="error-outline" size={64} color="#EF4444" />
          <Text style={[styles.errorText, { color: colors.text }]}>{error || 'الدوري غير موجود'}</Text>
          <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={fetchLeagueDetails}>
            <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Render Functions for Tabs
  const renderOverview = () => (
    <ScrollView style={styles.tabContent} contentContainerStyle={styles.tabContentContainer}>
      {/* Description Card */}
      <View style={[styles.infoCard, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
        <Text style={[styles.sectionHeaderTitle, { color: colors.text }]}>عن الدوري</Text>
        <Text style={[styles.descriptionText, { color: colors.secondary }]}>
          {league.description || 'لا يوجد وصف متاح لهذا الدوري.'}
        </Text>
      </View>

      {/* Stats Grid */}
      <View style={styles.statsGrid}>
        <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
          <MaterialIcons name="sports-soccer" size={24} color={colors.primary} />
          <Text style={[styles.statValue, { color: colors.text }]}>{league.matches_count}</Text>
          <Text style={[styles.statLabel, { color: colors.secondary }]}>مباراة</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
          <MaterialIcons name="school" size={24} color="#F59E0B" />
          <Text style={[styles.statValue, { color: colors.text }]}>{league.grade_name}</Text>
          <Text style={[styles.statLabel, { color: colors.secondary }]}>الصف</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
          <MaterialIcons name="calendar-today" size={24} color="#10B981" />
          <Text style={[styles.statValue, { color: colors.text, fontSize: 13 }]}>{formatDate(league.start_date)}</Text>
          <Text style={[styles.statLabel, { color: colors.secondary }]}>البداية</Text>
        </View>
      </View>

      <View style={[styles.infoCard, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow, marginTop: 20 }]}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={[styles.metaLabel, { color: colors.secondary }]}>سعر الاشتراك</Text>
            <Text style={[styles.metaValue, { color: colors.success, fontSize: 18 }]}>{formatPrice(league.price)}</Text>
          </View>
          {isAdmin && (
            <View>
              <Text style={[styles.metaLabel, { color: colors.secondary }]}>الحالة</Text>
              <View style={[styles.statusBadge, { backgroundColor: 'rgba(59, 130, 246, 0.1)' }]}>
                <Text style={[styles.statusBadgeText, { color: colors.primary }]}>نشط حالياً</Text>
              </View>
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );

  const renderMatches = () => (
    <ScrollView style={styles.tabContent} contentContainerStyle={styles.tabContentContainer}>
      {matchesLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : matches.length === 0 ? (
        <View style={styles.emptyState}>
          <MaterialIcons name="sports-soccer" size={64} color={colors.border} />
          <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد مباريات معروضة</Text>
        </View>
      ) : (
        matches.map((match, index) => (
          <MatchCard
            key={match.id}
            match={match}
            isAdmin={isAdmin}
            onPress={() => router.push(`/match/${match.id}` as never)}
            formatDate={formatDate}
            isMatchAvailableNow={isMatchAvailableNow}
            colors={colors}
            isDark={isDark}
            index={index}
          />
        ))
      )}
    </ScrollView>
  );

  const renderLeaderboard = () => (
    <View style={styles.centerContent}>
      <MaterialIcons name="emoji-events" size={80} color={colors.border} />
      <Text style={[styles.emptyText, { color: colors.text }]}>الترتيب قريباً</Text>
      <TouchableOpacity
        style={[styles.primaryButton, { backgroundColor: colors.primary }]}
        onPress={() => router.push(`/league/${id}/leaderboard` as never)}
      >
        <Text style={styles.primaryButtonText}>فتح صفحة الترتيب الكاملة</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>

      {/* Immersive Hero Header */}
      <View style={styles.heroContainer}>
        <Image
          source={{ uri: league.image_url || 'https://via.placeholder.com/800x600/1e293b/ffffff?text=League' }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
        <LinearGradient
          colors={['transparent', colors.background]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
        <View style={styles.heroHeaderOverlay}>
          <TouchableOpacity
            style={[styles.backButtonGlass, { backgroundColor: isDark ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.8)' }]}
            onPress={() => router.back()}
          >
            <MaterialIcons name="arrow-forward" size={24} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.heroContent}>
            <Text style={[styles.heroTitle, { color: colors.text }]}>{league.name}</Text>
            <View style={styles.heroSubtitleRow}>
              <View style={[styles.heroBadge, { backgroundColor: colors.primary }]}>
                <Text style={styles.heroBadgeText}>{league.grade_name}</Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      {/* Tabs */}
      <View style={[styles.tabsContainer, { borderBottomColor: colors.border }]}>
        {(['overview', 'matches', 'leaderboard'] as TabType[]).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tabItem, activeTab === tab && { borderBottomColor: colors.primary }]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[
              styles.tabText,
              { color: activeTab === tab ? colors.primary : colors.secondary }
            ]}>
              {tab === 'overview' ? 'نظرة عامة' : tab === 'matches' ? 'المباريات' : 'الترتيب'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Content Area */}
      <View style={styles.contentArea}>
        {activeTab === 'overview' && renderOverview()}
        {activeTab === 'matches' && renderMatches()}
        {activeTab === 'leaderboard' && renderLeaderboard()}
      </View>
    </View>
  );
}

// Updated Match Card Component
interface MatchCardProps {
  match: Match;
  isAdmin: boolean;
  onPress: () => void;
  formatDate: (date: string) => string;
  isMatchAvailableNow: (match: Match) => boolean;
  colors: any;
  isDark: boolean;
  index: number;
}

function MatchCard({ match, isAdmin, onPress, formatDate, isMatchAvailableNow, colors, isDark, index }: MatchCardProps) {
  const availableNow = isMatchAvailableNow(match);

  return (
    <TouchableOpacity
      style={[
        styles.matchCard,
        {
          backgroundColor: colors.cardBackground,
          borderColor: availableNow ? colors.success : colors.border,
          borderWidth: 1,
          shadowColor: colors.shadow,
          transform: [{ scale: 1 }] // For future animations
        }
      ]}
      onPress={onPress}
      activeOpacity={0.9}
    >
      <View style={styles.matchCardContent}>
        {/* Right Side: Image */}
        <View style={styles.matchImageContainer}>
          <Image
            source={{ uri: match.image_url || 'https://via.placeholder.com/100?text=Match' }}
            style={styles.matchThumbnail}
            contentFit="cover"
          />
          {availableNow && (
            <View style={styles.liveBadgeOverlay}>
              <Text style={styles.liveBadgeText}>مباشر</Text>
            </View>
          )}
        </View>

        {/* Center: Info */}
        <View style={styles.matchInfoColumn}>
          <Text style={[styles.matchTitle, { color: colors.text }]} numberOfLines={2}>{match.name}</Text>

          <View style={styles.matchStatusRow}>
            {availableNow ? (
              <Text style={{ color: colors.success, fontSize: 12, fontWeight: 'bold' }}>● جاري الآن</Text>
            ) : match.is_ended ? (
              <Text style={{ color: colors.secondary, fontSize: 12 }}>انتهت</Text>
            ) : (
              <Text style={{ color: colors.primary, fontSize: 12 }}>قريباً</Text>
            )}
          </View>
        </View>

        {/* Left Side: Time */}
        <View style={[styles.matchTimeContainer, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F1F5F9' }]}>
          <Text style={[styles.matchTimeClock, { color: colors.text }]}>{match.start_time}</Text>
          <Text style={[styles.matchTimeDate, { color: colors.secondary }]}>{formatDate(match.start_date)}</Text>
        </View>
      </View>

      {/* Decorative Status Line */}
      <View style={{ height: 4, width: '100%', backgroundColor: availableNow ? colors.success : (match.is_ended ? colors.border : colors.primary) }} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  errorState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    marginTop: 10,
    marginBottom: 20,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },

  // Hero
  heroContainer: {
    height: 300,
    width: '100%',
    position: 'relative',
  },
  heroHeaderOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 20,
    paddingTop: 50, // Safe area
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButtonGlass: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  heroContent: {
    paddingBottom: 20,
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: '900',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    textAlign: 'left',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  heroSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  heroBadgeText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  header: {
    paddingTop: 40,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },

  // Tabs
  tabsContainer: {
    flexDirection: 'row-reverse',
    borderBottomWidth: 1,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },

  // Content
  contentArea: {
    flex: 1,
  },
  tabContent: {
    flex: 1,
  },
  tabContentContainer: {
    padding: 20,
  },

  // Overview Tab
  sectionHeaderTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 10,
    textAlign: 'left',
  },
  descriptionText: {
    fontSize: 14,
    lineHeight: 22,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'left',
  },
  infoCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  statsGrid: {
    flexDirection: 'row-reverse',
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  statValue: {
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  rowBetween: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 4,
    textAlign: 'right',
  },
  metaValue: {
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },

  // Matches List
  // Matches List
  matchCard: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    position: 'relative',
  },
  matchCardContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  matchImageContainer: {
    width: 60,
    height: 60,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#eee',
    position: 'relative',
  },
  matchThumbnail: {
    width: '100%',
    height: '100%',
  },
  liveBadgeOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(239, 68, 68, 0.9)', // Red
    paddingVertical: 2,
    alignItems: 'center',
  },
  liveBadgeText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  matchInfoColumn: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
  },
  matchTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  matchStatusRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
  },
  matchTimeContainer: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    minWidth: 70,
  },
  matchTimeClock: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  matchTimeDate: {
    fontSize: 10,
    fontFamily: Fonts?.arabic || undefined,
    marginTop: 2,
  },
  matchActionIcon: {
    padding: 4,
  },

  // Leaderboard placeholder
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    minHeight: 300,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    marginTop: 16,
    marginBottom: 24,
  },
  primaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  primaryButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
});
