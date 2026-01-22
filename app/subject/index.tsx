import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    LayoutAnimation,
    Platform,
    RefreshControl,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    UIManager,
    View
} from 'react-native';
import Animated, {
    FadeInDown,
    useAnimatedStyle,
    useSharedValue,
    withTiming
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android') {
    if (UIManager.setLayoutAnimationEnabledExperimental) {
        UIManager.setLayoutAnimationEnabledExperimental(true);
    }
}

// --- Interfaces ---
interface Lesson {
    id: number;
    chapter_id: number;
    name: string;
    description: string;
    image_url: string | null;
    created_at: string;
}

interface Chapter {
    id: number;
    name: string;
    lessons: Lesson[];
}

interface TeacherSubject {
    id: number;
    name: string;
    description: string;
    image_url: string | null;
    question_bank_id: number;
    chapters: Chapter[];
}

interface SubjectsResponse {
    success: boolean;
    data: TeacherSubject[];
}

// --- Components ---

function LessonItem({ lesson, theme }: { lesson: Lesson, theme: any }) {
    const router = useRouter();
    return (
        <TouchableOpacity
            onPress={() => router.push(`/lesson/${lesson.id}`)}
            activeOpacity={0.7}
            style={[styles.lessonItem, { borderColor: theme.cardBorder }]}
        >
            <View style={[styles.lessonIcon, { backgroundColor: theme.primary + '15' }]}>
                <MaterialIcons name="play-circle-outline" size={20} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
                <Text style={[styles.lessonName, { color: theme.text }]}>{lesson.name}</Text>
            </View>
            <MaterialIcons name="chevron-left" size={20} color={theme.secondary} />
        </TouchableOpacity>
    );
}

function ChapterAccordion({ chapter, theme }: { chapter: Chapter, theme: any }) {
    const [expanded, setExpanded] = useState(false);
    const rotateValue = useSharedValue(0);

    const toggleExpand = () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setExpanded(!expanded);
        rotateValue.value = withTiming(expanded ? 0 : 180);
    };

    const arrowStyle = useAnimatedStyle(() => ({
        transform: [{ rotate: `${rotateValue.value}deg` }]
    }));

    return (
        <View style={[styles.chapterContainer, { backgroundColor: theme.background, borderColor: theme.cardBorder }]}>
            <TouchableOpacity
                onPress={toggleExpand}
                activeOpacity={0.7}
                style={[styles.chapterHeader, { backgroundColor: expanded ? theme.primary + '10' : 'transparent' }]}
            >
                <View style={styles.chapterTitleRow}>
                    <View style={[styles.chapterIconContainer, { backgroundColor: theme.cardBackground }]}>
                        <MaterialIcons name="library-books" size={20} color={theme.primary} />
                    </View>
                    <Text style={[styles.chapterTitle, { color: theme.text }]}>{chapter.name}</Text>
                </View>

                <View style={styles.chapterMetaRow}>
                    <View style={[styles.badge, { backgroundColor: theme.cardBorder }]}>
                        <Text style={[styles.badgeText, { color: theme.secondary }]}>{chapter.lessons.length} دروس</Text>
                    </View>
                    <Animated.View style={arrowStyle}>
                        <MaterialIcons name="keyboard-arrow-left" size={24} color={theme.secondary} />
                    </Animated.View>
                </View>
            </TouchableOpacity>

            {expanded && (
                <View style={styles.lessonsList}>
                    {chapter.lessons.length > 0 ? (
                        chapter.lessons.map((lesson, idx) => (
                            <LessonItem key={lesson.id} lesson={lesson} theme={theme} />
                        ))
                    ) : (
                        <Text style={[styles.noDataText, { color: theme.secondary }]}>لا توجد دروس</Text>
                    )}
                </View>
            )}
        </View>
    );
}

