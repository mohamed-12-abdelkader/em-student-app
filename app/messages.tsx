import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import * as Notifications from 'expo-notifications';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Animated,
    BackHandler,
    Dimensions,
    FlatList,
    Image,
    ImageBackground,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Socket } from 'socket.io-client';
import io from 'socket.io-client/dist/socket.io.js';

import { Colors, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/ThemeContext';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';

type User = {
  id?: number | string;
  _id?: number | string;
  name?: string;
  role?: string;
};

type ChatGroup = {
  id: number | string;
  chat_group_id?: number | string;
  type?: 'grade_chat' | 'package_subject_group';
  name?: string;
  grade_id?: number;
  owner_teacher_id?: number;
  allow_student_send?: boolean;
  lastMessage?: string;
  lastTimestamp?: string;
  unread?: number;
  package_subject_group_id?: number | null;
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
};

type ChatContact = {
  type: 'teacher' | 'student';
  teacher?: { id: number; name: string; avatar: string | null };
  student?: { id: number; name: string; avatar: string | null };
  direct_chat_group_id: number | null;
  last_message?: {
    id: number;
    text: string;
    sender_id: number;
    created_at: string;
    attachment_url: string | null;
    attachment_type: string | null;
  } | null;
  unread_count?: number;
};

type PackageSubject = {
  id: number;
  name: string;
  description?: string;
};

type Package = {
  id: number;
  name: string;
  image?: string;
  grade_name?: string;
  subjects?: PackageSubject[];
  is_activated?: boolean;
};

type ChatMessage = {
  id: number | string;
  sender?: string;
  senderId?: number | string;
  text?: string;
  timestamp?: string;
  isMine?: boolean;
  attachmentUrl?: string | null;
  attachmentType?: string | null;
  attachmentName?: string | null;
  replyToId?: number | string | null;
  replyPreview?: {
    sender?: string;
    text?: string;
    attachmentType?: string | null;
  };
  isEdited?: boolean;
};

type Member = {
  id: number | string;
  name?: string;
  role?: string;
  joined_at?: string;
};

export const options = {
  headerShown: false,
};

const SOCKET_PATH = '/socket.io';
const WHATSAPP_BACKGROUND = {
  uri: 'https://res.cloudinary.com/dz0b4712v/image/upload/v1720233000/whatsapp_bg_pattern_x8l5b0.png',
};
const WHATSAPP_HEADER_GRADIENT = ['#075E54', '#128C7E'] as const;

// Get screen dimensions for responsive design
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const isSmallScreen = SCREEN_WIDTH < 375;
const isMediumScreen = SCREEN_WIDTH >= 375 && SCREEN_WIDTH < 768;
const isLargeScreen = SCREEN_WIDTH >= 768;

const formatTime = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ar-EG', {
    hour: 'numeric',
    minute: '2-digit',
  });
};

type MessagesMainTab = 'teachers' | 'groups' | 'packages';

// Skeleton Loader Components
const MessageSkeleton = ({ isMine, colors, colorScheme }: { isMine: boolean; colors: any; colorScheme: string }) => {
  const shimmerAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const opacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <View style={[styles.messageRow, isMine ? styles.messageRowMine : styles.messageRowOther]}>
      <View style={[
        styles.bubble,
        {
          backgroundColor: isMine
            ? (colorScheme === 'dark' ? '#1E3A2E' : '#DCF8C6')
            : (colorScheme === 'dark' ? colors.cardBackground : '#FFFFFF'),
          maxWidth: isSmallScreen ? '90%' : isMediumScreen ? '85%' : '75%',
        }
      ]}>
        <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: '80%', height: 14, marginBottom: 6, borderRadius: 8, opacity }]} />
        <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: '60%', height: 14, marginBottom: 8, borderRadius: 8, opacity }]} />
        <View style={styles.messageFooter}>
          <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: 50, height: 10, borderRadius: 4, opacity }]} />
        </View>
      </View>
    </View>
  );
};

const ChatItemSkeleton = ({ colors, colorScheme }: { colors: any; colorScheme: string }) => {
  const shimmerAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const opacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <View style={[styles.chatListItem, { borderBottomColor: colors.cardBorder }]}>
      <Animated.View style={[styles.chatListAvatar, { backgroundColor: colors.surfaceVariant, opacity }]} />
      <View style={styles.chatListBody}>
        <View style={styles.chatListHeader}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: '70%', height: 16, marginBottom: 6, borderRadius: 8, opacity }]} />
            <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: '50%', height: 12, borderRadius: 6, opacity }]} />
          </View>
          <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: 40, height: 12, borderRadius: 6, opacity }]} />
        </View>
      </View>
    </View>
  );
};

const ContactItemSkeleton = ({ colors, colorScheme }: { colors: any; colorScheme: string }) => {
  const shimmerAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const opacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <View style={[styles.teacherListItem, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
      <View style={styles.teacherAvatarContainer}>
        <Animated.View style={[styles.teacherAvatar, { backgroundColor: colors.surfaceVariant, opacity }]} />
      </View>
      <View style={styles.teacherBody}>
        <View style={styles.teacherHeaderRow}>
          <View style={styles.teacherInfo}>
            <View style={styles.teacherNameRow}>
              <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: 120, height: 16, borderRadius: 8, opacity }]} />
            </View>
            <View style={styles.teacherMessageRow}>
              <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: 150, height: 14, borderRadius: 7, opacity }]} />
            </View>
          </View>
          <View style={styles.teacherRightSection}>
            <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: 40, height: 12, borderRadius: 6, opacity }]} />
          </View>
        </View>
      </View>
    </View>
  );
};

const PackageSkeletonItem = ({ colors, colorScheme }: { colors: any; colorScheme: string }) => {
  const shimmerAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const opacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <View style={[styles.packageCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
      <View style={styles.packageHeaderRow}>
        <View style={{ flex: 1 }}>
          <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: '70%', height: 16, marginBottom: 6, borderRadius: 8, opacity }]} />
          <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: '50%', height: 12, borderRadius: 6, opacity }]} />
        </View>
        <Animated.View style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: 80, height: 24, borderRadius: 12, opacity }]} />
      </View>
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {Array.from({ length: 4 }).map((_, chipIndex) => (
          <Animated.View key={chipIndex} style={[styles.skeletonLine, { backgroundColor: colors.surfaceVariant, width: 80, height: 28, borderRadius: 14, opacity }]} />
        ))}
      </View>
    </View>
  );
};

