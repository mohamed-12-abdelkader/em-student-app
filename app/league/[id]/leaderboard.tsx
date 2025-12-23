import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';

interface LeaderboardResponse {
    message?: string;
    league?: {
        id: number;
        name: string;
    };
    leaderboard?: Array<{
        rank: string;
        student_id: number;
        student_name: string;
        student_avatar?: string | null;
        total_score: string;
        submissions_count: string;
    }>;
    my_rank?: {
        rank: string;
        student_id: number;
        student_name: string;
        student_avatar?: string | null;
        total_score: string;
        submissions_count: string;
    };
    pagination?: {
        total: number;
        limit: number;
        offset: number;
        has_more: boolean;
    };
}

export const options = {
    headerShown: false,
};

export default function LeaderboardScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id: string }>();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [leaderboard, setLeaderboard] = useState<Array<{
        rank: number;
        student_id: number;
        student_name: string;
        student_avatar?: string | null;
        total_score: number;
        submissions_count: number;
    }>>([]);
    const [myRank, setMyRank] = useState<{
        rank: number;
        student_id: number;
        student_name: string;
        student_avatar?: string | null;
        total_score: number;
        submissions_count: number;
    } | null>(null);
    const [league, setLeague] = useState<{ id: number; name: string } | null>(null);

    useEffect(() => {
        if (id) {
            fetchLeaderboard();
        }
    }, [id]);

    const fetchLeaderboard = async () => {
        if (!id) return;
        
        try {
            setLoading(true);
            setError(null);
            const token = await AsyncStorage.getItem('token');
            
            const response = await baseUrl.get<LeaderboardResponse>(`/api/leagues/${id}/leaderboard`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });

            const responseData = response.data;
            
            // Extract and normalize leaderboard array (convert strings to numbers)
            const leaderboardArray = Array.isArray(responseData?.leaderboard) 
                ? responseData.leaderboard.map((item) => ({
                        rank: typeof item.rank === 'string' ? parseInt(item.rank, 10) : Number(item.rank) || 0,
                        student_id: typeof item.student_id === 'string' ? parseInt(item.student_id, 10) : Number(item.student_id) || 0,
                        student_name: item.student_name || '',
                        student_avatar: item.student_avatar || null,
                        total_score: typeof item.total_score === 'string' ? parseInt(item.total_score, 10) : Number(item.total_score) || 0,
                        submissions_count: typeof item.submissions_count === 'string' ? parseInt(item.submissions_count, 10) : Number(item.submissions_count) || 0,
                    }))
                : [];
            
            // Extract and normalize my_rank (convert strings to numbers)
            const myRankData = responseData?.my_rank && 
                             typeof responseData.my_rank === 'object' && 
                             responseData.my_rank.rank !== undefined
                ? {
                        rank: typeof responseData.my_rank.rank === 'string' ? parseInt(responseData.my_rank.rank, 10) : Number(responseData.my_rank.rank) || 0,
                        student_id: typeof responseData.my_rank.student_id === 'string' ? parseInt(responseData.my_rank.student_id, 10) : Number(responseData.my_rank.student_id) || 0,
                        student_name: responseData.my_rank.student_name || '',
                        student_avatar: responseData.my_rank.student_avatar || null,
                        total_score: typeof responseData.my_rank.total_score === 'string' ? parseInt(responseData.my_rank.total_score, 10) : Number(responseData.my_rank.total_score) || 0,
                        submissions_count: typeof responseData.my_rank.submissions_count === 'string' ? parseInt(responseData.my_rank.submissions_count, 10) : Number(responseData.my_rank.submissions_count) || 0,
                    }
                : null;

            // Update state
            setLeaderboard(leaderboardArray);
            setMyRank(myRankData);
            if (responseData?.league) {
                setLeague(responseData.league);
            }
        } catch (err: any) {
            console.error('Error fetching leaderboard:', err);
            
            if (err.response?.status === 403) {
                setError('غير مصرح لك بعرض الترتيب');
            } else if (err.response?.data?.message) {
                setError(err.response.data.message);
            } else {
                setError('حدث خطأ في تحميل الترتيب');
            }
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <View style={styles.container}>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#F59E0B" />
                    <Text style={styles.loadingText}>جاري تحميل الترتيب...</Text>
                </View>
            </View>
        );
    }

    if (error) {
        return (
            <View style={styles.container}>
                <View style={styles.errorContainer}>
                    <MaterialIcons name="error-outline" size={64} color="#EF4444" />
                    <Text style={styles.errorTitle}>حدث خطأ</Text>
                    <Text style={styles.errorText}>{error}</Text>
                    <TouchableOpacity 
                        style={styles.retryButton}
                        onPress={fetchLeaderboard}
                        activeOpacity={0.8}
                    >
                        <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
                        <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header Section */}
            <View style={styles.headerSection}>
                <TouchableOpacity 
                    style={styles.backButton}
                    onPress={() => router.back()}
                    activeOpacity={0.7}
                >
                    <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
                </TouchableOpacity>
                <View style={styles.headerContent}>
                    <View style={styles.headerIconContainer}>
                        <MaterialIcons name="emoji-events" size={32} color="#F59E0B" />
                    </View>
                    <View style={styles.headerTextContainer}>
                        <Text style={styles.headerTitle}>ترتيب الطلاب</Text>
                        {league && (
                            <Text style={styles.headerSubtitle} numberOfLines={1}>
                                {league.name}
                            </Text>
                        )}
                    </View>
                </View>
            </View>

            <ScrollView 
                style={styles.scrollView}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {!Array.isArray(leaderboard) || leaderboard.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <View style={styles.emptyIcon}>
                            <MaterialIcons name="emoji-events" size={64} color="#CBD5E1" />
                        </View>
                        <Text style={styles.emptyTitle}>لا يوجد ترتيب حالياً</Text>
                        <Text style={styles.emptyText}>
                            سيتم عرض الترتيب بعد بدء المباريات
                        </Text>
                    </View>
                ) : (
                    <View style={styles.leaderboardList}>
                        {/* My Rank Card */}
                        {myRank && (
                            <View style={styles.myRankCard}>
                                <View style={styles.myRankHeader}>
                                    <MaterialIcons name="person" size={24} color="#3B82F6" />
                                    <Text style={styles.myRankTitle}>ترتيبك</Text>
                                </View>
                                <View style={styles.myRankContent}>
                                    <View style={styles.myRankLeft}>
                                        <View style={styles.myRankNumberBadge}>
                                            <Text style={styles.myRankNumberText}>#{myRank.rank}</Text>
                                        </View>
                                        <View style={styles.myRankInfo}>
                                            {myRank.student_avatar ? (
                                                <Image
                                                    source={{ uri: myRank.student_avatar }}
                                                    style={styles.myRankAvatar}
                                                    contentFit="cover"
                                                />
                                            ) : (
                                                <View style={styles.myRankAvatarPlaceholder}>
                                                    <MaterialIcons name="person" size={24} color="#3B82F6" />
                                                </View>
                                            )}
                                            <View style={styles.myRankDetails}>
                                                <Text style={styles.myRankName}>{myRank.student_name}</Text>
                                                <Text style={styles.myRankSubmissions}>
                                                    {myRank.submissions_count} مباراة
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                    <View style={styles.myRankScore}>
                                        <MaterialIcons name="star" size={20} color="#F59E0B" />
                                        <Text style={styles.myRankScoreText}>{myRank.total_score}</Text>
                                    </View>
                                </View>
                            </View>
                        )}

                        {/* Top 3 Podium */}
                        {leaderboard.length >= 3 && (
                            <View style={styles.podiumSection}>
                                <View style={styles.podiumTitleContainer}>
                                    <MaterialIcons name="workspace-premium" size={24} color="#F59E0B" />
                                    <Text style={styles.podiumTitle}>المراكز الأولى</Text>
                                </View>
                                <View style={styles.podiumContainer}>
                                    {[leaderboard[1], leaderboard[0], leaderboard[2]].map((student, index) => {
                                        const podiumOrder = [1, 0, 2]; // Second, First, Third
                                        const actualIndex = podiumOrder[index];
                                        const isFirst = actualIndex === 0;
                                        const isSecond = actualIndex === 1;
                                        const isThird = actualIndex === 2;
                                        
                                        return (
                                            <View key={`podium-${student.student_id}-${student.rank}`} style={[styles.podiumItem, isFirst && styles.podiumItemFirst]}>
                                                <View style={[styles.podiumRank, isFirst && styles.podiumRankFirst]}>
                                                    {isFirst ? (
                                                        <View style={styles.podiumCrown}>
                                                            <MaterialIcons 
                                                                name="emoji-events" 
                                                                size={36} 
                                                                color="#F59E0B" 
                                                            />
                                                        </View>
                                                    ) : (
                                                        <MaterialIcons 
                                                            name="emoji-events" 
                                                            size={24} 
                                                            color={isSecond ? "#C0C0C0" : "#CD7F32"} 
                                                        />
                                                    )}
                                                    <Text style={[styles.podiumRankText, isFirst && styles.podiumRankTextFirst]}>
                                                        #{student.rank}
                                                    </Text>
                                                </View>
                                                {student.student_avatar ? (
                                                    <Image
                                                        source={{ uri: student.student_avatar }}
                                                        style={[styles.podiumAvatar, isFirst && styles.podiumAvatarFirst]}
                                                        contentFit="cover"
                                                    />
                                                ) : (
                                                    <View style={[styles.podiumAvatarPlaceholder, isFirst && styles.podiumAvatarPlaceholderFirst]}>
                                                        <MaterialIcons 
                                                            name="person" 
                                                            size={isFirst ? 32 : 24} 
                                                            color="#3B82F6" 
                                                        />
                                                    </View>
                                                )}
                                                <Text style={[styles.podiumName, isFirst && styles.podiumNameFirst]} numberOfLines={1}>
                                                    {student.student_name || 'طالب'}
                                                </Text>
                                                <View style={[styles.podiumScore, isFirst && styles.podiumScoreFirst]}>
                                                    <MaterialIcons name="star" size={isFirst ? 18 : 16} color="#F59E0B" />
                                                    <Text style={[styles.podiumScoreText, isFirst && styles.podiumScoreTextFirst]}>
                                                        {student.total_score || 0}
                                                    </Text>
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>
                        )}

                        {/* All Students List Header */}
                        {leaderboard.length > 0 && (
                            <View style={styles.listHeaderContainer}>
                                <MaterialIcons name="list" size={20} color="#64748B" />
                                <Text style={styles.listHeaderTitle}>جميع المتسابقين</Text>
                            </View>
                        )}

                        {/* All Students List */}
                        {leaderboard
                            .filter((student) => {
                                // Filter out student if already shown in my_rank card or in podium (if >= 3)
                                if (myRank && student.student_id === myRank.student_id) {
                                    return false;
                                }
                                if (leaderboard.length >= 3) {
                                    // If podium is shown, filter out top 3
                                    const top3Ranks = [leaderboard[0].rank, leaderboard[1].rank, leaderboard[2].rank];
                                    if (top3Ranks.includes(student.rank)) {
                                        return false;
                                    }
                                }
                                return true;
                            })
                            .map((student) => (
                                <View key={`student-${student.student_id}-${student.rank}`} style={styles.leaderboardItem}>
                                    <View style={styles.leaderboardItemLeft}>
                                        <View style={styles.leaderboardRankBadge}>
                                            <Text style={styles.leaderboardRankText}>#{student.rank}</Text>
                                        </View>
                                        {student.student_avatar ? (
                                            <Image
                                                source={{ uri: student.student_avatar }}
                                                style={styles.leaderboardAvatar}
                                                contentFit="cover"
                                            />
                                        ) : (
                                            <View style={styles.leaderboardAvatarPlaceholder}>
                                                <MaterialIcons name="person" size={20} color="#3B82F6" />
                                            </View>
                                        )}
                                        <View style={styles.leaderboardInfo}>
                                            <Text style={styles.leaderboardName} numberOfLines={1}>
                                                {student.student_name || 'طالب'}
                                            </Text>
                                            <Text style={styles.leaderboardSubmissions}>
                                                {student.submissions_count || 0} مباراة
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={styles.leaderboardScore}>
                                        <MaterialIcons name="star" size={18} color="#F59E0B" />
                                        <Text style={styles.leaderboardScoreText}>{student.total_score || 0}</Text>
                                    </View>
                                </View>
                            ))}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    headerSection: {
        backgroundColor: '#F59E0B',
        paddingTop: 12,
        paddingBottom: 20,
        paddingHorizontal: 20,
        borderBottomLeftRadius: 24,
        borderBottomRightRadius: 24,
        shadowColor: '#F59E0B',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        elevation: 8,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    headerContent: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 16,
    },
    headerIconContainer: {
        width: 56,
        height: 56,
        borderRadius: 16,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTextContainer: {
        flex: 1,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#FFFFFF',
        fontFamily: Fonts?.arabicBold || undefined,
        marginBottom: 4,
    },
    headerSubtitle: {
        fontSize: 15,
        color: 'rgba(255, 255, 255, 0.9)',
        fontFamily: Fonts?.arabic || undefined,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 40,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 40,
    },
    loadingText: {
        marginTop: 12,
        fontSize: 16,
        color: '#64748B',
        fontFamily: Fonts?.arabic || undefined,
    },
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 60,
    },
    errorTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#0F172A',
        marginTop: 16,
        marginBottom: 8,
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
    },
    retryButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: Fonts?.arabicSemiBold || undefined,
    },
    emptyContainer: {
        paddingVertical: 60,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyIcon: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#0F172A',
        marginBottom: 8,
        fontFamily: Fonts?.arabicBold || undefined,
    },
    emptyText: {
        fontSize: 14,
        color: '#64748B',
        textAlign: 'center',
        fontFamily: Fonts?.arabic || undefined,
    },
    leaderboardList: {
        gap: 16,
    },
    myRankCard: {
        backgroundColor: '#EFF6FF',
        borderRadius: 24,
        padding: 24,
        borderWidth: 2,
        borderColor: '#3B82F6',
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 8,
        marginBottom: 8,
    },
    myRankHeader: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    myRankTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#1E40AF',
        fontFamily: Fonts?.arabicBold || undefined,
    },
    myRankContent: {
        flexDirection: 'row-reverse',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    myRankLeft: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    myRankNumberBadge: {
        backgroundColor: '#3B82F6',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 10,
        minWidth: 56,
        alignItems: 'center',
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 3,
    },
    myRankNumberText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: 'bold',
        fontFamily: Fonts?.arabicBold || undefined,
    },
    myRankInfo: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    myRankAvatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
        borderWidth: 2,
        borderColor: '#3B82F6',
    },
    myRankAvatarPlaceholder: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#3B82F6',
    },
    myRankDetails: {
        flex: 1,
    },
    myRankName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#0F172A',
        marginBottom: 4,
        fontFamily: Fonts?.arabicBold || undefined,
    },
    myRankSubmissions: {
        fontSize: 13,
        color: '#64748B',
        fontFamily: Fonts?.arabic || undefined,
    },
    myRankScore: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderRadius: 14,
        gap: 8,
        shadowColor: '#F59E0B',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        elevation: 2,
    },
    myRankScoreText: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#F59E0B',
        fontFamily: Fonts?.arabicBold || undefined,
    },
    podiumSection: {
        marginBottom: 24,
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 6,
    },
    podiumTitleContainer: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 8,
        marginBottom: 20,
        paddingBottom: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    podiumTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#0F172A',
        fontFamily: Fonts?.arabicBold || undefined,
    },
    podiumContainer: {
        flexDirection: 'row-reverse',
        justifyContent: 'space-around',
        alignItems: 'flex-end',
        paddingHorizontal: 8,
    },
    podiumItem: {
        flex: 1,
        alignItems: 'center',
        gap: 10,
        paddingVertical: 12,
        paddingHorizontal: 8,
        borderRadius: 16,
    },
    podiumItemFirst: {
        backgroundColor: '#FEF3C7',
        paddingVertical: 16,
        paddingHorizontal: 12,
    },
    podiumRank: {
        alignItems: 'center',
        gap: 6,
        marginBottom: 4,
    },
    podiumRankFirst: {
        marginBottom: 12,
    },
    podiumCrown: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#FEF3C7',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#F59E0B',
    },
    podiumRankText: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#64748B',
        fontFamily: Fonts?.arabicBold || undefined,
    },
    podiumRankTextFirst: {
        fontSize: 18,
        color: '#F59E0B',
    },
    podiumAvatar: {
        width: 60,
        height: 60,
        borderRadius: 30,
        borderWidth: 3,
        borderColor: '#E2E8F0',
    },
    podiumAvatarFirst: {
        width: 80,
        height: 80,
        borderRadius: 40,
        borderWidth: 4,
        borderColor: '#F59E0B',
    },
    podiumAvatarPlaceholder: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 3,
        borderColor: '#E2E8F0',
    },
    podiumAvatarPlaceholderFirst: {
        width: 80,
        height: 80,
        borderRadius: 40,
        borderWidth: 4,
        borderColor: '#F59E0B',
    },
    podiumName: {
        fontSize: 13,
        fontWeight: '600',
        color: '#0F172A',
        textAlign: 'center',
        fontFamily: Fonts?.arabicSemiBold || undefined,
    },
    podiumNameFirst: {
        fontSize: 15,
        fontWeight: 'bold',
    },
    podiumScore: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        marginTop: 4,
    },
    podiumScoreFirst: {
        backgroundColor: '#FDE68A',
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    podiumScoreTextFirst: {
        fontSize: 16,
    },
    podiumScoreText: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#F59E0B',
        fontFamily: Fonts?.arabicBold || undefined,
    },
    listHeaderContainer: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 8,
        marginTop: 8,
        marginBottom: 16,
        paddingHorizontal: 4,
    },
    listHeaderTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#0F172A',
        fontFamily: Fonts?.arabicBold || undefined,
    },
    leaderboardItem: {
        flexDirection: 'row-reverse',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 3,
        marginBottom: 12,
    },
    leaderboardItemLeft: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    leaderboardRankBadge: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        minWidth: 44,
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
    },
    leaderboardRankText: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#64748B',
        fontFamily: Fonts?.arabicBold || undefined,
    },
    leaderboardAvatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        borderWidth: 2,
        borderColor: '#E2E8F0',
    },
    leaderboardAvatarPlaceholder: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#E2E8F0',
    },
    leaderboardInfo: {
        flex: 1,
    },
    leaderboardName: {
        fontSize: 15,
        fontWeight: '600',
        color: '#0F172A',
        marginBottom: 4,
        fontFamily: Fonts?.arabicSemiBold || undefined,
    },
    leaderboardSubmissions: {
        fontSize: 12,
        color: '#64748B',
        fontFamily: Fonts?.arabic || undefined,
    },
    leaderboardScore: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 12,
        gap: 6,
        shadowColor: '#F59E0B',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 1,
    },
    leaderboardScoreText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#F59E0B',
        fontFamily: Fonts?.arabicBold || undefined,
    },
});

