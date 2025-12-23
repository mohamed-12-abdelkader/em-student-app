import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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

import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';

type LectureComment = {
  id: number;
  content: string;
  created_at?: string;
  user_name?: string;
  user_avatar?: string;
  user_role?: string;
  user_id?: number;
  parent_comment_id?: number | null;
  replies?: LectureComment[];
};

const normalizeComment = (comment: LectureComment): LectureComment => ({
  ...comment,
  replies: Array.isArray(comment.replies) ? comment.replies.map(normalizeComment) : [],
});

const insertReply = (list: LectureComment[], reply: LectureComment): LectureComment[] => {
  return list.map((comment) => {
    if (comment.id === reply.parent_comment_id) {
      const replies = Array.isArray(comment.replies) ? [...comment.replies, reply] : [reply];
      return { ...comment, replies };
    }
    if (comment.replies && comment.replies.length) {
      return { ...comment, replies: insertReply(comment.replies, reply) };
    }
    return comment;
  });
};

const getInitials = (value?: string) => {
  if (!value) return '؟';
  const parts = value.trim().split(' ');
  const first = parts[0]?.[0] || '';
  const last = parts[parts.length - 1]?.[0] || '';
  return `${first}${last}`.toUpperCase();
};

const Avatar = ({ name, uri, size = 40 }: { name?: string; uri?: string; size?: number }) => {
  return uri ? (
    <Image
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E0E7FF' }}
      contentFit="cover"
    />
  ) : (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: '#E0E7FF',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialIcons name="person" size={size * 0.6} color="#1E40AF" />
    </View>
  );
};

