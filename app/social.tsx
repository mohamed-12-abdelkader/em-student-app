import storage from '@/utils/storage';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useColorScheme } from '@/hooks/use-color-scheme';

type ReactionType = 'like' | 'love' | 'support' | null;

interface SocialMediaItem {
  id?: string | number;
  url: string;
  type: 'image' | 'video' | 'file';
}

interface SocialPost {
  id: number;
  content?: string;
  created_at?: string;
  author_name?: string;
  author_avatar?: string;
  visibility?: string;
  likes?: number;
  loves?: number;
  supports?: number;
  comments_count?: number;
  myReaction?: ReactionType;
  media_list?: SocialMediaItem[];
  media_url?: string;
  media_type?: 'image' | 'video' | 'file';
}

interface SocialComment {
  id: number;
  content?: string;
  created_at?: string;
  user_name?: string;
  user_avatar?: string;
  author_name?: string;
  author_avatar?: string;
  parent_comment_id?: number | null;
  replies?: SocialComment[];
}

const buildCommentsTree = (flat: SocialComment[]): SocialComment[] => {
  const nodes = new Map<number, SocialComment>();
  flat.forEach((comment) => {
    nodes.set(comment.id, { ...comment, replies: [] });
  });
  const roots: SocialComment[] = [];
  nodes.forEach((node) => {
    if (node.parent_comment_id) {
      const parent = nodes.get(node.parent_comment_id);
      if (parent) {
        parent.replies?.push(node);
      } else {
        roots.push(node);
      }
    } else {
      roots.push(node);
    }
  });
  return roots;
};

const getCommentDisplayName = (comment: SocialComment) => {
  return comment.user_name || comment.author_name || 'مستخدم';
};

const getCommentAvatar = (comment: SocialComment) => {
  return comment.user_avatar || comment.author_avatar;
};

export const options = {
  headerShown: false,
};

const formatRelativeDate = (value?: string) => {
  if (!value) return '';
  try {
    const date = new Date(value);
    const diff = Date.now() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'الآن';
    if (minutes < 60) return `${minutes} دقيقة`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} ساعة`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} يوم`;
    return date.toLocaleDateString('ar-EG', { day: '2-digit', month: 'short' });
  } catch {
    return value;
  }
};

