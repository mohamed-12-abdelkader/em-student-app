// @ts-ignore
import storage from '@/utils/storage';
import axios from 'axios';

const baseUrl = axios.create({
  baseURL: 'http://192.168.1.19:8000/',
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