const formatDate = (iso?: string) => {
  if (!iso) return '';
  try {
    const date = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'الآن';
    if (minutes < 60) return `${minutes} دقيقة`;
    if (hours < 24) return `${hours} ساعة`;
    if (days === 1) return 'أمس';
    if (days < 7) return `${days} أيام`;

    return date.toLocaleString('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

export const options = {
  headerShown: false,
};

export default function LectureDiscussionScreen() {
  const router = useRouter();
  const { lectureId } = useLocalSearchParams<{ lectureId?: string }>();
  const lectureKey = useMemo(() => {
    if (!lectureId) return null;
    return Array.isArray(lectureId) ? lectureId[0] : lectureId;
  }, [lectureId]);

  const [comments, setComments] = useState<LectureComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id?: number; name?: string; avatar?: string; image?: string }>({});
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const scrollViewRef = React.useRef<ScrollView>(null);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const stored = await AsyncStorage.getItem('user');
        if (stored) {
          const user = JSON.parse(stored);
          setCurrentUser(user || {});
        }
      } catch {
        setCurrentUser({});
      }
    };
    fetchUser();
  }, []);

  const loadComments = useCallback(
    async (silent = false) => {
      if (!lectureKey) return;
      setError(null);
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const { data } = await baseUrl.get(`api/course-content/lecture/${lectureKey}/comments`);
        const normalized = Array.isArray(data?.comments) ? data.comments.map(normalizeComment) : [];
        setComments(normalized);
        setLastUpdated(new Date().toISOString());
      } catch (err: any) {
        setError(err?.response?.data?.message || 'حدث خطأ أثناء تحميل المناقشة.');
      } finally {
        if (silent) {
          setRefreshing(false);
        } else {
          setLoading(false);
        }
      }
    },
    [lectureKey]
  );

  useEffect(() => {
    loadComments(false);
  }, [loadComments]);

  const addCommentLocally = (comment: LectureComment) => {
    const normalized = normalizeComment(comment);
    if (!normalized.parent_comment_id) {
      setComments((prev) => [normalized, ...prev]);
    } else {
      setComments((prev) => insertReply(prev, normalized));
    }
  };

  const handleSubmit = async () => {
    if (!lectureKey || !newComment.trim() || submitting) return;
    const commentText = newComment.trim();
    setSubmitting(true);
    setNewComment(''); // Clear input immediately for better UX
    
    // Add optimistic update
    const tempId = Date.now();
    const optimisticComment: LectureComment = {
      id: tempId,
      content: commentText,
      created_at: new Date().toISOString(),
      user_name: currentUser?.name || 'أنا',
      user_avatar: currentUser?.avatar || currentUser?.image,
      user_id: currentUser?.id,
      parent_comment_id: null,
      replies: [],
    };
    addCommentLocally(optimisticComment);
    
    // Scroll to top to show new message
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    }, 100);

    try {
      const response = await baseUrl.post(`api/course-content/lecture/${lectureKey}/comments`, {
        content: commentText,
      });
      const created = response.data?.comment || response.data;
      
      // Replace optimistic comment with real one
      setComments((prev) => {
        const filtered = prev.filter((c) => c.id !== tempId);
        const normalized = normalizeComment({
          ...created,
          user_name: currentUser?.name || created.user_name,
          user_avatar: currentUser?.avatar || currentUser?.image || created.user_avatar,
        });
        return [normalized, ...filtered];
      });
      
      // Refresh to get latest data
      loadComments(true);
    } catch (err: any) {
      // Remove optimistic comment on error
      setComments((prev) => prev.filter((c) => c.id !== tempId));
      setNewComment(commentText); // Restore text
      Alert.alert('خطأ', err?.response?.data?.message || 'تعذر إرسال التعليق.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplySubmit = async (parentId: number, content: string) => {
    if (!lectureKey || !content.trim()) {
      return Promise.reject(new Error('الرد فارغ.'));
    }
    const body = {
      content: content.trim(),
      parent_comment_id: parentId,
    };
    const response = await baseUrl.post(`api/course-content/lecture/${lectureKey}/comments`, body);
    const created = response.data?.comment || response.data;
    addCommentLocally({
      ...created,
      parent_comment_id: parentId,
      user_name: currentUser?.name || 'أنا',
      user_avatar: currentUser?.avatar || currentUser?.image,
    });
    loadComments(true);
    return Promise.resolve();
  };

  const lastUpdatedLabel = lastUpdated ? formatDate(lastUpdated) : '—';

  const isMyComment = (comment: LectureComment) => {
    return comment.user_id === currentUser?.id || comment.user_name === currentUser?.name;
  };

  return (
    <View style={styles.safeArea}>
      <StatusBar style="light" />
      {/* WhatsApp-like Header */}
      <View style={styles.chatHeader}>
        <TouchableOpacity style={styles.headerBackButton} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>مناقشة المحاضرة</Text>
          <Text style={styles.headerSubtitle}>{comments.length} رسالة</Text>
        </View>
        <TouchableOpacity onPress={() => loadComments(true)}>
          <MaterialIcons name="refresh" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView 
        style={{ flex: 1 }} 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#25D366" />
            <Text style={styles.loadingText}>جاري تحميل الرسائل...</Text>
          </View>
        ) : error ? (
          <View style={styles.loadingContainer}>
            <MaterialIcons name="error-outline" size={48} color="#E53935" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={() => loadComments(false)}>
              <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView
            ref={scrollViewRef}
            style={styles.messagesContainer}
            contentContainerStyle={styles.messagesContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => loadComments(true)} tintColor="#25D366" />
            }
          >
            {comments.length === 0 ? (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="chat-bubble-outline" size={64} color="#B0BEC5" />
                <Text style={styles.emptyText}>لا توجد رسائل حتى الآن</Text>
                <Text style={styles.emptySubtext}>كن أول من يشارك في المناقشة!</Text>
              </View>
            ) : (
              comments.map((comment) => (
                <MessageBubble
                  key={comment.id}
                  comment={comment}
                  isMine={isMyComment(comment)}
                  currentUserId={currentUser?.id}
                  onReply={handleReplySubmit}
                />
              ))
            )}
          </ScrollView>
        )}

        {/* WhatsApp-like Input Bar */}
        <SafeAreaView edges={['bottom']} style={styles.inputContainer}>
          <View style={styles.inputWrapper}>
            <TextInput
              value={newComment}
              onChangeText={setNewComment}
              placeholder="اكتب رسالة..."
              placeholderTextColor="#999999"
              multiline
              style={styles.messageInput}
              textAlign="right"
            />
            <TouchableOpacity
              style={[styles.sendButton, (!newComment.trim() || submitting) && styles.sendButtonDisabled]}
              onPress={handleSubmit}
              disabled={!newComment.trim() || submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <MaterialIcons name="send" size={20} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

type MessageBubbleProps = {
  comment: LectureComment;
  isMine: boolean;
  currentUserId?: number;
  onReply: (parentId: number, content: string) => Promise<void>;
};

const MessageBubble = ({ comment, isMine, onReply }: MessageBubbleProps) => {
  return (
    <View style={[styles.messageWrapper, isMine && styles.messageWrapperMine]}>
      {!isMine && (
        <Avatar name={comment.user_name} uri={comment.user_avatar} size={32} />
      )}
      <View style={[styles.messageBubble, isMine ? styles.messageBubbleMine : styles.messageBubbleOther]}>
        {!isMine && (
          <Text style={styles.messageSender}>{comment.user_name || 'مستخدم'}</Text>
        )}
        <Text style={[styles.messageText, isMine && styles.messageTextMine]}>{comment.content}</Text>
        <View style={styles.messageFooter}>
          <Text style={[styles.messageTime, isMine && styles.messageTimeMine]}>
            {formatDate(comment.created_at)}
          </Text>
          {isMine && (
            <MaterialIcons name="done-all" size={14} color="#8696A0" style={{ marginLeft: 4 }} />
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ECE5DD',
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#075E54',
    paddingHorizontal: 16,
    paddingVertical: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  headerBackButton: {
    marginRight: 16,
    padding: 4,
  },
  headerInfo: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#B2F5EA',
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  messagesContainer: {
    flex: 1,
    backgroundColor: '#ECE5DD',
  },
  messagesContent: {
    padding: 16,
    paddingBottom: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ECE5DD',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#666666',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorText: {
    marginTop: 12,
    fontSize: 14,
    color: '#E53935',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#25D366',
    borderRadius: 20,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666666',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptySubtext: {
    marginTop: 8,
    fontSize: 14,
    color: '#999999',
    fontFamily: Fonts?.arabic || undefined,
  },
  messageWrapper: {
    flexDirection: 'row',
    marginBottom: 8,
    alignItems: 'flex-end',
    paddingHorizontal: 4,
  },
  messageWrapperMine: {
    flexDirection: 'row-reverse',
    justifyContent: 'flex-end',
  },
  messageBubble: {
    maxWidth: '75%',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 8,
  },
  messageBubbleMine: {
    backgroundColor: '#DCF8C6',
    borderBottomRightRadius: 2,
  },
  messageBubbleOther: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 2,
  },
  messageSender: {
    fontSize: 13,
    fontWeight: '600',
    color: '#075E54',
    marginBottom: 4,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  messageText: {
    fontSize: 15,
    color: '#111111',
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  messageTextMine: {
    color: '#111111',
  },
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  messageTime: {
    fontSize: 11,
    color: '#8696A0',
    fontFamily: Fonts?.arabic || undefined,
  },
  messageTimeMine: {
    color: '#8696A0',
  },
  inputContainer: {
    backgroundColor: '#F0F0F0',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 4,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingVertical: 6,
    maxHeight: 100,
  },
  messageInput: {
    flex: 1,
    fontSize: 15,
    color: '#111111',
    maxHeight: 90,
    paddingVertical: 8,
    paddingHorizontal: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#25D366',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  sendButtonDisabled: {
    backgroundColor: '#CCCCCC',
  },
});





