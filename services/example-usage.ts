// Example: How to use baseUrl in your services
import baseUrl from './api';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Example API service functions
export const userService = {
  // GET request example
  async getUserProfile() {
    try {
      const response = await baseUrl.get('/user/profile');
      return response.data;
    } catch (error: any) {
      if (error.sessionExpired) {
        // Handle session expired - navigate to login
        // You can use expo-router here: router.replace('/login')
        console.log('Session expired, redirecting to login...');
      }
      throw error;
    }
  },

  // POST request example
  async login(email: string, password: string) {
    try {
      const response = await baseUrl.post('/auth/login', {
        email,
        password,
      });
      
      // Save token to AsyncStorage
      if (response.data.token) {
        await AsyncStorage.setItem('token', response.data.token);
        await AsyncStorage.setItem('user', JSON.stringify(response.data.user));
      }
      
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // PUT request example
  async updateProfile(data: any) {
    try {
      const response = await baseUrl.put('/user/profile', data);
      return response.data;
    } catch (error: any) {
      if (error.sessionExpired) {
        console.log('Session expired, redirecting to login...');
      }
      throw error;
    }
  },

  // DELETE request example
  async deleteAccount() {
    try {
      const response = await baseUrl.delete('/user/account');
      return response.data;
    } catch (error: any) {
      if (error.sessionExpired) {
        console.log('Session expired, redirecting to login...');
      }
      throw error;
    }
  },
};