function SubjectCard({ subject, theme, index }: { subject: TeacherSubject, theme: any, index: number }) {
    const [expanded, setExpanded] = useState(false);
    const arrowRotate = useSharedValue(0);

    const toggle = () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setExpanded(!expanded);
        arrowRotate.value = withTiming(expanded ? 0 : 180);
    };

    const arrowStyle = useAnimatedStyle(() => ({
        transform: [{ rotate: `${arrowRotate.value}deg` }]
    }));

    return (
        <Animated.View entering={FadeInDown.delay(index * 100).springify()} style={[styles.subjectCard, { backgroundColor: theme.cardBackground, borderColor: theme.cardBorder }]}>
            <TouchableOpacity onPress={toggle} activeOpacity={0.9}>
                {/* Subject Header (Image + Info) */}
                <View style={styles.subjectHeader}>
                    <View style={styles.subjectImageContainer}>
                        {subject.image_url ? (
                            <Image source={{ uri: subject.image_url }} style={styles.subjectImage} contentFit="cover" />
                        ) : (
                            <LinearGradient colors={['#3B82F6', '#2563EB']} style={styles.placeholderGradient}>
                                <Text style={styles.placeholderText}>{subject.name.charAt(0)}</Text>
                            </LinearGradient>
                        )}
                    </View>

                    <View style={styles.subjectInfo}>
                        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={[styles.subjectName, { color: theme.text }]}>{subject.name}</Text>
                            <Animated.View style={arrowStyle}>
                                <MaterialIcons name="keyboard-arrow-down" size={24} color={theme.secondary} />
                            </Animated.View>
                        </View>
                        <Text style={[styles.subjectDesc, { color: theme.secondary }]} numberOfLines={1}>{subject.description}</Text>
                        <View style={styles.metaRow}>
                            <MaterialIcons name="menu-book" size={14} color={theme.primary} />
                            <Text style={[styles.metaText, { color: theme.secondary }]}>{subject.chapters?.length || 0} فصول</Text>
                        </View>
                    </View>
                </View>
            </TouchableOpacity>

            {/* Chapters List (Collapsible) */}
            {expanded && (
                <View style={styles.chaptersList}>
                    <View style={[styles.divider, { backgroundColor: theme.cardBorder }]} />
                    {subject.chapters && subject.chapters.length > 0 ? (
                        subject.chapters.map(chapter => (
                            <ChapterAccordion key={chapter.id} chapter={chapter} theme={theme} />
                        ))
                    ) : (
                        <View style={{ padding: 20, alignItems: 'center' }}>
                            <Text style={[styles.noDataText, { color: theme.secondary }]}>لا توجد فصول مضافة</Text>
                        </View>
                    )}
                </View>
            )}
        </Animated.View>
    );
}

// --- Main Page ---

