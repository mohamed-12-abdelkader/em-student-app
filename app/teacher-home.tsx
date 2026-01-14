import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type TeacherUser = {
    id?: number | string;
    name?: string;
    role?: string;
    avatar?: string | null;
};

type TeacherCourse = {
    id: number;
    title: string;
    description?: string | null;
    price?: number | string;
    avatar?: string | null;
    grade_id?: number | null;
    created_at?: string;
};

type TeacherGroup = {
    id: number;
    name: string;
    schedule_days?: string[] | null;
    schedule_time?: string | null;
};

type TeacherSubject = {
    id: number;
    name: string;
    image?: string | null;
    package_name?: string | null;
    grade_name?: string | null;
    grade_id?: number | null;
    groups_count?: number | null;
    groups?: TeacherGroup[] | null;
};

type TeacherGrade = {
    id: number;
    name: string;
};

const formatDays = (days?: string[] | null) => {
    if (!Array.isArray(days) || days.length === 0) return '';
    const labels: Record<string, string> = {
        sat: 'السبت',
        sun: 'الأحد',
        mon: 'الاثنين',
        tue: 'الثلاثاء',
        wed: 'الأربعاء',
        thu: 'الخميس',
        fri: 'الجمعة',
    };
    return days.map((d) => labels[d] || d).join(' - ');
};

const tryParseJson = <T,>(value: string | null): T | null => {
    if (!value) return null;
    try {
        return JSON.parse(value) as T;
    } catch {
        return null;
    }
};

const formatPrice = (value?: number | string | null) => {
    if (value == null) return '';
    const n = typeof value === 'string' ? Number(value) : value;
    if (!Number.isFinite(n)) return String(value);
    return `${n} ج.م`;
};