const Avatar = ({ name, uri, size = 48 }: { name?: string; uri?: string; size?: number }) => {
  const initials = useMemo(() => {
    if (!name) return '؟';
    const parts = name.trim().split(' ');
    return `${parts[0]?.[0] || ''}${parts[parts.length - 1]?.[0] || ''}`.toUpperCase();
  }, [name]);

  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E0E7FF' }} />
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

const ReactionButton = ({
  label,
  emoji,
  active,
  onPress,
}: {
  label: string;
  emoji: string;
  active: boolean;
  onPress: () => void;
}) => {
  return (
    <TouchableOpacity
      style={[styles.reactionButton, active && styles.reactionButtonActive]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text style={[styles.reactionButtonText, active && styles.reactionButtonTextActive]}>
        <Text style={{ fontSize: 13 }}>{emoji}</Text> {label}
      </Text>
    </TouchableOpacity>
  );
};

export default function SocialScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [composerText, setComposerText] = useState('');
  const [composerVisibility, setComposerVisibility] = useState<'public' | 'grades' | 'teachers' | 'students'>('public');
  const [composerMedia, setComposerMedia] = useState<{ uri: string; type: string; name: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [commentsVisible, setCommentsVisible] = useState(false);
  const [commentsPost, setCommentsPost] = useState<SocialPost | null>(null);
  const [comments, setComments] = useState<SocialComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [replyTarget, setReplyTarget] = useState<SocialComment | null>(null);
  const [commentLoading, setCommentLoading] = useState(false);
  const [me, setMe] = useState<{ name?: string; avatar?: string }>({});
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const fetchUser = useCallback(async () => {
    try {
      const stored = await storage.getItem('user');
      if (stored) {
        const parsed = JSON.parse(stored);
        setMe({ name: parsed?.name, avatar: parsed?.avatar });
      }
    } catch {
      setMe({});
    }
  }, []);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await baseUrl.get('api/social/posts?limit=20');
      setPosts(data?.posts ?? []);
    } catch (error) {
      console.error('Failed to load posts', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
    fetchPosts();
  }, [fetchPosts, fetchUser]);

  const pickMedia = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      return;
    }
    const picker = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: false,
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      quality: 0.8,
    });
    if (!picker.canceled && picker.assets?.length) {
      const asset = picker.assets[0];
      if (asset.uri) {
        setComposerMedia({
          uri: asset.uri,
          type: asset.mimeType || 'image/jpeg',
          name: asset.fileName || `media-${Date.now()}.jpg`,
        });
      }
    }
  }, []);

  const handleCreatePost = useCallback(async () => {
    if (!composerText.trim() && !composerMedia) return;
    setSubmitting(true);
    try {
      const form = new FormData();
      if (composerText.trim()) {
        form.append('content', composerText.trim());
      }
      form.append('visibility', composerVisibility);
      if (composerMedia) {
        form.append('media', {
          uri: composerMedia.uri,
          name: composerMedia.name,
          type: composerMedia.type,
        } as unknown as Blob);
      }
      const headers = composerMedia ? { 'Content-Type': 'multipart/form-data' } : undefined;
      const { data } = await baseUrl.post('api/social/posts', form, { headers });
      const created = data?.post;
      if (created) {
        setPosts((prev) => [created, ...prev]);
      } else {
        fetchPosts();
      }
      setComposerText('');
      setComposerMedia(null);
    } catch (error) {
      console.error('Failed to create post', error);
    } finally {
      setSubmitting(false);
    }
  }, [composerMedia, composerText, composerVisibility, fetchPosts]);

  const handleReact = useCallback(
    async (post: SocialPost, reaction: ReactionType) => {
      try {
        await baseUrl.post('api/social/reactions', { post_id: post.id, reaction });
        setPosts((prev) =>
          prev.map((item) => {
            if (item.id !== post.id) return item;
            const counts: Record<string, number> = {
              likes: item.likes || 0,
              loves: item.loves || 0,
              supports: item.supports || 0,
            };
            if (item.myReaction && counts[`${item.myReaction}s`]) {
              counts[`${item.myReaction}s`] = Math.max(0, counts[`${item.myReaction}s`] - 1);
            }
            if (reaction && counts[`${reaction}s`] !== undefined) {
              counts[`${reaction}s`] += 1;
            }
            return { ...item, myReaction: reaction, ...counts };
          })
        );
      } catch (error) {
        console.error('Failed to react', error);
      }
    },
    []
  );

  const fetchCommentsForPost = useCallback(async (postId: number) => {
    setCommentLoading(true);
    try {
      const { data } = await baseUrl.get(`api/social/posts/${postId}/comments`);
      setComments(buildCommentsTree(data?.comments ?? []));
    } catch (error) {
      console.error('Failed to load comments', error);
      setComments([]);
    } finally {
      setCommentLoading(false);
    }
  }, []);

  const openComments = useCallback(
    async (post: SocialPost) => {
      setCommentsPost(post);
      setCommentsVisible(true);
      setCommentText('');
      setReplyTarget(null);
      await fetchCommentsForPost(post.id);
    },
    [fetchCommentsForPost]
  );

  const handleSendComment = useCallback(async () => {
    if (!commentText.trim() || !commentsPost) return;
    try {
      const body = { content: commentText.trim(), parent_comment_id: replyTarget?.id ?? null };
      const { data } = await baseUrl.post(`api/social/posts/${commentsPost.id}/comments`, body);
      const created = data?.comment;
      if (created) {
        await fetchCommentsForPost(commentsPost.id);
        setPosts((prev) =>
          prev.map((item) =>
            item.id === commentsPost.id ? { ...item, comments_count: (item.comments_count || 0) + 1 } : item
          )
        );
      }
      setCommentText('');
      setReplyTarget(null);
    } catch (error) {
      console.error('Failed to add comment', error);
    }
  }, [commentText, commentsPost, fetchCommentsForPost, replyTarget]);

  const openImageViewer = useCallback((imageUrl: string) => {
    setSelectedImage(imageUrl);
    setImageViewerVisible(true);
  }, []);

  const closeImageViewer = useCallback(() => {
    setImageViewerVisible(false);
    setSelectedImage(null);
  }, []);

  const renderMedia = (post: SocialPost) => {
    const mediaItems: SocialMediaItem[] =
      (Array.isArray(post.media_list) && post.media_list.length
        ? post.media_list
        : post.media_url
          ? [{ url: post.media_url, type: post.media_type || 'image' }]
          : []) ?? [];
    if (!mediaItems.length) return null;
    
    const imageItems = mediaItems.filter((m) => m.type === 'image');
    const otherItems = mediaItems.filter((m) => m.type !== 'image');
    
    return (
      <View style={styles.mediaContainer}>
        {imageItems.length === 1 ? (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => openImageViewer(imageItems[0].url)}
            style={styles.singleImageContainer}
          >
            <Image
              source={{ uri: imageItems[0].url }}
              style={styles.singleImage}
              contentFit="cover"
              transition={200}
            />
            <View style={styles.imageOverlay}>
              <MaterialIcons name="zoom-in" size={24} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
        ) : imageItems.length > 1 ? (
          <View style={styles.mediaGrid}>
            {imageItems.slice(0, 4).map((media, index) => {
              let imageStyle: any = styles.mediaImageFour;
              if (imageItems.length === 2) {
                imageStyle = index === 0 ? styles.mediaImageTwoFirst : styles.mediaImageTwoSecond;
              } else if (imageItems.length === 3) {
                imageStyle = styles.mediaImageThree;
              } else if (imageItems.length >= 4) {
                imageStyle = styles.mediaImageFour;
              }
              
              return (
                <TouchableOpacity
                  key={media.id || media.url || index}
                  activeOpacity={0.9}
                  onPress={() => openImageViewer(media.url)}
                  style={[styles.mediaImageWrapper, imageStyle]}
                >
                  <Image
                    source={{ uri: media.url }}
                    style={styles.mediaImage}
                    contentFit="cover"
                    transition={200}
                  />
                  {index === 3 && imageItems.length > 4 && (
                    <View style={styles.moreImagesOverlay}>
                      <Text style={styles.moreImagesText}>+{imageItems.length - 4}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
        {otherItems.map((media) => {
          if (media.type === 'video') {
            return (
              <View key={media.id || media.url} style={styles.mediaPlaceholder}>
                <MaterialIcons name="videocam" size={32} color="#0F766E" />
                <Text style={styles.mediaPlaceholderText}>فيديو مرفق</Text>
              </View>
            );
          }
          if (media.type === 'file') {
            return (
              <TouchableOpacity key={media.id || media.url} style={styles.mediaPlaceholder} onPress={() => {}}>
                <MaterialIcons name="insert-drive-file" size={32} color="#0F766E" />
                <Text style={styles.mediaPlaceholderText}>ملف مرفق</Text>
              </TouchableOpacity>
            );
          }
          return null;
        })}
      </View>
    );
  };

  const renderPost = (post: SocialPost) => (
    <View key={post.id} style={[styles.card, { backgroundColor: colors.cardBackground }, post.myReaction && { borderColor: colors.success, borderWidth: 1 }]}>
      <View style={styles.postHeader}>
        <Avatar name={post.author_name} uri={post.author_avatar} size={48} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.authorName, { color: colors.text }]}>{post.author_name || 'EM Social'}</Text>
          <Text style={[styles.postMeta, { color: colors.secondary }]}>{formatRelativeDate(post.created_at)}</Text>
        </View>
        {post.visibility ? <Text style={[styles.visibilityBadge, { backgroundColor: colors.surfaceVariant, color: colors.primary }]}>{post.visibility}</Text> : null}
      </View>
      {post.content ? <Text style={[styles.postText, { color: colors.text }]}>{post.content}</Text> : null}
      {renderMedia(post)}
      <View style={styles.postStatsRow}>
        <Text style={styles.postStat}>👍 {post.likes || 0}</Text>
        <Text style={styles.postStat}>❤️ {post.loves || 0}</Text>
        <Text style={styles.postStat}>🤝 {post.supports || 0}</Text>
        <Text style={styles.postStat}>💬 {post.comments_count || 0}</Text>
      </View>
      <View style={styles.postActionsRow}>
        <ReactionButton
          label="أعجبني"
          emoji="👍"
          active={post.myReaction === 'like'}
          onPress={() => handleReact(post, post.myReaction === 'like' ? null : 'like')}
        />
        <ReactionButton
          label="أحببته"
          emoji="❤️"
          active={post.myReaction === 'love'}
          onPress={() => handleReact(post, post.myReaction === 'love' ? null : 'love')}
        />
        <ReactionButton
          label="دعم"
          emoji="🤝"
          active={post.myReaction === 'support'}
          onPress={() => handleReact(post, post.myReaction === 'support' ? null : 'support')}
        />
        <TouchableOpacity style={styles.commentButton} onPress={() => openComments(post)}>
          <Text style={styles.commentButtonText}>تعليقات</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderComposerMedia = () => {
    if (!composerMedia) return null;
    return (
      <View style={styles.composerMedia}>
        <Image source={{ uri: composerMedia.uri }} style={styles.composerMediaImage} contentFit="cover" />
        <TouchableOpacity style={styles.composerMediaRemove} onPress={() => setComposerMedia(null)}>
          <Text style={{ color: '#fff', fontWeight: 'bold' }}>✕</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderCommentNodes = (nodes: SocialComment[], depth = 0): React.ReactNode[] => {
    const list: React.ReactNode[] = [];
    nodes.forEach((comment) => {
      const displayName = getCommentDisplayName(comment);
      const avatar = getCommentAvatar(comment);
      list.push(
        <View key={`${comment.id}-${depth}`} style={[styles.commentThreadCard, depth ? { marginRight: depth * 16 } : null]}>
          <View style={styles.commentHeaderRow}>
            <Avatar name={displayName} uri={avatar} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={styles.commentAuthor}>{displayName}</Text>
              <Text style={styles.commentDate}>{formatRelativeDate(comment.created_at)}</Text>
            </View>
            <TouchableOpacity style={styles.replyLink} onPress={() => setReplyTarget(comment)}>
              <Text style={styles.replyLinkText}>رد</Text>
            </TouchableOpacity>
          </View>
          {comment.content ? <Text style={styles.commentContent}>{comment.content}</Text> : null}
        </View>
      );
      if (comment.replies?.length) {
        list.push(...renderCommentNodes(comment.replies, depth + 1));
      }
    });
    return list;
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container}>
       
          <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
            <View style={styles.postHeader}>
              <Avatar name={me?.name} uri={me?.avatar} size={52} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.authorName, { color: colors.text }]}>{me?.name || 'طالب الأكاديمية'}</Text>
                <Text style={[styles.postMeta, { color: colors.secondary }]}>
                  {composerVisibility === 'public'
                    ? 'عام لكل الطلاب'
                    : composerVisibility === 'grades'
                      ? 'متاح للصفوف'
                      : composerVisibility === 'teachers'
                        ? 'مرئي للمعلمين'
                        : 'مرئي للطلاب'}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.visibilitySelector, { backgroundColor: colors.surfaceVariant }]}
                onPress={() => {
                  const options: Record<typeof composerVisibility, typeof composerVisibility> = {
                    public: 'grades',
                    grades: 'teachers',
                    teachers: 'students',
                    students: 'public',
                  };
                  setComposerVisibility(options[composerVisibility]);
                }}
              >
                <Text style={[styles.visibilityText, { color: colors.primary }]}>{composerVisibility}</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBackground, color: colors.text }]}
              placeholder="اكتب منشوراً يشبه فيس بوك..."
              placeholderTextColor={colors.secondary}
              multiline
              value={composerText}
              onChangeText={setComposerText}
            />
            {renderComposerMedia()}
            <View style={styles.composerActions}>
              <TouchableOpacity style={[styles.attachButton, { backgroundColor: colors.surfaceVariant }]} onPress={pickMedia}>
                <Text style={[styles.attachButtonText, { color: colors.primary }]}>📎 صورة / فيديو</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.publishButton, { backgroundColor: colors.primary }, submitting && { opacity: 0.6 }]}
                disabled={submitting}
                onPress={handleCreatePost}
              >
                {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.publishText}>نشر</Text>}
              </TouchableOpacity>
            </View>
          </View>

          {loading ? (
            <View style={styles.stateWrapper}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.stateText, { color: colors.secondary }]}>جارٍ تحميل آخر المنشورات...</Text>
            </View>
          ) : posts.length === 0 ? (
            <View style={styles.stateWrapper}>
              <Text style={[styles.stateText, { color: colors.secondary }]}>لا توجد منشورات بعد، كن أول من يشارك 😍</Text>
            </View>
          ) : (
            posts.map(renderPost)
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal animationType="slide" visible={commentsVisible} onRequestClose={() => setCommentsVisible(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setCommentsVisible(false)}>
              <Text style={styles.modalBack}>إغلاق</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>التعليقات</Text>
            <View style={{ width: 60 }} />
          </View>
          <View style={{ flex: 1 }}>
            {commentLoading ? (
              <View style={styles.stateWrapper}>
                <ActivityIndicator size="large" color="#1E88E5" />
              </View>
            ) : (
              <ScrollView contentContainerStyle={styles.commentsContainer}>
                {comments.length ? renderCommentNodes(comments) : <Text style={styles.stateText}>كن أول من يعلق ❤️</Text>}
              </ScrollView>
            )}
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {replyTarget ? (
              <View style={styles.replyBanner}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.replyBannerLabel}>الرد على {getCommentDisplayName(replyTarget)}</Text>
                  <Text style={styles.replyBannerText} numberOfLines={1}>
                    {replyTarget.content || ''}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setReplyTarget(null)}>
                  <Text style={styles.replyBannerCancel}>إلغاء</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <View style={styles.commentComposer}>
              <TextInput
                style={styles.commentInput}
                placeholder="اكتب تعليقك..."
                placeholderTextColor="#94A3B8"
                value={commentText}
                onChangeText={setCommentText}
                multiline
              />
              <TouchableOpacity
                style={[styles.commentSend, !commentText.trim() && { opacity: 0.5 }]}
                disabled={!commentText.trim()}
                onPress={handleSendComment}
              >
                <Text style={styles.commentSendText}>إرسال</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={imageViewerVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={closeImageViewer}
      >
        <View style={styles.imageViewerContainer}>
          <TouchableOpacity
            style={styles.imageViewerBackdrop}
            activeOpacity={1}
            onPress={closeImageViewer}
          >
            <View style={styles.imageViewerHeader}>
              <TouchableOpacity onPress={closeImageViewer} style={styles.imageViewerCloseButton}>
                <MaterialIcons name="close" size={28} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <View style={styles.imageViewerContent}>
              {selectedImage && (
                <Image
                  source={{ uri: selectedImage }}
                  style={styles.imageViewerImage}
                  contentFit="contain"
                  transition={300}
                />
              )}
            </View>
          </TouchableOpacity>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    padding: 20,
    gap: 16,
    paddingBottom: 80,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  pageSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'right',
    marginBottom: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  card: {
    borderRadius: 24,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 20,
    elevation: 5,
    gap: 14,
    marginBottom: 4,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  authorName: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  postMeta: {
    fontSize: 12,
    textAlign: 'right',
  },
  visibilityBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    fontSize: 12,
  },
  input: {
    minHeight: 100,
    borderRadius: 20,
    padding: 14,
    textAlign: 'right',
    lineHeight: 20,
  },
  composerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  attachButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
  },
  attachButtonText: {
    fontWeight: '600',
  },
  publishButton: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
  },
  publishText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  composerMedia: {
    marginTop: 8,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  composerMediaImage: {
    width: '100%',
    height: 180,
  },
  composerMediaRemove: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 6,
    borderRadius: 999,
  },
  mediaContainer: {
    marginTop: 12,
  },
  singleImageContainer: {
    width: '100%',
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  singleImage: {
    width: '100%',
    minHeight: 250,
    maxHeight: 400,
    borderRadius: 20,
  },
  imageOverlay: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 20,
    padding: 10,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 5,
  },
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  mediaImageWrapper: {
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
  },
  mediaImageTwoFirst: {
    width: '48%',
    height: 220,
  },
  mediaImageTwoSecond: {
    width: '48%',
    height: 220,
  },
  mediaImageThree: {
    width: '32%',
    height: 180,
  },
  mediaImageFour: {
    width: '48%',
    height: 180,
  },
  moreImagesOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  moreImagesText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
  },
  mediaPlaceholder: {
    width: '48%',
    height: 160,
    borderRadius: 18,
    backgroundColor: '#E0F2F1',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  mediaPlaceholderText: {
    color: '#0F766E',
    fontWeight: '600',
    fontSize: 12,
  },
  postText: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'right',
  },
  postStatsRow: {
    flexDirection: 'row-reverse',
    gap: 12,
    marginTop: 6,
  },
  postStat: {
    fontSize: 12,
    color: '#94A3B8',
  },
  postActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  reactionButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
  },
  reactionButtonActive: {
    backgroundColor: '#DCFCE7',
  },
  reactionButtonText: {
    color: '#475569',
    fontWeight: '600',
  },
  reactionButtonTextActive: {
    color: '#065F46',
  },
  commentButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#EEF2FF',
  },
  commentButtonText: {
    color: '#1D4ED8',
    fontWeight: '700',
  },
  stateWrapper: {
    paddingVertical: 60,
    alignItems: 'center',
    gap: 12,
  },
  stateText: {
    fontSize: 14,
    textAlign: 'center',
  },
  visibilitySelector: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  visibilityText: {
    fontWeight: '600',
  },
  modalSafe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalBack: {
    color: '#1E88E5',
    fontWeight: '600',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  commentsContainer: {
    padding: 16,
    gap: 12,
  },
  commentThreadCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 8,
  },
  commentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  commentAuthor: {
    fontWeight: '700',
    color: '#0F172A',
    fontSize: 13,
  },
  commentDate: {
    color: '#94A3B8',
    fontSize: 11,
  },
  commentContent: {
    color: '#1F2937',
    lineHeight: 20,
    textAlign: 'right',
    marginTop: 8,
    fontSize: 13,
  },
  replyLink: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#EEF2FF',
  },
  replyLinkText: {
    color: '#1E3A8A',
    fontSize: 12,
    fontWeight: '600',
  },
  commentComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 8,
    borderTopWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  commentInput: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 10,
    textAlign: 'right',
  },
  commentSend: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#1E88E5',
  },
  commentSendText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 6,
    padding: 10,
    borderRadius: 16,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  replyBannerLabel: {
    color: '#047857',
    fontWeight: '700',
    fontSize: 13,
  },
  replyBannerText: {
    color: '#065F46',
    fontSize: 12,
  },
  replyBannerCancel: {
    color: '#DC2626',
    fontWeight: '600',
    fontSize: 12,
  },
  imageViewerContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
  },
  imageViewerBackdrop: {
    flex: 1,
  },
  imageViewerHeader: {
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingHorizontal: 20,
    paddingBottom: 16,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  imageViewerCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageViewerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  imageViewerImage: {
    width: Dimensions.get('window').width - 20,
    height: Dimensions.get('window').height * 0.8,
    maxWidth: '100%',
  },
});
