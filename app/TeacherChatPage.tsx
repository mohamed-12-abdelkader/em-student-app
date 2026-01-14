import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import api from '@/services/api';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, FlatList, RefreshControl, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Avatar, Badge, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

// --- Interfaces ---

interface Student {
    id: number;
    name: string;
    avatar: string | null;
}

interface LastMessage {
    id: number;
    text: string;
    sender_id: number;
    created_at: string;
    attachment_url: string | null;
    attachment_type: string | null;
}

interface Contact {
    type: string;
    student: Student;
    direct_chat_group_id: number | null;
    last_message: LastMessage | null;
    unread_count: number;
}

interface ContactsResponse {
    contacts: Contact[];
}

interface GroupItem {
    type: 'grade_chat' | 'package_subject_group';
    chat_group_id: number;
    id: number;
    grade_id?: number;
    name?: string;
    subject?: {
        id: number;
        name: string;
    };
    group?: {
        id: number;
        name: string;
        schedule_days?: string[];
        schedule_time?: string;
    };
    allow_student_send: boolean;
    created_at?: string;
}

interface GroupsResponse {
    all_groups: GroupItem[];
}

// --- Skeleton Component ---
const SkeletonItem = ({ isDark }: { isDark: boolean }) => {
    const opacity = useRef(new Animated.Value(0.3)).current;

    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(opacity, {
                    toValue: 0.7,
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.timing(opacity, {
                    toValue: 0.3,
                    duration: 800,
                    useNativeDriver: true,
                }),
            ])
        ).start();
    }, [opacity]);

    const skeletonColor = isDark ? '#333' : '#f0f0f0';

    return (
        <View style={styles.itemContainer}>
            <Animated.View style={[styles.skeletonAvatar, { opacity, backgroundColor: skeletonColor }]} />
            <View style={styles.contentContainer}>
                <View style={styles.headerRow}>
                    <Animated.View style={[styles.skeletonText, { width: '40%', height: 16, opacity, backgroundColor: skeletonColor }]} />
                    <Animated.View style={[styles.skeletonText, { width: '15%', height: 12, opacity, backgroundColor: skeletonColor }]} />
                </View>
                <Animated.View style={[styles.skeletonText, { width: '70%', height: 14, marginTop: 6, opacity, backgroundColor: skeletonColor }]} />
            </View>
        </View>
    );
};