export default function TeacherHomeScreen() {
    const router = useRouter();
    const colorScheme = useColorScheme() ?? 'light';
    const colors = Colors[colorScheme as 'light' | 'dark'];

    const [user, setUser] = useState<TeacherUser | null>(null);
    const [grades, setGrades] = useState<TeacherGrade[]>([]);
    const [selectedGradeId, setSelectedGradeId] = useState<number | null>(null);

    const [courses, setCourses] = useState<TeacherCourse[]>([]);
    const [subjects, setSubjects] = useState<TeacherSubject[]>([]);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isCheckingAuth, setIsCheckingAuth] = useState(true);

    // Create/Edit modal state
    const [courseModalVisible, setCourseModalVisible] = useState(false);
    const [courseModalMode, setCourseModalMode] = useState<'create' | 'edit'>('create');
    const [activeCourse, setActiveCourse] = useState<TeacherCourse | null>(null);
    const [formTitle, setFormTitle] = useState('');
    const [formDescription, setFormDescription] = useState('');
    const [formPrice, setFormPrice] = useState('');
    const [formGradeId, setFormGradeId] = useState<number | null>(null);
    const [formImage, setFormImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
    const [savingCourse, setSavingCourse] = useState(false);

    // Grade select modal
    const [gradePickerVisible, setGradePickerVisible] = useState(false);
    const [gradePickerTarget, setGradePickerTarget] = useState<'filter' | 'form'>('filter');

    const isMountedRef = useRef(true);

    const totalGroups = useMemo(() => {
        return subjects.reduce((sum, s) => sum + (Number(s.groups_count) || (s.groups?.length ?? 0)), 0);
    }, [subjects]);

    const filteredCourses = useMemo(() => {
        if (!selectedGradeId) return courses;
        return courses.filter((c) => Number(c.grade_id) === Number(selectedGradeId));
    }, [courses, selectedGradeId]);

    const quickLinks = useMemo(
        () => [
            { id: 'messages', label: 'الرسائل', icon: 'chat', colors: ['#7C3AED', '#A78BFA'] as const, route: '/messages' },
            { id: 'social', label: 'EM Social', icon: 'groups', colors: ['#F97316', '#FDBA74'] as const, route: '/social' },
            { id: 'support', label: 'الدعم الفني', icon: 'support-agent', colors: ['#16A34A', '#86EFAC'] as const, route: '/support' },
            { id: 'profile', label: 'الملف الشخصي', icon: 'person', colors: ['#2563EB', '#93C5FD'] as const, route: '/profile' },
        ],
        []
    );

    const loadUser = useCallback(async () => {
        const raw = await storage.getItem('user');
        const parsed = tryParseJson<TeacherUser>(raw);
        if (isMountedRef.current) setUser(parsed);
    }, []);

    const fetchGrades = useCallback(async () => {
        try {
            const res = await baseUrl.get<{ grades?: TeacherGrade[] }>('api/teacher/grades');
            const list = Array.isArray(res.data?.grades) ? res.data.grades : [];
            if (isMountedRef.current) setGrades(list);
        } catch (e) {
            if (isMountedRef.current) setGrades([]);
        }
    }, []);

    const fetchCourses = useCallback(async () => {
        const res = await baseUrl.get<{ courses?: TeacherCourse[] }>('api/course/my-courses');
        const list = Array.isArray(res.data?.courses) ? res.data.courses : [];
        if (isMountedRef.current) setCourses(list);
    }, []);

    const fetchSubjects = useCallback(async () => {
        const res = await baseUrl.get<{ subjects?: TeacherSubject[] }>('/api/teacher/package-subjects/groups');
        const list = Array.isArray(res.data?.subjects) ? res.data.subjects : [];
        if (isMountedRef.current) setSubjects(list);
    }, []);

    const fetchDashboard = useCallback(
        async (mode: 'initial' | 'refresh') => {
            try {
                if (mode === 'initial') setLoading(true);
                else setRefreshing(true);
                setError(null);

                await loadUser();

                const results = await Promise.allSettled([fetchGrades(), fetchCourses(), fetchSubjects()]);
                const allRejected = results.every((r) => r.status === 'rejected');
                if (allRejected) setError('تعذر تحميل بيانات لوحة التحكم حالياً.');
            } catch (e: any) {
                setError(e?.response?.data?.message || 'تعذر تحميل بيانات لوحة التحكم حالياً.');
            } finally {
                if (mode === 'initial') setLoading(false);
                else setRefreshing(false);
            }
        },
        [fetchCourses, fetchGrades, fetchSubjects, loadUser]
    );

    const hasCheckedAuthRef = useRef(false);
    // Check authentication for UI purposes only (routing is handled in _layout.tsx)
    // If user reaches here, they should already be authenticated as teacher/admin
    useEffect(() => {
        const checkAuth = async () => {
            if (hasCheckedAuthRef.current) return;
            hasCheckedAuthRef.current = true;

            try {
                const userData = await storage.getItem('user');
                const token = await storage.getItem('token');

                // Verify user is teacher/admin (defensive check)
                if (!userData || !token) {
                    setIsCheckingAuth(false);
                    // Redirect handled by _layout.tsx, but add safety check
                    setTimeout(() => {
                        router.replace('/(tabs)' as any);
                    }, 100);
                    return;
                }

                try {
                    const parsed = JSON.parse(userData);
                    const role = parsed?.role;

                    // If not teacher/admin, redirect (shouldn't happen due to _layout.tsx)
                    if (role !== 'teacher' && role !== 'admin') {
                        setIsCheckingAuth(false);
                        setTimeout(() => {
                            router.replace('/(tabs)' as any);
                        }, 100);
                        return;
                    }
                } catch {
                    setIsCheckingAuth(false);
                    setTimeout(() => {
                        router.replace('/(tabs)' as any);
                    }, 100);
                    return;
                }

                // User is teacher/admin, proceed with data loading
                setIsCheckingAuth(false);
                isMountedRef.current = true;
                fetchDashboard('initial');
            } catch (error) {
                setIsCheckingAuth(false);
                setTimeout(() => {
                    router.replace('/(tabs)' as any);
                }, 100);
            }
        };

        checkAuth();

        return () => {
            isMountedRef.current = false;
        };
    }, []); // Run only once

    const onRefresh = () => fetchDashboard('refresh');

    const openGradePicker = (target: 'filter' | 'form') => {
        setGradePickerTarget(target);
        setGradePickerVisible(true);
    };

    const applyPickedGrade = (gradeId: number | null) => {
        if (gradePickerTarget === 'filter') setSelectedGradeId(gradeId);
        else setFormGradeId(gradeId);
        setGradePickerVisible(false);
    };

    const resetCourseForm = () => {
        setActiveCourse(null);
        setFormTitle('');
        setFormDescription('');
        setFormPrice('');
        setFormGradeId(null);
        setFormImage(null);
    };

    const openCreateCourse = () => {
        setCourseModalMode('create');
        resetCourseForm();
        setCourseModalVisible(true);
    };

    const openEditCourse = (course: TeacherCourse) => {
        setCourseModalMode('edit');
        setActiveCourse(course);
        setFormTitle(course.title || '');
        setFormDescription(course.description || '');
        setFormPrice(course.price != null ? String(course.price) : '');
        setFormGradeId(course.grade_id != null ? Number(course.grade_id) : null);
        setFormImage(null);
        setCourseModalVisible(true);
    };

    const pickCourseImage = async () => {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
            Alert.alert('الصلاحيات', 'نحتاج إذن للوصول للصور.');
            return;
        }
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            quality: 0.85,
        });
        if (result.canceled || !result.assets?.length) return;
        setFormImage(result.assets[0]);
    };

    const submitCourse = async () => {
        if (savingCourse) return;
        if (!formTitle.trim() || !formDescription.trim() || !formPrice.trim() || !formGradeId) {
            Alert.alert('بيانات ناقصة', 'من فضلك املأ العنوان والوصف والسعر والصف.');
            return;
        }

        setSavingCourse(true);
        try {
            const fd = new FormData();
            fd.append('title', formTitle.trim());
            fd.append('description', formDescription.trim());
            fd.append('price', String(formPrice).trim());
            fd.append('grade_id', String(formGradeId));

            if (formImage?.uri) {
                const name = formImage.fileName || `course-${Date.now()}.jpg`;
                const type = formImage.mimeType || 'image/jpeg';
                // @ts-ignore - React Native FormData file shape
                fd.append('avatar', { uri: formImage.uri, name, type });
            }

            if (courseModalMode === 'create') {
                await baseUrl.post('api/course', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            } else {
                if (!activeCourse?.id) throw new Error('No course id');
                await baseUrl.put(`api/course/${activeCourse.id}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            }

            setCourseModalVisible(false);
            resetCourseForm();
            await fetchCourses();
        } catch (e: any) {
            Alert.alert('خطأ', e?.response?.data?.message || 'حدث خطأ أثناء حفظ الكورس.');
        } finally {
            setSavingCourse(false);
        }
    };

    const confirmDeleteCourse = (course: TeacherCourse) => {
        Alert.alert('حذف الكورس', `هل تريد حذف الكورس "${course.title}"؟`, [
            { text: 'إلغاء', style: 'cancel' },
            {
                text: 'حذف',
                style: 'destructive',
                onPress: async () => {
                    try {
                        await baseUrl.delete(`api/course/${course.id}`);
                        await fetchCourses();
                    } catch (e: any) {
                        Alert.alert('خطأ', e?.response?.data?.message || 'تعذر حذف الكورس.');
                    }
                },
            },
        ]);
    };

    const displayName = user?.name || 'مدرسنا العزيز';
    const avatarUri = user?.avatar || undefined;

    const selectedGradeName = useMemo(() => {
        if (!selectedGradeId) return 'كل الصفوف';
        return grades.find((g) => Number(g.id) === Number(selectedGradeId))?.name || `صف ${selectedGradeId}`;
    }, [grades, selectedGradeId]);

    const formGradeName = useMemo(() => {
        if (!formGradeId) return 'اختر الصف';
        return grades.find((g) => Number(g.id) === Number(formGradeId))?.name || `صف ${formGradeId}`;
    }, [grades, formGradeId]);

    const backgroundColors = useMemo(() => {
        if (colorScheme === 'dark') return [colors.background, colors.background] as const;
        return ['#F8FAFF', '#EEF2FF', '#FDF2FF'] as const;
    }, [colorScheme, colors.background]);

    // Show loading while checking authentication
    if (isCheckingAuth) {
        return (
            <LinearGradient colors={backgroundColors} style={{ flex: 1 }}>
                <SafeAreaView style={[styles.safeArea, { backgroundColor: 'transparent', justifyContent: 'center', alignItems: 'center' }]} edges={['top']}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </SafeAreaView>
            </LinearGradient>
        );
    }

    return (
        <LinearGradient colors={backgroundColors} style={{ flex: 1 }}>
            <SafeAreaView style={[styles.safeArea, { backgroundColor: 'transparent' }]} edges={['top']}>
                <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
                >
                    {/* Decorative blobs */}
                    <View
                        style={[
                            styles.blob,
                            styles.blobTop,
                            { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(59,130,246,0.10)' },
                        ]}
                    />
                    <View
                        style={[
                            styles.blob,
                            styles.blobBottom,
                            { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(168,85,247,0.10)' },
                        ]}
                    />

                    {/* Welcome Header */}
                    <LinearGradient
                        colors={colorScheme === 'dark' ? [colors.primary, colors.primary] : ['#2563EB', '#4F46E5']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.welcomeCard}
                    >
                        <View style={styles.welcomeGlow} />
                        <View style={styles.welcomeTopRow}>
                            <View style={styles.welcomeTextCol}>
                                <Text style={styles.welcomeTitle}>مرحباً بك، {displayName}</Text>
                                <Text style={styles.welcomeSubtitle}>لوحة تحكم المدرس — إدارة كورساتك وتواصلك مع الطلاب</Text>
                            </View>

                            <View style={styles.avatarWrap}>
                                {avatarUri ? (
                                    <Image source={{ uri: avatarUri }} style={styles.avatar} contentFit="cover" />
                                ) : (
                                    <View style={styles.avatarFallback}>
                                        <MaterialIcons name="person" size={32} color="#FFFFFF" />
                                    </View>
                                )}
                            </View>
                        </View>

                        <View style={styles.statsRow}>
                            <View style={styles.statChip}>
                                <MaterialIcons name="menu-book" size={16} color="#FFFFFF" />
                                <Text style={styles.statValue}>{courses.length}</Text>
                                <Text style={styles.statLabel}>كورسات</Text>
                            </View>
                            <View style={styles.statChip}>
                                <MaterialIcons name="collections-bookmark" size={16} color="#FFFFFF" />
                                <Text style={styles.statValue}>{subjects.length}</Text>
                                <Text style={styles.statLabel}>مواد</Text>
                            </View>
                            <View style={styles.statChip}>
                                <MaterialIcons name="groups" size={16} color="#FFFFFF" />
                                <Text style={styles.statValue}>{totalGroups}</Text>
                                <Text style={styles.statLabel}>مجموعات</Text>
                            </View>
                        </View>

                        <View style={styles.headerActionsRow}>
                            <TouchableOpacity style={styles.headerActionBtn} onPress={openCreateCourse} activeOpacity={0.85}>
                                <MaterialIcons name="add-circle-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.headerActionText}>إضافة كورس</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.headerActionBtn} onPress={() => router.push('/messages' as any)} activeOpacity={0.85}>
                                <MaterialIcons name="chat" size={18} color="#FFFFFF" />
                                <Text style={styles.headerActionText}>الرسائل</Text>
                            </TouchableOpacity>
                        </View>
                    </LinearGradient>

                    {/* Quick Links */}
                    <View style={styles.section}>
                        <View style={styles.sectionTitleRow}>
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>روابط سريعة</Text>
                            <MaterialIcons name="bolt" size={18} color={colors.primary} />
                        </View>
                        <View style={styles.quickGrid}>
                            {quickLinks.map((q) => (
                                <TouchableOpacity
                                    key={q.id}
                                    activeOpacity={0.9}
                                    style={[styles.quickItem, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}
                                    onPress={() => router.push(q.route as any)}
                                >
                                    <View style={styles.quickBgShine} />
                                    <LinearGradient colors={q.colors as any} style={styles.quickIcon}>
                                        <MaterialIcons name={q.icon as any} size={22} color="#FFFFFF" />
                                    </LinearGradient>
                                    <Text style={[styles.quickLabel, { color: colors.text }]} numberOfLines={2}>
                                        {q.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    {/* Loading / Error */}
                    {loading ? (
                        <View style={styles.centerBlock}>
                            <ActivityIndicator size="large" color={colors.primary} />
                            <Text style={[styles.centerText, { color: colors.secondary }]}>جاري تحميل لوحة التحكم…</Text>
                        </View>
                    ) : error ? (
                        <View style={[styles.errorCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                            <MaterialIcons name="error-outline" size={28} color={colors.error} />
                            <Text style={[styles.errorText, { color: colors.text }]}>{error}</Text>
                            <TouchableOpacity style={[styles.retryBtn, { backgroundColor: colors.primary }]} onPress={() => fetchDashboard('initial')} activeOpacity={0.85}>
                                <Text style={styles.retryText}>إعادة المحاولة</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {/* Subjects */}
                    <View style={styles.section}>
                        <View style={styles.sectionTitleRow}>
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>موادي داخل الباقات (المجموعات)</Text>
                            <MaterialIcons name="collections-bookmark" size={18} color={colors.primary} />
                        </View>
                        {subjects.length === 0 ? (
                            <View style={[styles.emptyCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                                <MaterialIcons name="menu-book" size={28} color={colors.secondary} />
                                <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد مواد مرتبطة بمجموعات حالياً</Text>
                            </View>
                        ) : (
                            <View style={styles.cardsColumn}>
                                {subjects.slice(0, 6).map((s) => (
                                    <View key={s.id} style={[styles.subjectCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                                        <View style={styles.subjectTop}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={[styles.subjectName, { color: colors.text }]} numberOfLines={2}>
                                                    {s.name}
                                                </Text>
                                                <Text style={[styles.subjectMeta, { color: colors.secondary }]} numberOfLines={1}>
                                                    {s.package_name || '—'} • {s.grade_name || s.grade_id || '—'}
                                                </Text>
                                            </View>
                                            <View style={[styles.pill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}>
                                                <Text style={[styles.pillText, { color: colors.primary }]}>
                                                    {(Number(s.groups_count) || s.groups?.length || 0) + ' مجموعة'}
                                                </Text>
                                            </View>
                                        </View>

                                        {Array.isArray(s.groups) && s.groups.length > 0 ? (
                                            <View style={styles.groupsPreview}>
                                                {s.groups.slice(0, 2).map((g) => (
                                                    <View key={g.id} style={[styles.groupRow, { borderColor: colors.cardBorder }]}>
                                                        <View style={[styles.groupIcon, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E0F2FE' }]}>
                                                            <MaterialIcons name="groups" size={16} color={colors.primary} />
                                                        </View>
                                                        <View style={{ flex: 1 }}>
                                                            <Text style={[styles.groupName, { color: colors.text }]} numberOfLines={1}>
                                                                {g.name}
                                                            </Text>
                                                            <Text style={[styles.groupMeta, { color: colors.secondary }]} numberOfLines={1}>
                                                                {(g.schedule_days?.length ? `${formatDays(g.schedule_days)} • ` : '') + (g.schedule_time || '')}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                ))}
                                                {s.groups.length > 2 ? (
                                                    <Text style={[styles.moreText, { color: colors.primary }]}>+{s.groups.length - 2} مجموعة أخرى</Text>
                                                ) : null}
                                            </View>
                                        ) : null}
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>

                    {/* Courses */}
                    <View style={styles.section}>
                        <View style={styles.sectionTitleRow}>
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>كورساتي</Text>
                            <View style={styles.sectionActions}>
                                <TouchableOpacity
                                    style={[styles.filterBtn, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EEF2FF' }]}
                                    onPress={() => openGradePicker('filter')}
                                    activeOpacity={0.85}
                                >
                                    <MaterialIcons name="filter-list" size={16} color={colors.primary} />
                                    <Text style={[styles.filterText, { color: colors.primary }]} numberOfLines={1}>
                                        {selectedGradeName}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.addBtn, { backgroundColor: colors.primary }]}
                                    onPress={openCreateCourse}
                                    activeOpacity={0.85}
                                >
                                    <MaterialIcons name="add" size={18} color="#FFFFFF" />
                                </TouchableOpacity>
                            </View>
                        </View>

                        {filteredCourses.length === 0 ? (
                            <View style={[styles.emptyCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                                <MaterialIcons name="school" size={28} color={colors.secondary} />
                                <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد كورسات لهذا الفلتر</Text>
                            </View>
                        ) : (
                            <View style={styles.cardsColumn}>
                                {filteredCourses.map((c) => (
                                    <View key={c.id} style={[styles.courseCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                                        <TouchableOpacity activeOpacity={0.9} onPress={() => router.push(`/course/${c.id}` as any)}>
                                            <View style={styles.courseImageWrap}>
                                                {c.avatar ? (
                                                    <Image source={{ uri: c.avatar }} style={styles.courseImage} contentFit="cover" />
                                                ) : (
                                                    <LinearGradient colors={['#2563EB', '#93C5FD']} style={styles.courseImageFallback}>
                                                        <MaterialIcons name="menu-book" size={34} color="#FFFFFF" />
                                                    </LinearGradient>
                                                )}

                                                {c.price != null ? (
                                                    <View style={[styles.priceBadge, { backgroundColor: colorScheme === 'dark' ? 'rgba(15,23,42,0.55)' : 'rgba(255,255,255,0.92)' }]}>
                                                        <MaterialIcons name="payments" size={14} color={colorScheme === 'dark' ? '#FFFFFF' : colors.primary} />
                                                        <Text style={[styles.priceText, { color: colorScheme === 'dark' ? '#FFFFFF' : colors.primary }]} numberOfLines={1}>
                                                            {formatPrice(c.price)}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                            </View>

                                            <View style={styles.courseBody}>
                                                <Text style={[styles.courseTitle, { color: colors.text }]} numberOfLines={2}>
                                                    {c.title}
                                                </Text>
                                                {c.description ? (
                                                    <Text style={[styles.courseDesc, { color: colors.secondary }]} numberOfLines={2}>
                                                        {c.description}
                                                    </Text>
                                                ) : null}

                                                <View style={styles.courseMetaRow}>
                                                    <View style={[styles.metaPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E8F5E9' }]}>
                                                        <MaterialIcons name="school" size={14} color={colors.primary} />
                                                        <Text style={[styles.metaPillText, { color: colors.primary }]} numberOfLines={1}>
                                                            {c.grade_id ? `صف ${c.grade_id}` : '—'}
                                                        </Text>
                                                    </View>
                                                    <View style={[styles.metaPill, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FFF7ED' }]}>
                                                        <MaterialIcons name="play-circle-outline" size={14} color={colors.warning} />
                                                        <Text style={[styles.metaPillText, { color: colors.warning }]} numberOfLines={1}>
                                                            افتح الكورس
                                                        </Text>
                                                    </View>
                                                </View>
                                            </View>
                                        </TouchableOpacity>

                                        <View style={[styles.courseActionsRow, { borderTopColor: colors.cardBorder }]}>
                                            <TouchableOpacity style={styles.courseActionBtn} onPress={() => openEditCourse(c)} activeOpacity={0.85}>
                                                <MaterialIcons name="edit" size={18} color={colors.primary} />
                                                <Text style={[styles.courseActionText, { color: colors.primary }]}>تعديل</Text>
                                            </TouchableOpacity>
                                            <View style={[styles.actionDivider, { backgroundColor: colors.cardBorder }]} />
                                            <TouchableOpacity style={styles.courseActionBtn} onPress={() => confirmDeleteCourse(c)} activeOpacity={0.85}>
                                                <MaterialIcons name="delete-outline" size={18} color={colors.error} />
                                                <Text style={[styles.courseActionText, { color: colors.error }]}>حذف</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>

                    <View style={{ height: 30 }} />
                </ScrollView>

                {/* Grade Picker Modal */}
                <Modal visible={gradePickerVisible} transparent animationType="fade" onRequestClose={() => setGradePickerVisible(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={[styles.modalCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
                                <Text style={[styles.modalTitle, { color: colors.text }]}>
                                    {gradePickerTarget === 'filter' ? 'فلترة الكورسات حسب الصف' : 'اختيار الصف'}
                                </Text>
                                <TouchableOpacity onPress={() => setGradePickerVisible(false)}>
                                    <MaterialIcons name="close" size={22} color={colors.secondary} />
                                </TouchableOpacity>
                            </View>

                            <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
                                {gradePickerTarget === 'filter' ? (
                                    <TouchableOpacity style={[styles.pickerRow, { borderBottomColor: colors.cardBorder }]} onPress={() => applyPickedGrade(null)} activeOpacity={0.85}>
                                        <MaterialIcons name="layers" size={18} color={colors.primary} />
                                        <Text style={[styles.pickerText, { color: colors.text }]}>كل الصفوف</Text>
                                    </TouchableOpacity>
                                ) : null}

                                {grades.map((g) => (
                                    <TouchableOpacity
                                        key={g.id}
                                        style={[styles.pickerRow, { borderBottomColor: colors.cardBorder }]}
                                        onPress={() => applyPickedGrade(g.id)}
                                        activeOpacity={0.85}
                                    >
                                        <MaterialIcons name="school" size={18} color={colors.primary} />
                                        <Text style={[styles.pickerText, { color: colors.text }]}>{g.name}</Text>
                                    </TouchableOpacity>
                                ))}

                                {grades.length === 0 ? (
                                    <View style={{ padding: 16, alignItems: 'center' }}>
                                        <Text style={[styles.centerText, { color: colors.secondary }]}>لا توجد صفوف متاحة.</Text>
                                    </View>
                                ) : null}
                            </ScrollView>
                        </View>
                    </View>
                </Modal>

                {/* Create/Edit Course Modal */}
                <Modal visible={courseModalVisible} transparent animationType="fade" onRequestClose={() => setCourseModalVisible(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={[styles.modalCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
                                <Text style={[styles.modalTitle, { color: colors.text }]}>
                                    {courseModalMode === 'create' ? 'إضافة كورس جديد' : 'تعديل الكورس'}
                                </Text>
                                <TouchableOpacity
                                    onPress={() => {
                                        setCourseModalVisible(false);
                                        resetCourseForm();
                                    }}
                                >
                                    <MaterialIcons name="close" size={22} color={colors.secondary} />
                                </TouchableOpacity>
                            </View>

                            <ScrollView style={{ maxHeight: Platform.OS === 'ios' ? 520 : 480 }} showsVerticalScrollIndicator={false}>
                                <View style={styles.formBlock}>
                                    <Text style={[styles.inputLabel, { color: colors.text }]}>عنوان الكورس</Text>
                                    <View style={[styles.inputWrap, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                                        <MaterialIcons name="title" size={18} color={colors.secondary} />
                                        <TextInput
                                            value={formTitle}
                                            onChangeText={setFormTitle}
                                            placeholder="مثال: كورس فيزياء أولى ثانوي"
                                            placeholderTextColor={colors.secondary}
                                            style={[styles.input, { color: colors.text }]}
                                            textAlign="right"
                                            writingDirection="rtl"
                                        />
                                    </View>

                                    <Text style={[styles.inputLabel, { color: colors.text, marginTop: 10 }]}>وصف الكورس</Text>
                                    <View style={[styles.textAreaWrap, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                                        <TextInput
                                            value={formDescription}
                                            onChangeText={setFormDescription}
                                            placeholder="اكتب وصفًا مختصرًا…"
                                            placeholderTextColor={colors.secondary}
                                            style={[styles.textArea, { color: colors.text }]}
                                            textAlign="right"
                                            writingDirection="rtl"
                                            multiline
                                            numberOfLines={4}
                                        />
                                    </View>

                                    <View style={{ flexDirection: 'row-reverse', gap: 10, marginTop: 10 }}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.inputLabel, { color: colors.text }]}>السعر</Text>
                                            <View style={[styles.inputWrap, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                                                <MaterialIcons name="payments" size={18} color={colors.secondary} />
                                                <TextInput
                                                    value={formPrice}
                                                    onChangeText={setFormPrice}
                                                    placeholder="مثال: 200"
                                                    placeholderTextColor={colors.secondary}
                                                    style={[styles.input, { color: colors.text }]}
                                                    keyboardType="numeric"
                                                    textAlign="right"
                                                    writingDirection="rtl"
                                                />
                                            </View>
                                        </View>

                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.inputLabel, { color: colors.text }]}>الصف</Text>
                                            <TouchableOpacity
                                                style={[styles.selectBtn, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}
                                                onPress={() => openGradePicker('form')}
                                                activeOpacity={0.85}
                                            >
                                                <MaterialIcons name="school" size={18} color={colors.secondary} />
                                                <Text style={[styles.selectText, { color: formGradeId ? colors.text : colors.secondary }]} numberOfLines={1}>
                                                    {formGradeName}
                                                </Text>
                                                <MaterialIcons name="expand-more" size={20} color={colors.secondary} />
                                            </TouchableOpacity>
                                        </View>
                                    </View>

                                    <Text style={[styles.inputLabel, { color: colors.text, marginTop: 10 }]}>صورة الكورس (اختياري)</Text>
                                    <View style={{ flexDirection: 'row-reverse', gap: 10, alignItems: 'center' }}>
                                        <TouchableOpacity style={[styles.outlineBtn, { borderColor: colors.primary }]} onPress={pickCourseImage} activeOpacity={0.85}>
                                            <MaterialIcons name="image" size={18} color={colors.primary} />
                                            <Text style={[styles.outlineBtnText, { color: colors.primary }]}>اختيار صورة</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[styles.outlineBtn, { borderColor: colors.cardBorder }]}
                                            onPress={() => setFormImage(null)}
                                            activeOpacity={0.85}
                                        >
                                            <MaterialIcons name="delete-outline" size={18} color={colors.secondary} />
                                            <Text style={[styles.outlineBtnText, { color: colors.secondary }]}>مسح الاختيار</Text>
                                        </TouchableOpacity>
                                    </View>

                                    {formImage?.uri ? (
                                        <View style={[styles.previewCard, { borderColor: colors.cardBorder }]}>
                                            <Image source={{ uri: formImage.uri }} style={styles.previewImg} contentFit="cover" />
                                            <Text style={[styles.previewText, { color: colors.secondary }]} numberOfLines={1}>
                                                {formImage.fileName || 'صورة مختارة'}
                                            </Text>
                                        </View>
                                    ) : courseModalMode === 'edit' && activeCourse?.avatar ? (
                                        <View style={[styles.previewCard, { borderColor: colors.cardBorder }]}>
                                            <Image source={{ uri: activeCourse.avatar }} style={styles.previewImg} contentFit="cover" />
                                            <Text style={[styles.previewText, { color: colors.secondary }]} numberOfLines={1}>
                                                الصورة الحالية
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                            </ScrollView>

                            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
                                <TouchableOpacity
                                    style={[styles.footerBtn, { backgroundColor: colors.primary }]}
                                    onPress={submitCourse}
                                    disabled={savingCourse}
                                    activeOpacity={0.85}
                                >
                                    {savingCourse ? (
                                        <ActivityIndicator color="#FFFFFF" />
                                    ) : (
                                        <Text style={styles.footerBtnText}>{courseModalMode === 'create' ? 'إنشاء الكورس' : 'حفظ التعديلات'}</Text>
                                    )}
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.footerBtnSecondary, { borderColor: colors.cardBorder }]}
                                    onPress={() => {
                                        setCourseModalVisible(false);
                                        resetCourseForm();
                                    }}
                                    activeOpacity={0.85}
                                >
                                    <Text style={[styles.footerBtnSecondaryText, { color: colors.text }]}>إلغاء</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            </SafeAreaView>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, direction: 'rtl' },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 30,
        direction: 'ltr',
        position: 'relative',
    },
    blob: {
        position: 'absolute',
        borderRadius: 999,
        opacity: 1,
    },
    blobTop: {
        width: 140,
        height: 140,
        top: -20,
        right: -24,
    },
    blobBottom: {
        width: 110,
        height: 110,
        bottom: 90,
        left: -18,
    },

    welcomeCard: {
        borderRadius: 24,
        padding: 18,
        overflow: 'hidden',
        marginBottom: 14,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.18,
        shadowRadius: 16,
        elevation: 6,
    },
    welcomeGlow: {
        position: 'absolute',
        top: -30,
        left: -40,
        width: 140,
        height: 140,
        borderRadius: 70,
        backgroundColor: 'rgba(255,255,255,0.12)',
    },
    welcomeTopRow: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 14,
    },
    welcomeTextCol: { flex: 1, alignItems: 'flex-end' },
    welcomeTitle: {
        color: '#FFFFFF',
        fontSize: 18,
        fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold,
        textAlign: 'right',
        marginBottom: 6,
    },
    welcomeSubtitle: {
        color: 'rgba(255,255,255,0.92)',
        fontSize: 12.5,
        fontFamily: Fonts?.arabic || undefined,
        textAlign: 'right',
        lineHeight: 18,
    },
    avatarWrap: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: 'rgba(255,255,255,0.18)',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.25)',
    },
    avatar: { width: 56, height: 56, borderRadius: 28 },
    avatarFallback: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
    statsRow: {
        marginTop: 14,
        flexDirection: 'row-reverse',
        gap: 10,
        justifyContent: 'space-between',
    },
    statChip: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.18)',
        borderRadius: 16,
        paddingVertical: 10,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.18)',
    },
    statValue: {
        color: '#FFFFFF',
        fontSize: 16,
        fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold,
    },
    statLabel: {
        color: 'rgba(255,255,255,0.92)',
        fontSize: 11,
        marginTop: 2,
        fontFamily: Fonts?.arabic || undefined,
    },
    headerActionsRow: {
        marginTop: 14,
        flexDirection: 'row-reverse',
        gap: 10,
    },
    headerActionBtn: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.18)',
        borderRadius: 16,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row-reverse',
        gap: 8,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.18)',
    },
    headerActionText: {
        color: '#FFFFFF',
        fontSize: 12.5,
        fontFamily: Fonts?.arabicSemiBold || Fonts?.arabicBold || undefined,
    },

    section: { marginTop: 14 },
    sectionTitleRow: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    sectionTitle: {
        fontSize: 15,
        fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold,
        textAlign: 'right',
    },
    sectionActions: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 8,
    },
    filterBtn: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 12,
        maxWidth: 190,
    },
    filterText: {
        fontSize: 12.5,
        fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
    },
    addBtn: {
        width: 34,
        height: 34,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },

    quickGrid: {
        flexDirection: 'row-reverse',
        flexWrap: 'wrap',
        gap: 12,
    },
    quickItem: {
        width: '48%',
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        alignItems: 'center',
        gap: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
        elevation: 2,
        overflow: 'hidden',
        position: 'relative',
    },
    quickBgShine: {
        position: 'absolute',
        top: -24,
        right: -24,
        width: 90,
        height: 90,
        borderRadius: 45,
        backgroundColor: 'rgba(59,130,246,0.07)',
    },
    quickIcon: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    quickLabel: {
        fontSize: 12.5,
        fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic,
        textAlign: 'center',
        lineHeight: 18,
    },

    centerBlock: { paddingVertical: 24, alignItems: 'center', gap: 10 },
    centerText: { fontSize: 13, fontFamily: Fonts?.arabic || undefined, textAlign: 'center' },
    errorCard: {
        marginTop: 12,
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        flexDirection: 'column',
        gap: 10,
        alignItems: 'center',
    },
    errorText: { fontSize: 13, fontFamily: Fonts?.arabic || undefined, textAlign: 'center', lineHeight: 18 },
    retryBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
    retryText: { color: '#FFFFFF', fontSize: 13, fontFamily: Fonts?.arabicSemiBold || undefined },
    emptyCard: {
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        alignItems: 'center',
        gap: 10,
    },
    emptyText: { fontSize: 13, fontFamily: Fonts?.arabic || undefined, textAlign: 'center' },

    cardsColumn: { gap: 12 },
    subjectCard: {
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
        elevation: 2,
    },
    subjectTop: {
        flexDirection: 'row-reverse',
        alignItems: 'flex-start',
        gap: 10,
    },
    subjectName: {
        fontSize: 14,
        fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold,
        textAlign: 'right',
        lineHeight: 20,
    },
    subjectMeta: {
        fontSize: 12,
        fontFamily: Fonts?.arabic || undefined,
        textAlign: 'right',
        marginTop: 6,
    },
    pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
    pillText: { fontSize: 11.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
    groupsPreview: { marginTop: 12, gap: 10 },
    groupRow: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 10,
        paddingBottom: 10,
        borderBottomWidth: 1,
    },
    groupIcon: {
        width: 30,
        height: 30,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    groupName: { fontSize: 12.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right' },
    groupMeta: { fontSize: 11, fontFamily: Fonts?.arabic || undefined, textAlign: 'right', marginTop: 3 },
    moreText: { fontSize: 12, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right' },

    courseCard: {
        borderRadius: 18,
        borderWidth: 1,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 14,
        elevation: 3,
    },
    courseImageWrap: {
        width: '100%',
        height: 170,
        position: 'relative',
        overflow: 'hidden',
    },
    courseImage: { width: '100%', height: '100%' },
    courseImageFallback: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
    priceBadge: {
        position: 'absolute',
        top: 10,
        left: 10,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 6,
        flexDirection: 'row-reverse',
        gap: 6,
        alignItems: 'center',
    },
    priceText: { fontSize: 12, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
    courseBody: { padding: 14 },
    courseTitle: { fontSize: 14.5, fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold, textAlign: 'right', lineHeight: 22 },
    courseDesc: { fontSize: 12.5, fontFamily: Fonts?.arabic || undefined, textAlign: 'right', marginTop: 6, lineHeight: 18 },
    courseMetaRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 10 },
    metaPill: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999 },
    metaPillText: { fontSize: 11.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
    courseActionsRow: { flexDirection: 'row-reverse', borderTopWidth: 1 },
    courseActionBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row-reverse', gap: 6 },
    courseActionText: { fontSize: 12.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
    actionDivider: { width: 1 },

    // Modals
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.60)',
        padding: 16,
        justifyContent: 'center',
    },
    modalCard: {
        borderRadius: 20,
        borderWidth: 1,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.22,
        shadowRadius: 18,
        elevation: 10,
    },
    modalHeader: {
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderBottomWidth: 1,
        flexDirection: 'row-reverse',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    modalTitle: {
        fontSize: 14.5,
        fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold,
        textAlign: 'right',
    },
    pickerRow: {
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 10,
        borderBottomWidth: 1,
    },
    pickerText: {
        fontSize: 13,
        fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
        textAlign: 'right',
        flex: 1,
    },

    formBlock: { padding: 14 },
    inputLabel: { fontSize: 12.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right', marginBottom: 6 },
    inputWrap: {
        borderRadius: 14,
        borderWidth: 1,
        paddingHorizontal: 10,
        paddingVertical: 10,
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 10,
    },
    input: { flex: 1, fontSize: 13.5, fontFamily: Fonts?.arabic || undefined, padding: 0, textAlign: 'right' },
    textAreaWrap: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 10 },
    textArea: { fontSize: 13.5, fontFamily: Fonts?.arabic || undefined, padding: 0, textAlign: 'right', minHeight: 90 },
    selectBtn: {
        borderRadius: 14,
        borderWidth: 1,
        paddingHorizontal: 10,
        paddingVertical: 12,
        flexDirection: 'row-reverse',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    selectText: { flex: 1, fontSize: 13.5, fontFamily: Fonts?.arabic || undefined, textAlign: 'right' },
    outlineBtn: {
        borderRadius: 14,
        borderWidth: 1,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 8,
    },
    outlineBtnText: { fontSize: 12.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined, textAlign: 'right' },
    previewCard: {
        marginTop: 10,
        borderRadius: 14,
        borderWidth: 1,
        overflow: 'hidden',
    },
    previewImg: { width: '100%', height: 160 },
    previewText: { padding: 10, fontSize: 12, fontFamily: Fonts?.arabic || undefined, textAlign: 'right' },
    modalFooter: { padding: 12, borderTopWidth: 1, flexDirection: 'row-reverse', gap: 10 },
    footerBtn: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
    footerBtnText: { color: '#FFFFFF', fontSize: 13.5, fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold },
    footerBtnSecondary: { flex: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
    footerBtnSecondaryText: { fontSize: 13.5, fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined },
});