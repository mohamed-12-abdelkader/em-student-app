import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Socket } from 'socket.io-client';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import { connectSocket, getSocket } from '@/services/socket';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const WHATSAPP_BACKGROUND = {
  uri: 'https://res.cloudinary.com/dz0b4712v/image/upload/v1720233000/whatsapp_bg_pattern_x8l5b0.png',
};

type Chat = {
  id: number;
  student_id: number;
  admin_id: number | null;
  status: 'open' | 'pending_admin' | 'resolved' | 'closed';
  needs_human_support: boolean;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
};

type Message = {
  id: number;
  chat_id: number;
  sender_type: 'student' | 'ai' | 'admin';
  sender_id: number | null;
  message_type: 'text';
  text: string;
  media_url: string | null;
  media_type: string | null;
  media_name: string | null;
  media_size: number | null;
  duration: number | null;
  knowledge_base_id: number | null;
  delivered_at: string | null;
  read_at: string | null;
  created_at: string;
  sender_name: string;
};

const formatTime = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ar-EG', {
    hour: 'numeric',
    minute: '2-digit',
  });
};

const formatDate = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return 'اليوم';
  } else if (date.toDateString() === yesterday.toDateString()) {
    return 'أمس';
  } else {
    return date.toLocaleDateString('ar-EG', {
      day: 'numeric',
      month: 'long',
    });
  }
};

