import baseUrl from './api';

export interface SupportChat {
  id: number;
  student_id: number;
  admin_id: number | null;
  status: 'active' | 'pending' | 'resolved' | 'closed';
  needs_human_support: boolean;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export interface SupportMessage {
  id: number;
  chat_id: number;
  sender_type: 'student' | 'ai' | 'admin';
  sender_id: number | null;
  message_type: 'text' | 'image' | 'audio' | 'file';
  text?: string;
  media_url?: string;
  media_type?: string;
  media_name?: string;
  media_size?: number;
  duration?: number;
  knowledge_base_id?: number | null;
  delivered_at?: string | null;
  read_at?: string | null;
  created_at: string;
  sender_name?: string;
  // Legacy support for backward compatibility
  sender_role?: 'student' | 'admin';
  is_auto_reply?: boolean;
  status?: 'sent' | 'delivered' | 'read';
}

export interface SendMessageResponse {
  message: SupportMessage;
  ai_response?: SupportMessage | null;
  // Legacy support
  auto_reply?: SupportMessage;
}

// Get student's support chat
export const getSupportChat = async (): Promise<SupportChat> => {
  const response = await baseUrl.get('/api/chatbot/chat');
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
  const response = await baseUrl.get(`/api/chatbot/chats/${chatId}/messages`, { params });
  return response.data.messages || [];
};

// Send text message
export const sendTextMessage = async (text: string): Promise<SendMessageResponse> => {
  const response = await baseUrl.post('/api/chatbot/messages', { text });
  // Map ai_response to auto_reply for backward compatibility
  const data = response.data;
  if (data.ai_response && !data.auto_reply) {
    data.auto_reply = data.ai_response;
  }
  return data;
};

// Send media (image/file)
// Note: Media endpoints may need to be updated based on actual API implementation
export const sendMediaMessage = async (
  file: { uri: string; type: string; name: string },
  text?: string
): Promise<{ message: SupportMessage }> => {
  const formData = new FormData();
  formData.append('file', {
    uri: file.uri,
    type: file.type,
    name: file.name,
  } as any);
  if (text) {
    formData.append('text', text);
  }
  // Using chatbot endpoint if available, otherwise fallback to support
  const endpoint = '/api/chatbot/messages/media';
  try {
    const response = await baseUrl.post(endpoint, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  } catch (error: any) {
    // Fallback to old endpoint if new one doesn't exist
    if (error?.response?.status === 404) {
      const response = await baseUrl.post('/api/support/messages/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    }
    throw error;
  }
};

// Send audio message
// Note: Audio endpoints may need to be updated based on actual API implementation
export const sendAudioMessage = async (
  audio: { uri: string; type: string; name: string },
  duration?: number
): Promise<{ message: SupportMessage }> => {
  const formData = new FormData();
  formData.append('audio', {
    uri: audio.uri,
    type: audio.type,
    name: audio.name,
  } as any);
  if (duration) {
    formData.append('duration', String(duration));
  }
  // Using chatbot endpoint if available, otherwise fallback to support
  const endpoint = '/api/chatbot/messages/audio';
  try {
    const response = await baseUrl.post(endpoint, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  } catch (error: any) {
    // Fallback to old endpoint if new one doesn't exist
    if (error?.response?.status === 404) {
      const response = await baseUrl.post('/api/support/messages/audio', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    }
    throw error;
  }
};

// Get unread count
// Note: This endpoint may need to be updated or removed if not available in chatbot API
export const getUnreadCount = async (): Promise<number> => {
  try {
    const response = await baseUrl.get('/api/chatbot/unread-count');
    return response.data.unread_count || 0;
  } catch (error: any) {
    // Fallback to old endpoint
    if (error?.response?.status === 404) {
      const response = await baseUrl.get('/api/support/unread-count');
      return response.data.unread_count || 0;
    }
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
// Note: This endpoint may need to be updated or removed if not available in chatbot API
export const getFAQs = async (): Promise<FAQ[]> => {
  try {
    const response = await baseUrl.get('/api/chatbot/faq');
    return response.data.faqs || [];
  } catch (error: any) {
    // Fallback to old endpoint
    if (error?.response?.status === 404) {
      const response = await baseUrl.get('/api/support/faq');
      return response.data.faqs || [];
    }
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

