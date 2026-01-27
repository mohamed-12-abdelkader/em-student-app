import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  UIManager,
  View
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Socket } from 'socket.io-client';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { connectSocket } from '@/services/socket';
import {
  getChatMessages,
  getFAQs,
  getSupportChat,
  sendMediaMessage,
  sendTextMessage,
  type FAQ,
  type SupportChat,
  type SupportMessage
} from '@/services/support-api';
import storage from '@/utils/storage';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const isSmallScreen = SCREEN_WIDTH < 375;

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// Typing Dots Animation Component
const TypingDots = ({ colors }: { colors: any }) => {
  const dot1Anim = React.useRef(new Animated.Value(0.3)).current;
  const dot2Anim = React.useRef(new Animated.Value(0.3)).current;
  const dot3Anim = React.useRef(new Animated.Value(0.3)).current;

  React.useEffect(() => {
    const animate = (anim: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.3,
            duration: 400,
            useNativeDriver: true,
          }),
        ])
      );
    };

    const anim1 = animate(dot1Anim, 0);
    const anim2 = animate(dot2Anim, 200);
    const anim3 = animate(dot3Anim, 400);

    anim1.start();
    anim2.start();
    anim3.start();

    return () => {
      anim1.stop();
      anim2.stop();
      anim3.stop();
    };
  }, []);

  return (
    <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
      <Animated.View
        style={[
          {
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: colors.secondary,
            opacity: dot1Anim,
          },
        ]}
      />
      <Animated.View
        style={[
          {
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: colors.secondary,
            opacity: dot2Anim,
          },
        ]}
      />
      <Animated.View
        style={[
          {
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: colors.secondary,
            opacity: dot3Anim,
          },
        ]}
      />
    </View>
  );
};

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

