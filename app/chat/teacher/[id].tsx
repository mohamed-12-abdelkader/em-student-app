import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useDirectChat } from '@/hooks/useDirectChat';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    ImageBackground,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const options = {
  headerShown: false,
};

const WHATSAPP_BACKGROUND = {
  uri: 'https://res.cloudinary.com/dz0b4712v/image/upload/v1720233000/whatsapp_bg_pattern_x8l5b0.png',
};
const WHATSAPP_HEADER_GRADIENT = ['#075E54', '#128C7E'] as const;

type ChatMessage = any;

const formatTime = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
};

export default function TeacherDirectChatScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const { id } = useLocalSearchParams<{ id?: string }>();
  const teacherId = useMemo(() => {
    if (!id) return null;
    const raw = Array.isArray(id) ? id[0] : id;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }, [id]);

  const [inputValue, setInputValue] = useState('');

  const [editingId, setEditingId] = useState<number | string | null>(null);
  const [editText, setEditText] = useState('');
  const [replyToMessage, setReplyToMessage] = useState<ChatMessage | null>(null);

  const listRef = useRef<FlatList<any>>(null);
  const { otherUser, messages, loading, sending, isMine, sendMessage, editMessage, deleteMessage: deleteChatMessage } =
    useDirectChat(teacherId);

  const handleSend = async () => {
    try {
      const current = inputValue;
      const replyToId = replyToMessage?.id ? (typeof replyToMessage.id === 'number' ? replyToMessage.id : Number(replyToMessage.id)) : null;
      setInputValue('');
      setReplyToMessage(null);
      await sendMessage(current, replyToId);
    } catch (e) {
      Alert.alert('خطأ', 'تعذر إرسال الرسالة.');
      // restore text for retry
      setInputValue((prev) => prev || '');
    } finally {
    }
  };

  const startEdit = (m: ChatMessage) => {
    if (!m.isMine) return;
    setEditingId(m.id);
    setEditText(m.text || '');
    setReplyToMessage(null); // Cancel reply when editing
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText('');
    setReplyToMessage(null); // Cancel reply when canceling edit
  };

  const saveEdit = async () => {
    if (!editingId) return;
    if (!editText.trim()) return;
    try {
      await editMessage(editingId, editText);
      cancelEdit();
    } catch (e) {
      console.warn('Failed to edit message', e);
      Alert.alert('خطأ', 'تعذر تعديل الرسالة.');
    } finally {
    }
  };

  const deleteMessage = (m: ChatMessage) => {
    if (!m.isMine) return;
    Alert.alert('حذف الرسالة', 'هل تريد حذف هذه الرسالة؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteChatMessage(m.id);
          } catch (e) {
            console.warn('Failed to delete message', e);
            Alert.alert('خطأ', 'تعذر حذف الرسالة.');
          }
        },
      },
    ]);
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const mine = isMine(item);
    // WhatsApp exact colors
    const bubbleBg = mine ? (colorScheme === 'dark' ? '#1E3A2F' : '#DCF8C6') : (colorScheme === 'dark' ? '#262626' : '#FFFFFF');
    const textColor = mine ? (colorScheme === 'dark' ? '#E9EDEF' : '#111B21') : (colorScheme === 'dark' ? '#E9EDEF' : '#111B21');
    const timeColor = mine ? (colorScheme === 'dark' ? 'rgba(233,237,239,0.6)' : 'rgba(17,27,33,0.45)') : (colorScheme === 'dark' ? 'rgba(233,237,239,0.6)' : 'rgba(17,27,33,0.45)');
    const hasReply = item.reply || item.reply_to_message_id;
    
    return (
      <TouchableOpacity
        style={[styles.messageRow, mine ? styles.messageRowMine : styles.messageRowOther]}
        activeOpacity={0.9}
        onLongPress={() => setReplyToMessage(item)}
      >
        <View style={[
          styles.bubble, 
          { backgroundColor: bubbleBg },
          mine ? styles.bubbleMine : styles.bubbleOther
        ]}>
          {/* Reply Box - WhatsApp style */}
          {hasReply && item.reply && (
            <View style={[styles.replyBox, { 
              backgroundColor: mine ? (colorScheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.03)') : (colorScheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.03)'),
              borderLeftColor: colorScheme === 'dark' ? '#34B7F1' : '#25D366',
            }]}>
              <View style={[styles.replyBoxLine, { backgroundColor: colorScheme === 'dark' ? '#34B7F1' : '#25D366' }]} />
              <View style={styles.replyBoxContent}>
                <Text style={[styles.replyBoxSender, { color: colorScheme === 'dark' ? '#34B7F1' : '#075E54' }]}>
                  {item.reply.sender_name || 'مستخدم'}
                </Text>
                <Text style={[styles.replyBoxText, { color: textColor }]} numberOfLines={2}>
                  {item.reply.text || (item.reply.attachment_type === 'image' ? 'صورة' : item.reply.attachment_type ? 'مرفق' : 'رسالة')}
                </Text>
              </View>
            </View>
          )}
          
          {/* Message Text */}
          {item.text ? <Text style={[styles.messageText, { color: textColor }]}>{item.text}</Text> : null}
          
          {/* Footer with time and actions - WhatsApp style */}
          <View style={[styles.messageFooter, mine ? styles.messageFooterMine : styles.messageFooterOther]}>
            <Text style={[styles.messageTime, { color: timeColor }]}>
              {formatTime(item.created_at)}
              {item.is_edited || item.isEdited ? ' · تم التعديل' : ''}
            </Text>
            {mine ? (
              <View style={styles.messageActions}>
                <TouchableOpacity onPress={() => startEdit(item)} style={styles.messageActionButton}>
                  <MaterialIcons name="edit" size={14} color={timeColor} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteMessage(item)} style={styles.messageActionButton}>
                  <MaterialIcons name="delete-outline" size={14} color={timeColor} />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity onPress={() => setReplyToMessage(item)} style={styles.messageActionButton}>
                <MaterialIcons name="reply" size={14} color={timeColor} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background, flex: 1 }]}>
      {/* Fixed Header - Always visible */}
      <SafeAreaView edges={['top']} style={{ backgroundColor: 'transparent' }}>
        <LinearGradient
          colors={
            colorScheme === 'dark'
              ? ['#0B2A22', '#0E3A2D']
              : WHATSAPP_HEADER_GRADIENT
          }
          style={styles.header}
        >
          <View style={styles.headerLeft}>
            <TouchableOpacity style={styles.iconButton} onPress={() => router.back()}>
              <MaterialIcons name="west" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          <View style={styles.headerTitleBlock}>
            <View style={styles.teacherRow}>
              <View style={styles.teacherAvatarWrap}>
                {otherUser?.avatar ? (
                  <Image source={{ uri: otherUser.avatar }} style={styles.teacherAvatar} />
                ) : (
                  <View style={[styles.teacherAvatarFallback, { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
                    <MaterialIcons name="person" size={18} color="#FFFFFF" />
                  </View>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {otherUser?.name || 'المدرس'}
                </Text>
                <Text style={styles.headerSubtitle}>
                  {otherUser?.role === 'teacher' ? 'مدرس' : otherUser?.role || 'محادثة'} · محادثة مباشرة
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.headerRight} />
        </LinearGradient>
      </SafeAreaView>

      {/* Messages Area with KeyboardAvoidingView */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <ImageBackground
          source={WHATSAPP_BACKGROUND}
          style={[styles.messagesWrapper, { backgroundColor: colors.background }]}
          imageStyle={[styles.messagesBackground, { opacity: colorScheme === 'dark' ? 0.15 : 0.06 }]}
        >
          {loading ? (
            <View style={styles.loader}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : messages.length ? (
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item, index) => {
                if (item.id) {
                  return String(item.id);
                }
                // Fallback for optimistic messages or messages without id
                return `msg-${index}-temp-${Date.now()}`;
              }}
              renderItem={renderMessage}
              contentContainerStyle={{ paddingVertical: 4, gap: 1 }}
              showsVerticalScrollIndicator={false}
            />
          ) : (
            <View style={styles.emptyChat}>
              <MaterialIcons name="chat-bubble-outline" size={42} color="#94A3B8" />
              <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد رسائل حتى الآن</Text>
            </View>
          )}
        </ImageBackground>
      </KeyboardAvoidingView>

      {/* Reply Preview and Edit Banner - Fixed above input */}
      {replyToMessage ? (
        <View style={[styles.replyPreview, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E1F3EB', borderLeftColor: colorScheme === 'dark' ? '#34B7F1' : '#25D366' }]}>
          <View style={styles.replyPreviewContent}>
            <Text style={[styles.replyPreviewSender, { color: colorScheme === 'dark' ? '#34B7F1' : '#075E54' }]}>
              {replyToMessage.sender_name || (isMine(replyToMessage) ? 'أنت' : otherUser?.name || 'مستخدم')}
            </Text>
            <Text style={[styles.replyPreviewText, { color: colors.text }]} numberOfLines={1}>
              {replyToMessage.text || 'رسالة مرفقة'}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setReplyToMessage(null)} style={styles.replyPreviewCancel}>
            <MaterialIcons name="close" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>
      ) : null}
      {editingId ? (
        <View style={[styles.editBanner, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E1F3EB' }]}>
          <Text style={styles.editBannerTitle}>تعديل الرسالة</Text>
          <TouchableOpacity onPress={cancelEdit}>
            <MaterialIcons name="close" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Input Area - Fixed at bottom */}
      <SafeAreaView edges={['bottom']} style={[styles.inputRowContainer, { backgroundColor: colors.background }]}>
        <View style={styles.inputRow}>
          <View style={[styles.messageInputShell, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
            <TextInput
              style={styles.textInput}
              placeholder={editingId ? 'اكتب التعديل هنا...' : replyToMessage ? 'اكتب ردك...' : 'اكتب رسالتك...'}
              placeholderTextColor="#9CA3AF"
              value={editingId ? editText : inputValue}
              onChangeText={(t) => (editingId ? setEditText(t) : setInputValue(t))}
              editable={!sending}
              multiline
            />
          </View>
          <TouchableOpacity
            style={[
              styles.sendFab,
              (sending || (editingId ? !editText.trim() : !inputValue.trim())) && styles.sendButtonDisabled,
            ]}
            disabled={sending || (editingId ? !editText.trim() : !inputValue.trim())}
            onPress={editingId ? saveEdit : handleSend}
          >
            {sending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <MaterialIcons name={editingId ? 'check' : 'send'} size={22} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerLeft: {
    width: 44,
  },
  headerRight: {
    width: 44,
  },
  headerTitleBlock: {
    flex: 1,
    alignItems: 'center',
  },
  teacherRow: {
    width: '100%',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  teacherAvatarWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  teacherAvatar: {
    width: '100%',
    height: '100%',
  },
  teacherAvatarFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  headerSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.9)',
    fontFamily: Fonts?.arabic || undefined,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesWrapper: {
    flex: 1,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  messagesBackground: {
    opacity: 0.45,
  },
  loader: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyChat: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  messageRow: {
    flexDirection: 'row',
    marginVertical: 1,
  },
  messageRowMine: {
    justifyContent: 'flex-end',
    paddingLeft: 60,
    paddingRight: 6,
  },
  messageRowOther: {
    justifyContent: 'flex-start',
    paddingLeft: 6,
    paddingRight: 60,
  },
  bubble: {
    maxWidth: '65%',
    paddingHorizontal: 7,
    paddingTop: 6,
    paddingBottom: 5,
    shadowColor: '#000',
    shadowOpacity: 0.13,
    shadowRadius: 1,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  bubbleMine: {
    // WhatsApp: sent messages - rounded top corners, sharp bottom-right, rounded bottom-left
    borderTopLeftRadius: 7.5,
    borderTopRightRadius: 7.5,
    borderBottomLeftRadius: 7.5,
    borderBottomRightRadius: 0.5,
  },
  bubbleOther: {
    // WhatsApp: received messages - rounded top corners, sharp bottom-left, rounded bottom-right
    borderTopLeftRadius: 7.5,
    borderTopRightRadius: 7.5,
    borderBottomLeftRadius: 0.5,
    borderBottomRightRadius: 7.5,
  },
  messageText: {
    fontSize: 14.2,
    lineHeight: 19,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    marginBottom: 1,
  },
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
    gap: 3,
  },
  messageFooterMine: {
    justifyContent: 'flex-end',
  },
  messageFooterOther: {
    justifyContent: 'flex-start',
  },
  messageTime: {
    fontSize: 11.5,
    fontFamily: Fonts?.arabic || undefined,
    letterSpacing: 0.2,
  },
  messageActions: {
    flexDirection: 'row',
    gap: 1,
    alignItems: 'center',
    marginLeft: 4,
  },
  messageActionButton: {
    padding: 2,
    minWidth: 18,
    minHeight: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBanner: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#E1F3EB',
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: '#D1D5DB',
  },
  editBannerTitle: {
    fontSize: 13,
    color: '#075E54',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  replyPreview: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#D1D5DB',
    borderLeftWidth: 3,
  },
  replyPreviewContent: {
    flex: 1,
  },
  replyPreviewSender: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 4,
  },
  replyPreviewText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  replyPreviewCancel: {
    padding: 4,
  },
  replyBox: {
    flexDirection: 'row-reverse',
    marginBottom: 4,
    paddingRight: 6,
    paddingLeft: 8,
    paddingVertical: 5,
    borderRadius: 3,
    borderLeftWidth: 3,
    position: 'relative',
    overflow: 'hidden',
  },
  replyBoxLine: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  replyBoxContent: {
    flex: 1,
  },
  replyBoxSender: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 2,
  },
  replyBoxText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.75,
  },
  inputRowContainer: {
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
    borderRadius: 24,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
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
});


