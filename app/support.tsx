import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
// @ts-ignore - expo-av needs to be installed: npx expo install expo-av
import { Audio } from 'expo-av';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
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

interface SupportMessage {
  id: number;
  chat_id: number;
  sender_id: number;
  sender_role: 'student' | 'admin';
  message_type: 'text' | 'image' | 'video' | 'file' | 'audio' | 'auto_reply';
  text: string | null;
  media_url: string | null;
  media_type: string | null;
  media_name: string | null;
  media_size: number | null;
  duration: number | null;
  is_auto_reply: boolean;
  faq_id: number | null;
  delivered_at: string | null;
  read_at: string | null;
  status: 'sent' | 'delivered' | 'read';
  created_at: string;
  sender_name?: string;
}

interface SupportChat {
  id: number;
  student_id: number;
  admin_id: number | null;
  status: 'open' | 'closed' | 'resolved';
  last_message_at: string | null;
  created_at: string;
  student_name?: string;
  student_email?: string;
}

export default function SupportScreen() {
  const router = useRouter();
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [chat, setChat] = useState<SupportChat | null>(null);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const socketRef = useRef<Socket | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);

  const socketEndpoint = useMemo(() => {
    if (baseUrl.defaults?.baseURL) {
      return baseUrl.defaults.baseURL.replace(/\/$/, '');
    }
    return 'http://192.168.1.7:8000';
  }, []);

  useEffect(() => {
    // Scroll to bottom when messages change
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, [messages]);

  // Get token and initialize
  useEffect(() => {
    const init = async () => {
      try {
        const storedToken = await AsyncStorage.getItem('token');
        if (!storedToken) {
          router.replace('/login');
          return;
        }
        setToken(storedToken);
        await fetchChat(storedToken);
        await fetchUnreadCount();
      } catch (error) {
        console.error('Error initializing:', error);
        router.replace('/login');
      }
    };
    init();
  }, []);

  // Fetch chat
  const fetchChat = async (authToken: string) => {
    try {
      setLoading(true);
      const response = await baseUrl.get('/api/support/chat');
      if (response.data?.chat) {
        setChat(response.data.chat);
        await fetchMessages(response.data.chat.id);
        connectSocket(authToken, response.data.chat.id);
      }
    } catch (error: any) {
      console.error('Error fetching chat:', error);
      if (error.sessionExpired || error?.response?.status === 401) {
        await AsyncStorage.multiRemove(['user', 'token']);
        router.replace('/login');
      } else {
        Alert.alert('خطأ', 'حدث خطأ في تحميل الشات');
      }
    } finally {
      setLoading(false);
    }
  };

  // Fetch messages
  const fetchMessages = async (chatId: number) => {
    try {
      const response = await baseUrl.get(`/api/support/chats/${chatId}/messages`, {
        params: { limit: 50 },
      });
      if (response.data?.messages) {
        setMessages(response.data.messages);
      }
    } catch (error) {
      console.error('Error fetching messages:', error);
    }
  };

  // Fetch unread count
  const fetchUnreadCount = async () => {
    try {
      const response = await baseUrl.get('/api/support/unread-count');
      if (response.data?.unread_count !== undefined) {
        setUnreadCount(response.data.unread_count);
      }
    } catch (error) {
      console.error('Error fetching unread count:', error);
    }
  };

  // Connect Socket
  const connectSocket = useCallback(
    async (authToken: string, chatId: number) => {
      if (!authToken) return;
      try {
        const socket = io(socketEndpoint, {
          transports: ['websocket', 'polling'],
          auth: { token: authToken },
          reconnection: true,
          reconnectionDelay: 1000,
          reconnectionAttempts: 5,
        });
        socketRef.current = socket;

        // Connection events
        socket.on('connect', () => {
          setIsConnected(true);
          console.log('Connected to support chat');
        });

        socket.on('disconnect', () => {
          setIsConnected(false);
          console.log('Disconnected from support chat');
        });

        socket.on('support:chat-connected', (data: any) => {
          console.log('Chat connected:', data);
          if (data.chat_id) {
            socket.emit('support:join-chat', data.chat_id);
          }
        });

        // Join chat
        socket.emit('support:join-chat', chatId);

        // Listen for new messages
        socket.on('support:new-message', (message: SupportMessage) => {
          setMessages((prev) => {
            // Avoid duplicates
            if (prev.some((msg) => msg.id === message.id)) return prev;
            return [...prev, message];
          });
          // Mark as read if it's from admin
          if (message.sender_role === 'admin' && socket) {
            socket.emit('support:mark-read', message.id);
          }
        });

        // Message status updates
        socket.on('support:message-status-updated', (data: {
          message_id: number;
          status: 'delivered' | 'read';
          delivered_at?: string;
        }) => {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === data.message_id
                ? {
                    ...msg,
                    status: data.status,
                    delivered_at: data.delivered_at || msg.delivered_at,
                    read_at: data.status === 'read' ? new Date().toISOString() : msg.read_at,
                  }
                : msg
            )
          );
        });

        // Typing indicator
        socket.on('support:user-typing', (data: {
          user_name: string;
          is_typing: boolean;
        }) => {
          if (data.is_typing) {
            setTypingUser(data.user_name);
          } else {
            setTypingUser(null);
          }
        });

        // Admin message
        socket.on('support:admin-message', (data: { message: SupportMessage }) => {
          setMessages((prev) => {
            if (prev.some((msg) => msg.id === data.message.id)) return prev;
            return [...prev, data.message];
          });
        });

        socket.on('connect_error', (err: any) => {
          console.warn('Socket connect error', err?.message);
          setIsConnected(false);
        });
      } catch (error) {
        console.warn('Socket connection failed', error);
        setIsConnected(false);
      }
    },
    [socketEndpoint]
  );

  // Cleanup socket on unmount
  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    
    if (minutes < 1) return 'الآن';
    if (minutes < 60) return `منذ ${minutes} دقيقة`;
    if (minutes < 1440) return `منذ ${Math.floor(minutes / 60)} ساعة`;
    
    return date.toLocaleDateString('ar-EG', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'read':
        return '✓✓';
      case 'delivered':
        return '✓';
      case 'sent':
        return '⏳';
      default:
        return '';
    }
  };

  const handleSend = async () => {
    if (!inputText.trim() || !chat || sending) return;

    const text = inputText.trim();
    setInputText('');

    try {
      setSending(true);
      
      // Send via Socket first (real-time)
      if (socketRef.current) {
        socketRef.current.emit('support:send-message', {
          chat_id: chat.id,
          text,
        });
      }

      // Also send via REST API for persistence
      const response = await baseUrl.post('/api/support/messages', {
        text,
        chat_id: chat.id,
      });

      if (response.data?.message) {
        setMessages((prev) => {
          // Avoid duplicates
          if (prev.some((msg) => msg.id === response.data.message.id)) return prev;
          return [...prev, response.data.message];
        });

        // If there's an auto reply, add it
        if (response.data?.auto_reply) {
          setTimeout(() => {
            setMessages((prev) => {
              if (prev.some((msg) => msg.id === response.data.auto_reply.id)) return prev;
              return [...prev, response.data.auto_reply];
            });
          }, 500);
        }
      }
    } catch (error: any) {
      console.error('Error sending message:', error);
      if (error.sessionExpired || error?.response?.status === 401) {
        await AsyncStorage.multiRemove(['user', 'token']);
        router.replace('/login');
      } else {
        Alert.alert('خطأ', 'حدث خطأ في إرسال الرسالة');
      }
    } finally {
      setSending(false);
    }
  };

  const handleTyping = (value: string) => {
    if (!socketRef.current || !chat) return;

    const typing = value.length > 0;
    if (typing && !isTyping) {
      socketRef.current.emit('support:typing', {
        chat_id: chat.id,
        is_typing: true,
      });
      setIsTyping(true);
    }

    // Clear typing after 3 seconds
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      if (socketRef.current && chat) {
        socketRef.current.emit('support:typing', {
          chat_id: chat.id,
          is_typing: false,
        });
        setIsTyping(false);
      }
    }, 3000);
  };

  const sendMediaMessage = async (uri: string, type: 'image' | 'video' | 'file', text?: string) => {
    if (!chat) return;

    try {
      setSending(true);
      const formData = new FormData();
      
      // Create file object
      const filename = uri.split('/').pop() || 'file';
      const match = /\.(\w+)$/.exec(filename);
      const fileType = match ? `image/${match[1]}` : 'image/jpeg';
      
      formData.append('file', {
        uri,
        type: fileType,
        name: filename,
      } as any);
      
      if (chat.id) formData.append('chat_id', chat.id.toString());
      if (text) formData.append('text', text);

      const response = await baseUrl.post('/api/support/messages/media', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data?.message) {
        setMessages((prev) => {
          if (prev.some((msg) => msg.id === response.data.message.id)) return prev;
          return [...prev, response.data.message];
        });
      }
    } catch (error: any) {
      console.error('Error sending media:', error);
      Alert.alert('خطأ', 'فشل في إرسال الملف');
    } finally {
      setSending(false);
    }
  };

  const pickImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('إذن مطلوب', 'نحتاج إلى إذن الوصول للصور');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        await sendMediaMessage(result.assets[0].uri, 'image');
      }
    } catch (error) {
      console.error('Error picking image:', error);
    }
  };

  // Request audio permissions
  const requestAudioPermission = async () => {
    try {
      if (!Audio) {
        Alert.alert('مكتبة مطلوبة', 'يرجى تثبيت expo-av: npx expo install expo-av');
        return false;
      }
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('إذن مطلوب', 'نحتاج إلى إذن الوصول للميكروفون لتسجيل الرسائل الصوتية');
        return false;
      }
      return true;
    } catch (error) {
      console.error('Error requesting audio permission:', error);
      Alert.alert('خطأ', 'فشل في طلب إذن الميكروفون. تأكد من تثبيت expo-av');
      return false;
    }
  };

  const startRecording = async () => {
    try {
      const hasPermission = await requestAudioPermission();
      if (!hasPermission) return;

      // Set audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      // Create new recording
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );

      recordingRef.current = recording;
      setIsRecording(true);
      setRecordingDuration(0);
      startTimeRef.current = Date.now();

      // Update duration every second
      durationIntervalRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);

      // Auto stop after 60 seconds
      setTimeout(() => {
        if (isRecording) {
          stopRecording();
        }
      }, 60000);
    } catch (error) {
      console.error('Error starting recording:', error);
      Alert.alert('خطأ', 'فشل في بدء التسجيل. تأكد من إعطاء إذن الميكروفون.');
      setIsRecording(false);
    }
  };

  const stopRecording = async () => {
    try {
      if (!recordingRef.current) return;

      setIsRecording(false);
      
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }

      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      const duration = recordingDuration;

      recordingRef.current = null;

      if (uri && duration > 0) {
        await sendAudioMessage(uri, duration);
      }

      setRecordingDuration(0);
    } catch (error) {
      console.error('Error stopping recording:', error);
      Alert.alert('خطأ', 'فشل في إيقاف التسجيل');
      setIsRecording(false);
      setRecordingDuration(0);
    }
  };

  const cancelRecording = async () => {
    try {
      if (!recordingRef.current) return;

      setIsRecording(false);
      
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }

      await recordingRef.current.stopAndUnloadAsync();
      recordingRef.current = null;
      setRecordingDuration(0);
    } catch (error) {
      console.error('Error canceling recording:', error);
      setIsRecording(false);
      setRecordingDuration(0);
    }
  };

  const sendAudioMessage = async (audioUri: string, duration: number) => {
    if (!chat) return;

    try {
      setSending(true);

      // Create FormData
      const formData = new FormData();
      
      // Get file extension from URI - expo-av typically saves as .m4a on iOS and .3gp/.m4a on Android
      const filename = `voice-message-${Date.now()}.m4a`;
      
      formData.append('audio', {
        uri: audioUri,
        type: 'audio/m4a',
        name: filename,
      } as any);
      
      formData.append('chat_id', chat.id.toString());
      formData.append('duration', duration.toString());

      const response = await baseUrl.post('/api/support/messages/audio', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data?.message) {
        setMessages((prev) => {
          if (prev.some((msg) => msg.id === response.data.message.id)) return prev;
          return [...prev, response.data.message];
        });

        // Also send via socket if available
        if (socketRef.current) {
          socketRef.current.emit('support:send-message', {
            chat_id: chat.id,
            message_type: 'audio',
          });
        }
      }
    } catch (error: any) {
      console.error('Error sending audio message:', error);
      if (error.sessionExpired || error?.response?.status === 401) {
        await AsyncStorage.multiRemove(['user', 'token']);
        router.replace('/login');
      } else {
        Alert.alert('خطأ', 'فشل في إرسال الرسالة الصوتية');
      }
    } finally {
      setSending(false);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getMessageSender = (message: SupportMessage): 'user' | 'support' => {
    return message.sender_role === 'student' ? 'user' : 'support';
  };

  const renderMessage = (message: SupportMessage) => {
    const sender = getMessageSender(message);
    
    return (
      <View
        key={message.id}
        style={[
          styles.messageWrapper,
          sender === 'user' ? styles.userMessageWrapper : styles.supportMessageWrapper,
        ]}
      >
        <View
          style={[
            styles.messageBubble,
            sender === 'user' ? styles.userMessage : styles.supportMessage,
            message.is_auto_reply && styles.autoReplyMessage,
          ]}
        >
          {message.is_auto_reply && (
            <View style={styles.autoReplyBadge}>
              <MaterialIcons name="smart-toy" size={12} color="#666" />
              <Text style={styles.autoReplyText}>رد تلقائي</Text>
            </View>
          )}

          {message.message_type === 'text' && message.text && (
            <Text
              style={[
                styles.messageText,
                sender === 'user' ? styles.userMessageText : styles.supportMessageText,
              ]}
            >
              {message.text}
            </Text>
          )}

          {message.message_type === 'image' && message.media_url && (
            <View style={styles.mediaContainer}>
              <Image
                source={{ uri: message.media_url }}
                style={styles.messageImage}
                contentFit="cover"
              />
              {message.text && (
                <Text
                  style={[
                    styles.messageText,
                    sender === 'user' ? styles.userMessageText : styles.supportMessageText,
                  ]}
                >
                  {message.text}
                </Text>
              )}
            </View>
          )}

          {message.message_type === 'audio' && message.media_url && (
            <View style={[
              styles.audioContainer,
              sender === 'user' ? styles.audioContainerUser : styles.audioContainerSupport,
            ]}>
              <TouchableOpacity
                style={[
                  styles.audioPlayButton,
                  sender === 'user' ? styles.audioPlayButtonUser : styles.audioPlayButtonSupport,
                ]}
                onPress={async () => {
                  try {
                    const { sound } = await Audio.Sound.createAsync(
                      { uri: message.media_url! },
                      { shouldPlay: true }
                    );
                    await sound.playAsync();
                  } catch (error) {
                    console.error('Error playing audio:', error);
                    Alert.alert('خطأ', 'فشل في تشغيل الرسالة الصوتية');
                  }
                }}
              >
                <MaterialIcons 
                  name="play-arrow" 
                  size={28} 
                  color={sender === 'user' ? '#FFFFFF' : '#1E88E5'} 
                />
              </TouchableOpacity>
              <View style={styles.audioInfo}>
                {message.duration && (
                  <Text
                    style={[
                      styles.audioDuration,
                      sender === 'user' ? styles.userMessageText : styles.supportMessageText,
                    ]}
                  >
                    {formatDuration(Math.floor(message.duration))}
                  </Text>
                )}
                <Text
                  style={[
                    styles.audioLabel,
                    sender === 'user' ? styles.userMessageTime : styles.supportMessageTime,
                  ]}
                >
                  رسالة صوتية
                </Text>
              </View>
            </View>
          )}

          {message.message_type === 'file' && message.media_url && (
            <View style={styles.fileContainer}>
              <MaterialIcons name="insert-drive-file" size={24} color={sender === 'user' ? '#FFFFFF' : '#1E88E5'} />
              <Text
                style={[
                  styles.fileName,
                  sender === 'user' ? styles.userMessageText : styles.supportMessageText,
                ]}
                numberOfLines={1}
              >
                {message.media_name || 'ملف'}
              </Text>
              {message.media_size && (
                <Text
                  style={[
                    styles.fileSize,
                    sender === 'user' ? styles.userMessageTime : styles.supportMessageTime,
                  ]}
                >
                  {(message.media_size / 1024).toFixed(2)} KB
                </Text>
              )}
            </View>
          )}

          <View style={styles.messageFooter}>
            <Text
              style={[
                styles.messageTime,
                sender === 'user' ? styles.userMessageTime : styles.supportMessageTime,
              ]}
            >
              {formatTime(message.created_at)}
            </Text>
            {sender === 'user' && (
              <Text style={styles.messageStatus}>
                {getStatusIcon(message.status)}
              </Text>
            )}
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1E88E5" />
          <Text style={styles.loadingText}>جاري تحميل الشات...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <View style={styles.headerInfo}>
              <View style={styles.avatarContainer}>
                <MaterialIcons name="support-agent" size={24} color="#FFFFFF" />
              </View>
              <View style={styles.headerText}>
                <Text style={styles.headerTitle}>الدعم الفني</Text>
                <View style={styles.headerStatusRow}>
                  <Text style={styles.headerSubtitle}>
                    {chat?.status === 'open' ? 'متصل الآن' : chat?.status === 'resolved' ? 'تم الحل' : 'مغلق'}
                  </Text>
                  {!isConnected && (
                    <View style={styles.connectionIndicator}>
                      <Text style={styles.connectionText}>غير متصل</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>
            {unreadCount > 0 && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Messages List */}
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={styles.messagesContent}
          showsVerticalScrollIndicator={false}
        >
          {messages.length === 0 ? (
            <View style={styles.emptyMessages}>
              <MaterialIcons name="chat-bubble-outline" size={64} color="#CCC" />
              <Text style={styles.emptyMessagesText}>لا توجد رسائل بعد</Text>
              <Text style={styles.emptyMessagesSubtext}>ابدأ المحادثة مع الدعم الفني</Text>
            </View>
          ) : (
            messages.map(renderMessage)
          )}
          {typingUser && (
            <View style={styles.typingIndicator}>
              <Text style={styles.typingText}>{typingUser} يكتب...</Text>
            </View>
          )}
        </ScrollView>

        {/* Input Area */}
        <View style={styles.inputContainer}>
          {isRecording ? (
            <View style={styles.recordingContainer}>
              <View style={styles.recordingInfo}>
                <View style={styles.recordingIndicator}>
                  <View style={styles.recordingDot} />
                </View>
                <Text style={styles.recordingDurationText}>
                  {formatDuration(recordingDuration)}
                </Text>
              </View>
              <View style={styles.recordingActions}>
                <TouchableOpacity
                  style={styles.recordingButton}
                  onPress={stopRecording}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name="send" size={24} color="#FFFFFF" />
                  <Text style={styles.recordingButtonText}>إرسال</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.recordingButton, styles.cancelRecordingButton]}
                  onPress={cancelRecording}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name="close" size={24} color="#FFFFFF" />
                  <Text style={styles.recordingButtonText}>إلغاء</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.inputActions}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={pickImage}
                activeOpacity={0.7}
              >
                <MaterialIcons name="image" size={24} color="#1E88E5" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={startRecording}
                activeOpacity={0.7}
              >
                <MaterialIcons name="mic" size={24} color="#1E88E5" />
              </TouchableOpacity>
            </View>
          )}
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.input}
              placeholder="اكتب رسالتك هنا..."
              placeholderTextColor="#999"
              value={inputText}
              onChangeText={(text) => {
                setInputText(text);
                handleTyping(text);
              }}
              multiline
              textAlign="right"
            />
            <TouchableOpacity
              style={[styles.sendButton, (!inputText.trim() || sending) && styles.sendButtonDisabled]}
              onPress={handleSend}
              disabled={!inputText.trim() || sending}
              activeOpacity={0.7}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <MaterialIcons
                  name="send"
                  size={20}
                  color={inputText.trim() ? '#FFFFFF' : '#999'}
                />
              )}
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
    backgroundColor: '#F5F5F5',
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  headerContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerInfo: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  avatarContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1E88E5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerText: {
    alignItems: 'flex-end',
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1A1A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerStatusRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#4CAF50',
    fontFamily: Fonts?.arabic || undefined,
  },
  connectionIndicator: {
    backgroundColor: '#FFE0E0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  connectionText: {
    fontSize: 11,
    color: '#F44336',
    fontFamily: Fonts?.arabic || undefined,
  },
  unreadBadge: {
    backgroundColor: '#F44336',
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    paddingBottom: 8,
  },
  messageWrapper: {
    marginBottom: 12,
  },
  userMessageWrapper: {
    alignItems: 'flex-end',
  },
  supportMessageWrapper: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '75%',
    padding: 12,
    borderRadius: 16,
  },
  userMessage: {
    backgroundColor: '#1E88E5',
    borderBottomRightRadius: 4,
  },
  supportMessage: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Fonts?.arabic || undefined,
  },
  userMessageText: {
    color: '#FFFFFF',
  },
  supportMessageText: {
    color: '#1A1A1A',
  },
  messageFooter: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 6,
  },
  messageTime: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  userMessageTime: {
    color: 'rgba(255, 255, 255, 0.8)',
  },
  supportMessageTime: {
    color: '#999',
  },
  messageStatus: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  mediaContainer: {
    marginBottom: 4,
  },
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: 12,
    marginBottom: 8,
  },
  audioContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  audioContainerUser: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  audioContainerSupport: {
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  audioPlayButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  audioPlayButtonUser: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  audioPlayButtonSupport: {
    backgroundColor: '#E3F2FD',
  },
  audioInfo: {
    flex: 1,
    alignItems: 'flex-end',
  },
  audioDuration: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  audioLabel: {
    fontSize: 12,
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  recordingContainer: {
    backgroundColor: '#FFE0E0',
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
  },
  recordingInfo: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 12,
  },
  recordingIndicator: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#F44336',
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  recordingDurationText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F44336',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  recordingActions: {
    flexDirection: 'row-reverse',
    justifyContent: 'center',
    gap: 12,
  },
  recordingButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1E88E5',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  cancelRecordingButton: {
    backgroundColor: '#F44336',
  },
  recordingButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  fileContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  fileName: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
    flex: 1,
  },
  fileSize: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  typingIndicator: {
    padding: 8,
    alignSelf: 'flex-start',
  },
  typingText: {
    fontSize: 13,
    color: '#999',
    fontStyle: 'italic',
    fontFamily: Fonts?.arabic || undefined,
  },
  inputContainer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  inputActions: {
    flexDirection: 'row-reverse',
    gap: 8,
    marginBottom: 8,
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F5F5F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputWrapper: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-end',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: '#1A1A1A',
    fontFamily: Fonts?.arabic || undefined,
    maxHeight: 100,
    minHeight: 40,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1E88E5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#E0E0E0',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
    fontFamily: Fonts?.arabic || undefined,
  },
  emptyMessages: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyMessagesText: {
    fontSize: 18,
    color: '#999',
    marginTop: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyMessagesSubtext: {
    fontSize: 14,
    color: '#CCC',
    marginTop: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  autoReplyMessage: {
    borderLeftWidth: 3,
    borderLeftColor: '#FFA726',
  },
  autoReplyBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.1)',
  },
  autoReplyText: {
    fontSize: 11,
    color: '#666',
    fontFamily: Fonts?.arabic || undefined,
    fontStyle: 'italic',
  },
});