export default function SupportChatScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const [chat, setChat] = useState<SupportChat | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [botTyping, setBotTyping] = useState(false);
  const [showFAQs, setShowFAQs] = useState(false);
  const [adminViewing, setAdminViewing] = useState(false);
  const [botInfoCollapsed, setBotInfoCollapsed] = useState(true);

  const messagesEndRef = useRef<FlatList>(null);
  const receivedIdsRef = useRef<Set<number>>(new Set());
  const typingTimeoutRef = useRef<number | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const chatIdRef = useRef<number | null>(null);

  // Keep chat ID ref in sync
  useEffect(() => {
    chatIdRef.current = chat?.id || null;
  }, [chat?.id]);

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

        // Socket event listeners
        connectedSocket.on('support:chat-connected', (data: { chat_id: number }) => {
          if (!mounted) return;
          loadMessages(data.chat_id);
        });

        connectedSocket.on('message:ready', (data: { chat_id: number }) => {
          if (!mounted) return;
          if (chatIdRef.current === data.chat_id) {
            loadMessages(data.chat_id);
          }
        });

        connectedSocket.on('support:new-message', (message: SupportMessage) => {
          if (!mounted) return;
          if (!message || !message.id) {
            console.error('Invalid message received:', message);
            return;
          }
          if (message.chat_id !== chatIdRef.current) {
            return; // Message is for a different chat
          }
          if (receivedIdsRef.current.has(message.id)) return;
          receivedIdsRef.current.add(message.id);

          // If this is a bot message, hide typing indicator
          if (message.is_auto_reply) {
            setBotTyping(false);
          }

          // Add message directly (like admin support)
          setMessages((prev) => {
            const exists = prev.some((msg) => msg && msg.id === message.id);
            if (exists) return prev;

            // Remove optimistic messages that match this real message
            const filtered = prev.filter((msg) => {
              if ((msg as any)._uniqueId && msg.text === message.text && msg.sender_role === message.sender_role) {
                return false;
              }
              return true;
            });

            // Add new message and sort
            const updated = [...filtered, message];
            return updated.sort(
              (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );
          });
          scrollToBottom();
        });

        connectedSocket.on('message:receive', (message: SupportMessage) => {
          if (!mounted) return;
          if (!message || !message.id) {
            console.error('Invalid message received:', message);
            return;
          }
          if (message.chat_id !== chatIdRef.current) {
            return; // Message is for a different chat
          }
          if (receivedIdsRef.current.has(message.id)) return;
          receivedIdsRef.current.add(message.id);

          // If this is a bot message, hide typing indicator
          if (message.is_auto_reply) {
            setBotTyping(false);
          }

          // Add message directly (like admin support)
          setMessages((prev) => {
            const exists = prev.some((msg) => msg && msg.id === message.id);
            if (exists) return prev;

            // Remove optimistic messages that match this real message
            const filtered = prev.filter((msg) => {
              if ((msg as any)._uniqueId && msg.text === message.text && msg.sender_role === message.sender_role) {
                return false;
              }
              return true;
            });

            // Add new message and sort
            const updated = [...filtered, message];
            return updated.sort(
              (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );
          });
          scrollToBottom();
        });

        connectedSocket.on('support:admin-message', (data: { chat_id: number; message: SupportMessage }) => {
          if (!mounted) return;
          if (!data || !data.message || !data.message.id) {
            console.error('Invalid admin message received:', data);
            return;
          }
          if (data.chat_id !== chatIdRef.current) {
            return; // Message is for a different chat
          }
          if (receivedIdsRef.current.has(data.message.id)) return;
          receivedIdsRef.current.add(data.message.id);

          // Add message directly (like admin support)
          setMessages((prev) => {
            const exists = prev.some((msg) => msg && msg.id === data.message.id);
            if (exists) return prev;

            // Add new message and sort
            const updated = [...prev, data.message];
            return updated.sort(
              (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );
          });
          scrollToBottom();
        });

        connectedSocket.on('support:message-status-updated', (data: {
          message_id: number;
          status: string;
          read_at?: string;
        }) => {
          if (!mounted) return;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === data.message_id
                ? { ...msg, status: data.status as any, read_at: data.read_at || null }
                : msg
            )
          );
        });

        connectedSocket.on('message:status-updated', (data: {
          message_id: number;
          status: string;
          read_at?: string;
        }) => {
          if (!mounted) return;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === data.message_id
                ? { ...msg, status: data.status as any, read_at: data.read_at || null }
                : msg
            )
          );
        });

        connectedSocket.on('support:admin-viewing', (data: { chat_id: number; admin_id: number }) => {
          if (!mounted) return;
          if (chatIdRef.current === data.chat_id) {
            setAdminViewing(true);
          }
        });

        connectedSocket.on('support:user-typing', (data: {
          chat_id: number;
          user_id: number;
          user_role: string;
          user_name: string;
          is_typing: boolean;
        }) => {
          if (!mounted) return;
          if (chatIdRef.current === data.chat_id && data.user_role === 'admin') {
            setIsTyping(data.is_typing);
            setTypingUser(data.is_typing ? data.user_name : null);
          }
        });

        // Listen for bot typing indicator
        connectedSocket.on('support:bot-typing', (data: {
          chat_id: number;
          is_typing: boolean;
        }) => {
          if (!mounted) return;
          if (chatIdRef.current === data.chat_id) {
            setBotTyping(data.is_typing);
          }
        });

        connectedSocket.on('notification:new', (data: {
          type: string;
          chat_id: number;
          message?: SupportMessage;
        }) => {
          if (!mounted) return;
          if (data.type === 'admin_reply' && data.message && data.message.id) {
            if (data.chat_id !== chatIdRef.current) {
              return; // Message is for a different chat
            }
            if (receivedIdsRef.current.has(data.message.id)) return;
            receivedIdsRef.current.add(data.message.id);

            // Add message directly (like admin support)
            setMessages((prev) => {
              const exists = prev.some((msg) => msg && msg.id === data.message!.id);
              if (exists) return prev;

              // Add new message and sort
              const updated = [...prev, data.message!];
              return updated.sort(
                (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
              );
            });
            scrollToBottom();
          }
        });

        // Listen for conversation updates (chat status changes)
        connectedSocket.on('conversation:update', (data: { conversation: SupportChat }) => {
          if (!mounted) return;
          const updatedChat = data.conversation;
          if (!updatedChat || !updatedChat.id) {
            console.error('Invalid conversation update:', data);
            return;
          }
          if (updatedChat.id === chatIdRef.current) {
            setChat((prevChat) => {
              // If status changed from waiting_for_admin to admin_handling, show notification
              if (prevChat && prevChat.status === 'waiting_for_admin' && updatedChat.status === 'admin_handling') {
                Alert.alert('تم تحديث الحالة', 'يمكنك الآن إرسال الرسائل');
              }
              return updatedChat;
            });
          }
        });

        connectedSocket.on('support:conversation-updated', (data: { conversation: SupportChat }) => {
          if (!mounted) return;
          const updatedChat = data.conversation;
          if (!updatedChat || !updatedChat.id) {
            console.error('Invalid conversation update:', data);
            return;
          }
          if (updatedChat.id === chatIdRef.current) {
            setChat(updatedChat);
          }
        });

        connectedSocket.on('error', (error: { message: string; status?: string }) => {
          if (!mounted) return;
          console.error('Socket error:', error);
          if (error.status === 'waiting_for_admin') {
            Alert.alert('انتظر رد الدعم', error.message || 'يرجى الانتظار حتى يرد فريق الدعم');
          }
        });

        connectedSocket.on('connect', () => {
          if (!mounted) return;
          console.log('Socket connected');
          const currentChatId = chatIdRef.current;
          if (currentChatId) {
            connectedSocket.emit('support:join-chat', currentChatId);
            connectedSocket.emit('support:mark-chat-read', currentChatId);
            // Reload messages to ensure we have the latest (like admin support)
            loadMessages(currentChatId);
          }
        });

        connectedSocket.on('disconnect', () => {
          if (!mounted) return;
          console.log('Socket disconnected');
        });
      } catch (error) {
        console.error('Error initializing socket:', error);
      }
    };

    initSocket();

    return () => {
      mounted = false;
      // Don't remove listeners here as socket is shared
      // The socket service manages the connection lifecycle
    };
  }, [router]);

  // Load chat and messages
  useEffect(() => {
    loadChat();
    loadFAQs();
  }, []);

  // Poll for new messages as fallback (every 10 seconds) - less frequent since real-time is working
  useEffect(() => {
    if (!chat?.id || loading) return;

    const pollInterval = setInterval(() => {
      if (socketRef.current?.connected) {
        // Only poll if socket is connected - real-time should handle most updates
        loadMessages(chat.id);
      }
    }, 10000); // Poll every 10 seconds (less frequent since real-time is working)

    return () => clearInterval(pollInterval);
  }, [chat?.id, loading]);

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

  const loadChat = async () => {
    try {
      setLoading(true);
      const chatData = await getSupportChat();
      setChat(chatData);
      chatIdRef.current = chatData.id;

      // Join chat room if socket is connected
      if (socketRef.current?.connected && chatData.id) {
        socketRef.current.emit('support:join-chat', chatData.id);
      }

      // Load messages
      await loadMessages(chatData.id);
    } catch (error: any) {
      console.error('Error loading chat:', error);
      if (error.response?.status === 401) {
        router.replace('/login');
      } else {
        Alert.alert('خطأ', 'فشل تحميل المحادثة');
      }
    } finally {
      setLoading(false);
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

      // Keep optimistic messages and merge with loaded messages (like admin support)
      setMessages((prev) => {
        const optimisticMessages = prev.filter((msg) => (msg as any)._uniqueId);
        const existingIds = new Set(optimisticMessages.map((msg) => msg.id));
        const newMessages = sortedMessages.filter((msg) => !existingIds.has(msg.id));
        const merged = [...optimisticMessages, ...newMessages];
        return merged.sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });

      // Update received IDs - clear and add all loaded messages (like admin support)
      receivedIdsRef.current.clear();
      sortedMessages.forEach((msg) => {
        if (msg && msg.id && msg.id > 0) {
          receivedIdsRef.current.add(msg.id);
        }
      });

      // Mark chat as read via socket (like admin support)
      if (socketRef.current?.connected) {
        socketRef.current.emit('support:mark-chat-read', chatId);
      }
      scrollToBottom();
    } catch (error) {
      console.error('Error loading messages:', error);
    } finally {
      setLoadingMessages(false);
    }
  };

  const loadFAQs = async () => {
    try {
      const faqsData = await getFAQs();
      setFaqs(faqsData);
    } catch (error) {
      console.error('Error loading FAQs:', error);
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const handleSendMessage = async () => {
    if (!inputValue.trim() || sending) return;

    // Check if chat is in waiting_for_admin status
    if (chat?.status === 'waiting_for_admin') {
      Alert.alert('انتظر رد الدعم', 'يرجى الانتظار حتى يرد فريق الدعم على رسالتك السابقة');
      return;
    }

    const text = inputValue.trim();
    setInputValue('');

    // Show bot typing indicator immediately
    setBotTyping(true);

    // Create optimistic message ID to track
    const optimisticId = `temp-${Date.now()}-${Math.random()}`;
    const optimisticMessage: SupportMessage = {
      id: -1, // Temporary ID
      chat_id: chat?.id || 0,
      sender_id: 0, // Current user
      sender_role: 'student',
      message_type: 'text',
      text: text,
      media_url: null,
      media_type: null,
      media_name: null,
      media_size: null,
      duration: null,
      is_auto_reply: false,
      faq_id: null,
      delivered_at: null,
      read_at: null,
      created_at: new Date().toISOString(),
      sender_name: 'أنت',
      status: 'sent',
      _uniqueId: optimisticId,
    };

    // Add optimistic message immediately with animation
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMessages((prev) => {
      const updated = [...prev, optimisticMessage];
      return updated.sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    });
    scrollToBottom();

    const initialIdsSize = receivedIdsRef.current.size;

    try {
      // Set timeout for API call (30 seconds)
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Request timeout')), 30000);
      });

      const response = await Promise.race([
        sendTextMessage(text, chat?.id),
        timeoutPromise,
      ]) as any;

      // Update messages in one go to prevent flicker
      setMessages((prev) => {
        // Filter out the optimistic message
        let nextMessages = prev.filter((msg) => (msg as any)._uniqueId !== optimisticId);

        // Add real message from response
        if (response && response.message && response.message.id) {
          const exists = nextMessages.some((msg) => msg && msg.id === response.message.id);
          if (!exists) {
            nextMessages.push(response.message);
            receivedIdsRef.current.add(response.message.id);
          }
        }

        // Add bot reply if exists
        if (response && response.bot_reply && response.bot_reply.id) {
          const exists = nextMessages.some((msg) => msg && msg.id === response.bot_reply!.id);
          if (!exists) {
            nextMessages.push(response.bot_reply!);
            receivedIdsRef.current.add(response.bot_reply.id);
          }
        }

        return nextMessages.sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });

      // Handle bot typing visibility
      if (response && response.bot_reply) {
        setBotTyping(false);
      } else {
        setTimeout(() => setBotTyping(false), 2000);
      }

      // Update chat status if changed
      if (response?.message?.chat_id && chatIdRef.current !== response.message.chat_id) {
        // If it's a new chat or ID changed, background refresh chat info
        getSupportChat().then(updatedChat => {
          setChat(updatedChat);
          chatIdRef.current = updatedChat.id;
        }).catch(err => console.log('Background chat refresh failed', err));
      }

      scrollToBottom();

      // Mark as delivered via socket
      if (socketRef.current && response?.message?.id) {
        socketRef.current.emit('support:mark-delivered', response.message.id);
      }
    } catch (error: any) {
      console.error('Error sending message:', error);

      // Don't kill bot typing immediately, as we might actually be successful
      // But if it was a network error, maybe stop it. Let's keep it for a sec while we verify.

      // Helper to wait
      const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

      let verifiedSuccess = false;
      let foundBotReply = false;

      // Check if we received anything via socket already
      if (receivedIdsRef.current.size > initialIdsSize) {
        verifiedSuccess = true;
      }

      // Smart verification loop - retry 3 times
      if (!verifiedSuccess && chat?.id) {
        for (let i = 0; i < 3; i++) {
          try {
            await wait(1500 * (i + 1)); // Wait 1.5s, 3s, 4.5s

            const recentMessages = await getChatMessages(chat.id, 10);

            // Check for my message
            const myMessage = recentMessages.find(m =>
              m.text === text &&
              m.sender_role === 'student' &&
              m.created_at && (new Date(m.created_at).getTime() > Date.now() - 60000)
            );

            // Check for bot reply (if any recent message is bot/auto_reply)
            const botReply = recentMessages.find(m =>
              m.created_at &&
              (new Date(m.created_at).getTime() > Date.now() - 60000) &&
              (m.is_auto_reply || m.sender_role === 'admin' || m.message_type === 'auto_reply')
            );

            if (myMessage) {
              verifiedSuccess = true;
              if (botReply) foundBotReply = true;

              // Update messages state
              setMessages((prev) => {
                const cleanPrev = prev.filter((msg) => (msg as any)._uniqueId !== optimisticId);
                const newItems = recentMessages.filter(rm =>
                  !cleanPrev.some(pm => pm.id === rm.id)
                );

                if (newItems.length > 0) {
                  newItems.forEach(item => receivedIdsRef.current.add(item.id));
                  const updated = [...cleanPrev, ...newItems];
                  return updated.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
                }
                return cleanPrev;
              });
              scrollToBottom();
              break; // Found it!
            }
          } catch (e) {
            console.log('Verification attempt failed:', e);
          }
        }
      }

      // Logic after verification attempts
      setBotTyping(false); // Valid to stop now

      if (verifiedSuccess) {
        // Just ensure optimistic message is removed (it should be handled above, but safety net)
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setMessages((prev) => prev.filter((msg) => (msg as any)._uniqueId !== optimisticId));
        return;
      }

      // If we reach here, we really failed
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setMessages((prev) => prev.filter((msg) => (msg as any)._uniqueId !== optimisticId));

      if (error.message !== 'Request timeout') {
        if (error.response?.status === 403) {
          const errorData = error.response.data;
          if (errorData.status === 'waiting_for_admin') {
            Alert.alert('انتظر رد الدعم', errorData.message || 'يرجى الانتظار حتى يرد فريق الدعم');
            if (chat) {
              setChat({ ...chat, status: 'waiting_for_admin' });
            }
          } else {
            Alert.alert('خطأ', errorData.message || 'فشل إرسال الرسالة');
          }
        } else {
          // Only show generic error if we are relatively sure it failed
          Alert.alert('خطأ', 'فشل إرسال الرسالة. يرجى المحاولة مرة أخرى');
        }
      } else {
        // Timeout but verification failed... suspicious. 
        // But maybe show a softer error? "Connection slow, checking for message..."?
        // For now, let's treat timeout as error if verification failed.
        Alert.alert('تنبيه', 'استغرق الإرسال وقتاً طويلاً. يرجى التحقق من اتصالك أو تحديث الصفحة.');
      }
    }
  };

  const handleSelectFAQ = async (faq: FAQ) => {
    setShowFAQs(false);
    setInputValue(faq.question);
    // Auto-send the FAQ question
    setTimeout(() => {
      handleSendMessage();
    }, 100);
  };

  const handleTyping = (isTyping: boolean) => {
    if (!socketRef.current || !chatIdRef.current) return;

    socketRef.current.emit('support:typing', {
      chat_id: chatIdRef.current,
      is_typing: isTyping,
    });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (isTyping) {
      typingTimeoutRef.current = setTimeout(() => {
        handleTyping(false);
      }, 3000);
    }
  };

  const handleSendImage = async () => {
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
              type: asset.type || 'image/jpeg',
              name: asset.fileName || `image-${Date.now()}.jpg`,
            },
            undefined,
            chat?.id
          );

          setMessages((prev) => {
            const exists = prev.some((msg) => msg && msg.id === response.message.id);
            if (exists) return prev;
            // Sort messages by created_at after adding new one
            const updated = [...prev, response.message];
            return updated.sort(
              (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );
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

  const renderMessage = ({ item }: { item: SupportMessage }) => {
    const isMine = item.sender_role === 'student';
    const isAutoReply = item.is_auto_reply;

    return (
      <View
        style={[
          styles.messageRow,
          isMine ? styles.messageRowMine : styles.messageRowOther,
        ]}
      >
        {isMine ? (
          <LinearGradient
            colors={['#4facfe', '#00f2fe']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.bubble, styles.myBubble, { padding: 0 }]}
          >
            <View style={{ padding: 14 }}>
              {item.text && (
                <Text style={[styles.messageText, { color: '#FFFFFF' }]}>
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
                <Text style={[styles.messageTime, { color: 'rgba(255,255,255,0.8)' }]}>
                  {formatTime(item.created_at)}
                </Text>
                <MaterialIcons
                  name={
                    item.status === 'read'
                      ? 'done-all'
                      : item.status === 'delivered'
                        ? 'done-all'
                        : 'done'
                  }
                  size={14}
                  color={
                    item.status === 'read'
                      ? '#E0F7FA'
                      : 'rgba(255,255,255,0.7)'
                  }
                  style={styles.statusIcon}
                />
              </View>
            </View>
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.bubble,
              styles.otherBubble,
              {
                backgroundColor: isAutoReply
                  ? colors.surfaceVariant
                  : colors.cardBackground,
                borderColor: colors.cardBorder,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.1,
                shadowRadius: 3,
                elevation: 2
              },
            ]}
          >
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
            {item.text && (
              <Text style={[styles.messageText, { color: colors.text }]}>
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
              <Text style={[styles.messageTime, { color: colors.secondary }]}>
                {formatTime(item.created_at)}
              </Text>
            </View>
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={[]}>
        {/* Header - Fixed at top */}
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
              الدعم الفني
            </Text>
          </View>
          <View style={styles.faqButton}>
            <Image
              source={require('@/assets/images/Picsart_25-08-26_23-28-39-014.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
          </View>
        </View>

        {/* Messages Skeleton */}
        <View style={styles.chatContainer}>
          <View style={styles.messagesWrapper}>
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
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const canSendMessage = chat?.status !== 'waiting_for_admin' && chat?.status !== 'closed' && chat?.status !== 'resolved';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={[]}>
      {/* Header - Fixed at top */}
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
            الدعم الفني
          </Text>
          {adminViewing && (
            <Text style={[styles.headerSubtitle, { color: colors.secondary }]}>
              فريق الدعم يشاهد المحادثة
            </Text>
          )}
          {chat?.status === 'waiting_for_admin' && (
            <Text style={[styles.headerSubtitle, { color: colors.warning }]}>
              في انتظار رد الدعم
            </Text>
          )}
        </View>
        <TouchableOpacity
          style={styles.faqButton}
          onPress={() => setShowFAQs(!showFAQs)}
        >
          {showFAQs ? (
            <MaterialIcons
              name="close"
              size={24}
              color={colors.primary}
            />
          ) : (
            <Image
              source={require('@/assets/images/Picsart_25-08-26_23-28-39-014.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
          )}
        </TouchableOpacity>
      </View>

      {/* Bot Info Collapsible */}
      {chat && (chat.current_intent ||
        (chat.bot_attempts !== undefined && chat.bot_attempts > 0) ||
        chat.escalation_reason ||
        chat.escalated_at) && (
          <View
            style={[
              styles.botInfoContainer,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.cardBorder,
              },
            ]}
          >
            <TouchableOpacity
              style={styles.collapsibleHeader}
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

            {!botInfoCollapsed && (
              <View style={styles.collapsibleContent}>
                {chat.current_intent && (
                  <View style={styles.botInfoRow}>
                    <Text style={[styles.botInfoLabel, { color: colors.secondary }]}>
                      النية المكتشفة:
                    </Text>
                    <Text style={[styles.botInfoValue, { color: colors.text }]}>
                      {chat.current_intent}
                    </Text>
                  </View>
                )}

                {chat.bot_attempts !== undefined && chat.bot_attempts > 0 && (
                  <View style={styles.botInfoRow}>
                    <Text style={[styles.botInfoLabel, { color: colors.secondary }]}>
                      محاولات البوت:
                    </Text>
                    <Text style={[styles.botInfoValue, { color: colors.text }]}>
                      {chat.bot_attempts}
                    </Text>
                  </View>
                )}

                {chat.escalation_reason && (
                  <View style={styles.botInfoRow}>
                    <Text style={[styles.botInfoLabel, { color: colors.secondary }]}>
                      سبب التصعيد:
                    </Text>
                    <Text style={[styles.botInfoValue, { color: colors.warning }]}>
                      {chat.escalation_reason}
                    </Text>
                  </View>
                )}

                {chat.escalated_at && (
                  <View style={styles.botInfoRow}>
                    <Text style={[styles.botInfoLabel, { color: colors.secondary }]}>
                      وقت التصعيد:
                    </Text>
                    <Text style={[styles.botInfoValue, { color: colors.text }]}>
                      {formatTime(chat.escalated_at)}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

      {/* FAQs Modal */}
      {showFAQs && (
        <View
          style={[
            styles.faqsContainer,
            {
              backgroundColor: colors.cardBackground,
              borderBottomColor: colors.cardBorder,
            },
          ]}
        >
          <View style={styles.faqsHeader}>
            <MaterialIcons name="help-outline" size={24} color={colors.primary} />
            <Text style={[styles.faqsTitle, { color: colors.text }]}>
              الأسئلة الشائعة
            </Text>
          </View>
          <FlatList
            data={faqs}
            keyExtractor={(item) => item.id.toString()}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.faqItem,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
                onPress={() => handleSelectFAQ(item)}
                activeOpacity={0.7}
              >
                <View style={styles.faqItemContent}>
                  <MaterialIcons
                    name="question-answer"
                    size={20}
                    color={colors.primary}
                    style={styles.faqIcon}
                  />
                  <Text style={[styles.faqQuestion, { color: colors.text }]}>
                    {item.question}
                  </Text>
                </View>
                <MaterialIcons
                  name="chevron-left"
                  size={20}
                  color={colors.secondary}
                />
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {/* Messages and Input - Inside KeyboardAvoidingView */}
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
                    name="support-agent"
                    size={64}
                    color={colors.secondary}
                  />
                  <Text style={[styles.emptyText, { color: colors.secondary }]}>
                    ابدأ محادثة مع فريق الدعم
                  </Text>
                </View>
              }
            />
          )}
        </View>

        {/* Typing Indicator */}
        {(isTyping && typingUser) || botTyping ? (
          <View style={styles.typingContainer}>
            <View style={styles.typingIndicator}>
              <TypingDots colors={colors} />
            </View>
            <Text style={[styles.typingText, { color: colors.secondary }]}>
              {botTyping ? 'البوت يكتب...' : `${typingUser} يكتب...`}
            </Text>
          </View>
        ) : null}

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
          {!canSendMessage && (
            <View
              style={[
                styles.warningBanner,
                {
                  backgroundColor: colors.warning + '20',
                  borderColor: colors.warning,
                },
              ]}
            >
              <MaterialIcons
                name="info-outline"
                size={20}
                color={colors.warning}
              />
              <Text style={[styles.warningText, { color: colors.warning }]}>
                {chat?.status === 'waiting_for_admin'
                  ? 'يرجى الانتظار حتى يرد فريق الدعم'
                  : 'المحادثة مغلقة'}
              </Text>
            </View>
          )}
          <View style={styles.inputRow}>
            <TouchableOpacity
              style={styles.attachButton}
              onPress={handleSendImage}
              disabled={!canSendMessage || botTyping}
            >
              <MaterialIcons
                name="attach-file"
                size={24}
                color={canSendMessage ? colors.primary : colors.secondary}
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
                onChangeText={(text) => {
                  setInputValue(text);
                  if (text.trim()) {
                    handleTyping(true);
                  } else {
                    handleTyping(false);
                  }
                }}
                editable={canSendMessage && !botTyping}
                multiline
                maxLength={1000}
              />
            </View>
            <TouchableOpacity
              style={[
                styles.sendButton,
                {
                  backgroundColor:
                    canSendMessage && inputValue.trim() && !botTyping
                      ? colors.primary
                      : colors.secondary,
                },
              ]}
              onPress={handleSendMessage}
              disabled={!canSendMessage || !inputValue.trim() || botTyping}
            >
              <MaterialIcons name="send" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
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
  faqButton: {
    padding: 8,
  },
  faqsContainer: {
    maxHeight: 300,
    borderBottomWidth: 1,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  faqsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  faqsTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  faqItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  faqItemContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  faqIcon: {
    marginRight: 4,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
    lineHeight: 20,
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
    padding: 14,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  myBubble: {
    borderBottomRightRadius: 2,
    overflow: 'hidden',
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
  statusIcon: {
    marginLeft: 4,
  },
  typingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  typingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    opacity: 0.6,
  },
  typingText: {
    fontSize: 13,
    fontStyle: 'italic',
    fontFamily: Fonts?.arabic || undefined,
  },
  inputContainer: {
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 0,
    marginBottom: 0,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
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
  },
  inputWrapper: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxHeight: 100,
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
  logoImage: {
    width: 32,
    height: 32,
  },
  botInfoContainer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    gap: 6,
  },
  botInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  botInfoLabel: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  botInfoValue: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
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

