import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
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

export default function LeagueDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [league, setLeague] = useState<LeagueDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isDetailsExpanded, setIsDetailsExpanded] = useState(false);
  const detailsAnimation = useRef(new Animated.Value(0)).current;
  const detailsHeight = useRef<number>(0);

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
      const userStr = await AsyncStorage.getItem('user');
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
      const token = await AsyncStorage.getItem('token');
      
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

  const formatDateTime = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('ar-EG', { 
        dateStyle: 'medium', 
        timeStyle: 'short' 
      });
    } catch {
      return dateStr;
    }
  };

  const fetchMatches = async () => {
    if (!id) return;
    
    try {
      setMatchesLoading(true);
      setMatchesError(null);
      const token = await AsyncStorage.getItem('token');
      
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

  const toggleDetails = () => {
    const toValue = isDetailsExpanded ? 0 : 1;
    setIsDetailsExpanded(!isDetailsExpanded);
    
    Animated.timing(detailsAnimation, {
      toValue,
      duration: 300,
      useNativeDriver: false,
    }).start();
  };

  const handleDetailsLayout = (event: any) => {
    const { height } = event.nativeEvent.layout;
    if (height > 0 && detailsHeight.current === 0) {
      detailsHeight.current = height;
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <View style={styles.loadingCard}>
            <View style={styles.loadingIconContainer}>
              <MaterialIcons name="emoji-events" size={64} color="#FFFFFF" />
            </View>
            <Text style={styles.loadingTitle}>جاري تحميل تفاصيل الدوري</Text>
            <Text style={styles.loadingSubtitle}>نحضر لك المعلومات...</Text>
            <ActivityIndicator size="large" color="#FFFFFF" style={styles.loadingSpinner} />
          </View>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>تفاصيل الدوري</Text>
        </View>
        
        <View style={styles.errorState}>
          <View style={styles.errorIconContainer}>
            <MaterialIcons name="error-outline" size={80} color="#EF4444" />
          </View>
          <Text style={styles.errorTitle}>حدث خطأ</Text>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity 
            style={styles.retryButton} 
            onPress={fetchLeagueDetails}
            activeOpacity={0.8}
          >
            <MaterialIcons name="refresh" size={20} color="#FFFFFF" />
            <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.backToLeaguesButton} 
            onPress={() => router.push('/leagues' as never)}
            activeOpacity={0.8}
          >
            <Text style={styles.backToLeaguesButtonText}>العودة للدوريات</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (!league) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>تفاصيل الدوري</Text>
        </View>
        
        <View style={styles.errorState}>
          <Text style={styles.errorTitle}>الدوري غير موجود</Text>
          <TouchableOpacity 
            style={styles.backToLeaguesButton} 
            onPress={() => router.push('/leagues' as never)}
            activeOpacity={0.8}
          >
            <Text style={styles.backToLeaguesButtonText}>العودة للدوريات</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <View style={styles.headerIconWrapper}>
            <MaterialIcons name="emoji-events" size={28} color="#FFFFFF" />
          </View>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {league.name}
          </Text>
        </View>
      </View>

      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* League Image */}
        <View style={styles.imageSection}>
          {league.image_url ? (
            <Image
              source={{ uri: league.image_url }}
              style={styles.leagueImage}
              contentFit="cover"
            />
          ) : (
            <View style={styles.placeholderImage}>
              <MaterialIcons name="emoji-events" size={64} color="#3B82F6" />
            </View>
          )}
          
          {/* Price Badge */}
          <View style={styles.priceBadge}>
            <View style={[
              styles.badge,
              league.price == null ? styles.badgeGreen : styles.badgeOrange
            ]}>
              <MaterialIcons 
                name={league.price == null ? "check-circle" : "attach-money"} 
                size={16} 
                color="#FFFFFF" 
              />
              <Text style={styles.badgeText}>
                {formatPrice(league.price)}
              </Text>
            </View>
          </View>
        </View>

        {/* League Details Collapsible Section */}
        <View style={styles.detailsSection}>
          <TouchableOpacity
            style={styles.detailsHeader}
            onPress={toggleDetails}
            activeOpacity={0.7}
          >
            <View style={styles.detailsHeaderLeft}>
              <MaterialIcons name="info" size={24} color="#3B82F6" />
              <Text style={styles.detailsHeaderTitle}>تفاصيل الدوري</Text>
            </View>
            <Animated.View
              style={{
                transform: [
                  {
                    rotate: detailsAnimation.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0deg', '180deg'],
                    }),
                  },
                ],
              }}
            >
              <MaterialIcons name="keyboard-arrow-down" size={28} color="#64748B" />
            </Animated.View>
          </TouchableOpacity>

          <Animated.View
            style={{
              maxHeight: detailsAnimation.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 2000],
              }),
              opacity: detailsAnimation,
              overflow: 'hidden',
            }}
            onLayout={handleDetailsLayout}
          >
            <View style={styles.infoSection}>
              {/* Name Card */}
              <View style={styles.infoCard}>
                <View style={styles.infoCardHeader}>
                  <MaterialIcons name="title" size={24} color="#3B82F6" />
                  <Text style={styles.infoCardTitle}>اسم الدوري</Text>
                </View>
                <Text style={styles.infoCardValue}>{league.name}</Text>
              </View>

              {/* Grade Card */}
              <View style={styles.infoCard}>
                <View style={styles.infoCardHeader}>
                  <MaterialIcons name="school" size={24} color="#3B82F6" />
                  <Text style={styles.infoCardTitle}>الصف الدراسي</Text>
                </View>
                <Text style={styles.infoCardValue}>{league.grade_name}</Text>
              </View>

              {/* Matches Count Card */}
              <View style={styles.infoCard}>
                <View style={styles.infoCardHeader}>
                  <MaterialIcons name="sports-soccer" size={24} color="#3B82F6" />
                  <Text style={styles.infoCardTitle}>عدد المباريات</Text>
                </View>
                <View style={styles.matchesCountContainer}>
                  <Text style={styles.matchesCountNumber}>{league.matches_count}</Text>
                  <Text style={styles.matchesCountLabel}>مباراة</Text>
                </View>
              </View>

              {/* Date Range Card */}
              <View style={styles.infoCard}>
                <View style={styles.infoCardHeader}>
                  <MaterialIcons name="calendar-today" size={24} color="#3B82F6" />
                  <Text style={styles.infoCardTitle}>فترة الدوري</Text>
                </View>
                <View style={styles.dateRangeContainer}>
                  <View style={styles.dateItem}>
                    <Text style={styles.dateLabel}>تاريخ البداية</Text>
                    <Text style={styles.dateValue}>{formatDate(league.start_date)}</Text>
                  </View>
                  <View style={styles.dateSeparator}>
                    <MaterialIcons name="arrow-forward" size={20} color="#64748B" />
                  </View>
                  <View style={styles.dateItem}>
                    <Text style={styles.dateLabel}>تاريخ النهاية</Text>
                    <Text style={styles.dateValue}>{formatDate(league.end_date)}</Text>
                  </View>
                </View>
              </View>

              {/* Description Card */}
              {league.description && (
                <View style={styles.infoCard}>
                  <View style={styles.infoCardHeader}>
                    <MaterialIcons name="description" size={24} color="#3B82F6" />
                    <Text style={styles.infoCardTitle}>الوصف</Text>
                  </View>
                  <Text style={styles.descriptionText}>{league.description}</Text>
                </View>
              )}

              {/* Metadata Cards */}
              <View style={styles.metadataRow}>
                <View style={styles.metadataCard}>
                  <MaterialIcons name="add-circle-outline" size={20} color="#64748B" />
                  <Text style={styles.metadataLabel}>تاريخ الإنشاء</Text>
                  <Text style={styles.metadataValue}>
                    {formatDateTime(league.created_at)}
                  </Text>
                </View>
                <View style={styles.metadataCard}>
                  <MaterialIcons name="update" size={20} color="#64748B" />
                  <Text style={styles.metadataLabel}>آخر تحديث</Text>
                  <Text style={styles.metadataValue}>
                    {formatDateTime(league.updated_at)}
                  </Text>
                </View>
              </View>
            </View>
          </Animated.View>
        </View>

        {/* Leaderboard Button */}
        <View style={styles.leaderboardButtonContainer}>
          <TouchableOpacity
            style={styles.leaderboardButton}
            onPress={() => {
              router.push(`/league/${id}/leaderboard` as never);
            }}
            activeOpacity={0.8}
          >
            <View style={styles.leaderboardButtonContent}>
              <View style={styles.leaderboardButtonIconWrapper}>
                <MaterialIcons name="emoji-events" size={28} color="#FFFFFF" />
              </View>
              <View style={styles.leaderboardButtonTextWrapper}>
                <Text style={styles.leaderboardButtonTitle}>عرض ترتيب الطلاب</Text>
                <Text style={styles.leaderboardButtonSubtitle}>
                  شاهد ترتيبك وترتيب زملائك
                </Text>
              </View>
            </View>
            <MaterialIcons name="arrow-forward" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Matches Section */}
        <View style={styles.matchesSection}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLeft}>
              <MaterialIcons name="sports-soccer" size={28} color="#3B82F6" />
              <Text style={styles.sectionTitle}>المباريات</Text>
              <View style={styles.matchesCountBadge}>
                <Text style={styles.matchesCountBadgeText}>{matches.length}</Text>
              </View>
            </View>
          </View>

          {matchesLoading ? (
            <View style={styles.matchesLoadingContainer}>
              <ActivityIndicator size="large" color="#3B82F6" />
              <Text style={styles.matchesLoadingText}>جاري تحميل المباريات...</Text>
            </View>
          ) : matchesError ? (
            <View style={styles.matchesErrorContainer}>
              <MaterialIcons name="error-outline" size={48} color="#EF4444" />
              <Text style={styles.matchesErrorText}>{matchesError}</Text>
              <TouchableOpacity 
                style={styles.retryMatchesButton}
                onPress={fetchMatches}
                activeOpacity={0.8}
              >
                <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
                <Text style={styles.retryMatchesButtonText}>إعادة المحاولة</Text>
              </TouchableOpacity>
            </View>
          ) : matches.length === 0 ? (
            <View style={styles.emptyMatchesContainer}>
              <View style={styles.emptyMatchesIcon}>
                <MaterialIcons name="sports-soccer" size={64} color="#CBD5E1" />
              </View>
              <Text style={styles.emptyMatchesTitle}>لا توجد مباريات حالياً</Text>
              <Text style={styles.emptyMatchesText}>
                سيتم إضافة المباريات قريباً
              </Text>
            </View>
          ) : (
            <View style={styles.matchesList}>
              {matches.map((match) => (
                <MatchCard
                  key={match.id}
                  match={match}
                  isAdmin={isAdmin}
                  onPress={() => router.push(`/match/${match.id}` as never)}
                  formatDate={formatDate}
                  isMatchAvailableNow={isMatchAvailableNow}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

interface MatchCardProps {
  match: Match;
  isAdmin: boolean;
  onPress: () => void;
  formatDate: (date: string) => string;
  isMatchAvailableNow: (match: Match) => boolean;
}

function MatchCard({ match, isAdmin, onPress, formatDate, isMatchAvailableNow }: MatchCardProps) {
  const availableNow = isMatchAvailableNow(match);
  
  return (
    <TouchableOpacity
      style={styles.matchCard}
      onPress={onPress}
      activeOpacity={0.8}
    >
      {/* Match Image */}
      <View style={styles.matchImageWrapper}>
        {match.image_url ? (
          <Image
            source={{ uri: match.image_url }}
            style={styles.matchImage}
            contentFit="cover"
          />
        ) : (
          <View style={styles.matchPlaceholderImage}>
            <MaterialIcons name="sports-soccer" size={40} color="#3B82F6" />
          </View>
        )}
        
        {/* Visibility Badge */}
        {!isAdmin && (
          <View style={styles.matchVisibilityBadge}>
            <View style={[
              styles.matchBadge,
              match.is_visible ? styles.matchBadgeGreen : styles.matchBadgeGray
            ]}>
              <Text style={styles.matchBadgeText}>
                {match.is_visible ? 'ظاهر' : 'مخفي'}
              </Text>
            </View>
          </View>
        )}
        
        {/* Status Badge */}
        {availableNow && (
          <View style={styles.matchStatusBadge}>
            <View style={styles.matchBadgeLive}>
              <View style={styles.liveIndicator} />
              <Text style={styles.matchBadgeText}>متاحة الآن</Text>
            </View>
          </View>
        )}
      </View>

      {/* Match Content */}
      <View style={styles.matchContent}>
        <Text style={styles.matchTitle} numberOfLines={2}>
          {match.name}
        </Text>
        
        {match.description && (
          <Text style={styles.matchDescription} numberOfLines={2}>
            {match.description}
          </Text>
        )}

        {/* Match Time Info */}
        <View style={styles.matchTimeInfo}>
          <View style={styles.matchTimeItem}>
            <MaterialIcons name="calendar-today" size={16} color="#64748B" />
            <Text style={styles.matchTimeText}>
              {formatDate(match.start_date)}
            </Text>
          </View>
          {(match.start_time && match.end_time) && (
            <View style={styles.matchTimeItem}>
              <MaterialIcons name="access-time" size={16} color="#64748B" />
              <Text style={styles.matchTimeText}>
                {match.start_time} - {match.end_time}
              </Text>
            </View>
          )}
        </View>

        {/* Match Footer */}
        <View style={styles.matchFooter}>
          <View style={styles.matchFooterLeft}>
            {match.is_ended ? (
              <View style={styles.matchEndedBadge}>
                <MaterialIcons name="check-circle" size={16} color="#6B7280" />
                <Text style={styles.matchEndedText}>انتهت</Text>
              </View>
            ) : availableNow ? (
              <View style={styles.matchActiveBadge}>
                <MaterialIcons name="play-circle-filled" size={16} color="#10B981" />
                <Text style={styles.matchActiveText}>متاحة</Text>
              </View>
            ) : (
              <View style={styles.matchUpcomingBadge}>
                <MaterialIcons name="schedule" size={16} color="#F59E0B" />
                <Text style={styles.matchUpcomingText}>قادمة</Text>
              </View>
            )}
          </View>
          <View style={styles.matchFooterRight}>
            <MaterialIcons name="arrow-forward" size={20} color="#3B82F6" />
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  loadingCard: {
    backgroundColor: '#3B82F6',
    borderRadius: 28,
    padding: 40,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 12,
  },
  loadingIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  loadingTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  loadingSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  loadingSpinner: {
    marginTop: 8,
  },
  header: {
    backgroundColor: '#3B82F6',
    paddingTop: 12,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerContent: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  headerIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  imageSection: {
    width: '100%',
    height: 250,
    position: 'relative',
    backgroundColor: '#EFF6FF',
  },
  leagueImage: {
    width: '100%',
    height: '100%',
  },
  placeholderImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  priceBadge: {
    position: 'absolute',
    top: 16,
    right: 16,
  },
  badge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  badgeGreen: {
    backgroundColor: '#10B981',
  },
  badgeOrange: {
    backgroundColor: '#F59E0B',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  detailsSection: {
    marginTop: 24,
    marginHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 1,
    borderColor: '#E0F2FE',
  },
  detailsHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  detailsHeaderLeft: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  detailsHeaderTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  infoSection: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
    gap: 16,
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 1,
    borderColor: '#E0F2FE',
  },
  infoCardHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  infoCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  infoCardValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E40AF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  matchesCountContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'baseline',
    gap: 8,
  },
  matchesCountNumber: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#3B82F6',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  matchesCountLabel: {
    fontSize: 16,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  dateRangeContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  dateItem: {
    flex: 1,
  },
  dateLabel: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  dateValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E40AF',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  dateSeparator: {
    paddingTop: 16,
  },
  descriptionText: {
    fontSize: 15,
    color: '#475569',
    lineHeight: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  metadataRow: {
    flexDirection: 'row-reverse',
    gap: 12,
  },
  metadataCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metadataLabel: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 8,
    marginBottom: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  metadataValue: {
    fontSize: 11,
    color: '#0F172A',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 60,
  },
  errorIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 12,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  errorText: {
    fontSize: 16,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
    marginBottom: 12,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  backToLeaguesButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  backToLeaguesButtonText: {
    color: '#64748B',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  matchesSection: {
    paddingHorizontal: 20,
    paddingTop: 32,
  },
  sectionHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  sectionHeaderLeft: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  matchesCountBadge: {
    backgroundColor: '#3B82F6',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    minWidth: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchesCountBadgeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  matchesLoadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchesLoadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  matchesErrorContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchesErrorText: {
    marginTop: 12,
    marginBottom: 16,
    fontSize: 16,
    color: '#EF4444',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  retryMatchesButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#3B82F6',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
  },
  retryMatchesButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyMatchesContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyMatchesIcon: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyMatchesTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyMatchesText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  matchesList: {
    gap: 16,
  },
  matchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 1,
    borderColor: '#E0F2FE',
  },
  matchImageWrapper: {
    width: '100%',
    height: 180,
    position: 'relative',
    backgroundColor: '#EFF6FF',
  },
  matchImage: {
    width: '100%',
    height: '100%',
  },
  matchPlaceholderImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  matchVisibilityBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  matchStatusBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
  },
  matchBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  matchBadgeGreen: {
    backgroundColor: '#10B981',
  },
  matchBadgeGray: {
    backgroundColor: '#6B7280',
  },
  matchBadgeLive: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#10B981',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
  },
  liveIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  matchBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  matchContent: {
    padding: 18,
  },
  matchTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
    lineHeight: 26,
  },
  matchDescription: {
    fontSize: 14,
    color: '#64748B',
    marginBottom: 12,
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  matchTimeInfo: {
    flexDirection: 'row-reverse',
    gap: 16,
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  matchTimeItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
  },
  matchTimeText: {
    fontSize: 13,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  matchFooter: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  matchFooterLeft: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
  },
  matchEndedBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  matchEndedText: {
    fontSize: 13,
    color: '#6B7280',
    fontFamily: Fonts?.arabic || undefined,
  },
  matchActiveBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  matchActiveText: {
    fontSize: 13,
    color: '#10B981',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  matchUpcomingBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  matchUpcomingText: {
    fontSize: 13,
    color: '#F59E0B',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  matchFooterRight: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  leaderboardButtonContainer: {
    paddingHorizontal: 20,
    paddingTop: 32,
  },
  leaderboardButton: {
    backgroundColor: '#F59E0B',
    borderRadius: 20,
    padding: 20,
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  leaderboardButtonContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 16,
    flex: 1,
  },
  leaderboardButtonIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  leaderboardButtonTextWrapper: {
    flex: 1,
  },
  leaderboardButtonTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  leaderboardButtonSubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.9)',
    fontFamily: Fonts?.arabic || undefined,
  },
});