const MessagesScreen = () => {
  const router = useRouter();
  const { theme } = useTheme();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isTeacher, setIsTeacher] = useState(false);
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<number | string | null>(null);
  const [activeDirect, setActiveDirect] = useState<{
    teacherId: number;
    name: string;
    avatar: string | null;
  } | null>(null);
  const [messagesByGroup, setMessagesByGroup] = useState<Record<string | number, ChatMessage[]>>({});
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [mainTab, setMainTab] = useState<MessagesMainTab>('groups');
  const [groupsSearchTerm, setGroupsSearchTerm] = useState('');

  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [contactsSearchTerm, setContactsSearchTerm] = useState('');
  const contactsFetchedRef = useRef(false);

  const [packages, setPackages] = useState<Package[]>([]);
  const [loadingPackages, setLoadingPackages] = useState(false);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [packagesSearchTerm, setPackagesSearchTerm] = useState('');
  const packagesFetchedRef = useRef(false);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState('');
  const [pendingImage, setPendingImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [membersVisible, setMembersVisible] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [permissionLoading, setPermissionLoading] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const messagesListRef = useRef<FlatList<ChatMessage>>(null);

  const socketEndpoint = useMemo(() => {
    if (baseUrl.defaults?.baseURL) {
      return baseUrl.defaults.baseURL.replace(/\/$/, '');
    }
    return 'https://api.e-monline.online';
  }, []);

  const activeGroup = useMemo(
    () => groups.find((group) => group.id === activeGroupId) || null,
    [groups, activeGroupId]
  );

  const canManagePermissions = useMemo(
    () => currentUser?.role === 'teacher' || currentUser?.role === 'admin',
    [currentUser]
  );

  const isStudent = currentUser?.role === 'student';
  const isDirectChat = !!activeDirect;
  // Disable input only for students in group chats when permission is off
  // Teachers and direct chats are always enabled
  const inputDisabled = !isDirectChat && isStudent && activeGroup?.allow_student_send === false;

  const filteredGroups = useMemo(() => {
    if (!groupsSearchTerm.trim()) return groups;
    return groups.filter((group) =>
      group.name?.toLowerCase().includes(groupsSearchTerm.trim().toLowerCase())
    );
  }, [groups, groupsSearchTerm]);

  const filteredContacts = useMemo(() => {
    if (!contactsSearchTerm.trim()) return contacts;
    const q = contactsSearchTerm.trim().toLowerCase();
    return contacts.filter((c) => {
      if (isTeacher) {
        return c.student?.name?.toLowerCase().includes(q);
      } else {
        return c.teacher?.name?.toLowerCase().includes(q);
      }
    });
  }, [contacts, contactsSearchTerm, isTeacher]);

  const filteredPackages = useMemo(() => {
    if (!packagesSearchTerm.trim()) return packages;
    const q = packagesSearchTerm.trim().toLowerCase();
    return packages.filter((p) => {
      const packageMatch =
        p.name?.toLowerCase().includes(q) || (p.grade_name || '').toLowerCase().includes(q);
      const subjectMatch = (p.subjects || []).some((s) => s.name?.toLowerCase().includes(q));
      return packageMatch || subjectMatch;
    });
  }, [packages, packagesSearchTerm]);

  const messagesForActiveGroup = useMemo(() => {
    if (!activeGroupId) return [];
    return messagesByGroup[activeGroupId] || [];
  }, [activeGroupId, messagesByGroup]);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const [userJson, storedToken] = await Promise.all([
          storage.getItem('user'),
          storage.getItem('token'),
        ]);
        if (userJson) {
          const user = JSON.parse(userJson);
          setCurrentUser(user);
          setIsTeacher(user?.role === 'teacher' || user?.role === 'admin');
        }
        if (storedToken) {
          setToken(storedToken);
        }
      } catch (error) {
        console.warn('Failed to load user data', error);
      }
    };
    loadUser();
  }, []);

  // Play simple notification sound - only for messages in other chats (not active chat)
  const playNotificationSound = useCallback(async (isActiveChat: boolean = false) => {
    // Don't play sound if the chat is active (open)
    if (isActiveChat) {
      return;
    }
    
    try {
      // Simple notification sound only for messages in other chats
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '',
          body: '',
          sound: 'default',
        },
        trigger: null,
      });
    } catch (error) {
      // Silent fail
    }
  }, []);


  const mapApiMessage = useCallback(
    (message: any): ChatMessage => {
      const senderId = message.sender_id ?? message.senderId;
      const mine =
        !!currentUser &&
        (String(senderId) === String(currentUser.id) || String(senderId) === String(currentUser._id));

      return {
        id: message.id,
        sender: message.sender_name || message.sender,
        senderId,
        text: message.text,
        timestamp: formatTime(message.created_at || message.timestamp),
        isMine: mine,
        attachmentUrl: message.attachment_url,
        attachmentType: message.attachment_type,
        attachmentName: message.attachment_name,
        replyToId: message.reply_to_message_id || message.reply_to || null,
        replyPreview: message.reply
          ? {
              sender: message.reply.sender_name,
              text: message.reply.text,
              attachmentType: message.reply.attachment_type,
            }
          : undefined,
        isEdited: message.is_edited || message.isEdited,
      };
    },
    [currentUser]
  );

  const updateGroupMeta = useCallback(
    (groupId: number | string, lastText?: string, time?: string) => {
      setGroups((prev) =>
        prev.map((group) => {
          if (group.id !== groupId) return group;
          return {
            ...group,
            lastMessage: lastText ?? group.lastMessage,
            lastTimestamp: time ?? group.lastTimestamp,
            unread: activeGroupId === groupId ? 0 : (group.unread ?? 0) + 1,
          };
        })
      );
    },
    [activeGroupId]
  );

  const fetchGroups = useCallback(async () => {
    setLoadingGroups(true);
    try {
      const { data } = await baseUrl.get('/api/chat/groups');
      
      // Use all_groups if available (includes grade_chat and package_subject_group)
      // Otherwise, merge groups and package_subject_groups
      let sourceGroups: any[] = [];
      
      if (data?.all_groups && Array.isArray(data.all_groups)) {
        sourceGroups = data.all_groups;
      } else {
        // Fallback: merge groups and package_subject_groups
        const gradeGroups = (data?.groups || []).map((g: any) => ({
          ...g,
          type: 'grade_chat',
          chat_group_id: g.id,
        }));
        const packageGroups = (data?.package_subject_groups || []).map((g: any) => ({
          ...g,
          type: 'package_subject_group',
        }));
        sourceGroups = [...gradeGroups, ...packageGroups];
      }
      
      const fetched = sourceGroups.map((group: any) => {
        if (group.type === 'package_subject_group') {
          // Package subject group
          return {
            id: group.chat_group_id || group.id,
            chat_group_id: group.chat_group_id,
            type: 'package_subject_group' as const,
            name: group.group?.name || group.group_name || 'مجموعة مادة',
            allow_student_send: group.allow_student_send,
            lastMessage: group.lastMessage,
            lastTimestamp: group.time || group.lastTimestamp,
            unread: group.unread ?? 0,
            package_subject_group_id: group.package_subject_group_id,
            subject: group.subject || {
              id: group.subject_id,
              name: group.subject_name,
            },
            group: group.group || {
              id: group.package_subject_group_id,
              name: group.group_name,
              schedule_days: group.schedule_days,
              schedule_time: group.schedule_time,
            },
          };
        } else {
          // Grade chat group
          return {
            id: group.id || group.chat_group_id,
            chat_group_id: group.chat_group_id || group.id,
            type: 'grade_chat' as const,
        name: group.name,
        grade_id: group.grade_id,
        owner_teacher_id: group.owner_teacher_id,
        allow_student_send: group.allow_student_send,
        lastMessage: group.lastMessage,
            lastTimestamp: group.time || group.lastTimestamp,
        unread: group.unread ?? 0,
            package_subject_group_id: group.package_subject_group_id,
          };
        }
      });
      
        setGroups(fetched);
    } catch (error) {
      console.warn('Failed to fetch groups', error);
      Alert.alert('خطأ', 'تعذر تحميل المجموعات، حاول مجدداً.');
    } finally {
      setLoadingGroups(false);
    }
  }, [activeGroupId, isTeacher]);

  useFocusEffect(
    useCallback(() => {
      fetchGroups();
    }, [fetchGroups])
  );

  const fetchContacts = useCallback(async () => {
    if (loadingContacts || contactsFetchedRef.current) return;
    setLoadingContacts(true);
    setContactsError(null);
    try {
      const { data } = await baseUrl.get('/api/chat/contacts');
      const allContacts = (data?.contacts || []) as ChatContact[];
      // Filter based on user role
      if (isTeacher) {
        // For teachers: show students only
        const studentContacts = allContacts.filter(c => c.type === 'student' && c.student);
        setContacts(studentContacts);
      } else {
        // For students: show teachers only
        const teacherContacts = allContacts.filter(c => c.type === 'teacher' && c.teacher);
        setContacts(teacherContacts);
      }
      contactsFetchedRef.current = true;
    } catch (error: any) {
      console.warn('Failed to fetch contacts', error);
      setContacts([]);
      setContactsError(
        isTeacher 
          ? error?.response?.data?.message || 'تعذر تحميل قائمة الطلاب المتاحين للشات.'
          : error?.response?.data?.message || 'تعذر تحميل المحاضرين المتاحين للشات.'
      );
    } finally {
      setLoadingContacts(false);
    }
  }, [isTeacher, loadingContacts]);

  const fetchPackages = useCallback(async () => {
    if (loadingPackages || packagesFetchedRef.current) return;
    setLoadingPackages(true);
    setPackagesError(null);
    try {
      const { data } = await baseUrl.get('/api/packages');
      setPackages((data?.packages || []) as Package[]);
      packagesFetchedRef.current = true;
    } catch (error: any) {
      console.warn('Failed to fetch packages', error);
      setPackages([]);
      setPackagesError(error?.response?.data?.message || 'تعذر تحميل مواد الباقة.');
    } finally {
      setLoadingPackages(false);
    }
  }, [loadingPackages]);

  useEffect(() => {
    if (activeGroup) {
      // Reset fetched flags when leaving chat
      contactsFetchedRef.current = false;
      packagesFetchedRef.current = false;
      return;
    }
    
    if (mainTab === 'teachers' && !contacts.length && !loadingContacts && !contactsError && !contactsFetchedRef.current) {
      fetchContacts();
    }
    if (mainTab === 'packages' && !packages.length && !loadingPackages && !packagesError && !packagesFetchedRef.current) {
      fetchPackages();
    }
  }, [
    activeGroup,
    mainTab,
    contacts.length,
    packages.length,
    loadingContacts,
    loadingPackages,
    contactsError,
    packagesError,
  ]);

  const fetchGroupMessages = useCallback(
    async (groupId: number | string) => {
      setLoadingMessages(true);
      try {
        // Use chat_group_id if available (for package_subject_groups), otherwise use groupId
        const activeGroup = groups.find(g => g.id === groupId);
        const actualGroupId = activeGroup?.chat_group_id || groupId;
        
        const { data } = await baseUrl.get(`/api/chat/groups/${actualGroupId}/history`, {
          params: { limit: 80 },
        });
        const transformed = (data?.messages || []).map(mapApiMessage);
        setMessagesByGroup((prev) => ({
          ...prev,
          [groupId]: transformed,
        }));
        const last = transformed[transformed.length - 1];
        if (last) {
          updateGroupMeta(groupId, last.text, last.timestamp);
        }
      } catch (error) {
        console.warn('Failed to fetch messages', error);
        Alert.alert('خطأ', 'تعذر تحميل الرسائل.');
      } finally {
        setLoadingMessages(false);
      }
    },
    [mapApiMessage, updateGroupMeta, groups]
  );

  const fetchDirectMessages = useCallback(
    async (teacherId: number, chatGroupIdHint?: number | string) => {
      setLoadingMessages(true);
      try {
        const { data } = await baseUrl.get(`/api/chat/direct/${teacherId}/messages`, {
          params: { limit: 80 },
        });
        const chatGroupId = data?.chat_group_id ?? chatGroupIdHint;
        const transformed = (data?.messages || []).map(mapApiMessage);
        
        // If we got a real chat_group_id and had a temp one, update activeGroupId
        if (chatGroupId && String(chatGroupIdHint || '').startsWith('temp-')) {
          setActiveGroupId(chatGroupId);
          // Move messages from temp key to real key
          setMessagesByGroup((prev) => {
            const tempMessages = prev[chatGroupIdHint!] || [];
            const { [chatGroupIdHint!]: _, ...rest } = prev;
            return { ...rest, [chatGroupId]: transformed.length ? transformed : tempMessages };
          });
        } else if (chatGroupId) {
          setMessagesByGroup((prev) => ({
            ...prev,
            [chatGroupId]: transformed,
          }));
          // Update activeGroupId if it was temp
          if (String(chatGroupIdHint || '').startsWith('temp-')) {
            setActiveGroupId(chatGroupId);
          }
        } else if (chatGroupIdHint) {
          // No chat_group_id yet, but we have a hint (temp ID), store messages there
          setMessagesByGroup((prev) => ({
            ...prev,
            [chatGroupIdHint]: transformed,
          }));
        }
      } catch (error) {
        console.warn('Failed to fetch direct messages', error);
        // Don't show error if it's just that there's no chat yet (404 or similar)
        if ((error as any)?.response?.status !== 404) {
          Alert.alert('خطأ', 'تعذر تحميل الرسائل.');
        }
      } finally {
        setLoadingMessages(false);
      }
    },
    [mapApiMessage]
  );

  const connectSocket = useCallback(
    async (authToken: string | null) => {
      if (!authToken) return;
      try {
        const socket = io(socketEndpoint, {
          path: SOCKET_PATH,
          transports: ['websocket'],
          auth: { token: authToken },
        });
        socketRef.current = socket;

        socket.on('chat:new-message', (payload: any) => {
          const message = payload?.message || payload;
          if (!message || !message.id) return;
          
          // Get group_id from various possible locations
          const messageGroupId = payload?.group_id || payload?.message?.group_id || payload?.chat_group_id || payload?.message?.chat_group_id || message?.group_id || message?.chat_group_id;
          
          // Check if this is for a direct chat (activeDirect is set)
          const isDirectChat = !!activeDirect;
          const currentUserId = currentUser?.id || currentUser?._id;
          const messageSenderId = message?.sender_id || message?.senderId;
          
          // For direct chats, handle messages even without group_id
          if (isDirectChat && activeDirect?.teacherId) {
            // Check if message is from or to the active direct chat participant
            const isFromTeacher = Number(messageSenderId) === Number(activeDirect.teacherId);
            const isFromCurrentUser = currentUserId && Number(messageSenderId) === Number(currentUserId);
            
            if (isFromTeacher || isFromCurrentUser) {
              // This is a direct chat message
              let groupIdKey: number | string = activeGroupId || `temp-${activeDirect.teacherId}`;
              
              // If we got a real group_id, use it
              if (messageGroupId) {
                groupIdKey = messageGroupId;
                // Update activeGroupId if it was temp
                if (String(activeGroupId || '').startsWith('temp-')) {
                  setActiveGroupId(messageGroupId);
                  // Move messages from temp key to real key
          setMessagesByGroup((prev) => {
                    const tempMessages = prev[activeGroupId || ''] || [];
                    const { [activeGroupId || '']: _, ...rest } = prev;
                    return { ...rest, [messageGroupId]: tempMessages };
                  });
                }
              }
              
              const incoming = mapApiMessage(message);
              const isMessageFromMe = incoming.isMine;
              
              // Check if this is the active chat
              const isActiveChat = activeGroupId === groupIdKey || (String(activeGroupId || '').startsWith('temp-') && String(groupIdKey).startsWith('temp-'));
              
              setMessagesByGroup((prev) => {
                const list = prev[groupIdKey] || [];
                if (list.some((msg) => String(msg.id) === String(incoming.id))) return prev;
            return {
              ...prev,
                  [groupIdKey]: [...list, incoming],
            };
          });
              
              // Play notification sound only if message is not from current user
              // Different sound for active chat vs other chats (like WhatsApp)
              if (!isMessageFromMe) {
                playNotificationSound(isActiveChat);
              }
              
              // Update contacts list
              setContacts((prev) =>
                prev.map((contact) => {
                  const isForThisContact = 
                    (isTeacher && contact.student && Number(contact.student.id) === Number(activeDirect.teacherId)) ||
                    (!isTeacher && contact.teacher && Number(contact.teacher.id) === Number(activeDirect.teacherId));
                  
                  if (isForThisContact) {
                    const isActiveChat = activeGroupId === groupIdKey;
                    const messageId = typeof message.id === 'number' ? message.id : Number(message.id);
                    if (Number.isNaN(messageId)) return contact;
                    
                    const senderIdNum = typeof messageSenderId === 'number' ? messageSenderId : Number(messageSenderId || 0);
                    
                    return {
                      ...contact,
                      direct_chat_group_id: contact.direct_chat_group_id || (messageGroupId ? Number(messageGroupId) : null),
                      last_message: {
                        id: messageId,
                        text: message.text || '',
                        sender_id: senderIdNum,
                        created_at: message.created_at || new Date().toISOString(),
                        attachment_url: message.attachment_url || null,
                        attachment_type: message.attachment_type || null,
                      },
                      unread_count: isActiveChat ? 0 : (contact.unread_count || 0) + 1,
                    };
                  }
                  return contact;
                })
              );
              
              // Scroll to bottom if this is the active chat
              if (activeGroupId === groupIdKey || (String(activeGroupId || '').startsWith('temp-') && String(groupIdKey).startsWith('temp-'))) {
                setTimeout(() => {
                  messagesListRef.current?.scrollToEnd({ animated: true });
                }, 100);
              }
              
              return; // Exit early for direct chat messages
            }
          }
          
          // For group chats or messages with group_id
          if (!messageGroupId) return;
          
          // Find the group by chat_group_id (for package_subject_groups) or id (for grade_chat)
          const matchingGroup = groups.find(
            g => (g.chat_group_id && Number(g.chat_group_id) === Number(messageGroupId)) || 
                 (g.id && Number(g.id) === Number(messageGroupId))
          );
          
          // For direct chats, use the activeGroupId or find by matching the group_id
          let groupIdKey: number | string;
          if (isDirectChat && activeGroupId) {
            // Check if the message belongs to the active direct chat
            const activeGroupIdNum = String(activeGroupId).startsWith('temp-') 
              ? null 
              : Number(activeGroupId);
            if (activeGroupIdNum && Number(messageGroupId) === activeGroupIdNum) {
              groupIdKey = activeGroupId;
            } else if (matchingGroup) {
              groupIdKey = matchingGroup.id;
            } else {
              // New direct chat group, use the group_id from payload
              groupIdKey = messageGroupId;
              // Update activeGroupId if it was temp
              if (String(activeGroupId).startsWith('temp-')) {
                setActiveGroupId(messageGroupId);
                // Move messages from temp key to real key
                setMessagesByGroup((prev) => {
                  const tempMessages = prev[activeGroupId] || [];
                  const { [activeGroupId]: _, ...rest } = prev;
                  return { ...rest, [messageGroupId]: tempMessages };
                });
              }
            }
          } else {
            groupIdKey = matchingGroup?.id || messageGroupId;
          }
          
          const groupMessage = payload.message || payload;
          const incoming = mapApiMessage(groupMessage);
          const isMessageFromMe = incoming.isMine;
          
          // Check if this is the active chat
          const isActiveChat = activeGroupId === groupIdKey;
          
          setMessagesByGroup((prev) => {
            const list = prev[groupIdKey] || [];
            if (list.some((msg) => String(msg.id) === String(incoming.id))) return prev;
            return {
              ...prev,
              [groupIdKey]: [...list, incoming],
            };
          });
          
          // Play notification sound only if message is not from current user
          // Different sound for active chat vs other chats (like WhatsApp)
          if (!isMessageFromMe) {
            playNotificationSound(isActiveChat);
          }
          
          // Update group meta or contact list
          if (matchingGroup || isDirectChat) {
          updateGroupMeta(
              groupIdKey,
              groupMessage.text || groupMessage.attachment_name || 'مرفق',
              formatTime(groupMessage.created_at)
            );
          }
          
          // Update contacts list for direct chat messages
          // Check if this message belongs to any contact in our list
          const groupMessageSenderId = groupMessage.sender_id || groupMessage.senderId;
          
          setContacts((prev) =>
            prev.map((contact) => {
              // Check if this message is for this contact
              // Match by sender ID or by direct_chat_group_id
              const isForThisContact = 
                (isTeacher && contact.student && 
                 (Number(contact.student.id) === Number(groupMessageSenderId) || 
                  (contact.direct_chat_group_id && Number(contact.direct_chat_group_id) === Number(messageGroupId)))) ||
                (!isTeacher && contact.teacher && 
                 (Number(contact.teacher.id) === Number(groupMessageSenderId) || 
                  (contact.direct_chat_group_id && Number(contact.direct_chat_group_id) === Number(messageGroupId))));
              
              if (isForThisContact) {
                const isActiveChat = activeGroupId === groupIdKey;
                if (!groupMessage.id) return contact; // Skip if no message ID
                
                const groupMessageId = typeof groupMessage.id === 'number' ? groupMessage.id : Number(groupMessage.id);
                if (Number.isNaN(groupMessageId)) return contact; // Skip if invalid ID
                
                const groupSenderId = groupMessage.sender_id || groupMessage.senderId;
                const groupSenderIdNum = typeof groupSenderId === 'number' ? groupSenderId : Number(groupSenderId || 0);
                
                return {
                  ...contact,
                  direct_chat_group_id: contact.direct_chat_group_id || Number(messageGroupId),
                  last_message: {
                    id: groupMessageId,
                    text: groupMessage.text || '',
                    sender_id: groupSenderIdNum,
                    created_at: groupMessage.created_at || new Date().toISOString(),
                    attachment_url: groupMessage.attachment_url || null,
                    attachment_type: groupMessage.attachment_type || null,
                  },
                  unread_count: isActiveChat ? 0 : (contact.unread_count || 0) + 1,
                };
              }
              return contact;
            })
          );
          
          // Scroll to bottom if this is the active chat
          if (activeGroupId === groupIdKey) {
            setTimeout(() => {
              messagesListRef.current?.scrollToEnd({ animated: true });
            }, 100);
          }
        });

        socket.on('chat:message-updated', (payload: any) => {
          const msg = payload?.message || payload;
          if (!msg?.id) return;
          const msgGroupId = msg.group_id || payload?.group_id;
          if (!msgGroupId) return;
          
          // Find the group or direct chat
          const matchingGroup = groups.find(
            g => (g.chat_group_id && Number(g.chat_group_id) === Number(msgGroupId)) || 
                 (g.id && Number(g.id) === Number(msgGroupId))
          );
          const groupIdKey = matchingGroup?.id || msgGroupId;
          
          // Update message in messagesByGroup
          setMessagesByGroup((prev) => {
            const groupMessages = prev[groupIdKey] || [];
            const updated = groupMessages.map((m) =>
              String(m.id) === String(msg.id) ? { ...m, ...mapApiMessage(msg), isEdited: true } : m
            );
            return { ...prev, [groupIdKey]: updated };
          });
          
          // Update contact last_message if it's the same message
          setContacts((prev) =>
            prev.map((contact) => {
              if (contact.last_message && contact.last_message.id === msg.id) {
                return {
                  ...contact,
                  last_message: {
                    ...contact.last_message,
                    text: msg.text || contact.last_message.text,
                  },
                };
              }
              return contact;
            })
          );
        });

        socket.on('chat:message-deleted', (payload: any) => {
          const messageId = payload?.message_id || payload?.id || payload?.message?.id;
          if (!messageId) return;
          const msgGroupId = payload?.group_id || payload?.message?.group_id;
          if (!msgGroupId) return;
          
          // Find the group or direct chat
          const matchingGroup = groups.find(
            g => (g.chat_group_id && Number(g.chat_group_id) === Number(msgGroupId)) || 
                 (g.id && Number(g.id) === Number(msgGroupId))
          );
          const groupIdKey = matchingGroup?.id || msgGroupId;
          
          // Remove message from messagesByGroup
          setMessagesByGroup((prev) => {
            const groupMessages = prev[groupIdKey] || [];
            const filtered = groupMessages.filter((m) => String(m.id) !== String(messageId));
            return { ...prev, [groupIdKey]: filtered };
          });
          
          // Update contact last_message if it was deleted
          setContacts((prev) =>
            prev.map((contact) => {
              if (contact.last_message && contact.last_message.id === messageId) {
                // Find the previous message in the chat or set to null
                const groupMessages = messagesByGroup[groupIdKey] || [];
                const previousMessage = groupMessages
                  .filter((m) => String(m.id) !== String(messageId))
                  .sort((a: any, b: any) => 
                    new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
                  )[0];
                
                if (previousMessage) {
                  const prevId = typeof previousMessage.id === 'number' 
                    ? previousMessage.id 
                    : Number(previousMessage.id);
                  const prevSenderId = previousMessage.senderId 
                    ? (typeof previousMessage.senderId === 'number' 
                        ? previousMessage.senderId 
                        : Number(previousMessage.senderId))
                    : 0;
                  
                  return {
                    ...contact,
                    last_message: {
                      id: prevId,
                      text: previousMessage.text || '',
                      sender_id: prevSenderId,
                      created_at: previousMessage.timestamp || new Date().toISOString(),
                      attachment_url: previousMessage.attachmentUrl || null,
                      attachment_type: previousMessage.attachmentType || null,
                    },
                  };
                } else {
                  return {
                    ...contact,
                    last_message: null,
                  };
                }
              }
              return contact;
            })
          );
        });

        socket.on('chat:permission-changed', (payload: any) => {
          if (!payload?.groupId) return;
          setGroups((prev) =>
            prev.map((group) => {
              // Match by chat_group_id (for package_subject_groups) or id (for grade_chat)
              const matches = (group.chat_group_id && group.chat_group_id === payload.groupId) || 
                             group.id === payload.groupId;
              return matches
                ? { ...group, allow_student_send: payload.allow_student_send }
                : group;
            })
          );
        });

        socket.on('connect_error', (err: any) => {
          console.warn('Socket connect error', err?.message);
        });
      } catch (error) {
        console.warn('Socket connection failed', error);
      }
    },
    [mapApiMessage, socketEndpoint, updateGroupMeta, groups, activeDirect, activeGroupId, isTeacher, messagesByGroup]
  );

  useEffect(() => {
    if (!token) return;
    connectSocket(token);
    return () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, [token, connectSocket]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;
    groups.forEach((group) => {
      // Use chat_group_id if available (for package_subject_groups), otherwise use id
      const groupIdToJoin = group.chat_group_id || group.id;
      socket.emit('chat:join-group', groupIdToJoin);
    });
  }, [groups]);

  useEffect(() => {
    if (!activeGroupId) return;
    if (!messagesByGroup[activeGroupId]) {
      if (activeDirect?.teacherId) {
        fetchDirectMessages(activeDirect.teacherId, activeGroupId);
      } else {
        fetchGroupMessages(activeGroupId);
      }
    }
  }, [activeDirect?.teacherId, activeGroupId, fetchDirectMessages, fetchGroupMessages, messagesByGroup]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    if (!activeGroupId) return;
    
    if (activeDirect?.teacherId) {
      // Direct chat: join direct chat room
      socket.emit('chat:join-direct', { otherId: activeDirect.teacherId }, (ack: any) => {
        if (ack?.chat_group_id) {
          const realGroupId = ack.chat_group_id;
          // Update activeGroupId if we had a temp one
          if (String(activeGroupId).startsWith('temp-')) {
            setActiveGroupId(realGroupId);
            // Move messages from temp key to real key
            setMessagesByGroup((prev) => {
              const tempMessages = prev[activeGroupId] || [];
              const { [activeGroupId]: _, ...rest } = prev;
              return { ...rest, [realGroupId]: tempMessages };
            });
          }
          // Join the group room for this direct chat
          socket.emit('chat:join-group', realGroupId);
          socket.emit('chat:join-group', `group:${realGroupId}`);
        } else if (!String(activeGroupId).startsWith('temp-')) {
          // We have a real group ID, join it
          socket.emit('chat:join-group', activeGroupId);
          socket.emit('chat:join-group', `group:${activeGroupId}`);
        }
      });
    } else {
      // Group chat: For package_subject_groups, use chat_group_id instead of id
      const activeGroup = groups.find(g => g.id === activeGroupId);
      const groupIdToJoin = activeGroup?.chat_group_id || activeGroupId;
      
      // Join group room
      socket.emit('chat:join-group', groupIdToJoin);
      socket.emit('chat:join-group', `group:${groupIdToJoin}`);
    }
  }, [activeGroupId, activeDirect, groups]);

  // Scroll to bottom when messages are loaded or activeGroupId changes
  useEffect(() => {
    if (!activeGroupId) return;
    const messages = messagesByGroup[activeGroupId];
    if (!messages?.length) return;
    
    // Use a longer timeout to ensure FlatList is fully rendered
    const timeout = setTimeout(() => {
      try {
        messagesListRef.current?.scrollToEnd({ animated: false });
      } catch (e) {
        // If scrollToEnd fails, try scrollToIndex
        const lastIndex = messages.length - 1;
        if (lastIndex >= 0) {
          messagesListRef.current?.scrollToIndex({ 
            index: lastIndex, 
            animated: false,
            viewPosition: 1 
          });
        }
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [messagesByGroup, activeGroupId]);

  // Scroll to bottom when new messages arrive in active chat
  useEffect(() => {
    if (!activeGroupId) return;
    const messages = messagesByGroup[activeGroupId];
    if (!messages?.length) return;
    
    const timeout = setTimeout(() => {
      try {
      messagesListRef.current?.scrollToEnd({ animated: true });
      } catch (e) {
        const lastIndex = messages.length - 1;
        if (lastIndex >= 0) {
          messagesListRef.current?.scrollToIndex({ 
            index: lastIndex, 
            animated: true,
            viewPosition: 1 
          });
        }
      }
    }, 100);
    return () => clearTimeout(timeout);
  }, [activeGroupId, messagesByGroup]);

  // Handle back button when chat is open
  useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      // If chat is open, close it and return to list
      if (activeGroupId || activeDirect) {
        handleBackToList();
        return true; // Prevent default behavior
      }
      // If no chat is open, allow default behavior (go to previous screen)
      return false;
    });

    return () => backHandler.remove();
  }, [activeGroupId, activeDirect]);

  const handleSelectGroup = (groupId: number | string) => {
    setActiveGroupId(groupId);
    setActiveDirect(null);
    setReplyTarget(null);
    setEditingMessage(null);
    setPendingImage(null);
    setInputValue('');
  };

  const handleSelectContact = (contact: ChatContact) => {
    if (isTeacher && contact.student) {
      // Teacher chatting with student
      // If direct_chat_group_id is null, we'll create it when sending first message
      if (contact.direct_chat_group_id) {
        setActiveGroupId(contact.direct_chat_group_id);
      } else {
        // Set a temporary group ID that will be replaced when the first message is sent
        setActiveGroupId(`temp-${contact.student.id}`);
      }
      setActiveDirect({
        teacherId: contact.student.id,
        name: contact.student.name,
        avatar: contact.student.avatar,
      });
    } else if (!isTeacher && contact.teacher) {
      // Student chatting with teacher - same design as teacher
      // If direct_chat_group_id is null, we'll create it when sending first message
      if (contact.direct_chat_group_id) {
        setActiveGroupId(contact.direct_chat_group_id);
      } else {
        // Set a temporary group ID that will be replaced when the first message is sent
        setActiveGroupId(`temp-${contact.teacher.id}`);
      }
      setActiveDirect({
        teacherId: contact.teacher.id,
        name: contact.teacher.name,
        avatar: contact.teacher.avatar,
      });
    }
    setReplyTarget(null);
    setEditingMessage(null);
    setPendingImage(null);
    setInputValue('');
  };

