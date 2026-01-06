import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import storage from '@/utils/storage';
import baseUrl from '@/services/api';
import { connectSocket, getSocket } from '@/services/socket';

export type DirectChatUser = {
  id: number;
  name: string;
  avatar?: string | null;
  role?: string;
};

export type DirectChatMessage = {
  id: number | string;
  group_id?: number;
  sender_id?: number;
  sender_name?: string;
  text?: string;
  created_at?: string;
  is_edited?: boolean;
  reply_to_message_id?: number | null;
  reply?: {
    id: number;
    text: string;
    sender_id: number;
    sender_name?: string;
    attachment_type?: string | null;
    attachment_url?: string | null;
    created_at: string;
  } | null;
  // optimistic-only fields
  _optimistic?: boolean;
  _failed?: boolean;
};

type DirectChatSnapshotResponse = {
  chat_group_id: number;
  other_user?: DirectChatUser;
  messages: DirectChatMessage[];
};

type JoinDirectAck = {
  chat_group_id: number;
  room?: string; // e.g. "group:120"
};

export function useDirectChat(teacherId: number | null) {
  const [token, setToken] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  const [otherUser, setOtherUser] = useState<DirectChatUser | null>(null);
  const [chatGroupId, setChatGroupId] = useState<number | null>(null);
  const [messages, setMessages] = useState<DirectChatMessage[]>([]);

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const joinedRef = useRef(false);
  const connectHandlerRef = useRef<(() => void) | null>(null);
  const chatGroupIdRef = useRef<number | null>(null);
  const teacherIdRef = useRef<number | null>(null);
  const currentUserIdRef = useRef<number | null>(null);

  // Keep refs in sync with state
  useEffect(() => {
    chatGroupIdRef.current = chatGroupId;
  }, [chatGroupId]);

  useEffect(() => {
    teacherIdRef.current = teacherId;
  }, [teacherId]);

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  const mineChecker = useCallback(
    (senderId?: number) => {
      if (!senderId || !currentUserId) return false;
      return Number(senderId) === Number(currentUserId);
    },
    [currentUserId]
  );

  const loadAuth = useCallback(async () => {
    const [userJson, storedToken] = await Promise.all([storage.getItem('user'), storage.getItem('token')]);
    const cleanToken = (storedToken || '').trim().replace(/^["']|["']$/g, '') || null;
    setToken(cleanToken);
    if (userJson) {
      try {
        const u = JSON.parse(userJson);
        const id = Number(u?.id ?? u?._id);
        setCurrentUserId(Number.isFinite(id) ? id : null);
      } catch {
        setCurrentUserId(null);
      }
    } else {
      setCurrentUserId(null);
    }
    return cleanToken;
  }, []);

  const loadSnapshot = useCallback(async () => {
    if (!teacherId) return;
    setLoading(true);
    try {
      const { data } = await baseUrl.get<DirectChatSnapshotResponse>(`/api/chat/direct/${teacherId}/messages`, {
        params: { limit: 50 },
      });
      setChatGroupId(data?.chat_group_id ?? null);
      setOtherUser(data?.other_user || null);
      // Map messages to include reply data
      const mappedMessages = (Array.isArray(data?.messages) ? data.messages : []).map((msg: any) => ({
        ...msg,
        reply: msg.reply || null,
        reply_to_message_id: msg.reply_to_message_id || null,
      }));
      setMessages(mappedMessages);
    } finally {
      setLoading(false);
    }
  }, [teacherId]);

  const ensureJoinDirect = useCallback(
    async (socket: any) => {
      const currentTeacherId = teacherIdRef.current;
      if (!currentTeacherId) return;
      // allow re-join after reconnect by resetting joinedRef on disconnect/connect handler
      if (joinedRef.current) return;
      joinedRef.current = true;

      socket.emit('chat:join-direct', { otherId: currentTeacherId }, (ack: JoinDirectAck) => {
        if (ack?.chat_group_id) {
          const newGid = Number(ack.chat_group_id);
          if (chatGroupIdRef.current !== newGid) {
            setChatGroupId(newGid);
          }
        }
        // In case backend also wants explicit join by room name
        const gid = ack?.chat_group_id;
        if (gid) {
          socket.emit('chat:join-group', gid);
          socket.emit('chat:join-group', `group:${gid}`);
        }
        if (ack?.room) {
          socket.emit('chat:join-group', ack.room);
        }
      });
    },
    []
  );

  const ensureJoinGroupRoom = useCallback(
    (socket: any, gid: number | null) => {
      if (!socket || !gid) return;
      // Make sure we are in the room that receives broadcasts for this chat
      socket.emit('chat:join-group', gid);
      socket.emit('chat:join-group', `group:${gid}`);
    },
    []
  );

  const handleIncoming = useCallback(
    (payload: any) => {
      const msg = payload?.message ?? payload;
      if (!msg || !msg.id) return;
      
      // Get group_id from various possible locations
      const gid = msg?.group_id ?? payload?.group_id ?? msg?.chat_group_id ?? payload?.chat_group_id;
      const currentGid = chatGroupIdRef.current;
      const currentTeacherId = teacherIdRef.current;
      const currentUserId = currentUserIdRef.current;
      
      // Get sender and recipient IDs
      const msgSenderId = msg?.sender_id ?? payload?.sender_id;
      const msgRecipientId = msg?.recipient_id ?? payload?.recipient_id;
      
      // If we have a group_id, verify it matches
      if (gid) {
        if (currentGid && Number(gid) !== Number(currentGid)) {
          // Message is for a different chat group, ignore it
          return;
        }
        // If not set yet, adopt the group id from server
        if (!currentGid) {
          setChatGroupId(Number(gid));
        }
      } else {
        // No group_id in message - check if it's for this direct chat by sender/recipient
        if (currentGid) {
          // We have a group_id, but message doesn't - might be from a different source
          // Still check if sender/recipient match
          const isFromTeacher = currentTeacherId && msgSenderId && Number(msgSenderId) === Number(currentTeacherId);
          const isToCurrentUser = currentUserId && msgRecipientId && Number(msgRecipientId) === Number(currentUserId);
          const isFromCurrentUser = currentUserId && msgSenderId && Number(msgSenderId) === Number(currentUserId);
          const isToTeacher = currentTeacherId && msgRecipientId && Number(msgRecipientId) === Number(currentTeacherId);
          
          // Accept if it's a message between current user and the teacher we're chatting with
          if (!isFromTeacher && !isToCurrentUser && !isFromCurrentUser && !isToTeacher) {
            // Not for this chat, ignore
            return;
          }
        } else {
          // No group_id and no current group_id - check if it's between current user and teacher
          if (currentTeacherId && currentUserId) {
            const isBetweenUsers = 
              (msgSenderId && (Number(msgSenderId) === Number(currentTeacherId) || Number(msgSenderId) === Number(currentUserId))) &&
              (msgRecipientId && (Number(msgRecipientId) === Number(currentTeacherId) || Number(msgRecipientId) === Number(currentUserId)));
            
            if (!isBetweenUsers) {
              // Not between these two users, ignore
              return;
            }
          } else {
            // Can't verify, but accept for direct chats (might be first message)
          }
        }
      }

      // Map message to include reply data
      const mappedMsg = {
        ...msg,
        reply: msg.reply || null,
        reply_to_message_id: msg.reply_to_message_id || null,
      };

      setMessages((prev) => {
        // Check if message already exists (by id)
        if (prev.some((m) => String(m.id) === String(mappedMsg.id))) return prev;
        return [...prev, mappedMsg];
      });
    },
    []
  );

  const handleUpdated = useCallback(
    (payload: any) => {
      const msg = payload?.message ?? payload;
      if (!msg?.id) return;
      const gid = msg?.group_id ?? payload?.group_id;
      const currentGid = chatGroupIdRef.current;
      if (currentGid && gid && Number(gid) !== Number(currentGid)) return;
      setMessages((prev) => prev.map((m) => (String(m.id) === String(msg.id) ? { ...m, ...msg } : m)));
    },
    []
  );

  const handleDeleted = useCallback(
    (payload: any) => {
      const idToDelete = payload?.message_id ?? payload?.id ?? payload?.message?.id;
      if (!idToDelete) return;
      const gid = payload?.group_id ?? payload?.message?.group_id;
      const currentGid = chatGroupIdRef.current;
      if (currentGid && gid && Number(gid) !== Number(currentGid)) return;
      setMessages((prev) => prev.filter((m) => String(m.id) !== String(idToDelete)));
    },
    []
  );

  // boot - only run when teacherId changes
  useEffect(() => {
    joinedRef.current = false;
    setChatGroupId(null);
    setOtherUser(null);
    setMessages([]);
    if (!teacherId) return;

    let mounted = true;

    (async () => {
      const t = await loadAuth();
      if (!mounted) return;
      await loadSnapshot();
      if (!mounted || !t) return;
      const socket = connectSocket(t);

      // join-direct after connect (and also attempt immediately)
      ensureJoinDirect(socket);
      connectHandlerRef.current = () => {
        // on reconnect: allow re-join
        joinedRef.current = false;
        ensureJoinDirect(socket);
        const currentGid = chatGroupIdRef.current;
        if (currentGid) {
          ensureJoinGroupRoom(socket, currentGid);
        }
      };
      socket.on('connect', connectHandlerRef.current);

      // Backend broadcasts to group:{chat_group_id} and user:{recipientId}
      // We still filter by chat_group_id to avoid leaking messages from other chats.
      socket.on('chat:new-message', handleIncoming);
      socket.on('chat:message-updated', handleUpdated);
      socket.on('chat:message-deleted', handleDeleted);
      
      // Also listen for alternative event names that might be used
      socket.on('message:new', handleIncoming);
      socket.on('message:receive', handleIncoming);
      socket.on('chat:send-direct', handleIncoming);
    })();

    return () => {
      mounted = false;
      const socket = getSocket();
      if (!socket) return;
      if (connectHandlerRef.current) {
        socket.off('connect', connectHandlerRef.current);
        connectHandlerRef.current = null;
      }
      socket.off('chat:new-message', handleIncoming);
      socket.off('chat:message-updated', handleUpdated);
      socket.off('chat:message-deleted', handleDeleted);
      socket.off('message:new', handleIncoming);
      socket.off('message:receive', handleIncoming);
      socket.off('chat:send-direct', handleIncoming);
    };
  }, [
    ensureJoinDirect,
    ensureJoinGroupRoom,
    handleDeleted,
    handleIncoming,
    handleUpdated,
    loadAuth,
    loadSnapshot,
    teacherId,
  ]);

  // If chatGroupId arrives later (from snapshot or ack), join the group room immediately
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !socket.connected) return;
    if (!chatGroupId) return;
    ensureJoinGroupRoom(socket, chatGroupId);
  }, [chatGroupId, ensureJoinGroupRoom]);

  const sendViaSocket = useCallback(
    async (trimmed: string, tempId: string, replyToMessageId?: number | null) => {
      const socket = getSocket();
      const currentTeacherId = teacherIdRef.current;
      if (!socket || !socket.connected || !currentTeacherId) return false;

      return await new Promise<boolean>((resolve) => {
        let done = false;
        const timeout = setTimeout(() => {
          if (done) return;
          done = true;
          resolve(false);
        }, 1200);

        const payload: any = { otherId: currentTeacherId, message: trimmed };
        if (replyToMessageId) {
          payload.replyTo = replyToMessageId;
        }

        socket.emit('chat:send-direct', payload, (ack: any) => {
          if (done) return;
          done = true;
          clearTimeout(timeout);

          const gid = ack?.chat_group_id;
          const currentGid = chatGroupIdRef.current;
          if (gid && (!currentGid || Number(gid) !== Number(currentGid))) {
            setChatGroupId(Number(gid));
          }

          const serverMsg = ack?.message;
          if (serverMsg?.id) {
            setMessages((prev) =>
              prev.map((m) => (String(m.id) === String(tempId) ? { ...serverMsg, _optimistic: false } : m))
            );
            resolve(true);
            return;
          }
          resolve(false);
        });
      });
    },
    []
  );

  const sendMessage = useCallback(
    async (text: string, replyToMessageId?: number | null) => {
      const currentTeacherId = teacherIdRef.current;
      if (!currentTeacherId) return;
      const trimmed = text.trim();
      if (!trimmed) return;

      const currentGid = chatGroupIdRef.current;

      // optimistic add
      const tempId = `tmp-${Date.now()}`;
      const optimistic: DirectChatMessage = {
        id: tempId,
        group_id: currentGid ?? undefined,
        sender_id: currentUserId ?? undefined,
        sender_name: undefined,
        text: trimmed,
        created_at: new Date().toISOString(),
        reply_to_message_id: replyToMessageId ?? null,
        _optimistic: true,
      };
      setMessages((prev) => [...prev, optimistic]);

      setSending(true);
      try {
        // Prefer socket if backend supports ack; fallback to REST
        const sentBySocket = await sendViaSocket(trimmed, tempId, replyToMessageId);
        if (!sentBySocket) {
          const payload: any = { message: trimmed };
          if (replyToMessageId) {
            payload.reply_to_message_id = replyToMessageId;
          }
          const { data } = await baseUrl.post(`/api/chat/direct/${currentTeacherId}/messages`, payload);
          const serverMsg = data?.message;
          const gid = data?.chat_group_id;
          if (gid) {
            const newGid = Number(gid);
            if (chatGroupIdRef.current !== newGid) {
              setChatGroupId(newGid);
            }
          }

          if (serverMsg?.id) {
            setMessages((prev) =>
              prev.map((m) => (String(m.id) === String(tempId) ? { ...serverMsg, _optimistic: false } : m))
            );
          } else {
            setMessages((prev) =>
              prev.map((m) => (String(m.id) === String(tempId) ? { ...m, _optimistic: false } : m))
            );
          }
        }
      } catch (e) {
        setMessages((prev) =>
          prev.map((m) => (String(m.id) === String(tempId) ? { ...m, _failed: true } : m))
        );
        throw e;
      } finally {
        setSending(false);
      }
    },
    [currentUserId, sendViaSocket]
  );

  const editMessage = useCallback(
    async (messageId: number | string, nextText: string) => {
      const trimmed = nextText.trim();
      if (!trimmed) return;

      // optimistic
      let prevSnapshot: DirectChatMessage | null = null;
      setMessages((prev) =>
        prev.map((m) => {
          if (String(m.id) !== String(messageId)) return m;
          prevSnapshot = m;
          return { ...m, text: trimmed, is_edited: true, _optimistic: true };
        })
      );

      try {
        await baseUrl.put(`/api/chat/messages/${messageId}`, { message: trimmed });
        setMessages((prev) =>
          prev.map((m) => (String(m.id) === String(messageId) ? { ...m, _optimistic: false } : m))
        );
      } catch (e) {
        // rollback
        if (prevSnapshot) {
          setMessages((prev) =>
            prev.map((m) => (String(m.id) === String(messageId) ? prevSnapshot! : m))
          );
        }
        throw e;
      }
    },
    []
  );

  const deleteMessage = useCallback(async (messageId: number | string) => {
    // optimistic remove
    let removed: DirectChatMessage | null = null;
    setMessages((prev) => {
      const next = prev.filter((m) => {
        const keep = String(m.id) !== String(messageId);
        if (!keep) removed = m;
        return keep;
      });
      return next;
    });

    try {
      await baseUrl.delete(`/api/chat/messages/${messageId}`);
    } catch (e) {
      // rollback
      if (removed) setMessages((prev) => [...prev, removed!].sort((a: any, b: any) => (a.created_at || '').localeCompare(b.created_at || '')));
      throw e;
    }
  }, []);

  const isMine = useCallback((m: DirectChatMessage) => mineChecker(m.sender_id), [mineChecker]);

  return {
    token,
    chatGroupId,
    otherUser,
    messages,
    loading,
    sending,
    isMine,
    sendMessage,
    editMessage,
    deleteMessage,
    reload: loadSnapshot,
  };
}


