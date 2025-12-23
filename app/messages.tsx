import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';

type User = {
  id?: number | string;
  _id?: number | string;
  name?: string;
  role?: string;
};

type ChatGroup = {
  id: number | string;
  name?: string;
  grade_id?: number;
  owner_teacher_id?: number;
  allow_student_send?: boolean;
  lastMessage?: string;
  lastTimestamp?: string;
  unread?: number;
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

const formatTime = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ar-EG', {
    hour: 'numeric',
    minute: '2-digit',
  });
};

const MessagesScreen = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<number | string | null>(null);
  const [messagesByGroup, setMessagesByGroup] = useState<Record<string | number, ChatMessage[]>>({});
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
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
  const inputDisabled = isStudent && activeGroup?.allow_student_send === false;

  const filteredGroups = useMemo(() => {
    if (!searchTerm.trim()) return groups;
    return groups.filter((group) =>
      group.name?.toLowerCase().includes(searchTerm.trim().toLowerCase())
    );
  }, [groups, searchTerm]);

  const messagesForActiveGroup = useMemo(() => {
    if (!activeGroupId) return [];
    return messagesByGroup[activeGroupId] || [];
  }, [activeGroupId, messagesByGroup]);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const [userJson, storedToken] = await Promise.all([
          AsyncStorage.getItem('user'),
          AsyncStorage.getItem('token'),
        ]);
        if (userJson) {
          setCurrentUser(JSON.parse(userJson));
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
        const fetched = (data?.groups || []).map((group: any) => ({
        id: group.id,
        name: group.name,
        grade_id: group.grade_id,
        owner_teacher_id: group.owner_teacher_id,
        allow_student_send: group.allow_student_send,
        lastMessage: group.lastMessage,
        lastTimestamp: group.time,
        unread: group.unread ?? 0,
      }));
        setGroups(fetched);
    } catch (error) {
      console.warn('Failed to fetch groups', error);
      Alert.alert('خطأ', 'تعذر تحميل المجموعات، حاول مجدداً.');
    } finally {
      setLoadingGroups(false);
    }
  }, [activeGroupId]);

  useFocusEffect(
    useCallback(() => {
      fetchGroups();
    }, [fetchGroups])
  );

  const fetchMessages = useCallback(
    async (groupId: number | string) => {
      setLoadingMessages(true);
      try {
        const { data } = await baseUrl.get(`/api/chat/groups/${groupId}/history`, {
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
    [mapApiMessage, updateGroupMeta]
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
          if (!payload?.group_id) return;
          setMessagesByGroup((prev) => {
            const list = prev[payload.group_id] || [];
            const incoming = mapApiMessage(payload);
            if (list.some((msg) => msg.id === incoming.id)) return prev;
            return {
              ...prev,
              [payload.group_id]: [...list, incoming],
            };
          });
          updateGroupMeta(
            payload.group_id,
            payload.text || payload.attachment_name || 'مرفق',
            formatTime(payload.created_at)
          );
        });

        socket.on('chat:permission-changed', (payload: any) => {
          if (!payload?.groupId) return;
          setGroups((prev) =>
            prev.map((group) =>
              group.id === payload.groupId
                ? { ...group, allow_student_send: payload.allow_student_send }
                : group
            )
          );
        });

        socket.on('connect_error', (err: any) => {
          console.warn('Socket connect error', err?.message);
        });
      } catch (error) {
        console.warn('Socket connection failed', error);
      }
    },
    [mapApiMessage, socketEndpoint, updateGroupMeta]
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
      socket.emit('chat:join-group', group.id);
    });
  }, [groups]);

  useEffect(() => {
    if (!activeGroupId) return;
    if (!messagesByGroup[activeGroupId]) {
      fetchMessages(activeGroupId);
    }
  }, [activeGroupId, fetchMessages, messagesByGroup]);

  useEffect(() => {
    if (!activeGroupId) return;
    const messages = messagesByGroup[activeGroupId];
    if (!messages?.length) return;
    const timeout = setTimeout(() => {
      messagesListRef.current?.scrollToEnd({ animated: true });
    }, 100);
    return () => clearTimeout(timeout);
  }, [messagesByGroup, activeGroupId]);

  const handleSelectGroup = (groupId: number | string) => {
    setActiveGroupId(groupId);
    setReplyTarget(null);
    setEditingMessage(null);
    setPendingImage(null);
    setInputValue('');
  };

