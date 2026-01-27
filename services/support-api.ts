import baseUrl from './api';

export interface SupportChat {
  id: number;
  student_id: number;
  admin_id: number | null;
  status: 'open' | 'bot_handling' | 'waiting_for_admin' | 'admin_handling' | 'resolved' | 'closed';
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
  current_intent?: string | null;
  bot_attempts?: number;
  escalation_reason?: string | null;
  escalated_at?: string | null;
  student_name?: string;
  student_email?: string;
  student_avatar?: string;
  unread_count?: number;
}

export interface ChatListResponse {
  chats: SupportChat[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    has_more: boolean;
  };
}

export interface SupportMessage {
  id: number;
  chat_id: number;
  sender_id: number;
  sender_role: 'student' | 'admin';
  message_type: 'text' | 'image' | 'file' | 'audio' | 'auto_reply';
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
  created_at: string;
  sender_name: string;
  status: 'sent' | 'delivered' | 'read';
  // Client-side fields
  _timestamp?: number;
  _uniqueId?: string;
}

export interface SendMessageResponse {
  message: SupportMessage;
  bot_reply?: SupportMessage | null;
}

// Get student's support chat
export const getSupportChat = async (): Promise<SupportChat> => {
  const response = await baseUrl.get('/api/support/chat');
  return response.data.chat;
};

// Get messages for a chat
export const getChatMessages = async (
  chatId: number,
  limit: number = 50,
  before?: string
): Promise<SupportMessage[]> => {
  const params: any = { limit };
  if (before) params.before = before;
  const response = await baseUrl.get(`/api/support/chats/${chatId}/messages`, { params });
  return response.data.messages || [];
};

// Send text message
export const sendTextMessage = async (text: string, chatId?: number): Promise<SendMessageResponse> => {
  const payload: any = { text };
  if (chatId) payload.chat_id = chatId;
  const response = await baseUrl.post('/api/support/messages', payload);
  return response.data;
};

// Send media (image/file)
export const sendMediaMessage = async (
  file: { uri: string; type: string; name: string },
  text?: string,
  chatId?: number
): Promise<{ message: SupportMessage }> => {
  // Validate file object
  if (!file || !file.uri) {
    throw new Error('File object is required with uri property');
  }

  const formData = new FormData();

  // Append file - React Native FormData format
  formData.append('file', {
    uri: file.uri,
    type: file.type || 'image/jpeg',
    name: file.name || `file-${Date.now()}.jpg`,
  } as any);

  if (text) {
    formData.append('text', text);
  }
  if (chatId) {
    formData.append('chat_id', String(chatId));
  }

  // Axios will automatically set Content-Type with boundary for FormData
  const response = await baseUrl.post('/api/support/messages/media', formData);
  return response.data;
};

// Send audio message
export const sendAudioMessage = async (
  audio: { uri: string; type: string; name: string },
  duration?: number,
  chatId?: number
): Promise<{ message: SupportMessage }> => {
  // Validate audio object
  if (!audio || !audio.uri) {
    throw new Error('Audio object is required with uri property');
  }

  const formData = new FormData();

  // Append audio - React Native FormData format
  formData.append('audio', {
    uri: audio.uri,
    type: audio.type || 'audio/m4a',
    name: audio.name || `audio-${Date.now()}.m4a`,
  } as any);

  if (duration) {
    formData.append('duration', String(duration));
  }
  if (chatId) {
    formData.append('chat_id', String(chatId));
  }

  // Axios will automatically set Content-Type with boundary for FormData
  const response = await baseUrl.post('/api/support/messages/audio', formData);
  return response.data;
};

// Get unread count
export const getUnreadCount = async (): Promise<number> => {
  try {
    const response = await baseUrl.get('/api/support/unread-count');
    return response.data.unread_count || 0;
  } catch (error: any) {
    return 0;
  }
};

// FAQ interface
export interface FAQ {
  id: number;
  question: string;
  answer: string;
  priority: number;
}

// Get FAQs
export const getFAQs = async (): Promise<FAQ[]> => {
  try {
    const response = await baseUrl.get('/api/support/faq');
    return response.data.faqs || [];
  } catch (error: any) {
    return [];
  }
};

// Test FAQ match (for debugging)
export interface TestMatchResponse {
  question: string;
  matched: boolean;
  faq?: {
    id: number;
    question: string;
    answer: string;
    keywords?: string[];
    is_active: boolean;
    priority: number;
  };
  flow_start?: {
    would_start: boolean;
    faq_id: number;
    answer: string;
    confirmation_question?: string;
    alternative_answers?: string[];
    closing_message?: string;
    max_attempts: number;
  };
  expected_response?: {
    step_1: {
      message: string;
      type: string;
      sender: string;
    };
    step_2: {
      message: string;
      type: string;
      sender: string;
      delay: string;
    };
  };
}

export const testFAQMatch = async (question: string): Promise<TestMatchResponse> => {
  const response = await baseUrl.post('/api/support/faq/test-match', { question });
  return response.data;
};

// Admin API Functions

// Get all chats (for admins)
export const getAdminChats = async (
  status?: 'bot_handling' | 'waiting_for_admin' | 'admin_handling' | 'closed' | 'resolved',
  limit: number = 50,
  offset: number = 0
): Promise<ChatListResponse> => {
  const params: any = { limit, offset };
  if (status) params.status = status;
  const response = await baseUrl.get('/api/support/chats', { params });
  return response.data;
};

// Get chat by ID (for admins)
// Note: This endpoint may not exist. Use getAdminChats() and filter by chatId instead.
export const getAdminChat = async (chatId: number): Promise<SupportChat> => {
  // Try to get from chats list first
  const response = await baseUrl.get('/api/support/chats', { params: { limit: 1000 } });
  const chats = response.data.chats || [];
  const chat = chats.find((c: SupportChat) => c.id === chatId);
  if (chat) {
    return chat;
  }
  throw new Error(`Chat with id ${chatId} not found`);
};

// Send message as admin
export const sendAdminMessage = async (chatId: number, text: string): Promise<{ message: SupportMessage }> => {
  const response = await baseUrl.post('/api/support/messages', {
    text,
    chat_id: chatId,
  }, {
    headers: {
      'Content-Type': 'application/json',
    },
  });
  return response.data;
};

// Update chat status
export const updateChatStatus = async (
  chatId: number,
  status: 'open' | 'bot_handling' | 'waiting_for_admin' | 'admin_handling' | 'closed' | 'resolved'
): Promise<void> => {
  await baseUrl.patch(`/api/support/chats/${chatId}/status`, { status });
  // Response is: { "message": "Chat status updated" }
  // Caller should reload chats list to get updated data
};

// Assign admin to chat
export const assignAdminToChat = async (chatId: number): Promise<void> => {
  const response = await baseUrl.post(`/api/support/chats/${chatId}/assign`);
  // Response is: { "message": "Admin assigned to chat" }
  // We don't return chat here, caller should fetch it separately
  return;
};