export default function SupportScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [chat, setChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const messagesEndRef = useRef<View>(null);
  const chatIdRef = useRef<number | null>(null);

  // Initialize chat and socket
  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      try {
        const token = await storage.getItem('token');
        if (!token) {
          router.replace('/login');
          return;
        }

        // Get or create chat
        const chatResponse = await baseUrl.get('/api/chatbot/chat');
        if (!mounted) return;

        const chatData = chatResponse.data?.chat;
        if (chatData) {
          setChat(chatData);
          chatIdRef.current = chatData.id;
          await loadMessages(chatData.id);
        }

        // Connect socket
        const cleanToken = token.trim().replace(/^["']|["']$/g, '');
        const socketInstance = connectSocket(cleanToken);
        setSocket(socketInstance);

        socketInstance.on('connect', () => {
          setIsConnected(true);
          if (chatData) {
            socketInstance.emit('chatbot:join-chat', chatData.id);
          }
        });

        socketInstance.on('disconnect', () => {
          setIsConnected(false);
        });

        // Listen for new messages
        socketInstance.on('chatbot:new-message', (data: any) => {
          if (!mounted) return;
          const newMessage = data?.message;
          if (newMessage && newMessage.chat_id === chatData?.id) {
            setMessages((prev) => {
              // Check if message already exists
              if (prev.some((m) => m.id === newMessage.id)) {
                return prev;
              }
              // Add to end (newest messages at end)
              return [...prev, newMessage];
            });
            // Scroll to bottom
            setTimeout(() => {
              flatListRef.current?.scrollToEnd({ animated: true });
            }, 100);
          }
        });

        // Listen for status updates
        socketInstance.on('chatbot:status-updated', (data: any) => {
          if (!mounted) return;
          if (data?.chat_id === chatData?.id) {
            setChat((prev) =>
              prev
                ? {
                    ...prev,
                    status: data.status,
                    needs_human_support: data.needs_human_support,
                  }
                : null
            );
          }
        });

        // Listen for admin viewing
        socketInstance.on('chatbot:admin-viewing', (data: any) => {
          if (!mounted) return;
          if (data?.chat_id === chatData?.id) {
            setChat((prev) =>
              prev
                ? {
                    ...prev,
                    admin_id: data.admin_id,
                  }
                : null
            );
          }
        });

        // Listen for chat ready
        socketInstance.on('chatbot:ready', (data: any) => {
          if (!mounted) return;
          if (data?.chat_id === chatData?.id) {
            // Chat is ready, refresh messages if needed
            if (chatData) {
              loadMessages(chatData.id);
            }
          }
        });
      } catch (error: any) {
        console.error('Error initializing support chat:', error);
        if (error?.response?.status === 401) {
          router.replace('/login');
        } else {
          Alert.alert('خطأ', 'تعذر تحميل الدعم الفني. يرجى المحاولة مرة أخرى.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    initialize();

    return () => {
      mounted = false;
      const socketInstance = getSocket();
      const currentChatId = chatIdRef.current;
      if (socketInstance && currentChatId) {
        socketInstance.emit('chatbot:leave-chat', currentChatId);
      }
    };
  }, []);

  // Load messages
  const loadMessages = async (chatId: number) => {
    setLoadingMessages(true);
    try {
      const response = await baseUrl.get(`/api/chatbot/chats/${chatId}/messages`, {
        params: { limit: 100 },
      });
      const messagesData = response.data?.messages || [];
      // Messages are ordered from oldest to newest, so we reverse to show newest at bottom
      setMessages([...messagesData].reverse());
      // Scroll to bottom after loading
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      }, 100);
    } catch (error: any) {
      console.error('Error loading messages:', error);
      if (error?.response?.status !== 404) {
        Alert.alert('خطأ', 'تعذر تحميل الرسائل.');
      }
    } finally {
      setLoadingMessages(false);
    }
  };

  // Send message
  const sendMessage = async () => {
    if (!messageText.trim() || !chat || sending) return;

    const textToSend = messageText.trim();
    setMessageText('');
    setSending(true);

    try {
      const response = await baseUrl.post('/api/chatbot/messages', {
        text: textToSend,
      });

      const sentMessage = response.data?.message;
      const aiResponse = response.data?.ai_response;

      if (sentMessage) {
        setMessages((prev) => {
          // Check if message already exists
          if (prev.some((m) => m.id === sentMessage.id)) {
            return prev;
          }
          // Add to end (newest messages at end)
          return [...prev, sentMessage];
        });
      }

      if (aiResponse) {
        setMessages((prev) => {
          // Check if AI response already exists
          if (prev.some((m) => m.id === aiResponse.id)) {
            return prev;
          }
          // Add to end (newest messages at end)
          return [...prev, aiResponse];
        });
      }

      // Update chat status if needed
      if (response.data?.chat) {
        setChat(response.data.chat);
      }

      // Scroll to bottom
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    } catch (error: any) {
      console.error('Error sending message:', error);
      setMessageText(textToSend); // Restore message text on error
      Alert.alert('خطأ', 'تعذر إرسال الرسالة. يرجى المحاولة مرة أخرى.');
    } finally {
      setSending(false);
    }
  };

  // Send message via socket (alternative method)
  const sendMessageViaSocket = () => {
    if (!messageText.trim() || !socket || !isConnected || sending) return;

    const textToSend = messageText.trim();
    setMessageText('');

    socket.emit('chatbot:send-message', {
      text: textToSend,
    });
  };

  // Render message item
  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const isMine = item.sender_type === 'student';
    const isAI = item.sender_type === 'ai';
    const isAdmin = item.sender_type === 'admin';
    const prevMessage = index > 0 ? messages[index - 1] : null;
    const showDate =
      !prevMessage ||
      new Date(item.created_at).toDateString() !== new Date(prevMessage.created_at).toDateString();

    return (
      <View>
        {showDate && (
          <View style={styles.dateSeparator}>
            <Text style={[styles.dateText, { color: colors.secondary }]}>
              {formatDate(item.created_at)}
            </Text>
          </View>
        )}
        <View
          style={[
            styles.messageRow,
            isMine ? styles.messageRowMine : styles.messageRowOther,
          ]}
        >
          <View
            style={[
              styles.bubble,
              {
                backgroundColor: isMine
                  ? colorScheme === 'dark'
                    ? '#1E3A2E'
                    : '#DCF8C6'
                  : isAI
                    ? colorScheme === 'dark'
                      ? '#1E3A5F'
                      : '#E3F2FD'
                    : colorScheme === 'dark'
                      ? colors.cardBackground
                      : '#FFFFFF',
                maxWidth: '75%',
              },
            ]}
          >
            {!isMine && (
              <Text
                style={[
                  styles.senderName,
                  {
                    color: isAI ? '#1976D2' : colors.primary,
                  },
                ]}
              >
                {item.sender_name}
              </Text>
            )}
            <Text
              style={[
                styles.messageText,
                {
                  color: isMine
                    ? colorScheme === 'dark'
                      ? colors.text
                      : '#000'
                    : colors.text,
                },
              ]}
            >
              {item.text}
            </Text>
            <View style={styles.messageFooter}>
              <Text
                style={[
                  styles.messageTime,
                  {
                    color: isMine
                      ? colorScheme === 'dark'
                        ? colors.secondary
                        : '#666'
                      : colors.secondary,
                  },
                ]}
              >
                {formatTime(item.created_at)}
              </Text>
              {isMine && (
                <MaterialIcons
                  name={item.read_at ? 'done-all' : item.delivered_at ? 'done' : 'schedule'}
                  size={14}
                  color={item.read_at ? '#4FC3F7' : item.delivered_at ? '#999' : '#999'}
                  style={styles.messageStatusIcon}
                />
              )}
            </View>
          </View>
        </View>
      </View>
    );
  };

  // Render header
  const renderHeader = () => {
    if (!chat) return null;

    const statusText = {
      open: 'نشط',
      pending_admin: 'في انتظار الدعم',
      resolved: 'تم الحل',
      closed: 'مغلق',
    }[chat.status];

    const statusColor = {
      open: colors.success,
      pending_admin: colors.warning,
      resolved: colors.success,
      closed: colors.secondary,
    }[chat.status];

    return (
      <View
        style={[
          styles.header,
          {
            backgroundColor: colorScheme === 'dark' ? colors.cardBackground : '#075E54',
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <MaterialIcons
            name="arrow-back"
            size={24}
            color="#FFFFFF"
          />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>الدعم الفني</Text>
          <View style={styles.headerSubtitle}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: isConnected ? colors.success : colors.error,
                },
              ]}
            />
            <Text style={styles.headerSubtitleText}>
              {isConnected ? 'متصل' : 'غير متصل'} • {statusText}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
        edges={['top']}
      >
        <View style={styles.loadingContainer}>
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />
          <Text
            style={[styles.loadingText, { color: colors.text }]}
          >
            جاري التحميل...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      {renderHeader()}
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ImageBackground
          source={WHATSAPP_BACKGROUND}
          style={styles.chatBackground}
          imageStyle={styles.chatBackgroundImage}
        >
          {loadingMessages && messages.length === 0 ? (
            <View style={styles.loadingMessagesContainer}>
              <ActivityIndicator
                size="large"
                color={colors.primary}
              />
            </View>
          ) : messages.length === 0 ? (
            <View style={styles.emptyContainer}>
              <MaterialIcons
                name="support-agent"
                size={64}
                color={colors.secondary}
              />
              <Text style={[styles.emptyText, { color: colors.secondary }]}>
                ابدأ المحادثة مع الدعم الفني
              </Text>
              <Text style={[styles.emptySubtext, { color: colors.secondary }]}>
                سنساعدك في حل أي مشكلة تواجهك
              </Text>
            </View>
          ) : (
            <FlatList
              ref={flatListRef}
              data={messages}
              renderItem={renderMessage}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={[
                styles.messagesList,
                { justifyContent: 'flex-end' },
              ]}
              inverted={false}
              onContentSizeChange={() => {
                flatListRef.current?.scrollToEnd({ animated: false });
              }}
            />
          )}
        </ImageBackground>

        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: colorScheme === 'dark' ? colors.cardBackground : '#F0F0F0',
              borderTopColor: colors.cardBorder,
            },
          ]}
        >
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.background,
                color: colors.text,
                borderColor: colors.inputBorder,
              },
            ]}
            value={messageText}
            onChangeText={setMessageText}
            placeholder="اكتب رسالتك..."
            placeholderTextColor={colors.secondary}
            multiline
            maxLength={1000}
            textAlign="right"
            textAlignVertical="center"
            editable={!sending && chat?.status !== 'closed'}
          />
          <TouchableOpacity
            onPress={sendMessage}
            disabled={!messageText.trim() || sending || chat?.status === 'closed'}
            style={[
              styles.sendButton,
              {
                backgroundColor:
                  messageText.trim() && !sending && chat?.status !== 'closed'
                    ? colors.primary
                    : colors.secondary,
              },
            ]}
          >
            {sending ? (
              <ActivityIndicator
                size="small"
                color="#FFFFFF"
              />
            ) : (
              <MaterialIcons
                name="send"
                size={20}
                color="#FFFFFF"
              />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
    gap: 16,
  },
  loadingText: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  backButton: {
    padding: 4,
  },
  headerContent: {
    flex: 1,
    gap: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerSubtitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  headerSubtitleText: {
    fontSize: 12,
    color: '#FFFFFF',
    opacity: 0.9,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  keyboardView: {
    flex: 1,
  },
  chatBackground: {
    flex: 1,
  },
  chatBackgroundImage: {
    opacity: 0.05,
  },
  loadingMessagesContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 32,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptySubtext: {
    fontSize: 14,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  messagesList: {
    padding: 16,
    paddingBottom: 8,
  },
  dateSeparator: {
    alignItems: 'center',
    marginVertical: 16,
  },
  dateText: {
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.1)',
    fontFamily: Fonts?.arabic || undefined,
  },
  messageRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  messageRowMine: {
    justifyContent: 'flex-end',
  },
  messageRowOther: {
    justifyContent: 'flex-start',
  },
  bubble: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    maxWidth: '75%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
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
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
    gap: 4,
  },
  messageTime: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  messageStatusIcon: {
    marginLeft: 2,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    borderWidth: 1,
    fontFamily: Fonts?.arabic || undefined,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