export default function TeacherSubjectsPage() {
    const router = useRouter();
    const colorScheme = useColorScheme() ?? 'light';
    const theme = Colors[colorScheme];

    const [subjects, setSubjects] = useState<TeacherSubject[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchSubjects = async () => {
        try {
            const token = await storage.getItem('token');
            const response = await baseUrl.get<SubjectsResponse>('/api/teacher/subjects', {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });

            if (response.data.success) {
                setSubjects(response.data.data);
            } else {
                setError('فشل في تحميل المواد');
            }
        } catch (err) {
            console.error('Error fetching subjects:', err);
            setError('حدث خطأ في الاتصال بالخادم');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchSubjects();
    }, []);

    const onRefresh = () => {
        setRefreshing(true);
        fetchSubjects();
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            <Stack.Screen options={{ headerShown: false }} />
            <StatusBar barStyle="light-content" />

            {/* Header */}
            <View style={styles.headerContainer}>
                <LinearGradient
                    colors={['#1D4ED8', '#3B82F6']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.headerGradient}
                >
                    <SafeAreaView edges={['top']} style={styles.safeArea}>
                        <View style={styles.headerRow}>
                            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                                <MaterialIcons name="arrow-forward" size={24} color="#FFF" />
                            </TouchableOpacity>
                            <Text style={styles.headerTitle}>بنوك الأسئلة</Text>
                            <View style={{ width: 40 }} />
                        </View>
                    </SafeAreaView>
                </LinearGradient>
            </View>

            {/* Content */}
            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={theme.primary} />
                </View>
            ) : error ? (
                <View style={styles.center}>
                    <MaterialIcons name="error-outline" size={48} color={theme.error} />
                    <Text style={[styles.errorText, { color: theme.text }]}>{error}</Text>
                    <TouchableOpacity onPress={fetchSubjects} style={[styles.retryBtn, { backgroundColor: theme.primary }]}>
                        <Text style={styles.retryText}>إعادة المحاولة</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <FlatList
                    data={subjects}
                    renderItem={({ item, index }) => <SubjectCard subject={item} theme={theme} index={index} />}
                    keyExtractor={(item) => item.id.toString()}
                    contentContainerStyle={styles.listContent}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <MaterialIcons name="folder-open" size={60} color={theme.secondary} style={{ opacity: 0.5 }} />
                            <Text style={[styles.emptyText, { color: theme.secondary }]}>لا توجد مواد متاحة.</Text>
                        </View>
                    }
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

    // Header
    headerContainer: { height: 120, marginBottom: 10, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' },
    headerGradient: { flex: 1 },
    safeArea: { flex: 1 },
    headerRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 10 },
    backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontSize: 20, fontFamily: Fonts?.arabicBold, color: '#FFF' },

    listContent: { padding: 16, paddingBottom: 40 },

    // Subject Card
    subjectCard: { borderRadius: 16, marginBottom: 16, overflow: 'hidden', borderWidth: 1, elevation: 2 },
    subjectHeader: { flexDirection: 'row-reverse', padding: 12 },
    subjectImageContainer: { width: 60, height: 60, borderRadius: 12, overflow: 'hidden', marginLeft: 12 },
    subjectImage: { width: '100%', height: '100%' },
    placeholderGradient: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    placeholderText: { color: 'white', fontSize: 24, fontFamily: Fonts?.arabicBold },
    subjectInfo: { flex: 1, justifyContent: 'center' },
    subjectName: { fontSize: 16, fontFamily: Fonts?.arabicBold, textAlign: 'right' },
    subjectDesc: { fontSize: 12, fontFamily: Fonts?.arabic, textAlign: 'right', marginTop: 2, opacity: 0.7 },
    metaRow: { flexDirection: 'row-reverse', alignItems: 'center', marginTop: 6, gap: 4 },
    metaText: { fontSize: 11, fontFamily: Fonts?.arabic },

    divider: { height: 1, opacity: 0.1, marginHorizontal: 12 },
    chaptersList: { paddingBottom: 8 },

    // Chapter Accordion
    chapterContainer: {
        marginHorizontal: 12,
        marginTop: 10,
        borderRadius: 12,
        borderWidth: 1,
        overflow: 'hidden',
        borderStyle: 'solid'
    },
    chapterHeader: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 14
    },
    chapterTitleRow: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 12,
        flex: 1
    },
    chapterIconContainer: {
        width: 36,
        height: 36,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 1
    },
    chapterTitle: {
        fontSize: 15,
        fontFamily: Fonts?.arabicBold,
        textAlign: 'right',
        flex: 1
    },
    chapterMetaRow: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 8
    },
    badge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6
    },
    badgeText: {
        fontSize: 11,
        fontFamily: Fonts?.arabicBold
    },

    lessonsList: {
        paddingTop: 0,
        paddingBottom: 8
    },

    // Lesson Item
    lessonItem: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        padding: 14,
        borderTopWidth: 1,
        borderStyle: 'solid',
        marginHorizontal: 1
    },
    lessonIcon: {
        width: 34,
        height: 34,
        borderRadius: 17,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 12
    },
    lessonName: {
        fontSize: 14,
        fontFamily: Fonts?.arabic,
        textAlign: 'right'
    },

    // States
    errorText: { fontSize: 14, fontFamily: Fonts?.arabic, marginTop: 10 },
    retryBtn: { marginTop: 10, paddingHorizontal: 20, paddingVertical: 8, borderRadius: 8 },
    retryText: { color: 'white', fontFamily: Fonts?.arabicBold },
    emptyContainer: { alignItems: 'center', padding: 40 },
    emptyText: { marginTop: 10, fontFamily: Fonts?.arabic },
    noDataText: { textAlign: 'center', fontFamily: Fonts?.arabic, fontSize: 12, marginVertical: 8 },
});
