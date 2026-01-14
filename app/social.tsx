import storage from '@/utils/storage';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';

const { width } = Dimensions.get('window');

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

const formatRelativeDate = (value?: string) => {
  if (!value) return '';
  try {
    const date = new Date(value);
    const diff = Date.now() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'الآن';
    if (minutes < 60) return `${minutes} د`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} س`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} ي`;
    return date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
  } catch {
    return value;
  }
};

const Avatar = ({ name, uri, size = 40, colors }: { name?: string; uri?: string; size?: number, colors: any }) => {
  const initials = useMemo(() => {
    if (!name) return '؟';
    const parts = name.trim().split(' ');
    // Handle arabic letters properly if mostly arabic
    return `${parts[0]?.[0] || ''}`.toUpperCase();
  }, [name]);

  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceVariant }} />
  ) : (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.primary + '20', // Light opacity primary
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: size * 0.4 }}>{initials}</Text>
    </View>
  );
};

// --- Modern Reaction Button ---
const ReactionButton = ({
  label,
  icon,
  iconColor,
  active,
  onPress,
  count,
  colors
}: {
  label: string;
  icon: any;
  iconColor: string;
  active: boolean;
  onPress: () => void;
  count: number;
  colors: any;
}) => {
  return (
    <TouchableOpacity
      style={[
        styles.reactionButton,
        {
          backgroundColor: active ? iconColor + '15' : 'transparent',
        }
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <MaterialCommunityIcons
        name={active ? icon : `${icon}-outline`}
        size={20}
        color={active ? iconColor : colors.secondary}
      />
      <Text style={[
        styles.reactionButtonText,
        { color: active ? iconColor : colors.secondary }
      ]}>
        {count > 0 ? count : label}
      </Text>
    </TouchableOpacity>
  );
};

export default function SocialScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const isDark = colorScheme === 'dark';

  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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
    try {
      const { data } = await baseUrl.get('api/social/posts?limit=20');
      setPosts(data?.posts ?? []);
    } catch (error) {
      console.error('Failed to load posts', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
    fetchPosts();
  }, [fetchPosts, fetchUser]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchPosts();
  }, [fetchPosts]);

  const pickMedia = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') return;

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
      if (composerText.trim()) form.append('content', composerText.trim());
      form.append('visibility', composerVisibility);

      if (composerMedia) {
        // @ts-ignore
        form.append('media', {
          uri: composerMedia.uri,
          name: composerMedia.name,
          type: composerMedia.type,
        });
      }

      const headers = composerMedia ? { 'Content-Type': 'multipart/form-data' } : undefined;
      const { data } = await baseUrl.post('api/social/posts', form, { headers });

      if (data?.post) {
        setPosts((prev) => [data.post, ...prev]);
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

  const handleReact = useCallback(async (post: SocialPost, reaction: ReactionType) => {
    // Optimistic Update
    setPosts(prev => prev.map(item => {
      if (item.id !== post.id) return item;
      const oldReaction = item.myReaction;
      const counts: any = {
        likes: item.likes || 0,
        loves: item.loves || 0,
        supports: item.supports || 0
      };

      if (oldReaction) counts[oldReaction + 's']--;
      if (reaction) counts[reaction + 's']++;

      return { ...item, myReaction: reaction, ...counts };
    }));

    try {
      await baseUrl.post('api/social/reactions', { post_id: post.id, reaction });
    } catch (error) {
      console.error('Failed to react', error);
      // Revert on failure could go here
    }
  }, []);

  const fetchCommentsForPost = useCallback(async (postId: number) => {
    setCommentLoading(true);
    try {
      const { data } = await baseUrl.get(`api/social/posts/${postId}/comments`);
      setComments(buildCommentsTree(data?.comments ?? []));
    } catch (error) {
      setComments([]);
    } finally {
      setCommentLoading(false);
    }
  }, []);

  const openComments = useCallback(async (post: SocialPost) => {
    setCommentsPost(post);
    setCommentsVisible(true);
    setCommentText('');
    setReplyTarget(null);
    await fetchCommentsForPost(post.id);
  }, [fetchCommentsForPost]);

  const handleSendComment = useCallback(async () => {
    if (!commentText.trim() || !commentsPost) return;
    try {
      const body = { content: commentText.trim(), parent_comment_id: replyTarget?.id ?? null };
      const { data } = await baseUrl.post(`api/social/posts/${commentsPost.id}/comments`, body);
      if (data?.comment) {
        await fetchCommentsForPost(commentsPost.id);
        setPosts(prev => prev.map(item =>
          item.id === commentsPost.id ? { ...item, comments_count: (item.comments_count || 0) + 1 } : item
        ));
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

  // --- Render Items ---

  const renderMedia = (post: SocialPost) => {
    const mediaItems: SocialMediaItem[] =
      (Array.isArray(post.media_list) && post.media_list.length
        ? post.media_list
        : post.media_url
          ? [{ url: post.media_url, type: post.media_type || 'image' }]
          : []) ?? [];

    if (!mediaItems.length) return null;

    // Simplified grid logic for stability
    const images = mediaItems.filter(m => m.type === 'image');

    return (
      <View style={styles.mediaContainer}>
        {images.length > 0 && (
          <View style={styles.imageGrid}>
            {images.slice(0, 4).map((img, i) => (
              <TouchableOpacity
                key={i}
                activeOpacity={0.9}
                onPress={() => openImageViewer(img.url)}
                style={[
                  styles.gridImageContainer,
                  images.length === 1 ? { width: '100%', height: 250 } :
                    images.length === 2 ? { width: '48%', height: 200 } :
                      { width: '48%', height: 150, marginBottom: 4 }
                ]}
              >
                <Image source={{ uri: img.url }} style={{ flex: 1, borderRadius: 12, backgroundColor: colors.surfaceVariant }} contentFit="cover" />
                {i === 3 && images.length > 4 && (
                  <View style={styles.moreImagesOverlay}>
                    <Text style={styles.moreImagesText}>+{images.length - 4}</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Non-image media placeholders */}
        {mediaItems.filter(m => m.type !== 'image').map((m, i) => (
          <View key={i} style={[styles.fileAttachment, { backgroundColor: colors.surfaceVariant }]}>
            <MaterialIcons name={m.type === 'video' ? 'videocam' : 'insert-drive-file'} size={24} color={colors.primary} />
            <Text style={[styles.fileText, { color: colors.text }]}>Attached {m.type === 'video' ? 'Video' : 'File'}</Text>
          </View>
        ))}
      </View>
    );
  };

  const renderPost = useCallback(({ item: post }: { item: SocialPost }) => (
    <View style={[styles.card, { backgroundColor: colors.cardBackground, marginBottom: 12 }]}>
      {/* Header */}
      <View style={styles.cardHeader}>
        <Avatar name={post.author_name} uri={post.author_avatar} size={42} colors={colors} />
        <View style={styles.headerInfo}>
          <View style={styles.headerTopRow}>
            <Text style={[styles.authorName, { color: colors.text }]}>{post.author_name || 'EM Social'}</Text>
            {post.visibility && (
              <View style={[styles.visBadge, { backgroundColor: colors.surfaceVariant }]}>
                <Text style={[styles.visText, { color: colors.secondary }]}>{post.visibility === 'public' ? 'عام' : post.visibility}</Text>
              </View>
            )}
          </View>
          <Text style={[styles.timestamp, { color: colors.secondary }]}>{formatRelativeDate(post.created_at)}</Text>
        </View>
        <TouchableOpacity style={styles.moreBtn}>
          <MaterialIcons name="more-horiz" size={24} color={colors.secondary} />
        </TouchableOpacity>
      </View>

      {/* Content */}
      {post.content ? (
        <Text style={[styles.postContent, { color: colors.text }]}>{post.content}</Text>
      ) : null}

      {/* Media */}
      {renderMedia(post)}

      {/* Stats Divider */}
      <View style={[styles.divider, { backgroundColor: colors.cardBorder }]} />

      {/* Actions */}
      <View style={styles.actionsRow}>
        <ReactionButton
          label="إعجاب" width={24}
          icon="thumb-up" iconColor="#3B82F6"
          active={post.myReaction === 'like'}
          count={post.likes || 0}
          onPress={() => handleReact(post, post.myReaction === 'like' ? null : 'like')}
          colors={colors}
        />
        <ReactionButton
          label="أحببته"
          icon="heart" iconColor="#EF4444"
          active={post.myReaction === 'love'}
          count={post.loves || 0}
          onPress={() => handleReact(post, post.myReaction === 'love' ? null : 'love')}
          colors={colors}
        />
        <ReactionButton
          label="دعم"
          icon="handshake" iconColor="#F59E0B"
          active={post.myReaction === 'support'}
          count={post.supports || 0}
          onPress={() => handleReact(post, post.myReaction === 'support' ? null : 'support')}
          colors={colors}
        />
        <TouchableOpacity style={styles.commentAction} onPress={() => openComments(post)}>
          <MaterialCommunityIcons name="comment-outline" size={20} color={colors.secondary} />
          <Text style={[styles.actionText, { color: colors.secondary }]}>{post.comments_count || 'تعليق'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  ), [colors, handleReact, openComments]);

  const ListHeader = useMemo(() => (
    <View style={[styles.composerCard, { backgroundColor: colors.cardBackground }]}>
      <View style={styles.composerRow}>
        <Avatar name={me?.name} uri={me?.avatar} size={40} colors={colors} />
        <TouchableOpacity
          style={[styles.composerInputBtn, { backgroundColor: colors.inputBackground }]}
          activeOpacity={0.8}
        // Could expand this to a full modal or just focus input
        >
          <TextInput
            placeholder="بم تفكر اليوم؟"
            placeholderTextColor={colors.secondary}
            style={[styles.composerInput, { color: colors.text }]}
            value={composerText}
            onChangeText={setComposerText}
            multiline
          />
        </TouchableOpacity>
      </View>

      {composerMedia && (
        <View style={styles.previewContainer}>
          <Image source={{ uri: composerMedia.uri }} style={styles.previewImage} contentFit="cover" />
          <TouchableOpacity style={styles.removeMediaBtn} onPress={() => setComposerMedia(null)}>
            <MaterialIcons name="close" size={16} color="white" />
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.divider, { backgroundColor: colors.cardBorder, marginVertical: 12 }]} />

      <View style={styles.composerActions}>
        <TouchableOpacity
          style={[styles.actionChip, { backgroundColor: colors.surfaceVariant }]}
          onPress={pickMedia}
        >
          <MaterialIcons name="photo-library" size={20} color="#4ADE80" />
          <Text style={[styles.chipText, { color: colors.text }]}>صورة/فيديو</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionChip, { backgroundColor: colors.surfaceVariant }]}
          onPress={() => {
            const maps: any = { public: 'grades', grades: 'teachers', teachers: 'students', students: 'public' };
            setComposerVisibility(maps[composerVisibility]);
          }}
        >
          <MaterialIcons name="public" size={18} color={colors.primary} />
          <Text style={[styles.chipText, { color: colors.text }]}>
            {composerVisibility === 'public' ? 'الكل' : composerVisibility}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.postButton, { backgroundColor: (!composerText && !composerMedia) ? colors.cardBorder : colors.primary }]}
          disabled={(!composerText && !composerMedia) || submitting}
          onPress={handleCreatePost}
        >
          {submitting ? <ActivityIndicator color="white" size="small" /> : <Text style={styles.postButtonText}>نشر</Text>}
        </TouchableOpacity>
      </View>
    </View>
  ), [colors, composerText, composerMedia, me, composerVisibility, submitting, handleCreatePost, pickMedia]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['left', 'right']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderPost as any}
          ListHeaderComponent={ListHeader}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            !loading ? (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="post-outline" size={48} color={colors.secondary} />
                <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد منشورات حتى الآن</Text>
              </View>
            ) : null
          }
          ListFooterComponent={loading && !refreshing ? <ActivityIndicator style={{ padding: 20 }} color={colors.primary} /> : null}
        />
      </KeyboardAvoidingView>

      {/* --- Comments Modal (Simplified) --- */}
      <Modal animationType="slide" visible={commentsVisible} onRequestClose={() => setCommentsVisible(false)} presentationStyle="pageSheet">
        <View style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>التعليقات</Text>
            <TouchableOpacity onPress={() => setCommentsVisible(false)} style={styles.closeBtn}>
              <MaterialIcons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          {commentLoading ? (
            <ActivityIndicator style={{ marginTop: 20 }} color={colors.primary} />
          ) : (
            <FlatList
              data={comments}
              keyExtractor={(item) => item.id.toString()}
              contentContainerStyle={{ padding: 16 }}
              renderItem={({ item }) => (
                <View style={[styles.commentCard, { backgroundColor: colors.surfaceVariant }]}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Avatar name={getCommentDisplayName(item)} uri={getCommentAvatar(item)} size={32} colors={colors} />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={[styles.commentUser, { color: colors.text }]}>{getCommentDisplayName(item)}</Text>
                        <Text style={[styles.commentTime, { color: colors.secondary }]}>{formatRelativeDate(item.created_at)}</Text>
                      </View>
                      <Text style={[styles.commentBody, { color: colors.text }]}>{item.content}</Text>
                    </View>
                  </View>
                </View>
              )}
            />
          )}

          <View style={[styles.commentInputArea, { backgroundColor: colors.cardBackground, borderTopColor: colors.cardBorder }]}>
            <TextInput
              placeholder="اكتب تعليقاً..."
              placeholderTextColor={colors.secondary}
              style={[styles.modalInput, { backgroundColor: colors.inputBackground, color: colors.text }]}
              value={commentText}
              onChangeText={setCommentText}
            />
            <TouchableOpacity onPress={handleSendComment} disabled={!commentText.trim()}>
              <MaterialIcons name="send" size={24} color={commentText.trim() ? colors.primary : colors.secondary} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Image Viewer */}
      <Modal visible={imageViewerVisible} transparent={true} onRequestClose={() => setImageViewerVisible(false)}>
        <View style={{ flex: 1, backgroundColor: 'black', justifyContent: 'center' }}>
          <TouchableOpacity style={styles.viewerClose} onPress={() => setImageViewerVisible(false)}>
            <MaterialIcons name="close" size={30} color="white" />
          </TouchableOpacity>
          {selectedImage && (
            <Image source={{ uri: selectedImage }} style={{ width: '100%', height: '80%' }} contentFit="contain" />
          )}
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 40,
  },
  // Composer
  composerCard: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  composerInputBtn: {
    flex: 1,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10, // slightly taller
  },
  composerInput: {
    fontSize: 15,
    fontWeight: '400',
    textAlign: 'right',
  },
  previewContainer: {
    marginTop: 12,
    borderRadius: 12,
    overflow: 'hidden',
    height: 150,
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  removeMediaBtn: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
    padding: 4,
  },
  composerActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  postButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    minWidth: 70,
    alignItems: 'center',
  },
  postButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },

  // Post Card
  card: {
    borderRadius: 16,
    padding: 16,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  cardHeader: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  headerInfo: {
    flex: 1,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    justifyContent: 'flex-end', // Right align title
  },
  authorName: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'right',
  },
  visBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  visText: {
    fontSize: 10,
  },
  timestamp: {
    fontSize: 12,
    textAlign: 'right',
  },
  moreBtn: {
    padding: 4,
  },
  postContent: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 12,
    textAlign: 'right',
  },
  mediaContainer: {
    marginBottom: 12,
  },
  imageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  gridImageContainer: {
    overflow: 'hidden',
  },
  moreImagesOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  moreImagesText: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
  },
  fileAttachment: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 6,
    gap: 10,
  },
  fileText: {
    fontWeight: '600',
  },
  divider: {
    height: 1,
    width: '100%',
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  reactionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    gap: 6,
  },
  reactionButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  commentAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  actionText: {
    fontSize: 13,
  },

  // Empty State
  emptyState: {
    alignItems: 'center',
    marginTop: 50,
    gap: 10,
  },
  emptyText: {
    fontSize: 16,
  },

  // Modal
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    position: 'relative',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  closeBtn: {
    position: 'absolute',
    right: 16,
  },
  commentCard: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  commentUser: {
    fontWeight: 'bold',
    fontSize: 13,
    textAlign: 'right',
  },
  commentTime: {
    fontSize: 11,
  },
  commentBody: {
    fontSize: 14,
    marginTop: 4,
    textAlign: 'right',
    lineHeight: 20,
  },
  commentInputArea: {
    flexDirection: 'row',
    padding: 16,
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
  },
  modalInput: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    textAlign: 'right',
    maxHeight: 100,
  },

  // Viewer
  viewerClose: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
  },
});
