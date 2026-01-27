import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Socket } from 'socket.io-client';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { connectSocket } from '@/services/socket';
import {
  assignAdminToChat,
  getAdminChats,
  getChatMessages,
  sendAdminMessage,
  sendMediaMessage,
  updateChatStatus,
  type SupportChat,
  type SupportMessage
} from '@/services/support-api';
import storage from '@/utils/storage';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const isSmallScreen = SCREEN_WIDTH < 375;

type ChatFilter = 'all' | 'waiting_for_admin' | 'admin_handling' | 'bot_handling' | 'closed' | 'resolved';

// Skeleton Loader Component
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
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: isMine
              ? (colorScheme === 'dark' ? '#1E3A2E' : '#DCF8C6')
              : (colorScheme === 'dark' ? colors.cardBackground : '#FFFFFF'),
            maxWidth: '75%',
          },
        ]}
      >
        <Animated.View
          style={[
            styles.skeletonLine,
            {
              backgroundColor: colors.surfaceVariant,
              width: '80%',
              height: 14,
              marginBottom: 6,
              borderRadius: 8,
              opacity,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.skeletonLine,
            {
              backgroundColor: colors.surfaceVariant,
              width: '60%',
              height: 14,
              marginBottom: 8,
              borderRadius: 8,
              opacity,
            },
          ]}
        />
        <View style={styles.messageFooter}>
          <Animated.View
            style={[
              styles.skeletonLine,
              {
                backgroundColor: colors.surfaceVariant,
                width: 50,
                height: 10,
                borderRadius: 4,
                opacity,
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
};

export default function AdminSupportScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const [chats, setChats] = useState<SupportChat[]>([]);
  const [selectedChat, setSelectedChat] = useState<SupportChat | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [botInfoCollapsed, setBotInfoCollapsed] = useState(true);

  const messagesEndRef = useRef<FlatList>(null);
  const receivedIdsRef = useRef<Set<number>>(new Set());
  const socketRef = useRef<Socket | null>(null);
  const chatIdRef = useRef<number | null>(null);

  // Keep chat ID ref in sync
  useEffect(() => {
    chatIdRef.current = selectedChat?.id || null;
  }, [selectedChat?.id]);

  // Join chat room when chat is selected and mark as read
  useEffect(() => {
    if (selectedChat && socketRef.current?.connected) {
      socketRef.current.emit('support:join-chat', selectedChat.id);
      socketRef.current.emit('support:mark-chat-read', selectedChat.id);
      loadMessages(selectedChat.id);
    }
  }, [selectedChat?.id]);

  // Initialize socket connection
  useEffect(() => {
    let mounted = true;

    const initSocket = async () => {
      try {
        const token = await storage.getItem('token');
        if (!token) {
          router.replace('/login');
          return;
        }

        const cleanToken = token.trim().replace(/^["']|["']$/g, '');
        const connectedSocket = connectSocket(cleanToken);
        socketRef.current = connectedSocket;
        setSocket(connectedSocket);

        // Listen for admin connection confirmation
        connectedSocket.on('support:admin-connected', (data: { total_chats: number }) => {
          if (!mounted) return;
          console.log('Admin connected, total chats:', data.total_chats);
          // Optionally reload chats
          loadChats();
        });

        // Listen for new chat message from student (updates chat list)
        connectedSocket.on('support:new-chat-message', (data: {
          chat_id: number;
          student_id: number;
          student_name: string;
          student_email?: string;
          message: SupportMessage;
          unread_count: number;
        }) => {
          if (!mounted) return;

          // Validate data
          if (!data || !data.chat_id || !data.message) {
            console.error('Invalid new-chat-message data:', data);
            return;
          }

          // Update chat in list with new unread count
          setChats((prev) => {
            const filtered = prev.filter((chat) => chat && chat.id);
            const existingChat = filtered.find((chat) => chat && chat.id === data.chat_id);
            if (existingChat) {
              return filtered.map((chat) =>
                chat && chat.id === data.chat_id
                  ? { ...chat, unread_count: data.unread_count, last_message_at: data.message.created_at }
                  : chat
              );
            } else {
              // If chat doesn't exist in list, add it
              const newChat: SupportChat = {
                id: data.chat_id,
                student_id: data.student_id,
                student_name: data.student_name,
                student_email: data.student_email || undefined,
                unread_count: data.unread_count,
                last_message_at: data.message.created_at,
                status: 'waiting_for_admin',
                admin_id: null,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              };
              return [newChat, ...filtered];
            }
          });

          // If this chat is currently open, add the message
          if (data.chat_id === chatIdRef.current) {
            if (!receivedIdsRef.current.has(data.message.id)) {
              receivedIdsRef.current.add(data.message.id);
              setMessages((prev) => {
                const exists = prev.some((msg) => msg.id === data.message.id);
                if (exists) return prev;
                return [...prev, data.message];
              });
              scrollToBottom();
              // Mark as read
              connectedSocket.emit('support:mark-chat-read', data.chat_id);
            }
          }
        });

        // Listen for conversation updates
        connectedSocket.on('conversation:update', (data: { conversation: SupportChat }) => {
          if (!mounted) return;
          const updatedChat = data.conversation;

          if (!updatedChat || !updatedChat.id) {
            console.error('Invalid conversation update data:', data);
            return;
          }

          // Update in chats list
          setChats((prev) => {
            const filtered = prev.filter((chat) => chat && chat.id);
            const existingIndex = filtered.findIndex((chat) => chat && chat.id === updatedChat.id);
            if (existingIndex >= 0) {
              return filtered.map((chat) => (chat && chat.id === updatedChat.id ? updatedChat : chat));
            } else {
              return [updatedChat, ...filtered];
            }
          });

          // Update selected chat if it's the current one
          setSelectedChat((prev) => {
            if (prev?.id === updatedChat.id) {
              const oldStatus = prev.status;
              // Show notification if status changed
              if (oldStatus === 'waiting_for_admin' && updatedChat.status === 'admin_handling') {
                Alert.alert('تم تحديث الحالة', 'تم تغيير حالة المحادثة إلى "قيد المعالجة". يمكن للطالب الآن إرسال الرسائل.');
              }
              return updatedChat;
            }
            return prev;
          });
        });

        connectedSocket.on('support:conversation-updated', (data: { conversation: SupportChat }) => {
          if (!mounted) return;
          const updatedChat = data.conversation;

          if (!updatedChat || !updatedChat.id) {
            console.error('Invalid conversation update data:', data);
            return;
          }

          setChats((prev) => {
            const filtered = prev.filter((chat) => chat && chat.id);
            const existingIndex = filtered.findIndex((chat) => chat && chat.id === updatedChat.id);
            if (existingIndex >= 0) {
              return filtered.map((chat) => (chat && chat.id === updatedChat.id ? updatedChat : chat));
            } else {
              return [updatedChat, ...filtered];
            }
          });

          setSelectedChat((prev) => {
            if (prev?.id === updatedChat.id) {
              return updatedChat;
            }
            return prev;
          });
        });

        // Listen for new messages
        connectedSocket.on('support:new-message', (message: SupportMessage) => {
          if (!mounted) return;
          if (receivedIdsRef.current.has(message.id)) return;
          receivedIdsRef.current.add(message.id);

          if (message.chat_id === chatIdRef.current) {
            setMessages((prev) => {
              const exists = prev.some((msg) => msg.id === message.id);
              if (exists) return prev;
              return [...prev, message];
            });
            scrollToBottom();
          }
        });

        connectedSocket.on('message:receive', (message: SupportMessage) => {
          if (!mounted) return;
          if (receivedIdsRef.current.has(message.id)) return;
          receivedIdsRef.current.add(message.id);

          if (message.chat_id === chatIdRef.current) {
            setMessages((prev) => {
              const exists = prev.some((msg) => msg.id === message.id);
              if (exists) return prev;
              return [...prev, message];
            });
            scrollToBottom();
          }
        });

        connectedSocket.on('support:typing', (data: { chat_id: number; is_typing: boolean }) => {
          if (!mounted) return;
          if (data.chat_id === chatIdRef.current) {
            // Handle typing indicator if needed
          }
        });

        connectedSocket.on('error', (error: { message: string }) => {
          if (!mounted) return;
          console.error('Socket error:', error);
          Alert.alert('خطأ', error.message || 'حدث خطأ في الاتصال');
        });

        connectedSocket.on('connect', () => {
          if (!mounted) return;
          console.log('Socket connected as admin');
          const currentChatId = chatIdRef.current;
          if (currentChatId) {
            connectedSocket.emit('support:join-chat', currentChatId);
            connectedSocket.emit('support:mark-chat-read', currentChatId);
          }
        });
      } catch (error) {
        console.error('Error initializing socket:', error);
      }
    };

    initSocket();

    return () => {
      mounted = false;
    };
  }, [router]);

  // Track keyboard visibility
  useEffect(() => {
    const showSubscription = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardVisible(true);
    });
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardVisible(false);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  // Load chats
  useEffect(() => {
    loadChats();
  }, [filter]);

  const loadChats = async () => {
    try {
      setLoading(true);
      const status = filter === 'all' ? undefined : filter;
      const response = await getAdminChats(status);
      // Filter out any invalid chats
      const validChats = (response.chats || []).filter((chat) => chat && chat.id);
      setChats(validChats);
    } catch (error: any) {
      console.error('Error loading chats:', error);
      if (error.response?.status === 401) {
        router.replace('/login');
      } else {
        Alert.alert('خطأ', 'فشل تحميل المحادثات');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadChat = async (chatId: number) => {
    try {
      // First, find the chat in the current list
      let chatData = chats.find((chat) => chat.id === chatId);

      // If chat not found in list, try to assign and reload chats list
      if (!chatData) {
        try {
          await assignAdminToChat(chatId);
          // Reload chats list to get the chat data
          const response = await getAdminChats();
          const validChats = (response.chats || []).filter((chat) => chat && chat.id);
          setChats(validChats);
          chatData = validChats.find((chat) => chat.id === chatId);
        } catch (assignError: any) {
          console.log('Assignment failed or already assigned:', assignError);
        }
      } else {
        // Chat exists, try to assign admin if not already assigned
        try {
          await assignAdminToChat(chatId);
          // Reload chats list to get updated data
          const response = await getAdminChats();
          const validChats = (response.chats || []).filter((chat) => chat && chat.id);
          setChats(validChats);
          chatData = validChats.find((chat) => chat.id === chatId);
        } catch (assignError: any) {
          console.log('Assignment failed or already assigned:', assignError);
        }
      }

      if (!chatData) {
        console.error('Chat not found:', chatId);
        throw new Error('Chat not found');
      }

      if (!chatData.id) {
        console.error('Chat data missing id:', chatData);
        throw new Error('Invalid chat data received: missing id');
      }

      setSelectedChat(chatData);
      chatIdRef.current = chatData.id;

      // Join chat room and mark as read via socket
      if (socketRef.current?.connected) {
        socketRef.current.emit('support:join-chat', chatId);
        socketRef.current.emit('support:mark-chat-read', chatId);
      }

      // Messages will be loaded by the useEffect that watches selectedChat.id
    } catch (error: any) {
      console.error('Error loading chat:', error);
      if (error.response?.status === 401) {
        router.replace('/login');
      } else {
        Alert.alert('خطأ', error.message || 'فشل تحميل المحادثة');
      }
    }
  };

  const loadMessages = async (chatId: number) => {
    try {
      setLoadingMessages(true);
      const messagesData = await getChatMessages(chatId, 50);
      // Sort messages by created_at ascending (oldest first)
      const sortedMessages = [...messagesData].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      setMessages(sortedMessages);
      receivedIdsRef.current.clear();
      sortedMessages.forEach((msg) => receivedIdsRef.current.add(msg.id));

      // Mark chat as read
      if (socketRef.current?.connected) {
        socketRef.current.emit('support:mark-chat-read', chatId);
      }

      scrollToBottom();
    } catch (error: any) {
      console.error('Error loading messages:', error);
      if (error.response?.status === 401) {
        router.replace('/login');
      } else {
        Alert.alert('خطأ', 'فشل تحميل الرسائل');
      }
    } finally {
      setLoadingMessages(false);
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const handleSendMessage = async () => {
    if (!inputValue.trim() || sending || !selectedChat) return;

    const text = inputValue.trim();
    setInputValue('');
    setSending(true);

    try {
      const response = await sendAdminMessage(selectedChat.id, text);

      // Add message - validate response first
      if (response && response.message && response.message.id) {
        setMessages((prev) => {
          const exists = prev.some((msg) => msg && msg.id === response.message.id);
          if (exists) return prev;
          return [...prev, response.message];
        });
        receivedIdsRef.current.add(response.message.id);
      } else {
        console.error('Invalid message response:', response);
      }

      // Refresh chats list to get updated status
      try {
        const response = await getAdminChats();
        const validChats = (response.chats || []).filter((chat) => chat && chat.id);
        setChats(validChats);

        const updatedChat = validChats.find((chat) => chat.id === selectedChat.id);
        if (updatedChat) {
          setSelectedChat(updatedChat);
        }
      } catch (refreshError) {
        console.error('Error refreshing chat:', refreshError);
      }

      scrollToBottom();
    } catch (error: any) {
      console.error('Error sending message:', error);
      Alert.alert('خطأ', 'فشل إرسال الرسالة');
    } finally {
      setSending(false);
    }
  };

  const handleAssignChat = async (chatId: number) => {
    try {
      await assignAdminToChat(chatId);
      // Reload chats list to get updated data
      const response = await getAdminChats();
      const validChats = (response.chats || []).filter((chat) => chat && chat.id);
      setChats(validChats);

      const updatedChat = validChats.find((chat) => chat.id === chatId);
      if (updatedChat && selectedChat?.id === chatId) {
        setSelectedChat(updatedChat);
      }

      // Join chat room and mark as read
      if (socketRef.current?.connected) {
        socketRef.current.emit('support:join-chat', chatId);
        socketRef.current.emit('support:mark-chat-read', chatId);
      }
      Alert.alert('نجح', 'تم تعيينك للمحادثة بنجاح');
    } catch (error: any) {
      console.error('Error assigning chat:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'فشل تعيين المحادثة');
    }
  };

  const handleUpdateStatus = async (chatId: number, status: SupportChat['status']) => {
    try {
      await updateChatStatus(chatId, status);
      // Reload chats list to get updated data
      const response = await getAdminChats();
      const validChats = (response.chats || []).filter((chat) => chat && chat.id);
      setChats(validChats);

      const updatedChat = validChats.find((chat) => chat.id === chatId);
      if (updatedChat && selectedChat?.id === chatId) {
        setSelectedChat(updatedChat);
      }

      Alert.alert('نجح', 'تم تحديث حالة المحادثة');
    } catch (error: any) {
      console.error('Error updating status:', error);
      Alert.alert('خطأ', error.response?.data?.message || error.message || 'فشل تحديث الحالة');
    }
  };

  const handleSendImage = async () => {
    if (!selectedChat || sending) return;

    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('صلاحية مطلوبة', 'يجب السماح بالوصول إلى الصور');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setSending(true);

        try {
          const response = await sendMediaMessage(
            {
              uri: asset.uri,
              type: asset.mimeType || 'image/jpeg',
              name: asset.fileName || `image-${Date.now()}.jpg`,
            },
            undefined,
            selectedChat.id
          );

          setMessages((prev) => {
            const exists = prev.some((msg) => msg.id === response.message.id);
            if (exists) return prev;
            return [...prev, response.message];
          });
          receivedIdsRef.current.add(response.message.id);
          scrollToBottom();
        } catch (error: any) {
          console.error('Error sending image:', error);
          Alert.alert('خطأ', 'فشل إرسال الصورة');
        } finally {
          setSending(false);
        }
      }
    } catch (error) {
      console.error('Error picking image:', error);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'الآن';
    if (minutes < 60) return `منذ ${minutes} دقيقة`;
    if (hours < 24) return `منذ ${hours} ساعة`;
    if (days < 7) return `منذ ${days} يوم`;
    return date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
  };

  const getStatusBadge = (status: SupportChat['status']) => {
    const statusConfig: Record<string, { text: string; color: string }> = {
      bot_handling: { text: '🟢 معالجة البوت', color: colors.success },
      waiting_for_admin: { text: '🟡 في انتظار الأدمن', color: colors.warning },
      admin_handling: { text: '🔵 قيد المعالجة', color: colors.primary },
      closed: { text: '⚫ مغلق', color: colors.secondary },
      resolved: { text: '✅ محلول', color: colors.success },
    };

    const config = statusConfig[status] || statusConfig.closed;
    return config;
  };

  const renderMessage = ({ item }: { item: SupportMessage }) => {
    const isMine = item.sender_role === 'admin';
    const isAutoReply = item.is_auto_reply;

    return (
      <View
        style={[
          styles.messageRow,
          isMine ? styles.messageRowMine : styles.messageRowOther,
        ]}
      >
        <View
          style={[
            styles.bubble,
            isMine
              ? [styles.myBubble, { backgroundColor: colors.primary }]
              : [
                styles.otherBubble,
                {
                  backgroundColor: isAutoReply
                    ? colors.surfaceVariant
                    : colors.cardBackground,
                  borderColor: colors.cardBorder,
                },
              ],
          ]}
        >
          {!isMine && (
            <View style={styles.senderNameRow}>
              {isAutoReply && (
                <View style={[styles.botBadge, { backgroundColor: colors.success + '20' }]}>
                  <MaterialIcons name="smart-toy" size={12} color={colors.success} />
                  <Text style={[styles.botBadgeText, { color: colors.success }]}>
                    بوت
                  </Text>
                </View>
              )}
              <Text
                style={[
                  styles.senderName,
                  {
                    color: isAutoReply ? colors.secondary : colors.text,
                  },
                ]}
              >
                {item.sender_name}
              </Text>
            </View>
          )}
          {item.text && (
            <Text
              style={[
                styles.messageText,
                {
                  color: isMine ? '#FFFFFF' : colors.text,
                },
              ]}
            >
              {item.text}
            </Text>
          )}
          {item.media_url && (
            <Image
              source={{ uri: item.media_url }}
              style={styles.messageImage}
              resizeMode="cover"
            />
          )}
          <View style={styles.messageFooter}>
            <Text
              style={[
                styles.messageTime,
                {
                  color: isMine ? 'rgba(255,255,255,0.7)' : colors.secondary,
                },
              ]}
            >
              {formatTime(item.created_at)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderChatItem = ({ item }: { item: SupportChat }) => {
    const statusBadge = getStatusBadge(item.status);
    const isSelected = selectedChat?.id === item.id;
    const hasUnread = item.unread_count && item.unread_count > 0;

    return (
      <TouchableOpacity
        style={[
          styles.chatItem,
          {
            backgroundColor: isSelected ? colors.primary + '15' : colors.cardBackground,
            borderColor: isSelected ? colors.primary : colors.cardBorder,
            borderWidth: isSelected ? 2 : 1.5,
          },
        ]}
        onPress={() => loadChat(item.id)}
        activeOpacity={0.7}
      >
        {/* Header Section */}
        <View style={styles.chatItemHeader}>
          <View style={styles.chatItemMainInfo}>
            {/* Avatar/Icon */}
            <View
              style={[
                styles.chatItemAvatar,
                {
                  backgroundColor: item.student_avatar ? 'transparent' : colors.primary + '20',
                  borderColor: colors.primary + '40',
                  overflow: 'hidden',
                },
              ]}
            >
              {item.student_avatar ? (
                <Image
                  source={{ uri: item.student_avatar }}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="cover"
                />
              ) : (
                <MaterialIcons
                  name="person"
                  size={24}
                  color={colors.primary}
                />
              )}
            </View>

            {/* Name and Status */}
            <View style={styles.chatItemNameSection}>
              <View style={styles.chatItemNameRow}>
                <Text style={[styles.chatItemName, { color: colors.text }]} numberOfLines={1}>
                  {item.student_name || `طالب #${item.student_id}`}
                </Text>
                {hasUnread && (
                  <View style={[styles.unreadBadge, { backgroundColor: colors.error }]}>
                    <Text style={styles.unreadBadgeText}>
                      {item.unread_count! > 99 ? '99+' : item.unread_count}
                    </Text>
                  </View>
                )}
              </View>

              {item.student_email && (
                <Text style={[styles.chatItemEmail, { color: colors.secondary }]} numberOfLines={1}>
                  {item.student_email}
                </Text>
              )}
            </View>
          </View>

          {/* Status Badge and Time */}
          <View style={styles.chatItemRightSection}>
            {item.last_message_at && (
              <Text style={[styles.chatItemTime, { color: colors.secondary }]}>
                {formatTime(item.last_message_at)}
              </Text>
            )}
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: statusBadge.color + '20', borderColor: statusBadge.color + '40' },
              ]}
            >
              <Text style={[styles.statusBadgeText, { color: statusBadge.color }]}>
                {statusBadge.text}
              </Text>
            </View>
          </View>
        </View>

        {/* Meta Information Section */}
        {(item.current_intent || item.escalation_reason || (item.bot_attempts !== undefined && item.bot_attempts > 0)) && (
          <View style={styles.chatItemMetaSection}>
            {item.current_intent && (
              <View style={styles.chatItemMetaRow}>
                <MaterialIcons name="psychology" size={14} color={colors.primary} />
                <Text style={[styles.chatItemMetaText, { color: colors.secondary }]} numberOfLines={1}>
                  النية: {item.current_intent}
                </Text>
              </View>
            )}

            {item.escalation_reason && (
              <View style={styles.chatItemMetaRow}>
                <MaterialIcons name="warning" size={14} color={colors.warning} />
                <Text style={[styles.chatItemMetaText, { color: colors.warning }]} numberOfLines={1}>
                  تصعيد: {item.escalation_reason}
                </Text>
              </View>
            )}

            {item.bot_attempts !== undefined && item.bot_attempts > 0 && (
              <View style={styles.chatItemMetaRow}>
                <MaterialIcons name="smart-toy" size={14} color={colors.secondary} />
                <Text style={[styles.chatItemMetaText, { color: colors.secondary }]}>
                  محاولات البوت: {item.bot_attempts}
                </Text>
              </View>
            )}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  if (loading && chats.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={[]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.text }]}>جاري التحميل...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={[]}>
      {!selectedChat ? (
        // Chat List View
        <>
          <View
            style={[
              styles.header,
              {
                backgroundColor: colors.cardBackground,
                borderBottomColor: colors.cardBorder,
              },
            ]}
          >
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.back()}
            >
              <MaterialIcons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>
            <View style={styles.headerContent}>
              <Text style={[styles.headerTitle, { color: colors.text }]}>
                دعم فني - الأدمن
              </Text>
            </View>
          </View>

          {/* Enhanced Filters Tabs */}
          <View
            style={[
              styles.filtersContainer,
              {
                backgroundColor: colors.cardBackground,
                borderBottomColor: colors.cardBorder,
              },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filtersContent}
            >
              {(['all', 'waiting_for_admin', 'admin_handling', 'bot_handling', 'resolved', 'closed'] as ChatFilter[]).map(
                (filterOption) => {
                  const count =
                    filterOption === 'all'
                      ? chats.length
                      : chats.filter((c) => c.status === filterOption).length;
                  const isActive = filter === filterOption;

                  const filterConfig: Record<string, { label: string; icon: string; color: string }> = {
                    all: { label: 'الكل', icon: 'list', color: colors.primary },
                    waiting_for_admin: { label: 'في الانتظار', icon: 'schedule', color: colors.warning },
                    admin_handling: { label: 'قيد المعالجة', icon: 'person', color: colors.primary },
                    bot_handling: { label: 'معالجة البوت', icon: 'smart-toy', color: colors.success },
                    resolved: { label: 'محلول', icon: 'check-circle', color: colors.success },
                    closed: { label: 'مغلق', icon: 'lock', color: colors.secondary },
                  };

                  const config = filterConfig[filterOption] || filterConfig.all;

                  return (
                    <TouchableOpacity
                      key={filterOption}
                      style={[
                        styles.filterButton,
                        {
                          backgroundColor: isActive
                            ? config.color
                            : colorScheme === 'dark'
                              ? colors.surfaceVariant
                              : colors.surface,
                          borderColor: isActive ? config.color : colors.cardBorder,
                        },
                      ]}
                      onPress={() => setFilter(filterOption)}
                      activeOpacity={0.7}
                    >
                      <MaterialIcons
                        name={config.icon as any}
                        size={16}
                        color={isActive ? '#FFFFFF' : config.color}
                        style={styles.filterIcon}
                      />
                      <Text
                        style={[
                          styles.filterButtonText,
                          {
                            color: isActive ? '#FFFFFF' : colors.text,
                            fontWeight: isActive ? '700' : '600',
                          },
                        ]}
                      >
                        {config.label}
                      </Text>
                      {count > 0 && (
                        <View
                          style={[
                            styles.filterBadge,
                            {
                              backgroundColor: isActive
                                ? 'rgba(255,255,255,0.3)'
                                : config.color + '20',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.filterBadgeText,
                              {
                                color: isActive ? '#FFFFFF' : config.color,
                              },
                            ]}
                          >
                            {count}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                }
              )}
            </ScrollView>
          </View>

          {/* Chats List */}
          <FlatList
            data={chats}
            keyExtractor={(item, index) => {
              if (item && item.id) {
                return item.id.toString();
              }
              // Fallback to index if id is missing
              return `chat-${index}-${Date.now()}`;
            }}
            renderItem={renderChatItem}
            contentContainerStyle={styles.chatsList}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <MaterialIcons name="chat-bubble-outline" size={64} color={colors.secondary} />
                <Text style={[styles.emptyText, { color: colors.secondary }]}>
                  لا توجد محادثات
                </Text>
              </View>
            }
            refreshing={loading}
            onRefresh={loadChats}
          />
        </>
      ) : (
        // Chat Detail View
        <>
          <View
            style={[
              styles.header,
              {
                backgroundColor: colors.cardBackground,
                borderBottomColor: colors.cardBorder,
              },
            ]}
          >
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => {
                setSelectedChat(null);
                setMessages([]);
                chatIdRef.current = null;
              }}
            >
              <MaterialIcons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>
            <View style={styles.headerContent}>
              <Text style={[styles.headerTitle, { color: colors.text }]}>
                {selectedChat.student_name || `طالب #${selectedChat.student_id}`}
              </Text>
              {selectedChat.student_email && (
                <Text style={[styles.headerSubtitle, { color: colors.secondary }]}>
                  {selectedChat.student_email}
                </Text>
              )}
              <View
                style={[
                  styles.statusBadge,
                  styles.headerStatusBadge,
                  {
                    backgroundColor: getStatusBadge(selectedChat.status).color + '20',
                    marginTop: 4,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    styles.headerStatusBadgeText,
                    { color: getStatusBadge(selectedChat.status).color },
                  ]}
                >
                  {getStatusBadge(selectedChat.status).text}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.menuButton}
              onPress={() => {
                Alert.alert(
                  'إجراءات المحادثة',
                  'اختر إجراء',
                  [
                    {
                      text: 'تعيين لي',
                      onPress: () => handleAssignChat(selectedChat.id),
                    },
                    {
                      text: 'تغيير الحالة',
                      onPress: () => {
                        Alert.alert(
                          'تغيير الحالة',
                          'اختر الحالة الجديدة',
                          [
                            {
                              text: 'قيد المعالجة',
                              onPress: () => handleUpdateStatus(selectedChat.id, 'admin_handling'),
                            },
                            {
                              text: 'مغلق',
                              onPress: () => handleUpdateStatus(selectedChat.id, 'closed'),
                            },
                            {
                              text: 'محلول',
                              onPress: () => handleUpdateStatus(selectedChat.id, 'resolved'),
                            },
                            { text: 'إلغاء', style: 'cancel' },
                          ]
                        );
                      },
                    },
                    { text: 'إلغاء', style: 'cancel' },
                  ]
                );
              }}
            >
              <MaterialIcons name="more-vert" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          {/* Chat Info */}
          <View
            style={[
              styles.chatInfoContainer,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.cardBorder,
              },
            ]}
          >
            {(selectedChat.current_intent ||
              (selectedChat.bot_attempts !== undefined && selectedChat.bot_attempts > 0) ||
              selectedChat.escalation_reason ||
              selectedChat.escalated_at) && (
                <TouchableOpacity
                  style={[
                    styles.collapsibleHeader,
                    botInfoCollapsed && styles.collapsibleHeaderCollapsed,
                  ]}
                  onPress={() => setBotInfoCollapsed(!botInfoCollapsed)}
                  activeOpacity={0.7}
                >
                  <View style={styles.collapsibleHeaderContent}>
                    <MaterialIcons
                      name="smart-toy"
                      size={16}
                      color={colors.primary}
                    />
                    <Text style={[styles.collapsibleHeaderText, { color: colors.text }]}>
                      معلومات البوت
                    </Text>
                  </View>
                  <MaterialIcons
                    name={botInfoCollapsed ? 'expand-more' : 'expand-less'}
                    size={20}
                    color={colors.secondary}
                  />
                </TouchableOpacity>
              )}

            {!botInfoCollapsed && (
              <View style={styles.collapsibleContent}>
                {selectedChat.current_intent && (
                  <View style={styles.chatInfoRow}>
                    <Text style={[styles.chatInfoLabel, { color: colors.secondary }]}>
                      النية المكتشفة:
                    </Text>
                    <Text style={[styles.chatInfoValue, { color: colors.text }]}>
                      {selectedChat.current_intent}
                    </Text>
                  </View>
                )}

                {selectedChat.bot_attempts !== undefined && selectedChat.bot_attempts > 0 && (
                  <View style={styles.chatInfoRow}>
                    <Text style={[styles.chatInfoLabel, { color: colors.secondary }]}>
                      محاولات البوت:
                    </Text>
                    <Text style={[styles.chatInfoValue, { color: colors.text }]}>
                      {selectedChat.bot_attempts}
                    </Text>
                  </View>
                )}

                {selectedChat.escalation_reason && (
                  <View style={styles.chatInfoRow}>
                    <Text style={[styles.chatInfoLabel, { color: colors.secondary }]}>
                      سبب التصعيد:
                    </Text>
                    <Text style={[styles.chatInfoValue, { color: colors.warning }]}>
                      {selectedChat.escalation_reason}
                    </Text>
                  </View>
                )}

                {selectedChat.escalated_at && (
                  <View style={styles.chatInfoRow}>
                    <Text style={[styles.chatInfoLabel, { color: colors.secondary }]}>
                      وقت التصعيد:
                    </Text>
                    <Text style={[styles.chatInfoValue, { color: colors.text }]}>
                      {formatTime(selectedChat.escalated_at)}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Messages */}
          <KeyboardAvoidingView
            style={styles.chatContainer}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={0}
          >
            <View style={styles.messagesWrapper}>
              {loadingMessages && messages.length === 0 ? (
                <View style={[styles.messagesList, { padding: 16, paddingBottom: 8 }]}>
                  {Array.from({ length: 5 }).map((_, index) => (
                    <MessageSkeleton
                      key={`skeleton-msg-${index}`}
                      isMine={index % 3 === 0}
                      colors={colors}
                      colorScheme={colorScheme}
                    />
                  ))}
                </View>
              ) : (
                <FlatList
                  ref={messagesEndRef}
                  data={messages}
                  keyExtractor={(item, index) => {
                    if (item && item.id) {
                      return item.id.toString();
                    }
                    // Fallback to index if id is missing
                    return `message-${index}-${Date.now()}`;
                  }}
                  renderItem={renderMessage}
                  contentContainerStyle={styles.messagesList}
                  inverted={false}
                  onContentSizeChange={scrollToBottom}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                      <MaterialIcons
                        name="chat-bubble-outline"
                        size={64}
                        color={colors.secondary}
                      />
                      <Text style={[styles.emptyText, { color: colors.secondary }]}>
                        لا توجد رسائل
                      </Text>
                    </View>
                  }
                />
              )}
            </View>

            {/* Input Area */}
            <View
              style={[
                styles.inputContainer,
                {
                  backgroundColor: colors.background,
                  borderTopColor: colors.cardBorder,
                  paddingBottom: keyboardVisible ? 0 : insets.bottom,
                },
              ]}
            >
              <View style={styles.inputRow}>
                <TouchableOpacity
                  style={styles.attachButton}
                  onPress={handleSendImage}
                  disabled={sending}
                >
                  <MaterialIcons
                    name="attach-file"
                    size={24}
                    color={sending ? colors.secondary : colors.primary}
                  />
                </TouchableOpacity>
                <View
                  style={[
                    styles.inputWrapper,
                    {
                      backgroundColor: colors.cardBackground,
                      borderColor: colors.cardBorder,
                    },
                  ]}
                >
                  <TextInput
                    style={[styles.textInput, { color: colors.text }]}
                    placeholder="اكتب رسالتك..."
                    placeholderTextColor={colors.secondary}
                    value={inputValue}
                    onChangeText={setInputValue}
                    editable={!sending}
                    multiline
                    maxLength={1000}
                  />
                </View>
                <TouchableOpacity
                  style={[
                    styles.sendButton,
                    {
                      backgroundColor:
                        inputValue.trim() && !sending ? colors.primary : colors.secondary,
                    },
                  ]}
                  onPress={handleSendMessage}
                  disabled={!inputValue.trim() || sending}
                >
                  {sending ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <MaterialIcons name="send" size={20} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </>
      )}
    </SafeAreaView>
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
    gap: 12,
  },
  loadingText: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 0,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  headerStatusBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  headerStatusBadgeText: {
    fontSize: 11,
  },
  menuButton: {
    padding: 8,
  },
  filtersContainer: {
    borderBottomWidth: 1,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  filtersContent: {
    paddingHorizontal: 16,
    gap: 10,
    paddingBottom: 4,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
    minHeight: 36,
  },
  filterIcon: {
    marginRight: 2,
  },
  filterButtonText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  filterBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
  },
  filterBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  chatsList: {
    padding: 16,
  },
  chatItem: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  chatItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  chatItemMainInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginRight: 12,
  },
  chatItemAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
  },
  chatItemNameSection: {
    flex: 1,
    gap: 4,
  },
  chatItemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  chatItemName: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    flex: 1,
  },
  chatItemRightSection: {
    alignItems: 'flex-end',
    gap: 6,
  },
  chatItemEmail: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  chatItemMetaSection: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
    gap: 6,
  },
  chatItemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chatItemMetaText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    flex: 1,
  },
  chatItemTime: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  chatInfoContainer: {
    padding: 16,
    borderBottomWidth: 1,
    gap: 8,
  },
  chatInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chatInfoLabel: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  chatInfoValue: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  chatContainer: {
    flex: 1,
    minHeight: 0,
  },
  messagesWrapper: {
    flex: 1,
    minHeight: 0,
  },
  messagesList: {
    padding: 16,
    paddingBottom: 8,
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  messageRow: {
    marginBottom: 12,
  },
  messageRowMine: {
    alignItems: 'flex-end',
  },
  messageRowOther: {
    alignItems: 'flex-start',
  },
  bubble: {
    maxWidth: '80%',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  myBubble: {
    borderBottomRightRadius: 2,
  },
  otherBubble: {
    borderWidth: 1,
    borderBottomLeftRadius: 4,
  },
  senderName: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: 12,
    marginTop: 8,
  },
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 4,
  },
  messageTime: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  inputContainer: {
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 0,
    marginBottom: 0,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 0,
    gap: 8,
  },
  attachButton: {
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputWrapper: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    maxHeight: 100,
    justifyContent: 'center',
  },
  textInput: {
    fontSize: 15,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
    minHeight: 20,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  skeletonLine: {
    borderRadius: 4,
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  collapsibleHeaderCollapsed: {
    paddingVertical: 6,
  },
  collapsibleHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  collapsibleHeaderText: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  collapsibleContent: {
    paddingTop: 8,
    paddingHorizontal: 4,
    gap: 6,
  },
  senderNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  botBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  botBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
});