const handleBackToList = () => {
  setActiveGroupId(null);
  setActiveDirect(null);
  setReplyTarget(null);
  setEditingMessage(null);
  setPendingImage(null);
  setInputValue('');
};

  const handleSendText = async () => {
    if (!activeGroupId || !inputValue.trim() || inputDisabled) return;
    setSending(true);
    try {
      if (activeDirect?.teacherId) {
        // Direct chat: teacher with student OR student with teacher
        const payload: Record<string, any> = {
          message: inputValue.trim(),
        };
        if (replyTarget?.id) {
          payload.reply_to_message_id = replyTarget.id;
        }
        const { data } = await baseUrl.post(`/api/chat/direct/${activeDirect.teacherId}/messages`, payload);
        const chatGroupId = data?.chat_group_id ?? activeGroupId;
        // If we had a temp group ID, replace it with the real one
        if (String(activeGroupId).startsWith('temp-') && chatGroupId) {
          setActiveGroupId(chatGroupId);
          // Move messages from temp key to real key
          setMessagesByGroup((prev) => {
            const tempMessages = prev[activeGroupId] || [];
            const { [activeGroupId]: _, ...rest } = prev;
            return { ...rest, [chatGroupId]: tempMessages };
          });
        } else if (chatGroupId !== activeGroupId && !String(activeGroupId).startsWith('temp-')) {
          setActiveGroupId(chatGroupId);
        }
        // Don't add message here - let socket event handle it to avoid duplicates
      } else {
        // For package_subject_groups, use chat_group_id instead of id
        const activeGroup = groups.find(g => g.id === activeGroupId);
        const actualGroupId = activeGroup?.chat_group_id || activeGroupId;
        
        const payload: Record<string, any> = { text: inputValue.trim() };
        if (replyTarget?.id) {
          payload.reply_to = replyTarget.id;
        }
        await baseUrl.post(`/api/chat/groups/${actualGroupId}/messages`, payload);
        // Don't add message here - let socket event handle it to avoid duplicates
        // The socket event will also update group meta
      }

      setInputValue('');
      setReplyTarget(null);
    } catch (error) {
      console.warn('Failed to send message', error);
      Alert.alert('خطأ', 'تعذر إرسال الرسالة.');
    } finally {
      setSending(false);
    }
  };

  const handlePickImage = async () => {
    if (activeDirect?.teacherId) return;
    if (inputDisabled) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('الصلاحيات', 'نحتاج إلى إذن للوصول للصور.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.8,
      allowsMultipleSelection: false,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
    });
    if (result.canceled || !result.assets?.length) return;
    setPendingImage(result.assets[0]);
  };

  const handleSendImage = async () => {
    if (activeDirect?.teacherId) return;
    if (!activeGroupId || !pendingImage || inputDisabled) return;
    setSending(true);
    try {
      const formData = new FormData();
      formData.append('file', {
        uri: pendingImage.uri,
        type: pendingImage.mimeType || 'image/jpeg',
        name: pendingImage.fileName || `image-${Date.now()}.jpg`,
      } as any);
      if (inputValue.trim()) {
        formData.append('text', inputValue.trim());
      }
      if (replyTarget?.id) {
        formData.append('reply_to', String(replyTarget.id));
      }
      
      // For package_subject_groups, use chat_group_id instead of id
      const activeGroup = groups.find(g => g.id === activeGroupId);
      const actualGroupId = activeGroup?.chat_group_id || activeGroupId;
      
      await baseUrl.post(
        `/api/chat/groups/${actualGroupId}/attachments`,
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
        }
      );
      // Don't add message here - let socket event handle it to avoid duplicates
      // The socket event will also update group meta
      setPendingImage(null);
      setInputValue('');
      setReplyTarget(null);
    } catch (error) {
      console.warn('Failed to send attachment', error);
      Alert.alert('خطأ', 'تعذر رفع المرفق.');
    } finally {
      setSending(false);
    }
  };

  const startEditing = (message: ChatMessage) => {
    setEditingMessage(message);
    setEditText(message.text || '');
    setInputValue(message.text || '');
  };

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setEditText('');
    setInputValue('');
  };

  const handleSaveEdit = async () => {
    if (!editingMessage || !editText.trim()) return;
    setSending(true);
    try {
      await baseUrl.put(`/api/chat/messages/${editingMessage.id}`, {
        text: editText.trim(),
      });
      setMessagesByGroup((prev) => {
        const updated = { ...prev };
        Object.keys(updated).forEach((groupId) => {
          updated[groupId] = updated[groupId].map((msg) =>
            msg.id === editingMessage.id ? { ...msg, text: editText.trim(), isEdited: true } : msg
          );
        });
        return updated;
      });
      setInputValue('');
      handleCancelEdit();
    } catch (error) {
      console.warn('Failed to edit message', error);
      Alert.alert('خطأ', 'تعذر تعديل الرسالة.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = (message: ChatMessage) => {
    Alert.alert('حذف الرسالة', 'هل تريد حذف هذه الرسالة؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            await baseUrl.delete(`/api/chat/messages/${message.id}`);
            setMessagesByGroup((prev) => {
              const updated = { ...prev };
              Object.keys(updated).forEach((groupId) => {
                updated[groupId] = updated[groupId].filter((msg) => msg.id !== message.id);
              });
              return updated;
            });
          } catch (error) {
            console.warn('Failed to delete message', error);
            Alert.alert('خطأ', 'تعذر حذف الرسالة.');
          }
        },
      },
    ]);
  };

  const handleTogglePermission = async () => {
    if (!activeGroup || !canManagePermissions) return;
    setPermissionLoading(true);
    try {
      const newValue = !activeGroup.allow_student_send;
      // For package_subject_groups, use chat_group_id instead of id
      const actualGroupId = activeGroup.chat_group_id || activeGroup.id;
      
      await baseUrl.patch(`/api/chat/groups/${actualGroupId}/permission`, {
        allow_student_send: newValue,
      });
      setGroups((prev) =>
        prev.map((group) =>
          group.id === activeGroup.id ? { ...group, allow_student_send: newValue } : group
        )
      );
    } catch (error) {
      console.warn('Failed to toggle permission', error);
      Alert.alert('خطأ', 'تعذر تغيير الصلاحيات.');
    } finally {
      setPermissionLoading(false);
    }
  };

  const openMembersModal = async () => {
    if (!activeGroupId) return;
    setMembersVisible(true);
    setMembersLoading(true);
    try {
      // For package_subject_groups, use chat_group_id instead of id
      const activeGroup = groups.find(g => g.id === activeGroupId);
      const actualGroupId = activeGroup?.chat_group_id || activeGroupId;
      
      const { data } = await baseUrl.get(`/api/chat/groups/${actualGroupId}/members`);
      setMembers(data?.members || []);
    } catch (error) {
      console.warn('Failed to fetch members', error);
      Alert.alert('خطأ', 'تعذر تحميل الأعضاء.');
    } finally {
      setMembersLoading(false);
    }
  };

  const closeMembersModal = () => setMembersVisible(false);

  const renderGroupListItem = ({ item }: { item: ChatGroup }) => {
    const isPackageSubjectGroup = item.type === 'package_subject_group';
    const displayName = isPackageSubjectGroup 
      ? `${item.subject?.name || 'مادة'} - ${item.group?.name || 'مجموعة'}`
      : (item.name || 'بدون اسم');
    
    return (
      <TouchableOpacity 
        style={[styles.chatListItem, { borderBottomColor: colors.cardBorder }]} 
        activeOpacity={0.9} 
        onPress={() => handleSelectGroup(item.id)}
      >
        <View style={[styles.chatListAvatar, { backgroundColor: colors.primary }]}>
          <MaterialIcons 
            name={isPackageSubjectGroup ? "menu-book" : "group"} 
            size={26} 
            color="#FFFFFF" 
          />
        </View>
        <View style={styles.chatListBody}>
          <View style={styles.chatListHeader}>
            <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={[styles.chatListName, { color: colors.text }]} numberOfLines={1}>
                {displayName}
            </Text>
              {isPackageSubjectGroup && item.subject && (
                <Text style={[styles.chatListSubtext, { color: colors.secondary }]} numberOfLines={1}>
                  {item.subject.name}
                </Text>
              )}
            </View>
            <Text style={[styles.chatListTime, { color: colors.secondary }]}>{item.lastTimestamp || ''}</Text>
          </View>
          <Text style={[styles.chatListPreview, { color: colors.secondary }]} numberOfLines={1}>
            {item.lastMessage || 'لا توجد رسائل بعد'}
          </Text>
        </View>
        {item.unread ? (
          <View style={[styles.chatListBadge, { backgroundColor: colors.primary }]}>
            <Text style={styles.chatListBadgeText}>{item.unread > 99 ? '99+' : item.unread}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const renderTeacherItem = ({ item }: { item: ChatContact }) => {
    if (isTeacher && item.student) {
      // Teacher view: show student
      const avatar = item.student.avatar?.trim() || '';
      const lastMessage = item.last_message;
      const unreadCount = item.unread_count || 0;
      const hasUnread = unreadCount > 0;
      const lastMessageText = lastMessage?.text || '';
      const lastMessageTime = lastMessage?.created_at ? formatTime(lastMessage.created_at) : '';
      const hasAttachment = lastMessage?.attachment_url && lastMessage?.attachment_type;
      const attachmentType = lastMessage?.attachment_type;
      
      return (
        <TouchableOpacity
          style={[
            styles.teacherListItem, 
            { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder },
            hasUnread && { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#F8FAFC', borderColor: colors.primary }
          ]}
          activeOpacity={0.85}
          onPress={() => handleSelectContact(item)}
        >
          <View style={styles.teacherAvatarContainer}>
            <View style={[styles.teacherAvatar, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E0F2FE' }]}>
              {avatar ? (
                <Image source={{ uri: avatar }} style={styles.teacherAvatarImage} />
              ) : (
                <View style={styles.teacherAvatarPlaceholder}>
                  <Text style={[styles.teacherAvatarInitial, { color: colors.primary }]}>{item.student.name?.[0]?.toUpperCase() || '؟'}</Text>
                </View>
              )}
            </View>
            {hasUnread && (
              <View style={[styles.unreadBadge, { backgroundColor: colors.error }]}>
                <Text style={styles.unreadBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            )}
          </View>
          <View style={styles.teacherBody}>
            <View style={styles.teacherHeaderRow}>
              <View style={styles.teacherInfo}>
                <View style={styles.teacherNameRow}>
                  <Text style={[styles.teacherName, { color: colors.text }, hasUnread && { color: colors.primary, fontWeight: '700' }]} numberOfLines={1}>
                    {item.student.name}
                  </Text>
                  {hasUnread && (
                    <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
                  )}
                </View>
                <View style={styles.teacherMessageRow}>
                  {lastMessageText ? (
                    <>
                      {hasAttachment && (
                        <MaterialIcons 
                          name={attachmentType === 'image' ? 'image' : 'attach-file'} 
                          size={14} 
                          color={colors.secondary} 
                          style={{ marginLeft: 4 }}
                        />
                      )}
                      <Text style={[styles.teacherMeta, { color: hasUnread ? colors.text : colors.secondary }]} numberOfLines={1}>
                        {hasAttachment 
                          ? (attachmentType === 'image' ? 'صورة' : 'مرفق')
                          : lastMessageText}
                      </Text>
                    </>
                  ) : (
                    <Text style={[styles.teacherMetaPlaceholder, { color: colors.secondary }]} numberOfLines={1}>
                      اضغط لبدء المحادثة
                    </Text>
                  )}
                </View>
              </View>
              <View style={styles.teacherRightSection}>
                {lastMessageTime ? (
                  <Text style={[styles.teacherTime, { color: hasUnread ? colors.primary : colors.secondary }]}>
                    {lastMessageTime}
                  </Text>
                ) : null}
                <MaterialIcons name="chevron-left" size={20} color={colors.secondary} />
              </View>
            </View>
          </View>
        </TouchableOpacity>
      );
    } else if (!isTeacher && item.teacher) {
      // Student view: show teacher
      const avatar = item.teacher.avatar?.trim() || '';
      const lastMessage = item.last_message;
      const unreadCount = item.unread_count || 0;
      const hasUnread = unreadCount > 0;
      const lastMessageText = lastMessage?.text || '';
      const lastMessageTime = lastMessage?.created_at ? formatTime(lastMessage.created_at) : '';
      const hasAttachment = lastMessage?.attachment_url && lastMessage?.attachment_type;
      const attachmentType = lastMessage?.attachment_type;
      
      return (
        <TouchableOpacity
          style={[
            styles.teacherListItem, 
            { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder },
            hasUnread && { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#F8FAFC', borderColor: colors.primary }
          ]}
          activeOpacity={0.85}
          onPress={() => handleSelectContact(item)}
        >
          <View style={styles.teacherAvatarContainer}>
            <View style={[styles.teacherAvatar, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E0F2FE' }]}>
              {avatar ? (
                <Image source={{ uri: avatar }} style={styles.teacherAvatarImage} />
              ) : (
                <View style={styles.teacherAvatarPlaceholder}>
                  <Text style={[styles.teacherAvatarInitial, { color: colors.primary }]}>{item.teacher.name?.[0]?.toUpperCase() || '؟'}</Text>
                </View>
              )}
            </View>
            {hasUnread && (
              <View style={[styles.unreadBadge, { backgroundColor: colors.error }]}>
                <Text style={styles.unreadBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            )}
          </View>
          <View style={styles.teacherBody}>
            <View style={styles.teacherHeaderRow}>
              <View style={styles.teacherInfo}>
                <View style={styles.teacherNameRow}>
                  <Text style={[styles.teacherName, { color: colors.text }, hasUnread && { color: colors.primary, fontWeight: '700' }]} numberOfLines={1}>
                    {item.teacher.name}
                  </Text>
                  {hasUnread && (
                    <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
                  )}
                </View>
                <View style={styles.teacherMessageRow}>
                  {lastMessageText ? (
                    <>
                      {hasAttachment && (
                        <MaterialIcons 
                          name={attachmentType === 'image' ? 'image' : 'attach-file'} 
                          size={14} 
                          color={colors.secondary} 
                          style={{ marginLeft: 4 }}
                        />
                      )}
                      <Text style={[styles.teacherMeta, { color: hasUnread ? colors.text : colors.secondary }]} numberOfLines={1}>
                        {hasAttachment 
                          ? (attachmentType === 'image' ? 'صورة' : 'مرفق')
                          : lastMessageText}
                      </Text>
                    </>
                  ) : (
                    <Text style={[styles.teacherMetaPlaceholder, { color: colors.secondary }]} numberOfLines={1}>
                      اضغط لبدء المحادثة
                    </Text>
                  )}
                </View>
              </View>
              <View style={styles.teacherRightSection}>
                {lastMessageTime ? (
                  <Text style={[styles.teacherTime, { color: hasUnread ? colors.primary : colors.secondary }]}>
                    {lastMessageTime}
                  </Text>
                ) : null}
                <MaterialIcons name="chevron-left" size={20} color={colors.secondary} />
              </View>
            </View>
          </View>
        </TouchableOpacity>
      );
    }
    return null;
  };

  const renderPackageItem = ({ item }: { item: Package }) => {
    const subjects = item.subjects || [];
    return (
      <TouchableOpacity
        style={styles.packageCard}
        activeOpacity={0.9}
        onPress={() => router.push(`/package/${item.id}` as never)}
      >
        <View style={styles.packageHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.packageNameText} numberOfLines={2}>
              {item.name}
            </Text>
            <Text style={styles.packageMetaText} numberOfLines={1}>
              {item.grade_name ? item.grade_name : 'باقة تعليمية'}
            </Text>
          </View>
          {item.is_activated ? (
            <View style={styles.packageActiveBadge}>
              <MaterialIcons name="check-circle" size={16} color="#10B981" />
              <Text style={styles.packageActiveText}>مفعلة</Text>
            </View>
          ) : (
            <View style={styles.packageInactiveBadge}>
              <MaterialIcons name="lock" size={16} color="#EA580C" />
              <Text style={styles.packageInactiveText}>غير مفعلة</Text>
            </View>
          )}
        </View>

        {subjects.length ? (
          <View style={styles.subjectChipsRow}>
            {subjects.slice(0, 6).map((s) => (
              <TouchableOpacity
                key={s.id}
                style={styles.subjectChip}
                activeOpacity={0.85}
                onPress={(e) => {
                  e.stopPropagation();
                  router.push(`/package/subject/${s.id}` as never);
                }}
              >
                <MaterialIcons name="menu-book" size={14} color="#0EA5E9" />
                <Text style={styles.subjectChipText} numberOfLines={1}>
                  {s.name}
                </Text>
              </TouchableOpacity>
            ))}
            {subjects.length > 6 ? (
              <View style={styles.subjectChipMore}>
                <Text style={styles.subjectChipMoreText}>+{subjects.length - 6}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <Text style={styles.packageEmptySubjects}>لا توجد مواد متاحة داخل هذه الباقة حالياً</Text>
        )}
      </TouchableOpacity>
    );
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const mine = item.isMine;
    const bubbleBg = mine 
      ? (colorScheme === 'dark' ? '#1E3A2E' : '#DCF8C6')
      : (colorScheme === 'dark' ? colors.cardBackground : '#FFFFFF');
    const bubbleTextColor = mine 
      ? (colorScheme === 'dark' ? '#ECEDEE' : '#1F2937')
      : colors.text;
    
    return (
      <View
        style={[
          styles.messageRow,
          mine ? styles.messageRowMine : styles.messageRowOther,
        ]}
      >
        <View style={[styles.bubble, { backgroundColor: bubbleBg }]}>
          {item.replyPreview && (
            <View style={[styles.replyPreview, { borderRightColor: colors.primary }]}>
              <Text style={[styles.replySender, { color: colors.primary }]}>{item.replyPreview.sender || 'مستخدم'}</Text>
              <Text style={[styles.replySnippet, { color: bubbleTextColor }]}>
                {item.replyPreview.text ||
                  (item.replyPreview.attachmentType === 'image' ? 'صورة' : 'مرفق')}
              </Text>
            </View>
          )}
          {!mine && (
            <Text style={[styles.senderName, { color: colors.primary }]}>{item.sender || 'مستخدم'}</Text>
          )}
          {item.attachmentUrl && item.attachmentType === 'image' ? (
            <Image source={{ uri: item.attachmentUrl }} style={styles.attachmentImage} />
          ) : null}
          {item.attachmentUrl && item.attachmentType !== 'image' ? (
            <TouchableOpacity
              onPress={() => Alert.alert('مرفق', 'افتح المرفق من الويب.')}
              style={styles.fileAttachment}
            >
              <MaterialIcons name="attach-file" size={18} color={colors.primary} />
              <Text style={[styles.fileAttachmentText, { color: colors.primary }]}>
                {item.attachmentName || 'ملف مرفق'}
              </Text>
            </TouchableOpacity>
          ) : null}
          {item.text ? <Text style={[styles.messageText, { color: bubbleTextColor }]}>{item.text}</Text> : null}
          <View style={styles.messageFooter}>
            <Text style={[styles.messageTime, { color: colorScheme === 'dark' ? colors.secondary : '#6B7280' }, mine && colorScheme === 'dark' && { color: '#94A3B8' }]}>
              {item.timestamp}
              {item.isEdited ? ' · تم التعديل' : ''}
            </Text>
            <View style={styles.messageActions}>
              <TouchableOpacity
                onPress={() => setReplyTarget(item)}
                style={styles.messageActionButton}
              >
                <MaterialIcons
                  name="reply"
                  size={18}
                  color={mine ? (colorScheme === 'dark' ? '#ECEDEE' : '#FFFFFF') : colors.primary}
                />
              </TouchableOpacity>
              {mine && !item.attachmentUrl ? (
                <>
                  <TouchableOpacity
                    onPress={() => startEditing(item)}
                    style={styles.messageActionButton}
                  >
                    <MaterialIcons
                      name="edit"
                      size={18}
                      color={mine ? (colorScheme === 'dark' ? '#ECEDEE' : '#FFFFFF') : colors.primary}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDeleteMessage(item)}
                    style={styles.messageActionButton}
                  >
                    <MaterialIcons
                      name="delete-outline"
                      size={18}
                      color={mine ? (colorScheme === 'dark' ? '#F87171' : '#FFFFFF') : colors.error}
                    />
                  </TouchableOpacity>
                </>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    );
  };

  const handlePrimaryAction = () => {
    if (editingMessage) {
      handleSaveEdit();
    } else if (pendingImage) {
      handleSendImage();
    } else {
      handleSendText();
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
    >
      <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
          <View style={[styles.chatSection, { backgroundColor: colors.background }]}>
            {activeGroupId && (activeGroup || activeDirect) ? (
              <>
                <View style={styles.chatWrapper}>
                <LinearGradient colors={WHATSAPP_HEADER_GRADIENT} style={styles.chatHeader}>
                  <View style={styles.chatTitleBlock}>
                    <Text style={styles.chatTitle}>{activeDirect?.name || activeGroup?.name || 'محادثة'}</Text>
                    <Text style={styles.chatSubtitle}>
                      {activeDirect 
                        ? 'محادثة مباشرة'
                        : 'دردشة الصف الجماعية'}
                    </Text>
                  </View>
                  <View style={styles.chatControls}>
                    <TouchableOpacity style={styles.iconButton} onPress={handleBackToList}>
                      <MaterialIcons name="west" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    {!activeDirect ? (
                    <TouchableOpacity style={styles.iconButton} onPress={openMembersModal}>
                      <MaterialIcons name="group" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    ) : null}
                    {!activeDirect && canManagePermissions ? (
                      <TouchableOpacity
                        style={[
                          styles.permissionButton,
                          activeGroup?.allow_student_send === false && styles.permissionButtonDisabled,
                        ]}
                        onPress={handleTogglePermission}
                        disabled={permissionLoading}
                      >
                        <Text style={styles.permissionText}>
                          {permissionLoading
                            ? '...'
                            : activeGroup?.allow_student_send !== false
                              ? 'سماح للطلاب'
                              : 'مغلق للطلاب'}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </LinearGradient>
                <ImageBackground
                  source={WHATSAPP_BACKGROUND}
                  style={styles.messagesWrapper}
                  imageStyle={styles.messagesBackground}
                >
                  {loadingMessages && !messagesForActiveGroup.length ? (
                    <View style={{ paddingVertical: isSmallScreen ? 8 : 12, gap: isSmallScreen ? 8 : 12 }}>
                      {Array.from({ length: 5 }).map((_, index) => (
                        <MessageSkeleton
                          key={`skeleton-msg-${index}`}
                          isMine={index % 3 === 0}
                          colors={colors}
                          colorScheme={colorScheme}
                        />
                      ))}
                    </View>
                  ) : messagesForActiveGroup.length ? (
                    <FlatList
                      ref={messagesListRef}
                      data={messagesForActiveGroup}
                      keyExtractor={(item, index) => {
                        if (item.id) {
                          return String(item.id);
                        }
                        // Fallback for optimistic messages or messages without id
                        return `msg-${index}-temp-${Date.now()}`;
                      }}
                      renderItem={renderMessage}
                      contentContainerStyle={{ 
                        paddingVertical: isSmallScreen ? 8 : 12, 
                        gap: isSmallScreen ? 8 : 12,
                        flexGrow: 1,
                        justifyContent: 'flex-end',
                      }}
                      showsVerticalScrollIndicator={false}
                      inverted={false}
                      initialNumToRender={20}
                      maxToRenderPerBatch={10}
                      windowSize={10}
                      removeClippedSubviews={true}
                      onContentSizeChange={() => {
                        // Scroll to bottom when content size changes
                        setTimeout(() => {
                          try {
                            messagesListRef.current?.scrollToEnd({ animated: false });
                          } catch (e) {
                            // Ignore scroll errors
                          }
                        }, 50);
                      }}
                      onLayout={() => {
                        // Scroll to bottom when layout is ready
                        setTimeout(() => {
                          try {
                            messagesListRef.current?.scrollToEnd({ animated: false });
                          } catch (e) {
                            // Ignore scroll errors
                          }
                        }, 150);
                      }}
                    />
                  ) : (
                    <View style={styles.emptyChat}>
                      <MaterialIcons name="chat-bubble-outline" size={42} color={colors.secondary} />
                      <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد رسائل حتى الآن</Text>
                    </View>
                  )}
                </ImageBackground>
              </View>
                {!activeDirect && inputDisabled ? (
                  <View style={[styles.banner, { backgroundColor: colorScheme === 'dark' ? '#7C2D12' : '#FFF9C4' }]}>
                    <MaterialIcons name="lock" size={18} color={colors.warning} />
                    <Text style={[styles.bannerText, { color: colorScheme === 'dark' ? '#FED7AA' : '#8D6E63' }]}>المعلم قام بإيقاف إرسال الرسائل.</Text>
                  </View>
                ) : null}
                {replyTarget ? (
                  <View style={[styles.replyBanner, { backgroundColor: colorScheme === 'dark' ? '#1E3A2E' : '#E1F3EB' }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.replyTitle, { color: colorScheme === 'dark' ? '#34D399' : '#075E54' }]}>
                        الرد على {replyTarget.sender || 'مستخدم'}
                      </Text>
                      <Text style={[styles.replyBody, { color: colors.text }]} numberOfLines={2}>
                        {replyTarget.text ||
                          (replyTarget.attachmentType === 'image' ? 'صورة' : 'مرفق')}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setReplyTarget(null)}>
                      <MaterialIcons name="close" size={20} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                ) : null}
                {editingMessage ? (
                  <View style={[styles.replyBanner, { backgroundColor: colorScheme === 'dark' ? '#1E3A2E' : '#E1F3EB' }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.replyTitle, { color: colorScheme === 'dark' ? '#34D399' : '#075E54' }]}>تعديل الرسالة</Text>
                      <Text style={[styles.replyBody, { color: colors.text }]} numberOfLines={2}>
                        {editingMessage.text}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={handleCancelEdit}>
                      <MaterialIcons name="close" size={20} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                ) : null}
                {pendingImage ? (
                  <View style={[styles.attachmentPreview, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                    <Image source={{ uri: pendingImage.uri }} style={styles.previewImage} />
                    <TouchableOpacity onPress={() => setPendingImage(null)}>
                      <MaterialIcons name="close" size={20} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                ) : null}
              <SafeAreaView edges={['bottom']} style={[styles.inputRowContainer, { backgroundColor: colors.background, borderTopColor: colors.cardBorder }]}>
                <View style={styles.inputRow}>
                    <View style={[styles.messageInputShell, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                      <TouchableOpacity style={styles.inlineIcon} activeOpacity={0.7}>
                        <MaterialIcons name="insert-emoticon" size={24} color={colors.secondary} />
                      </TouchableOpacity>
                      <TextInput
                        style={[styles.textInput, { color: colors.text }]}
                        placeholder={
                          editingMessage
                            ? 'اكتب التعديل هنا...'
                            : pendingImage
                              ? 'أضف تعليقاً للمرفق...'
                              : 'اكتب رسالتك...'
                        }
                        placeholderTextColor={colors.secondary}
                        value={editingMessage ? editText : inputValue}
                        onChangeText={(text) =>
                          editingMessage ? setEditText(text) : setInputValue(text)
                        }
                        editable={!inputDisabled && !sending}
                        multiline
                      />
                      <View style={styles.inlineActions}>
                        <TouchableOpacity
                          style={styles.inlineIcon}
                          onPress={handlePickImage}
                          disabled={inputDisabled}
                        >
                          <MaterialIcons name="attach-file" size={22} color={colors.secondary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.inlineIcon}
                          onPress={handlePickImage}
                          disabled={inputDisabled}
                        >
                          <MaterialIcons name="photo-camera" size={22} color={colors.secondary} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <TouchableOpacity
                      style={[
                        styles.sendFab,
                        (sending || (editingMessage ? !editText.trim() : !inputValue.trim() && !pendingImage)) &&
                          styles.sendButtonDisabled,
                      ]}
                      disabled={
                        sending ||
                        (editingMessage ? !editText.trim() : !inputValue.trim() && !pendingImage) ||
                        inputDisabled
                      }
                      onPress={handlePrimaryAction}
                    >
                      {sending ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <MaterialIcons
                          name={editingMessage ? 'check' : 'send'}
                          size={22}
                          color="#FFFFFF"
                        />
                      )}
                    </TouchableOpacity>
                  </View>
              </SafeAreaView>
            </>
          ) : (
            <View style={[styles.groupsSection, { backgroundColor: colors.background }]}>
              <View style={styles.groupsHeader}>
                  <View>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      {mainTab === 'teachers' 
                        ? (isTeacher ? 'الطلاب' : 'محاضريني') 
                        : mainTab === 'packages' 
                          ? 'مواد الباقة' 
                          : 'المجموعات'}
                    </Text>
                    <Text style={[styles.sectionHint, { color: colors.secondary }]}>
                      {mainTab === 'teachers'
                        ? isTeacher
                          ? `${contacts.length} طالب`
                          : `${contacts.length} محاضر`
                        : mainTab === 'packages'
                          ? `${packages.length} باقة`
                          : `${groups.length} مجموعة متاحة`}
                    </Text>
                  </View>
                </View>
                <View style={styles.mainTabsRow}>
                  <TouchableOpacity
                    style={[
                      styles.mainTabPill, 
                      { backgroundColor: colorScheme === 'dark' ? colors.surface : '#FFFFFF', borderColor: colors.cardBorder },
                      mainTab === 'teachers' && { backgroundColor: colors.primary }
                    ]}
                    onPress={() => setMainTab('teachers')}
                    activeOpacity={0.85}
                  >
                    <MaterialIcons name={isTeacher ? "person" : "school"} size={18} color={mainTab === 'teachers' ? '#FFFFFF' : colors.primary} />
                    <Text style={[
                      styles.mainTabPillText, 
                      { color: mainTab === 'teachers' ? '#FFFFFF' : colors.primary },
                      mainTab === 'teachers' && styles.mainTabPillTextActive
                    ]}>
                      {isTeacher ? 'الطلاب' : 'محاضريني'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.mainTabPill, 
                      { backgroundColor: colorScheme === 'dark' ? colors.surface : '#FFFFFF', borderColor: colors.cardBorder },
                      mainTab === 'groups' && { backgroundColor: colors.primary }
                    ]}
                    onPress={() => setMainTab('groups')}
                    activeOpacity={0.85}
                  >
                    <MaterialIcons name="groups" size={18} color={mainTab === 'groups' ? '#FFFFFF' : colors.primary} />
                    <Text style={[
                      styles.mainTabPillText, 
                      { color: mainTab === 'groups' ? '#FFFFFF' : colors.primary },
                      mainTab === 'groups' && styles.mainTabPillTextActive
                    ]}>
                      المجموعات
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.mainTabPill, 
                      { backgroundColor: colorScheme === 'dark' ? colors.surface : '#FFFFFF', borderColor: colors.cardBorder },
                      mainTab === 'packages' && { backgroundColor: colors.primary }
                    ]}
                    onPress={() => setMainTab('packages')}
                    activeOpacity={0.85}
                  >
                    <MaterialIcons
                      name="menu-book"
                      size={18}
                      color={mainTab === 'packages' ? '#FFFFFF' : colors.primary}
                    />
                    <Text style={[
                      styles.mainTabPillText, 
                      { color: mainTab === 'packages' ? '#FFFFFF' : colors.primary },
                      mainTab === 'packages' && styles.mainTabPillTextActive
                    ]}>
                      مواد الباقة
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={[styles.searchWrapper, { backgroundColor: colors.inputBackground }]}>
                  <MaterialIcons name="search" size={20} color={colors.secondary} />
                  <TextInput
                    style={[styles.searchInput, { color: colors.text }]}
                    placeholder={
                      mainTab === 'teachers'
                        ? (isTeacher ? 'ابحث عن طالب...' : 'ابحث عن محاضر...')
                        : mainTab === 'packages'
                          ? 'ابحث داخل مواد الباقة...'
                          : 'ابحث داخل المجموعات...'
                    }
                    placeholderTextColor={colors.secondary}
                    value={
                      mainTab === 'teachers'
                        ? contactsSearchTerm
                        : mainTab === 'packages'
                          ? packagesSearchTerm
                          : groupsSearchTerm
                    }
                    onChangeText={(val) => {
                      if (mainTab === 'teachers') setContactsSearchTerm(val);
                      else if (mainTab === 'packages') setPackagesSearchTerm(val);
                      else setGroupsSearchTerm(val);
                    }}
                  />
                </View>
                {mainTab === 'groups' ? (
                  loadingGroups ? (
                  <View style={styles.chatListContainer}>
                    {Array.from({ length: 6 }).map((_, index) => (
                      <ChatItemSkeleton
                        key={`skeleton-group-${index}`}
                        colors={colors}
                        colorScheme={colorScheme}
                      />
                    ))}
                  </View>
                ) : filteredGroups.length ? (
                  <FlatList
                    data={filteredGroups}
                      keyExtractor={(item, index) => {
                        if (item.id) {
                          return String(item.id);
                        }
                        // Fallback for groups without id
                        return `group-${index}-${item.chat_group_id || 'temp'}`;
                      }}
                    renderItem={renderGroupListItem}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.chatListContainer}
                  />
                ) : (
                  <View style={styles.emptyState}>
                    <MaterialIcons name="group" size={36} color={colors.secondary} />
                    <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد مجموعات مطابقة.</Text>
                    </View>
                  )
                ) : mainTab === 'teachers' ? (
                  loadingContacts ? (
                    <View style={styles.chatListContainer}>
                      {Array.from({ length: 6 }).map((_, index) => (
                        <ContactItemSkeleton
                          key={`skeleton-contact-${index}`}
                          colors={colors}
                          colorScheme={colorScheme}
                        />
                      ))}
                    </View>
                  ) : contactsError && !filteredContacts.length ? (
                    <View style={styles.emptyState}>
                      <MaterialIcons name="error-outline" size={36} color={colors.error} />
                      <Text style={[styles.emptyText, { color: colors.error }]}>{contactsError}</Text>
                      <TouchableOpacity style={styles.retrySmallButton} onPress={() => {
                        contactsFetchedRef.current = false;
                        fetchContacts();
                      }}>
                        <Text style={styles.retrySmallButtonText}>إعادة المحاولة</Text>
                      </TouchableOpacity>
                    </View>
                  ) : filteredContacts.length ? (
                    <FlatList
                      data={filteredContacts}
                      keyExtractor={(item, index) => {
                        if (isTeacher && item.student?.id) {
                          return `student-${item.student.id}`;
                        } else if (!isTeacher && item.teacher?.id) {
                          return `teacher-${item.teacher.id}`;
                        }
                        return `contact-${index}`;
                      }}
                      renderItem={renderTeacherItem}
                      showsVerticalScrollIndicator={false}
                      contentContainerStyle={styles.chatListContainer}
                    />
                  ) : (
                    <View style={styles.emptyState}>
                      <MaterialIcons name="person-off" size={40} color="#94A3B8" />
                      <Text style={styles.emptyText}>
                        {isTeacher 
                          ? 'لا يوجد طلاب متاحون للشات حالياً.' 
                          : 'لا يوجد محاضرون متاحون للشات حالياً.'}
                      </Text>
                      <TouchableOpacity style={styles.retrySmallButton} onPress={() => {
                        contactsFetchedRef.current = false;
                        fetchContacts();
                      }}>
                        <Text style={styles.retrySmallButtonText}>تحديث</Text>
                      </TouchableOpacity>
                    </View>
                  )
                ) : loadingPackages ? (
                  <View style={styles.chatListContainer}>
                    {Array.from({ length: 3 }).map((_, index) => (
                      <PackageSkeletonItem key={`skeleton-package-${index}`} colors={colors} colorScheme={colorScheme} />
                    ))}
                  </View>
                ) : packagesError && !filteredPackages.length ? (
                  <View style={styles.emptyState}>
                    <MaterialIcons name="error-outline" size={36} color="#EF4444" />
                    <Text style={[styles.emptyText, { color: '#EF4444' }]}>{packagesError}</Text>
                    <TouchableOpacity style={styles.retrySmallButton} onPress={() => {
                      packagesFetchedRef.current = false;
                      fetchPackages();
                    }}>
                      <Text style={styles.retrySmallButtonText}>إعادة المحاولة</Text>
                    </TouchableOpacity>
                  </View>
                ) : filteredPackages.length ? (
                  <FlatList
                    data={filteredPackages}
                    keyExtractor={(item, index) => {
                      if (item.id) {
                        return String(item.id);
                      }
                      // Fallback for packages without id
                      return `package-${index}`;
                    }}
                    renderItem={renderPackageItem}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.chatListContainer}
                  />
                ) : (
                  <View style={styles.emptyState}>
                    <MaterialIcons name="inventory-2" size={40} color="#94A3B8" />
                    <Text style={styles.emptyText}>لا توجد باقات متاحة.</Text>
                    <TouchableOpacity style={styles.retrySmallButton} onPress={() => {
                      packagesFetchedRef.current = false;
                      fetchPackages();
                    }}>
                      <Text style={styles.retrySmallButtonText}>تحديث</Text>
                    </TouchableOpacity>
                  </View>
                )}
            </View>
          )}
        </View>
      </View>

      <Modal visible={membersVisible} animationType="slide" onRequestClose={closeMembersModal}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>أعضاء المجموعة</Text>
            <TouchableOpacity onPress={closeMembersModal}>
              <MaterialIcons name="close" size={24} color="#0F172A" />
            </TouchableOpacity>
          </View>
          {membersLoading ? (
            <View style={styles.loader}>
              <ActivityIndicator color="#0284C7" />
            </View>
          ) : members.length ? (
            <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
              {members.map((member) => (
                <View key={member.id} style={styles.memberCard}>
                  <View style={styles.memberAvatar}>
                    <Text style={styles.memberInitials}>
                      {member.name?.[0]?.toUpperCase() || '?'}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.memberName}>{member.name || 'مستخدم'}</Text>
                    <Text style={styles.memberRole}>
                      {member.role === 'teacher'
                        ? 'معلم'
                        : member.role === 'admin'
                          ? 'مشرف'
                          : 'طالب'}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.emptyState}>
              <MaterialIcons name="group-off" size={40} color="#94A3B8" />
              <Text style={styles.emptyText}>لا يوجد أعضاء متاحون.</Text>
            </View>
          )}
        </SafeAreaView>
      </Modal>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ECE5DD',
  },
  screen: {
    flex: 1,
    backgroundColor: '#ECE5DD',
  },
  groupsSection: {
    flex: 1,
    paddingHorizontal: 16,
 
    backgroundColor: '#ECE5DD',
    gap: 12,
  },
  groupsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  sectionHint: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  mainTabsRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  mainTabPill: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  mainTabPillActive: {
  },
  mainTabPillText: {
    fontSize: 13,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  mainTabPillTextActive: {
    color: '#FFFFFF',
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  loader: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  skeletonLine: {
    borderRadius: 4,
  },
  retrySmallButton: {
    marginTop: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retrySmallButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  chatListContainer: {
    paddingVertical: 8,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  chatListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  chatListAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
    elevation: 2,
  },
  chatListBody: {
    flex: 1,
    marginHorizontal: 12,
  },
  chatListHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chatListName: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  chatListTime: {
    fontSize: 12,
  },
  chatListPreview: {
    fontSize: 13,
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  chatListSubtext: {
    fontSize: 11,
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  chatListBadge: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatListBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  teacherListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  teacherListItemUnread: {
    borderWidth: 1.5,
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  teacherAvatarContainer: {
    position: 'relative',
    marginLeft: 14,
  },
  teacherAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
  },
  teacherAvatarImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  teacherAvatarPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0F2FE',
  },
  teacherAvatarInitial: {
    fontSize: 22,
    fontFamily: Fonts?.arabicBold || undefined,
    fontWeight: '700',
  },
  teacherBody: {
    flex: 1,
  },
  teacherHeaderRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  teacherInfo: {
    flex: 1,
    marginRight: 8,
  },
  teacherNameRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  teacherName: {
    fontSize: 16,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    fontWeight: '600',
  },
  teacherNameUnread: {
    fontWeight: '700',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  teacherMessageRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  teacherMeta: {
    fontSize: 14,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
    flex: 1,
  },
  teacherMetaUnread: {
    fontWeight: '500',
  },
  teacherMetaPlaceholder: {
    fontSize: 13,
    textAlign: 'right',
    fontStyle: 'italic',
    fontFamily: Fonts?.arabic || undefined,
  },
  teacherRightSection: {
    alignItems: 'flex-end',
    gap: 6,
    minWidth: 60,
  },
  teacherTime: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  teacherTimeUnread: {
    fontWeight: '600',
  },
  unreadBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#EF4444',
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  packageCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  packageHeaderRow: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 10,
  },
  packageNameText: {
    fontSize: 16,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  packageMetaText: {
    fontSize: 12,
    textAlign: 'right',
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  packageActiveBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  packageActiveText: {
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  packageInactiveBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  packageInactiveText: {
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  subjectChipsRow: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
  },
  subjectChip: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    maxWidth: '100%',
  },
  subjectChipText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    maxWidth: 140,
    textAlign: 'right',
  },
  subjectChipMore: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectChipMoreText: {
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  packageEmptySubjects: {
    fontSize: 13,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  chatSection: {
    flex: 1,
    minHeight: 0, // Important for flex layout
  },
  chatWrapper: {
    flex: 1,
    minHeight: 0, // Important for flex layout
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  chatTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  chatTitleBlock: {
    flex: 1,
  },
  chatSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
    fontFamily: Fonts?.arabic || undefined,
  },
  chatControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionButton: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  permissionButtonDisabled: {
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  permissionText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  messagesWrapper: {
    flex: 1,
    padding: isSmallScreen ? 8 : 12,
    justifyContent: 'flex-end',
  },
  messagesBackground: {
    opacity: 0.45,
  },
  emptyChat: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  messageRow: {
    flexDirection: 'row',
  },
  messageRowMine: {
    justifyContent: 'flex-end',
  },
  messageRowOther: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: isSmallScreen ? '90%' : isMediumScreen ? '85%' : '75%',
    padding: isSmallScreen ? 10 : 12,
    borderRadius: 18,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  myBubble: {
    alignSelf: 'flex-end',
  },
  otherBubble: {
  },
  senderName: {
    fontSize: 12,
    marginBottom: 4,
    fontWeight: '700',
  },
  messageText: {
    fontSize: isSmallScreen ? 14 : 15,
    lineHeight: isSmallScreen ? 20 : 22,
    fontFamily: Fonts?.arabic || undefined,
  },
  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  messageTime: {
    fontSize: 11,
  },
  messageTimeLight: {
  },
  messageActions: {
    flexDirection: 'row',
    gap: 4,
  },
  messageActionButton: {
    padding: 4,
    borderRadius: 999,
    backgroundColor: 'transparent',
  },
  replyPreview: {
    borderRightWidth: 3,
    paddingRight: 8,
    marginBottom: 8,
  },
  replySender: {
    fontSize: 11,
    fontWeight: '700',
  },
  replySnippet: {
    fontSize: 11,
  },
  attachmentImage: {
    width: 220,
    height: 160,
    borderRadius: 16,
    marginBottom: 6,
  },
  fileAttachment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  fileAttachmentText: {
    textDecorationLine: 'underline',
    fontSize: 13,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 14,
  },
  bannerText: {
    fontSize: 13,
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 16,
  },
  replyTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  replyBody: {
    fontSize: 12,
  },
  attachmentPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  previewImage: {
    width: 70,
    height: 70,
    borderRadius: 12,
  },
  inputRowContainer: {
    width: '100%',
    borderTopWidth: 1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
  },
  messageInputShell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 24,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
  },
  inlineIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  textInput: {
    flex: 1,
    paddingHorizontal: isSmallScreen ? 6 : 8,
    paddingVertical: isSmallScreen ? 5 : 6,
    maxHeight: isSmallScreen ? 100 : 120,
    textAlign: 'right',
    fontSize: isSmallScreen ? 13 : 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  sendFab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#25D366',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#94A3B8',
  },
  modalContainer: {
    flex: 1,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    marginBottom: 10,
    gap: 12,
  },
  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberInitials: {
    fontSize: 18,
    fontWeight: '700',
  },
  memberName: {
    fontSize: 16,
    fontWeight: '600',
  },
  memberRole: {
    fontSize: 13,
  },
});

export default MessagesScreen;


