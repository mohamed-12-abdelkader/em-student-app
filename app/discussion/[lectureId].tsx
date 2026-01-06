import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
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

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import { Dimensions } from 'react-native';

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

const Avatar = ({ name, uri, size = 40, colors }: { name?: string; uri?: string; size?: number; colors?: any }) => {
  const avatarBg = colors?.surfaceVariant || '#E0E7FF';
  const avatarIcon = colors?.primary || '#1E40AF';
  
  return uri ? (
    <Image
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: avatarBg }}
      contentFit="cover"
    />
  ) : (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: avatarBg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialIcons name="person" size={size * 0.6} color={avatarIcon} />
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
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const { width: screenWidth } = Dimensions.get('window');
  const isSmallScreen = screenWidth < 375;
  const isMediumScreen = screenWidth >= 375 && screenWidth < 768;
  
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
  const [replyingTo, setReplyingTo] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const stored = await storage.getItem('user');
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

  const handleReplySubmit = async (parentId: number) => {
    if (!lectureKey || !replyText.trim() || submittingReply) {
      return;
    }
    const content = replyText.trim();
    setSubmittingReply(true);
    setReplyText('');
    
    try {
      const body = {
        content,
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
      setReplyingTo(null);
      loadComments(true);
    } catch (err: any) {
      setReplyText(content);
      Alert.alert('خطأ', err?.response?.data?.message || 'تعذر إرسال الرد.');
    } finally {
      setSubmittingReply(false);
    }
  };

  const lastUpdatedLabel = lastUpdated ? formatDate(lastUpdated) : '—';

  const isMyComment = (comment: LectureComment) => {
    return comment.user_id === currentUser?.id || comment.user_name === currentUser?.name;
  };

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      {/* Comments Header */}
      <View style={[styles.header, { backgroundColor: colors.cardBackground, borderBottomColor: colors.cardBorder }]}>
        <TouchableOpacity style={styles.headerBackButton} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>مناقشة المحاضرة</Text>
          <Text style={[styles.headerSubtitle, { color: colors.secondary }]}>{comments.length} تعليق</Text>
        </View>
        <TouchableOpacity onPress={() => loadComments(true)}>
          <MaterialIcons name="refresh" size={24} color={colors.text} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView 
        style={{ flex: 1 }} 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        {loading ? (
          <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.secondary }]}>جاري تحميل التعليقات...</Text>
          </View>
        ) : error ? (
          <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
            <MaterialIcons name="error-outline" size={48} color={colors.error} />
            <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
            <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={() => loadComments(false)}>
              <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView
            ref={scrollViewRef}
            style={[styles.commentsContainer, { backgroundColor: colors.background }]}
            contentContainerStyle={[styles.commentsContent, { paddingHorizontal: isSmallScreen ? 12 : 16 }]}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => loadComments(true)} tintColor={colors.primary} />
            }
          >
            {comments.length === 0 ? (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="comment" size={isSmallScreen ? 56 : 64} color={colors.secondary} />
                <Text style={[styles.emptyText, { color: colors.text }]}>لا توجد تعليقات حتى الآن</Text>
                <Text style={[styles.emptySubtext, { color: colors.secondary }]}>كن أول من يشارك في المناقشة!</Text>
              </View>
            ) : (
              comments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  isMine={isMyComment(comment)}
                  currentUserId={currentUser?.id}
                  replyingTo={replyingTo}
                  onReplyPress={(id) => setReplyingTo(id === replyingTo ? null : id)}
                  replyText={replyText}
                  onReplyTextChange={setReplyText}
                  onSubmitReply={handleReplySubmit}
                  submittingReply={submittingReply}
                  colors={colors}
                  isSmallScreen={isSmallScreen}
                />
              ))
            )}
          </ScrollView>
        )}

        {/* Comment Input Bar */}
        <SafeAreaView edges={['bottom']} style={[styles.inputContainer, { backgroundColor: colors.cardBackground, borderTopColor: colors.cardBorder }]}>
          {replyingTo && (
            <View style={[styles.replyBar, { backgroundColor: colorScheme === 'dark' ? '#1E3A8A' : '#EFF6FF' }]}>
              <Text style={[styles.replyBarText, { color: colors.primary }]} numberOfLines={1}>
                الرد على تعليق...
              </Text>
              <TouchableOpacity onPress={() => setReplyingTo(null)}>
                <MaterialIcons name="close" size={20} color={colors.secondary} />
              </TouchableOpacity>
            </View>
          )}
          <View style={[styles.inputWrapper, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
            <TextInput
              value={replyingTo ? replyText : newComment}
              onChangeText={replyingTo ? setReplyText : setNewComment}
              placeholder={replyingTo ? "اكتب ردك..." : "اكتب تعليق..."}
              placeholderTextColor={colors.secondary}
              multiline
              style={[styles.commentInput, { color: colors.text, fontSize: isSmallScreen ? 14 : 15 }]}
              textAlign="right"
            />
            <TouchableOpacity
              style={[
                styles.sendButton, 
                { backgroundColor: colors.primary },
                ((replyingTo ? !replyText.trim() : !newComment.trim()) || (replyingTo ? submittingReply : submitting)) && { backgroundColor: colors.surfaceVariant }
              ]}
              onPress={replyingTo ? () => handleReplySubmit(replyingTo) : handleSubmit}
              disabled={(replyingTo ? !replyText.trim() : !newComment.trim()) || (replyingTo ? submittingReply : submitting)}
            >
              {(replyingTo ? submittingReply : submitting) ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <MaterialIcons name="send" size={isSmallScreen ? 18 : 20} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

type CommentItemProps = {
  comment: LectureComment;
  isMine: boolean;
  currentUserId?: number;
  replyingTo: number | null;
  onReplyPress: (id: number) => void;
  replyText: string;
  onReplyTextChange: (text: string) => void;
  onSubmitReply: (parentId: number) => void;
  submittingReply: boolean;
  colors: any;
  isSmallScreen: boolean;
};

const CommentItem = ({ 
  comment, 
  isMine, 
  replyingTo, 
  onReplyPress,
  replyText,
  onReplyTextChange,
  onSubmitReply,
  submittingReply,
  colors,
  isSmallScreen
}: CommentItemProps) => {
  const hasReplies = comment.replies && comment.replies.length > 0;
  
  return (
    <View style={[styles.commentCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
      <View style={styles.commentHeader}>
        <Avatar name={comment.user_name} uri={comment.user_avatar} size={isSmallScreen ? 36 : 40} colors={colors} />
        <View style={styles.commentHeaderInfo}>
          <View style={styles.commentHeaderRow}>
            <Text style={[styles.commentAuthor, { color: colors.text, fontSize: isSmallScreen ? 14 : 15 }]}>{comment.user_name || 'مستخدم'}</Text>
            {comment.user_role && (
              <View style={[styles.roleBadge, { backgroundColor: colors.surfaceVariant }]}>
                <Text style={[styles.roleBadgeText, { color: colors.primary }]}>{comment.user_role === 'teacher' ? 'مدرس' : comment.user_role === 'admin' ? 'أدمن' : 'طالب'}</Text>
              </View>
            )}
          </View>
          <Text style={[styles.commentTime, { color: colors.secondary }]}>{formatDate(comment.created_at)}</Text>
        </View>
      </View>
      
      <Text style={[styles.commentContent, { color: colors.text, fontSize: isSmallScreen ? 14 : 15 }]}>{comment.content}</Text>
      
      <View style={[styles.commentActions, { borderTopColor: colors.cardBorder }]}>
        <TouchableOpacity 
          style={styles.replyButton}
          onPress={() => onReplyPress(comment.id)}
        >
          <MaterialIcons 
            name="reply" 
            size={isSmallScreen ? 16 : 18} 
            color={replyingTo === comment.id ? colors.primary : colors.secondary} 
          />
          <Text style={[styles.replyButtonText, { color: replyingTo === comment.id ? colors.primary : colors.secondary }, replyingTo === comment.id && { fontWeight: '600' }]}>
            رد
          </Text>
        </TouchableOpacity>
      </View>

      {/* Replies */}
      {hasReplies && (
        <View style={[styles.repliesContainer, { borderTopColor: colors.cardBorder }]}>
          {comment.replies!.map((reply) => (
            <View key={reply.id} style={styles.replyItem}>
              <Avatar name={reply.user_name} uri={reply.user_avatar} size={isSmallScreen ? 28 : 32} colors={colors} />
              <View style={[styles.replyContent, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
                <View style={styles.replyHeader}>
                  <Text style={[styles.replyAuthor, { color: colors.text, fontSize: isSmallScreen ? 13 : 14 }]}>{reply.user_name || 'مستخدم'}</Text>
                  <Text style={[styles.replyTime, { color: colors.secondary }]}>{formatDate(reply.created_at)}</Text>
                </View>
                <Text style={[styles.replyText, { color: colors.text, fontSize: isSmallScreen ? 13 : 14 }]}>{reply.content}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const isSmallScreen = SCREEN_WIDTH < 375;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: isSmallScreen ? 12 : 16,
    paddingVertical: isSmallScreen ? 10 : 12,
    borderBottomWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  headerBackButton: {
    marginRight: 16,
    padding: 4,
  },
  headerInfo: {
    flex: 1,
  },
  headerTitle: {
    fontSize: isSmallScreen ? 16 : 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerSubtitle: {
    fontSize: isSmallScreen ? 12 : 13,
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  commentsContainer: {
    flex: 1,
  },
  commentsContent: {
    paddingBottom: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: isSmallScreen ? 13 : 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorText: {
    marginTop: 12,
    fontSize: isSmallScreen ? 13 : 14,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
    paddingHorizontal: 20,
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: isSmallScreen ? 20 : 24,
    paddingVertical: isSmallScreen ? 10 : 12,
    borderRadius: 8,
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
    color: '#374151',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptySubtext: {
    marginTop: 8,
    fontSize: 14,
    color: '#9CA3AF',
    fontFamily: Fonts?.arabic || undefined,
  },
  commentCard: {
    borderRadius: isSmallScreen ? 10 : 12,
    padding: isSmallScreen ? 12 : 16,
    marginBottom: isSmallScreen ? 10 : 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: isSmallScreen ? 10 : 12,
  },
  commentHeaderInfo: {
    flex: 1,
    marginLeft: isSmallScreen ? 10 : 12,
  },
  commentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: isSmallScreen ? 6 : 8,
    flexWrap: 'wrap',
  },
  commentAuthor: {
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  roleBadge: {
    paddingHorizontal: isSmallScreen ? 6 : 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  roleBadgeText: {
    fontSize: isSmallScreen ? 10 : 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  commentTime: {
    fontSize: isSmallScreen ? 11 : 12,
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  commentContent: {
    lineHeight: isSmallScreen ? 20 : 22,
    marginBottom: isSmallScreen ? 10 : 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
  },
  replyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: isSmallScreen ? 4 : 6,
    paddingVertical: 6,
    paddingHorizontal: isSmallScreen ? 6 : 8,
  },
  replyButtonText: {
    fontSize: isSmallScreen ? 13 : 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  repliesContainer: {
    marginTop: isSmallScreen ? 12 : 16,
    paddingTop: isSmallScreen ? 12 : 16,
    borderTopWidth: 1,
    paddingRight: isSmallScreen ? 8 : 12,
  },
  replyItem: {
    flexDirection: 'row',
    marginBottom: isSmallScreen ? 10 : 12,
    alignItems: 'flex-start',
  },
  replyContent: {
    flex: 1,
    marginLeft: isSmallScreen ? 10 : 12,
    padding: isSmallScreen ? 10 : 12,
    borderRadius: isSmallScreen ? 6 : 8,
    borderWidth: 1,
  },
  replyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: isSmallScreen ? 4 : 6,
    flexWrap: 'wrap',
  },
  replyAuthor: {
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  replyTime: {
    fontSize: isSmallScreen ? 10 : 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  replyText: {
    lineHeight: isSmallScreen ? 18 : 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  inputContainer: {
    paddingHorizontal: isSmallScreen ? 10 : 12,
    paddingTop: 8,
    paddingBottom: 4,
    borderTopWidth: 1,
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: isSmallScreen ? 10 : 12,
    paddingVertical: isSmallScreen ? 6 : 8,
    borderRadius: isSmallScreen ? 6 : 8,
    marginBottom: 8,
  },
  replyBarText: {
    flex: 1,
    fontSize: isSmallScreen ? 12 : 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: isSmallScreen ? 20 : 24,
    paddingHorizontal: isSmallScreen ? 10 : 12,
    paddingVertical: isSmallScreen ? 6 : 8,
    borderWidth: 1,
    maxHeight: 100,
  },
  commentInput: {
    flex: 1,
    maxHeight: 90,
    paddingVertical: isSmallScreen ? 6 : 8,
    paddingHorizontal: isSmallScreen ? 6 : 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  sendButton: {
    width: isSmallScreen ? 32 : 36,
    height: isSmallScreen ? 32 : 36,
    borderRadius: isSmallScreen ? 16 : 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: isSmallScreen ? 6 : 8,
  },
});