const handleBackToList = () => {
  setActiveGroupId(null);
  setReplyTarget(null);
  setEditingMessage(null);
  setPendingImage(null);
  setInputValue('');
};

  const handleSendText = async () => {
    if (!activeGroupId || !inputValue.trim() || inputDisabled) return;
    setSending(true);
    try {
      const payload: Record<string, any> = { text: inputValue.trim() };
      if (replyTarget?.id) {
        payload.reply_to = replyTarget.id;
      }
      const { data } = await baseUrl.post(`/api/chat/groups/${activeGroupId}/messages`, payload);
      const message = mapApiMessage(data?.message || payload);
      setMessagesByGroup((prev) => ({
        ...prev,
        [activeGroupId]: [...(prev[activeGroupId] || []), message],
      }));
      updateGroupMeta(activeGroupId, message.text, message.timestamp);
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
      const { data } = await baseUrl.post(
        `/api/chat/groups/${activeGroupId}/attachments`,
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
        }
      );
      const message = mapApiMessage(data?.message);
      setMessagesByGroup((prev) => ({
        ...prev,
        [activeGroupId]: [...(prev[activeGroupId] || []), message],
      }));
      updateGroupMeta(activeGroupId, message.text || 'مرفق', message.timestamp);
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
      await baseUrl.patch(`/api/chat/groups/${activeGroup.id}/permission`, {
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
      const { data } = await baseUrl.get(`/api/chat/groups/${activeGroupId}/members`);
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
    return (
      <TouchableOpacity style={styles.chatListItem} activeOpacity={0.9} onPress={() => handleSelectGroup(item.id)}>
        <View style={styles.chatListAvatar}>
          <MaterialIcons name="group" size={26} color="#FFFFFF" />
        </View>
        <View style={styles.chatListBody}>
          <View style={styles.chatListHeader}>
            <Text style={styles.chatListName} numberOfLines={1}>
              {item.name || 'بدون اسم'}
            </Text>
            <Text style={styles.chatListTime}>{item.lastTimestamp || ''}</Text>
          </View>
          <Text style={styles.chatListPreview} numberOfLines={1}>
            {item.lastMessage || 'لا توجد رسائل بعد'}
          </Text>
        </View>
        {item.unread ? (
          <View style={styles.chatListBadge}>
            <Text style={styles.chatListBadgeText}>{item.unread > 99 ? '99+' : item.unread}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const mine = item.isMine;
    return (
      <View
        style={[
          styles.messageRow,
          mine ? styles.messageRowMine : styles.messageRowOther,
        ]}
      >
        <View style={[styles.bubble, mine ? styles.myBubble : styles.otherBubble]}>
          {item.replyPreview && (
            <View style={styles.replyPreview}>
              <Text style={styles.replySender}>{item.replyPreview.sender || 'مستخدم'}</Text>
              <Text style={styles.replySnippet}>
                {item.replyPreview.text ||
                  (item.replyPreview.attachmentType === 'image' ? 'صورة' : 'مرفق')}
              </Text>
            </View>
          )}
          {!mine && (
            <Text style={styles.senderName}>{item.sender || 'مستخدم'}</Text>
          )}
          {item.attachmentUrl && item.attachmentType === 'image' ? (
            <Image source={{ uri: item.attachmentUrl }} style={styles.attachmentImage} />
          ) : null}
          {item.attachmentUrl && item.attachmentType !== 'image' ? (
            <TouchableOpacity
              onPress={() => Alert.alert('مرفق', 'افتح المرفق من الويب.')}
              style={styles.fileAttachment}
            >
              <MaterialIcons name="attach-file" size={18} color="#0EA5E9" />
              <Text style={styles.fileAttachmentText}>
                {item.attachmentName || 'ملف مرفق'}
              </Text>
            </TouchableOpacity>
          ) : null}
          {item.text ? <Text style={styles.messageText}>{item.text}</Text> : null}
          <View style={styles.messageFooter}>
            <Text style={[styles.messageTime, mine && styles.messageTimeLight]}>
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
                  color={mine ? '#FFFFFF' : '#0284C7'}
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
                      color={mine ? '#FFFFFF' : '#0284C7'}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDeleteMessage(item)}
                    style={styles.messageActionButton}
                  >
                    <MaterialIcons
                      name="delete-outline"
                      size={18}
                      color={mine ? '#FFFFFF' : '#DC2626'}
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
      <View style={styles.safeArea}>
        <View style={styles.screen}>
          <View style={styles.chatSection}>
            {activeGroup ? (
              <>
                <View style={styles.chatWrapper}>
                <LinearGradient colors={WHATSAPP_HEADER_GRADIENT} style={styles.chatHeader}>
                  <View style={styles.chatTitleBlock}>
                    <Text style={styles.chatTitle}>{activeGroup.name}</Text>
                    <Text style={styles.chatSubtitle}>دردشة الصف الجماعية</Text>
                  </View>
                  <View style={styles.chatControls}>
                    <TouchableOpacity style={styles.iconButton} onPress={handleBackToList}>
                      <MaterialIcons name="west" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.iconButton} onPress={openMembersModal}>
                      <MaterialIcons name="group" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    {canManagePermissions ? (
                      <TouchableOpacity
                        style={[styles.permissionButton, !activeGroup.allow_student_send && styles.permissionButtonDisabled]}
                        onPress={handleTogglePermission}
                        disabled={permissionLoading}
                      >
                        <Text style={styles.permissionText}>
                          {permissionLoading
                            ? '...'
                            : activeGroup.allow_student_send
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
                    <View style={styles.loader}>
                      <ActivityIndicator color="#0284C7" />
                    </View>
                  ) : messagesForActiveGroup.length ? (
                    <FlatList
                      ref={messagesListRef}
                      data={messagesForActiveGroup}
                      keyExtractor={(item) => String(item.id)}
                      renderItem={renderMessage}
                      contentContainerStyle={{ paddingVertical: 12, gap: 12 }}
                      showsVerticalScrollIndicator={false}
                    />
                  ) : (
                    <View style={styles.emptyChat}>
                      <MaterialIcons name="chat-bubble-outline" size={42} color="#94A3B8" />
                      <Text style={styles.emptyText}>لا توجد رسائل حتى الآن</Text>
                    </View>
                  )}
                </ImageBackground>
              </View>
                {inputDisabled ? (
                  <View style={styles.banner}>
                    <MaterialIcons name="lock" size={18} color="#C2410C" />
                    <Text style={styles.bannerText}>المعلم قام بإيقاف إرسال الرسائل.</Text>
                  </View>
                ) : null}
                {replyTarget ? (
                  <View style={styles.replyBanner}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.replyTitle}>
                        الرد على {replyTarget.sender || 'مستخدم'}
                      </Text>
                      <Text style={styles.replyBody} numberOfLines={2}>
                        {replyTarget.text ||
                          (replyTarget.attachmentType === 'image' ? 'صورة' : 'مرفق')}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setReplyTarget(null)}>
                      <MaterialIcons name="close" size={20} color="#0F172A" />
                    </TouchableOpacity>
                  </View>
                ) : null}
                {editingMessage ? (
                  <View style={styles.replyBanner}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.replyTitle}>تعديل الرسالة</Text>
                      <Text style={styles.replyBody} numberOfLines={2}>
                        {editingMessage.text}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={handleCancelEdit}>
                      <MaterialIcons name="close" size={20} color="#0F172A" />
                    </TouchableOpacity>
                  </View>
                ) : null}
                {pendingImage ? (
                  <View style={styles.attachmentPreview}>
                    <Image source={{ uri: pendingImage.uri }} style={styles.previewImage} />
                    <TouchableOpacity onPress={() => setPendingImage(null)}>
                      <MaterialIcons name="close" size={20} color="#0F172A" />
                    </TouchableOpacity>
                  </View>
                ) : null}
              <SafeAreaView edges={['bottom']} style={styles.inputRowContainer}>
                <View style={styles.inputRow}>
                    <View style={styles.messageInputShell}>
                      <TouchableOpacity style={styles.inlineIcon} activeOpacity={0.7}>
                        <MaterialIcons name="insert-emoticon" size={24} color="#607D8B" />
                      </TouchableOpacity>
                      <TextInput
                        style={styles.textInput}
                        placeholder={
                          editingMessage
                            ? 'اكتب التعديل هنا...'
                            : pendingImage
                              ? 'أضف تعليقاً للمرفق...'
                              : 'اكتب رسالتك...'
                        }
                        placeholderTextColor="#9CA3AF"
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
                          <MaterialIcons name="attach-file" size={22} color="#607D8B" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.inlineIcon}
                          onPress={handlePickImage}
                          disabled={inputDisabled}
                        >
                          <MaterialIcons name="photo-camera" size={22} color="#607D8B" />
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
            <View style={styles.groupsSection}>
              <View style={styles.groupsHeader}>
                  <View>
                    <Text style={styles.sectionTitle}>المحادثات</Text>
                    <Text style={styles.sectionHint}>{groups.length} مجموعة متاحة</Text>
                  </View>
                </View>
                <View style={styles.searchWrapper}>
                  <MaterialIcons name="search" size={20} color="#94A3B8" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="ابحث داخل المجموعات..."
                    placeholderTextColor="#94A3B8"
                    value={searchTerm}
                    onChangeText={setSearchTerm}
                  />
                </View>
                {loadingGroups ? (
                  <View style={styles.loader}>
                    <ActivityIndicator color="#0284C7" />
                  </View>
                ) : filteredGroups.length ? (
                  <FlatList
                    data={filteredGroups}
                    keyExtractor={(item) => String(item.id)}
                    renderItem={renderGroupListItem}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.chatListContainer}
                  />
                ) : (
                  <View style={styles.emptyState}>
                    <MaterialIcons name="group" size={36} color="#94A3B8" />
                    <Text style={styles.emptyText}>لا توجد مجموعات مطابقة.</Text>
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
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  sectionHint: {
    fontSize: 14,
    color: '#94A3B8',
    fontFamily: Fonts?.arabic || undefined,
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  loader: {
    paddingVertical: 24,
    alignItems: 'center',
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
    color: '#94A3B8',
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  chatListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
   
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  chatListAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#25D366',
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
    color: '#111827',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  chatListTime: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  chatListPreview: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  chatListBadge: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#25D366',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatListBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  chatSection: {
    flex: 1,
    backgroundColor: '#ECE5DD',
  },
  chatWrapper: {
    flex: 1,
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
    padding: 12,
    justifyContent: 'flex-start',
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
    maxWidth: '85%',
    padding: 12,
    borderRadius: 18,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  myBubble: {
    backgroundColor: '#DCF8C6',
    alignSelf: 'flex-end',
  },
  otherBubble: {
    backgroundColor: '#FFFFFF',
  },
  senderName: {
    fontSize: 12,
    color: '#7C3AED',
    marginBottom: 4,
    fontWeight: '700',
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#1F2937',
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
    color: '#6B7280',
  },
  messageTimeLight: {
    color: '#4B5563',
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
    borderRightColor: '#34B7F1',
    paddingRight: 8,
    marginBottom: 8,
  },
  replySender: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0891B2',
  },
  replySnippet: {
    fontSize: 11,
    color: '#0F172A',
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
    color: '#0EA5E9',
    textDecorationLine: 'underline',
    fontSize: 13,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF9C4',
    padding: 10,
    borderRadius: 14,
  },
  bannerText: {
    color: '#8D6E63',
    fontSize: 13,
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E1F3EB',
    padding: 12,
    borderRadius: 16,
  },
  replyTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#075E54',
  },
  replyBody: {
    fontSize: 12,
    color: '#0F172A',
  },
  attachmentPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  previewImage: {
    width: 70,
    height: 70,
    borderRadius: 12,
  },
  inputRowContainer: {
    backgroundColor: '#ECE5DD',
    width: '100%',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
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
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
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
    paddingHorizontal: 8,
    paddingVertical: 6,
    maxHeight: 120,
    textAlign: 'right',
    fontSize: 14,
    color: '#0F172A',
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
    backgroundColor: '#FFFFFF',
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
    color: '#0F172A',
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    marginBottom: 10,
    gap: 12,
  },
  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#E0E7FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberInitials: {
    fontSize: 18,
    color: '#312E81',
    fontWeight: '700',
  },
  memberName: {
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '600',
  },
  memberRole: {
    fontSize: 13,
    color: '#475569',
  },
});

export default MessagesScreen;

