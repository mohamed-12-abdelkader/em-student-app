// @ts-ignore
import storage from '@/utils/storage';
import axios from 'axios';

const baseUrl = axios.create({
  baseURL: 'http://192.168.1.29:8000/',
  timeout: 10000, // 10 seconds timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add token to requests
baseUrl.interceptors.request.use(
  async (config: any) => {
    try {
      const token = await storage.getItem('token');
      if (token) {
        // Clean token (remove any whitespace or quotes)
        const cleanToken = token.trim().replace(/^["']|["']$/g, '');
        if (cleanToken && config.headers) {
          config.headers.Authorization = `Bearer ${cleanToken}`;
        } else {
          console.warn('[API] Token is empty after cleaning');
        }
      } else {
        console.warn('[API] No token found in storage for request:', config.url);
      }

      // Handle FormData for multipart/form-data requests
      // In React Native, FormData might not be recognized as instanceof FormData
      // So we check for the append method which is unique to FormData
      const isFormData = config.data instanceof FormData ||
        (config.data && typeof config.data.append === 'function');

      if (isFormData) {
        // For FormData, axios should set Content-Type automatically with boundary
        // However, in React Native, we may need to explicitly set it
        // So we only remove it if it's not already set to multipart/form-data
        if (config.headers) {
          const contentType = config.headers['Content-Type'] || config.headers['content-type'];
          // If Content-Type is explicitly set to multipart/form-data, keep it
          // Otherwise, remove it to let axios set it with boundary
          if (contentType && contentType !== 'multipart/form-data') {
            delete config.headers['Content-Type'];
            delete config.headers['content-type'];
          }
          // If not set at all, axios will set it automatically
          // But in React Native, we might need to set it explicitly
          if (!contentType) {
            // Don't set it here - let axios handle it or let the request set it
          }
        }
      } else {
        // For non-FormData requests, ensure Content-Type is set to application/json if not specified
        if (config.headers && !config.headers['Content-Type'] && !config.headers['content-type']) {
          // Only set if not already set in request config
          if (!config.headers.common || !config.headers.common['Content-Type']) {
            config.headers['Content-Type'] = 'application/json';
          }
        }
      }
    } catch (error) {
      console.error('[API] Error getting token from storage:', error);
    }
    return config;
  },
  (error: any) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token expiration globally
baseUrl.interceptors.response.use(
  (response: any) => {
    // If the request succeeds, return the response
    return response;
  },
  async (error: any) => {
    // Handle 401 Unauthorized errors (token expired)
    if (error.response && error.response.status === 401) {
      const apiMessage = error?.response?.data?.message;

      // Check if it's a session expired error
      if (
        apiMessage === 'Session expired or replaced' ||
        apiMessage?.includes('expired') ||
        apiMessage?.includes('انتهت') ||
        apiMessage?.includes('غير صالح')
      ) {
        // Clear local storage
        try {
          await storage.multiRemove(['user', 'token', 'examAnswers', 'examTimeLeft']);
        } catch (e) {
          console.error('Error clearing AsyncStorage:', e);
        }

        // Store the error message in the error response so components can handle it
        error.sessionExpired = true;

        // Note: Navigation should be handled in the component that catches this error
        // This allows for better control and avoids circular dependencies
      }
    }

    // Return the error so components can still handle it
    return Promise.reject(error);
  }
);

export default baseUrl;
