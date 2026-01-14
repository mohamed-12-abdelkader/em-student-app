import { connectSocket, getSocket } from '@/services/socket';
import {
  getChatMessages,
  getSupportChat,
  sendAudioMessage,
  sendMediaMessage,
  sendTextMessage,
  type SupportChat,
  type SupportMessage,
} from '@/services/support-api';
import storage from '@/utils/storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';

export function useSupportChat() {
  const [token, setToken] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [chat, setChat] = useState<SupportChat | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [typing, setTyping] = useState<{ isTyping: boolean; userName?: string }>({ isTyping: false });
  const [adminViewing, setAdminViewing] = useState(false);

  const joinedRef = useRef(false);
  const connectHandlerRef = useRef<(() => void) | null>(null);
  const chatIdRef = useRef<number | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const listenersSetupRef = useRef(false);
  const mountedRef = useRef(true);
  const sentMessagesRef = useRef<Set<string>>(new Set()); // Track sent messages to prevent duplicates
  const failedMessagesRef = useRef<Set<string>>(new Set()); // Track failed messages to prevent socket duplicates
  const waitingForBotReplyRef = useRef(false);
  const sendingMessageRef = useRef(false); // Prevent duplicate sends
  const currentOptimisticIdRef = useRef<string | null>(null); // Track current optimistic message ID

  // Keep refs in sync with state
  useEffect(() => {
    chatIdRef.current = chat?.id ?? null;
  }, [chat]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
    };
  }, []);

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

  const loadChat = useCallback(async () => {
    setLoading(true);
    try {
      const chatData = await getSupportChat();
      if (chatData && chatData.id) {
        setChat(chatData);
        chatIdRef.current = chatData.id;
        return chatData;
      }
      console.warn('[LoadChat] Invalid chat data received:', chatData);
      return null;
    } catch (error: any) {
      // Handle errors gracefully - don't break UI
      const isSessionExpired = 
        error?.sessionExpired ||
        error?.response?.status === 401 ||
        error?.response?.data?.message?.includes('expired') ||
        error?.response?.data?.message?.includes('انتهت');
      
      if (isSessionExpired) {
        // Session expired - use warn (not critical, will be handled by auth check)
        console.warn('[LoadChat] Session expired, will be handled by auth check');
      } else {
        // Other errors - log as warning (not critical)
        console.warn('[LoadChat] Failed to load chat (non-critical):', error?.message || error);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async (chatId: number) => {
    try {
      const messagesData = await getChatMessages(chatId, 50);
      // Validate messagesData is an array
      if (!Array.isArray(messagesData)) {
        console.warn('[LoadMessages] messagesData is not an array:', messagesData);
        setMessages([]);
        return;
      }
      // Sort messages by created_at (oldest first)
      const sorted = [...messagesData].sort((a, b) => {
        const dateA = new Date(a.created_at).getTime();
        const dateB = new Date(b.created_at).getTime();
        return dateA - dateB;
      });
      setMessages(sorted);
    } catch (error: any) {
      // Handle errors gracefully - don't break UI
      const isSessionExpired = 
        error?.sessionExpired ||
        error?.response?.status === 401 ||
        error?.response?.data?.message?.includes('expired') ||
        error?.response?.data?.message?.includes('انتهت');
      
      if (isSessionExpired) {
        // Session expired - use warn (not critical)
        console.warn('[LoadMessages] Session expired, will be handled by auth check');
      } else {
        // Other errors - log as warning (not critical)
        console.warn('[LoadMessages] Failed to load messages (non-critical):', error?.message || error);
      }
      // Set empty array to prevent UI breakage
      setMessages([]);
    }
  }, []);

  const ensureJoinChat = useCallback(
    (socket: Socket, chatId: number) => {
      if (!socket || !socket.connected) {
        console.warn('Socket not connected, cannot join chat');
        return;
      }

      if (joinedRef.current && chatIdRef.current === chatId) {
        console.log('Already joined chat:', chatId);
        return;
      }

      joinedRef.current = true;
      console.log('Joining chat:', chatId);
      socket.emit('support:join-chat', chatId);

      // Set up one-time listeners
      const onJoined = (data: any) => {
        console.log('Joined chat:', data?.chat_id || chatId);
        socket.off('support:joined-chat', onJoined);
      };

      const onReady = (data: any) => {
        console.log('Chat ready:', data?.chat_id || chatId);
        socket.off('chat:ready', onReady);
      };

      socket.once('support:joined-chat', onJoined);
      socket.once('chat:ready', onReady);
    },
    []
  );

  const handleIncomingMessage = useCallback((data: any) => {
    if (!mountedRef.current) return;

    const message = data?.message ?? data;
    if (!message || !message.id) {
      console.warn('Invalid message received:', data);
      return;
    }

    const chatId = message?.chat_id ?? data?.chat_id;
    const currentChatId = chatIdRef.current;

    // Only accept messages for current chat
    if (currentChatId && chatId && Number(chatId) !== Number(currentChatId)) {
      console.log('Message for different chat, ignoring:', chatId, 'current:', currentChatId);
      return;
    }

    // If it's a bot message, hide typing indicator and remove waiting message IMMEDIATELY
    if (message.is_auto_reply || message.sender_role === 'admin') {
      setTyping({ isTyping: false });
      waitingForBotReplyRef.current = false;
    }

    // Prevent duplicates and add message in correct position
    setMessages((prev) => {
      // Remove waiting messages when ANY message arrives (especially bot messages)
      const filtered = prev.filter((m) => !(m as any)._isWaiting);
      
      const messageId = String(message.id);
      
      // Check if message already exists (by id or _uniqueId)
      const existingIndex = filtered.findIndex(
        (m) => String(m.id) === messageId || 
        (m._uniqueId && m._uniqueId === message._uniqueId)
      );
      
      if (existingIndex >= 0) {
        // Message exists, update it if needed but don't add duplicate
        return filtered.map((m, idx) => {
          if (idx === existingIndex) {
            // Keep the more complete version, but preserve _uniqueId if it's optimistic
            if (m._uniqueId && !message._uniqueId) {
              // Replace optimistic with real message
              return { ...message, _uniqueId: undefined };
            }
            // Keep the more complete version
            return { ...m, ...message };
          }
          return m;
        });
      }
      
      // CRITICAL: Check if this is a message we just sent (prevent socket duplicate of our own message)
      // Check by message ID first
      if (sentMessagesRef.current.has(messageId)) {
        // This is our message coming back from socket, update existing optimistic message instead
        const optimisticIndex = filtered.findIndex((m) => m._uniqueId && String(m.id) !== messageId);
        if (optimisticIndex >= 0) {
          return filtered.map((m, idx) => {
            if (idx === optimisticIndex && m._uniqueId) {
              // Replace optimistic with real message
              return { ...message, _uniqueId: undefined };
            }
            return m;
          });
        }
        // If no optimistic found, just skip adding (already have it)
        return filtered;
      }
      
      // CRITICAL: Also check by text content for student messages (prevent duplicates by content)
      // This catches cases where socket event comes before message ID is added to sentMessagesRef
      if (message.sender_role === 'student' && message.text && currentChatId && currentUserId) {
        const messageText = message.text.trim().toLowerCase();
        const messageTime = new Date(message.created_at).getTime();
        const now = Date.now();
        
        // Check if there's already a message with same text from same user within last 5 seconds
        const duplicateByText = filtered.find((m) => {
          // Only check student messages
          if (m.sender_role !== 'student') return false;
          
          // Check if same text
          const mText = m.text?.trim().toLowerCase();
          if (mText !== messageText) return false;
          
          // Check if from same user
          if (Number(m.sender_id) !== Number(currentUserId)) return false;
          
          // Check if within 5 seconds
          const mTime = new Date(m.created_at).getTime();
          const timeDiff = Math.abs(now - mTime);
          return timeDiff < 5000;
        });
        
        if (duplicateByText) {
          // This is a duplicate by content, replace optimistic if exists, otherwise skip
          const optimisticIndex = filtered.findIndex((m) => 
            m._uniqueId && 
            m.text?.trim().toLowerCase() === messageText &&
            Number(m.sender_id) === Number(currentUserId)
          );
          
          if (optimisticIndex >= 0) {
            // Replace optimistic with real message
            return filtered.map((m, idx) => {
              if (idx === optimisticIndex) {
                return { ...message, _uniqueId: undefined };
              }
              return m;
            });
          }
          
          // No optimistic found, skip adding (already have it)
          console.warn('[Support] Duplicate message by content, skipping:', message.text);
          return filtered;
        }
      }
      
      // CRITICAL: Check if this message matches a failed message (prevent adding failed messages from socket)
      if (message.sender_role === 'student' && message.text && currentChatId) {
        const messageText = message.text.trim().toLowerCase();
        const messageTimestamp = Math.floor(new Date(message.created_at).getTime() / 1000);
        
        // Check if this message matches any failed message
        const failedKeys = Array.from(failedMessagesRef.current);
        const matchesFailed = failedKeys.some((failedKey) => {
          // Parse failed key: format is "chatId-text-timestamp"
          // Since text may contain "-", we need to split from the end
          const lastDashIndex = failedKey.lastIndexOf('-');
          if (lastDashIndex === -1) return false;
          
          // Get timestamp (last part after last dash)
          const failedTimestampStr = failedKey.substring(lastDashIndex + 1);
          const failedTimestamp = parseInt(failedTimestampStr);
          
          // Get chatId and text (everything before last dash)
          const chatIdAndText = failedKey.substring(0, lastDashIndex);
          const firstDashIndex = chatIdAndText.indexOf('-');
          if (firstDashIndex === -1) return false;
          
          // Get chatId (first part)
          const failedChatId = chatIdAndText.substring(0, firstDashIndex);
          // Get text (everything after first dash)
          const failedText = chatIdAndText.substring(firstDashIndex + 1).toLowerCase();
          
          // Match if same chat, same text, and within 10 seconds
          const timeDiff = Math.abs(failedTimestamp - messageTimestamp);
          return (
            Number(failedChatId) === Number(currentChatId) &&
            failedText === messageText &&
            timeDiff < 10
          );
        });
        
        if (matchesFailed) {
          // This is a failed message coming from socket, ignore it
          console.warn('[Support] Ignoring failed message from socket:', message.text);
          return filtered;
        }
      }
      
      // Check if there's a current optimistic message that should be replaced
      if (currentOptimisticIdRef.current) {
        const optimisticIndex = filtered.findIndex((m) => m._uniqueId === currentOptimisticIdRef.current);
        if (optimisticIndex >= 0 && message.sender_role === 'student') {
          // Replace optimistic with real message
          currentOptimisticIdRef.current = null; // Clear tracking
          return filtered.map((m, idx) => {
            if (idx === optimisticIndex) {
              return { ...message, _uniqueId: undefined };
            }
            return m;
          });
        }
      }
      
      // New message from server/socket, add it
      const updated = [...filtered, message];
      return updated.sort((a, b) => {
        const dateA = new Date(a.created_at).getTime();
        const dateB = new Date(b.created_at).getTime();
        return dateA - dateB;
      });
    });

    // Mark as delivered/read if needed
    if (message.sender_role === 'admin' || message.is_auto_reply) {
      const socket = getSocket();
      if (socket && socket.connected) {
        socket.emit('support:mark-delivered', message.id);
        socket.emit('support:mark-read', message.id);
      }
    }
  }, []);

  const handleStatusUpdate = useCallback((data: any) => {
    setMessages((prev) =>
      prev.map((m) =>
        String(m.id) === String(data.message_id)
          ? {
              ...m,
              status: data.status,
              delivered_at: data.delivered_at || m.delivered_at,
              read_at: data.read_at || m.read_at,
            }
          : m
      )
    );
  }, []);

  const handleTyping = useCallback((data: any) => {
    if (data.is_typing) {
      setTyping({ isTyping: true, userName: data.user_name });
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      typingTimeoutRef.current = setTimeout(() => {
        setTyping({ isTyping: false });
      }, 3000);
    } else {
      setTyping({ isTyping: false });
    }
  }, []);

  const handleAdminViewing = useCallback(() => {
    setAdminViewing(true);
    setTimeout(() => setAdminViewing(false), 5000);
  }, []);

  const handleChatUpdate = useCallback((data: any) => {
    if (!mountedRef.current) return;
    const updatedChat = data?.conversation ?? data?.chat ?? data;
    if (updatedChat?.id) {
      setChat((prev) => {
        // Ensure prev is valid before merging
        if (!prev) {
          return updatedChat;
        }
        // Create a safe merge - exclude any properties that might cause issues
        const safeUpdate: any = {};
        Object.keys(updatedChat).forEach((key) => {
          // Skip messages array if it exists - we handle messages separately
          if (key !== 'messages' && key !== 'message') {
            safeUpdate[key] = updatedChat[key];
          }
        });
        return { ...prev, ...safeUpdate };
      });
    }
  }, []);

  // Polling fallback for messages (every 5 seconds if socket is disconnected)
  const startPolling = useCallback((chatId: number) => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
    }

    pollingIntervalRef.current = setInterval(async () => {
      if (!mountedRef.current) return;
      const socket = getSocket();
      // Only poll if socket is disconnected
      if (!socket || !socket.connected) {
        try {
          const newMessages = await getChatMessages(chatId, 50);
          // Validate newMessages is an array
          if (!Array.isArray(newMessages)) {
            console.warn('Polling: newMessages is not an array:', newMessages);
            return;
          }
          
          // Messages are already set in loadMessages, but we can check for new ones
          setMessages((prev) => {
            // Ensure prev is an array
            if (!Array.isArray(prev)) {
              return newMessages;
            }
            
            const prevIds = new Set(prev.map((m) => String(m.id)));
            const newOnes = newMessages.filter((m) => !prevIds.has(String(m.id)));
            if (newOnes.length > 0) {
              const updated = [...prev, ...newOnes];
              return updated.sort((a, b) => {
                const dateA = new Date(a.created_at).getTime();
                const dateB = new Date(b.created_at).getTime();
                return dateA - dateB;
              });
            }
            return prev;
          });
        } catch (error) {
          console.error('Polling error:', error);
        }
      }
    }, 5000);
  }, [loadMessages]);

  const stopPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
  }, []);

  // Initialize chat and socket
  useEffect(() => {
    let isMounted = true;
    let socketInstance: Socket | null = null;

    const initializeChat = async () => {
      try {
        // Load auth first
        const t = await loadAuth();
        if (!isMounted || !t) {
          console.warn('No token available, cannot load chat');
          setLoading(false);
          return;
        }

        // Load chat
        const chatData = await loadChat();
        if (!isMounted || !chatData) {
          console.warn('Failed to load chat data');
          setLoading(false);
          return;
        }

        // Load messages
        await loadMessages(chatData.id);
        if (!isMounted) return;

        // Start polling as fallback
        startPolling(chatData.id);

        // Connect socket
        socketInstance = connectSocket(t);

        // Set up socket event handlers (only once)
        if (!listenersSetupRef.current) {
          listenersSetupRef.current = true;

          socketInstance.on('connect', () => {
            console.log('Socket connected');
            if (!isMounted) return;
            setConnected(true);
            stopPolling(); // Stop polling when socket connects
            if (chatIdRef.current) {
              ensureJoinChat(socketInstance!, chatIdRef.current);
            }
            if (connectHandlerRef.current) {
              connectHandlerRef.current();
            }
          });

          socketInstance.on('disconnect', (reason) => {
            console.log('Socket disconnected:', reason);
            if (!isMounted) return;
            setConnected(false);
            joinedRef.current = false;
            // Start polling when socket disconnects
            if (chatIdRef.current) {
              startPolling(chatIdRef.current);
            }
          });

          socketInstance.on('connect_error', (error: any) => {
            // Handle session expired errors gracefully
            const errorMessage = error?.message || error?.toString() || '';
            const isSessionExpired = 
              errorMessage.includes('Session expired') ||
              errorMessage.includes('session expired') ||
              errorMessage.includes('Session expired or replaced') ||
              error?.data?.message?.includes('expired') ||
              error?.data?.message?.includes('انتهت');
            
            if (isSessionExpired) {
              // Session expired - use warn instead of error (not critical, will fallback to polling)
              console.warn('[Socket] Session expired, falling back to polling:', errorMessage);
            } else {
              // Other connection errors - log as warning (not critical)
              console.warn('[Socket] Connection error (will retry):', errorMessage);
            }
            
            if (!isMounted) return;
            setConnected(false);
            
            // Start polling on connection error (fallback mechanism)
            // This ensures chat continues working even if socket fails
            if (chatIdRef.current) {
              startPolling(chatIdRef.current);
            }
          });

          socketInstance.on('error', (error: any) => {
            // Handle different types of socket errors gracefully
            const errorMessage = error?.message || error?.toString() || '';
            const isSessionExpired = 
              errorMessage.includes('Session expired') ||
              errorMessage.includes('session expired') ||
              error?.data?.message?.includes('expired') ||
              error?.data?.message?.includes('انتهت');
            
            if (isSessionExpired) {
              // Session expired - use warn (not critical, polling will handle it)
              console.warn('[Socket] Session expired error:', errorMessage);
            } else if (error?.status === 'waiting_for_admin') {
              // Handle waiting_for_admin status
              console.warn('[Socket] Chat is waiting for admin, cannot send messages');
            } else {
              // Other errors - log as warning (not critical)
              console.warn('[Socket] Error (non-critical):', errorMessage);
            }
          });

          // Listen for messages
          socketInstance.on('message:receive', handleIncomingMessage);
          socketInstance.on('support:new-message', handleIncomingMessage);

          // Listen for status updates
          socketInstance.on('message:status-updated', handleStatusUpdate);

          // Listen for typing indicators
          socketInstance.on('support:user-typing', handleTyping);

          // Listen for admin viewing
          socketInstance.on('support:admin-viewing', handleAdminViewing);

          // Listen for chat updates
          socketInstance.on('conversation:update', handleChatUpdate);
          socketInstance.on('support:conversation-updated', handleChatUpdate);
        }

        // Join chat room if already connected
        if (socketInstance.connected) {
          ensureJoinChat(socketInstance, chatData.id);
          stopPolling();
        } else {
          // Wait for connection
          const onConnectOnce = () => {
            if (chatIdRef.current && isMounted) {
              ensureJoinChat(socketInstance!, chatIdRef.current);
              stopPolling();
            }
            socketInstance?.off('connect', onConnectOnce);
          };
          socketInstance.once('connect', onConnectOnce);
        }

        // Set up reconnect handler
        connectHandlerRef.current = () => {
          if (chatIdRef.current && socketInstance) {
            joinedRef.current = false;
            ensureJoinChat(socketInstance, chatIdRef.current);
            stopPolling();
          }
        };

        setLoading(false);
      } catch (error) {
        console.error('Failed to initialize chat:', error);
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initializeChat();

    return () => {
      isMounted = false;
      stopPolling();
      
      // Don't remove listeners if socket is shared (singleton)
      // Just reset the flag so they can be set up again if needed
      listenersSetupRef.current = false;

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
    };
  }, [loadAuth, loadChat, loadMessages, ensureJoinChat, handleIncomingMessage, handleStatusUpdate, handleTyping, handleAdminViewing, handleChatUpdate, startPolling, stopPolling]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      
      // COMPREHENSIVE DUPLICATE PREVENTION - Multiple layers of protection
      if (!trimmed) {
        console.warn('[SendMessage] Empty text, aborting');
        return;
      }
      
      if (sending || sendingMessageRef.current) {
        console.warn('[SendMessage] Already sending, aborting duplicate');
        return;
      }

      const currentChatId = chatIdRef.current;
      if (!currentChatId) {
        console.error('[SendMessage] No chat ID available');
        return;
      }

      // Check if chat status allows sending
      if (chat?.status === 'waiting_for_admin') {
        const error: any = new Error('Please wait for admin response. You cannot send messages while waiting for support team.');
        error.status = 'waiting_for_admin';
        throw error;
      }

      // Create unique key for this message to prevent duplicate sends
      // Use chatId + text + timestamp (rounded to seconds) to catch rapid duplicates
      const timestamp = Math.floor(Date.now() / 1000);
      const messageKey = `${currentChatId}-${trimmed}-${timestamp}`;
      
      if (sentMessagesRef.current.has(messageKey)) {
        console.warn('[SendMessage] Message already sent in this second, skipping duplicate');
        return;
      }
      
      // Add to sent messages BEFORE setting flags
      sentMessagesRef.current.add(messageKey);

      // Set ALL protection flags IMMEDIATELY and ATOMICALLY
      sendingMessageRef.current = true;
      setSending(true);

      // Optimistic add
      const tempId = `tmp-${Date.now()}-${Math.random()}`;
      currentOptimisticIdRef.current = tempId; // Track current optimistic message
      const optimistic: SupportMessage = {
        id: tempId as any,
        chat_id: currentChatId,
        sender_id: currentUserId ?? 0,
        sender_role: 'student',
        message_type: 'text',
        text: trimmed,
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
        sender_name: '',
        status: 'sent',
        _uniqueId: tempId,
      };

      setMessages((prev) => [...prev, optimistic]);
      waitingForBotReplyRef.current = true;

      // Add "waiting for bot reply" indicator
      const waitingMessageId = `waiting-${Date.now()}`;
      const waitingMessage: SupportMessage & { _isWaiting?: boolean } = {
        id: waitingMessageId as any,
        chat_id: currentChatId,
        sender_id: 0,
        sender_role: 'admin',
        message_type: 'text',
        text: null,
        media_url: null,
        media_type: null,
        media_name: null,
        media_size: null,
        duration: null,
        is_auto_reply: true,
        faq_id: null,
        delivered_at: null,
        read_at: null,
        created_at: new Date().toISOString(),
        sender_name: 'رد تلقائي',
        status: 'sent',
        _isWaiting: true, // Custom flag to identify waiting message
      };

      setMessages((prev) => [...prev, waitingMessage]);
      
      // Show bot typing indicator
      setTyping({ isTyping: true, userName: 'رد تلقائي' });

      try {
        // Use REST API directly (more reliable) - send ONLY ONCE
        const response = await sendTextMessage(trimmed, currentChatId);
        
        // SAFELY update messages - wrap in try-catch to prevent UI breakage
        try {
          // Remove waiting message immediately
          setMessages((prev) => {
            try {
              return prev.filter((m) => !(m as any)._isWaiting);
            } catch (e) {
              console.error('[SendMessage] Error filtering waiting messages:', e);
              return prev; // Return unchanged on error
            }
          });
          
          // Replace optimistic message with real one - SAFELY
          setMessages((prev) => {
            try {
              // Clear optimistic tracking
              currentOptimisticIdRef.current = null;
              
              // Remove waiting messages first
              const withoutWaiting = prev.filter((m) => !(m as any)._isWaiting);
              
              // Check if message already exists (from socket event)
              const realMessageId = String(response.message.id);
              const existingIndex = withoutWaiting.findIndex((m) => String(m.id) === realMessageId);
              
              if (existingIndex >= 0) {
                // Message already exists (from socket), just remove optimistic and waiting
                return withoutWaiting.map((m) => {
                  // Remove optimistic message
                  if (m._uniqueId === tempId) {
                    return null;
                  }
                  // Update existing message if needed
                  if (String(m.id) === realMessageId) {
                    return { ...response.message, _uniqueId: undefined };
                  }
                  return m;
                }).filter(Boolean) as SupportMessage[];
              }
              
              // Replace optimistic message with real one
              return withoutWaiting.map((m) => {
                if (m._uniqueId === tempId) {
                  return { ...response.message, _uniqueId: undefined };
                }
                return m;
              });
            } catch (e) {
              console.error('[SendMessage] Error updating messages:', e);
              return prev; // Return unchanged on error
            }
          });

          // Add bot reply if present - SAFELY
          if (response.bot_reply) {
            // Hide typing indicator immediately when bot reply arrives
            setTyping({ isTyping: false });
            waitingForBotReplyRef.current = false;
            
            setMessages((prev) => {
              try {
                // Remove waiting messages first
                const filtered = prev.filter((m) => !(m as any)._isWaiting);
                
                // Check if bot reply already exists (from socket event)
                const exists = filtered.some((m) => String(m.id) === String(response.bot_reply!.id));
                if (exists) return filtered;
                return [...filtered, response.bot_reply!];
              } catch (e) {
                console.error('[SendMessage] Error adding bot reply:', e);
                return prev; // Return unchanged on error
              }
            });
          }
          
          // CRITICAL: Mark the message as sent IMMEDIATELY to prevent socket duplicates
          // This must happen BEFORE any async operations that might allow socket events to arrive
          const realMessageId = String(response.message.id);
          sentMessagesRef.current.add(realMessageId);
          
          // Also add message key to prevent duplicates by content
          const realMessageKey = `${currentChatId}-${trimmed}-${Math.floor(Date.now() / 1000)}`;
          sentMessagesRef.current.add(realMessageKey);
          
          // Clean up old entries (keep last 100 to account for both IDs and keys)
          if (sentMessagesRef.current.size > 100) {
            const entries = Array.from(sentMessagesRef.current);
            sentMessagesRef.current.clear();
            entries.slice(-100).forEach(id => sentMessagesRef.current.add(id));
          }
        } catch (updateError) {
          // Log but don't throw - UI should continue working
          console.error('[SendMessage] Error updating UI state:', updateError);
        }

        // Don't emit via socket - REST API already handles it
        // Socket events will update messages in real-time via handleIncomingMessage
      } catch (error: any) {
        // SAFE ERROR HANDLING - Don't break UI on error
        const isSessionExpired = 
          error?.sessionExpired ||
          error?.response?.status === 401 ||
          error?.response?.data?.message?.includes('expired') ||
          error?.response?.data?.message?.includes('انتهت');
        
        if (isSessionExpired) {
          // Session expired - use warn (not critical, will be handled by auth check)
          console.warn('[SendMessage] Session expired, will be handled by auth check');
        } else {
          // Other errors - log as warning (not critical)
          console.warn('[SendMessage] Failed to send message (non-critical):', error?.message || error);
        }
        
        try {
          // Safely remove optimistic and waiting messages
          setMessages((prev) => {
            try {
              // Remove optimistic message and waiting messages
              const filtered = prev.filter((m) => {
                // Remove optimistic message by _uniqueId
                if (m._uniqueId === tempId) {
                  return false;
                }
                // Remove waiting messages
                if ((m as any)._isWaiting) {
                  return false;
                }
                return true;
              });
              
              // Also check if there's a message with the same text that was just added (in case socket added it)
              // This prevents duplicate messages from appearing after failed send
              const textToRemove = trimmed.toLowerCase().trim();
              return filtered.filter((m) => {
                // Don't remove if it's a real message (has real ID and not optimistic)
                if (!m._uniqueId && String(m.id).startsWith('tmp-') === false) {
                  return true; // Keep real messages
                }
                // Remove if it matches our failed message text and is from us
                if (m.sender_role === 'student' && m.text?.toLowerCase().trim() === textToRemove) {
                  // Only remove if it's the optimistic one or if it was added very recently
                  const messageTime = new Date(m.created_at).getTime();
                  const now = Date.now();
                  if (m._uniqueId === tempId || (now - messageTime < 2000)) {
                    return false; // Remove this message
                  }
                }
                return true;
              });
            } catch (e) {
              console.warn('[SendMessage] Error removing optimistic messages (non-critical):', e);
              return prev; // Return unchanged on error
            }
          });
          
          // Reset optimistic tracking
          currentOptimisticIdRef.current = null;
          
          waitingForBotReplyRef.current = false;
          setTyping({ isTyping: false });
          
          // Mark this message as failed to prevent socket from adding it later
          // Use same format as messageKey for consistency
          const failedTimestamp = Math.floor(Date.now() / 1000);
          const failedKey = `${currentChatId}-${trimmed}-${failedTimestamp}`;
          failedMessagesRef.current.add(failedKey);
          
          // Clean up old failed messages (keep last 20)
          if (failedMessagesRef.current.size > 20) {
            const entries = Array.from(failedMessagesRef.current);
            failedMessagesRef.current.clear();
            entries.slice(-20).forEach(key => failedMessagesRef.current.add(key));
          }
          
          // Remove from sent messages set to allow retry (only if it's not a permanent error)
          if (error?.response?.status !== 403 && error?.status !== 'waiting_for_admin' && !isSessionExpired) {
            sentMessagesRef.current.delete(messageKey);
          }
        } catch (cleanupError) {
          // Even cleanup failed, but don't break the app
          console.warn('[SendMessage] Error during cleanup (non-critical):', cleanupError);
        }
        
        // Re-throw error so UI can handle it (but UI won't break because we cleaned up state)
        if (error?.response?.status === 403 || error?.status === 'waiting_for_admin') {
          const waitingError: any = new Error(
            error?.response?.data?.message || 
            'Please wait for admin response. You cannot send messages while waiting for support team.'
          );
          waitingError.status = 'waiting_for_admin';
          throw waitingError;
        }
        
        // For session expired, throw a user-friendly error
        if (isSessionExpired) {
          const sessionError: any = new Error('انتهت صلاحية الجلسة. يرجى إعادة تسجيل الدخول.');
          sessionError.sessionExpired = true;
          throw sessionError;
        }
        
        // Re-throw original error
        throw error;
      } finally {
        // ALWAYS reset flags, even on error
        setSending(false);
        sendingMessageRef.current = false;
      }
    },
    [sending, currentUserId, chat] // sendTextMessage is stable API function, no need in deps
  );

  const sendMedia = useCallback(
    async (file: { uri: string; type: string; name: string }, text?: string) => {
      const currentChatId = chatIdRef.current;
      if (!currentChatId || sending) {
        console.warn('Cannot send media: no chat ID or already sending');
        return;
      }

      setSending(true);
      try {
        const response = await sendMediaMessage(file, text, currentChatId);
        setMessages((prev) => {
          if (prev.some((m) => String(m.id) === String(response.message.id))) return prev;
          const updated = [...prev, response.message];
          // Sort by created_at
          return updated.sort((a, b) => {
            const dateA = new Date(a.created_at).getTime();
            const dateB = new Date(b.created_at).getTime();
            return dateA - dateB;
          });
        });
      } catch (error: any) {
        console.error('Failed to send media:', error);
        throw error;
      } finally {
        setSending(false);
      }
    },
    [sending]
  );

  const sendAudio = useCallback(
    async (audio: { uri: string; type: string; name: string }, duration?: number) => {
      const currentChatId = chatIdRef.current;
      if (!currentChatId || sending) {
        console.warn('Cannot send audio: no chat ID or already sending');
        return;
      }

      setSending(true);
      try {
        const response = await sendAudioMessage(audio, duration, currentChatId);
        setMessages((prev) => {
          if (prev.some((m) => String(m.id) === String(response.message.id))) return prev;
          const updated = [...prev, response.message];
          // Sort by created_at
          return updated.sort((a, b) => {
            const dateA = new Date(a.created_at).getTime();
            const dateB = new Date(b.created_at).getTime();
            return dateA - dateB;
          });
        });
      } catch (error: any) {
        console.error('Failed to send audio:', error);
        throw error;
      } finally {
        setSending(false);
      }
    },
    [sending]
  );

  const sendTypingIndicator = useCallback((isTyping: boolean) => {
    const socket = getSocket();
    const currentChatId = chatIdRef.current;
    if (!socket || !socket.connected || !currentChatId) return;

    socket.emit('support:typing', {
      chat_id: currentChatId,
      is_typing: isTyping,
    });
  }, []);

  const isMine = useCallback(
    (message: SupportMessage) => {
      return message.sender_role === 'student' && Number(message.sender_id) === Number(currentUserId);
    },
    [currentUserId]
  );

  return {
    token,
    chat,
    messages,
    loading,
    sending,
    connected,
    typing,
    adminViewing,
    sendMessage,
    sendMedia,
    sendAudio,
    sendTypingIndicator,
    isMine,
    reload: () => {
      if (chatIdRef.current) {
        loadMessages(chatIdRef.current);
      }
    },
  };
}