export default function TeacherChatPage() {
    const [activeTab, setActiveTab] = useState<'students' | 'groups'>('students');

    const [contacts, setContacts] = useState<Contact[]>([]);
    const [groups, setGroups] = useState<GroupItem[]>([]);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const router = useRouter();
    const colorScheme = useColorScheme() ?? 'light';
    const colors = Colors[colorScheme];
    const isDark = colorScheme === 'dark';

    const fetchData = useCallback(async () => {
        try {
            if (activeTab === 'students') {
                const response = await api.get<ContactsResponse>('/api/chat/contacts');
                if (response.data && response.data.contacts) {
                    setContacts(response.data.contacts);
                }
            } else {
                const response = await api.get<GroupsResponse>('/api/chat/groups');
                if (response.data && response.data.all_groups) {
                    setGroups(response.data.all_groups);
                }
            }
        } catch (error) {
            console.error('Error fetching data:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [activeTab]);

    useEffect(() => {
        setLoading(true);
        fetchData();
    }, [fetchData]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchData();
    }, [fetchData]);

    // --- Helpers ---

    const formatTime = (dateString?: string) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        const now = new Date();

        if (date.toDateString() === now.toDateString()) {
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        const diffTime = Math.abs(now.getTime() - date.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays < 7) {
            return date.toLocaleDateString([], { weekday: 'short' });
        }
        return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    };

    const getInitials = (name: string) => {
        if (!name) return '??';
        return name
            .split(' ')
            .map((n) => n[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();
    };

    // --- Renderers ---

    const renderStudentItem = ({ item }: { item: Contact }) => (
        <TouchableOpacity
            style={styles.itemContainer}
            onPress={() => {
                console.log('Pressed student:', item.student.name);
            }}
            activeOpacity={0.7}
        >
            <View style={styles.avatarContainer}>
                {item.student.avatar ? (
                    <Avatar.Image
                        size={50}
                        source={{ uri: item.student.avatar }}
                        style={[styles.avatar, { backgroundColor: colors.cardBorder }]}
                    />
                ) : (
                    <Avatar.Text
                        size={50}
                        label={getInitials(item.student.name)}
                        style={[styles.avatar, { backgroundColor: colors.primary }]}
                        color="white"
                    />
                )}
                {item.unread_count > 0 && (
                    <View style={[styles.onlineBadge, { borderColor: colors.background }]} />
                )}
            </View>

            <View style={styles.contentContainer}>
                <View style={styles.headerRow}>
                    <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                        {item.student.name}
                    </Text>
                    {item.last_message && (
                        <Text style={[styles.time, { color: colors.secondary }]}>
                            {formatTime(item.last_message.created_at)}
                        </Text>
                    )}
                </View>

                <View style={styles.messageRow}>
                    <Text
                        style={[
                            styles.message,
                            { color: colors.secondary },
                            item.unread_count > 0 ? { color: colors.text, fontWeight: '600' } : null
                        ]}
                        numberOfLines={1}
                    >
                        {item.last_message
                            ? (item.last_message.text || (item.last_message.attachment_type ? '📎 Attachment' : ''))
                            : 'No messages yet'}
                    </Text>
                    {item.unread_count > 0 && (
                        <Badge size={22} style={[styles.badge, { backgroundColor: colors.primary }]}>
                            {item.unread_count}
                        </Badge>
                    )}
                </View>
            </View>
        </TouchableOpacity>
    );

    const renderGroupItem = ({ item }: { item: GroupItem }) => {
        const isGrade = item.type === 'grade_chat';
        const name = isGrade ? item.name : `${item.subject?.name} - ${item.group?.name}`;
        const icon = isGrade ? 'school' : 'book';
        const iconColor = isGrade ? colors.primary : '#10B981';
        const badgeBg = isGrade ? `${colors.primary}20` : '#10B98120';

        return (
            <TouchableOpacity
                style={styles.itemContainer}
                onPress={() => {
                    console.log('Pressed group:', item.chat_group_id);
                }}
                activeOpacity={0.7}
            >
                <View style={[styles.groupAvatar, { backgroundColor: badgeBg }]}>
                    <Ionicons name={icon} size={24} color={iconColor} />
                </View>

                <View style={styles.contentContainer}>
                    <View style={styles.headerRow}>
                        <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                            {name}
                        </Text>
                    </View>

                    <View style={styles.messageRow}>
                        <Text style={[styles.message, { color: colors.secondary }]} numberOfLines={1}>
                            {isGrade ? 'Grade Group' : 'Subject Group'}
                        </Text>
                    </View>
                </View>

                <Ionicons name="chevron-forward" size={20} color={colors.secondary} />
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['left', 'right']}>
            <Stack.Screen options={{ headerShown: false }} />
            <StatusBar style={isDark ? "light" : "dark"} />

            {/* Tabs */}
            <View style={[styles.tabContainer, { borderBottomColor: colors.cardBorder }]}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'students' && { borderBottomColor: colors.primary }]}
                    onPress={() => setActiveTab('students')}
                >
                    <Text
                        style={[
                            styles.tabText,
                            { color: colors.secondary },
                            activeTab === 'students' && { color: colors.primary }
                        ]}
                    >
                        الطلاب
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'groups' && { borderBottomColor: colors.primary }]}
                    onPress={() => setActiveTab('groups')}
                >
                    <Text
                        style={[
                            styles.tabText,
                            { color: colors.secondary },
                            activeTab === 'groups' && { color: colors.primary }
                        ]}
                    >
                        المجموعات
                    </Text>
                </TouchableOpacity>
            </View>

            {loading && !refreshing ? (
                <View style={styles.listContent}>
                    {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                        <React.Fragment key={i}>
                            <SkeletonItem isDark={isDark} />
                            <View style={[styles.separator, { backgroundColor: isDark ? '#2C2C2C' : '#F5F6FA' }]} />
                        </React.Fragment>
                    ))}
                </View>
            ) : (
                <FlatList
                    data={activeTab === 'students' ? (contacts as any[]) : (groups as any[])}
                    renderItem={activeTab === 'students' ? (renderStudentItem as any) : (renderGroupItem as any)}
                    keyExtractor={(item) =>
                        activeTab === 'students'
                            ? (item.direct_chat_group_id ? `s-g-${item.direct_chat_group_id}` : `s-${item.student.id}`)
                            : `g-${item.chat_group_id}`
                    }
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            colors={[colors.primary]}
                            tintColor={colors.primary}
                            progressViewOffset={20}
                        />
                    }
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Ionicons name="chatbubbles-outline" size={64} color={colors.secondary} />
                            <Text style={[styles.emptyText, { color: colors.secondary }]}>
                                {activeTab === 'students' ? 'No student chats yet' : 'No groups available'}
                            </Text>
                        </View>
                    }
                    ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: isDark ? '#2C2C2C' : '#F5F6FA' }]} />}
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    tabContainer: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 0,
        borderBottomWidth: 1,
    },
    tab: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderBottomWidth: 3,
        borderBottomColor: 'transparent',
    },
    tabText: {
        fontSize: 16,
        fontWeight: '600',
    },
    listContent: {
        paddingVertical: 10,
    },
    itemContainer: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        paddingVertical: 12,
        alignItems: 'center',
    },
    avatarContainer: {
        marginRight: 16,
        position: 'relative',
    },
    avatar: {
    },
    groupAvatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    onlineBadge: {
        position: 'absolute',
        bottom: 2,
        right: 2,
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: '#10B981',
        borderWidth: 2,
    },
    contentContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    name: {
        fontSize: 16,
        fontWeight: '700',
        flex: 1,
        marginRight: 8,
        textAlign: 'left',
    },
    time: {
        fontSize: 12,
        fontWeight: '500',
    },
    messageRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    message: {
        fontSize: 14,
        flex: 1,
        marginRight: 8,
        textAlign: 'left',
    },
    badge: {
        color: 'white',
        fontWeight: 'bold',
    },
    separator: {
        height: 1,
        marginLeft: 86,
        marginRight: 20,
    },
    emptyContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 100,
    },
    emptyText: {
        marginTop: 16,
        fontSize: 16,
    },
    // Skeleton Styles
    skeletonAvatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
        marginRight: 16,
    },
    skeletonText: {
        borderRadius: 4,
    },
});
