import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Universal storage utility that works on both web and native
 * Uses localStorage on web and AsyncStorage on native
 */
class UniversalStorage {
  private isWeb = Platform.OS === 'web';

  async getItem(key: string): Promise<string | null> {
    if (this.isWeb) {
      try {
        return localStorage.getItem(key);
      } catch (error) {
        console.error('Error getting item from localStorage:', error);
        return null;
      }
    } else {
      try {
        return await AsyncStorage.getItem(key);
      } catch (error) {
        console.error('Error getting item from AsyncStorage:', error);
        return null;
      }
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    // Ensure value is a string and clean it
    const cleanValue = String(value).trim();
    
    if (this.isWeb) {
      try {
        localStorage.setItem(key, cleanValue);
        // Verify it was saved
        const saved = localStorage.getItem(key);
        if (saved !== cleanValue) {
          throw new Error(`Failed to save ${key} to localStorage`);
        }
      } catch (error) {
        console.error(`[Storage] Error setting item '${key}' in localStorage:`, error);
        throw error;
      }
    } else {
      try {
        await AsyncStorage.setItem(key, cleanValue);
        // Verify it was saved
        const saved = await AsyncStorage.getItem(key);
        if (saved !== cleanValue) {
          throw new Error(`Failed to save ${key} to AsyncStorage`);
        }
      } catch (error) {
        console.error(`[Storage] Error setting item '${key}' in AsyncStorage:`, error);
        throw error;
      }
    }
  }

  async removeItem(key: string): Promise<void> {
    if (this.isWeb) {
      try {
        localStorage.removeItem(key);
      } catch (error) {
        console.error('Error removing item from localStorage:', error);
        throw error;
      }
    } else {
      try {
        await AsyncStorage.removeItem(key);
      } catch (error) {
        console.error('Error removing item from AsyncStorage:', error);
        throw error;
      }
    }
  }

  async multiRemove(keys: string[]): Promise<void> {
    if (this.isWeb) {
      try {
        keys.forEach(key => localStorage.removeItem(key));
      } catch (error) {
        console.error('Error removing items from localStorage:', error);
        throw error;
      }
    } else {
      try {
        await AsyncStorage.multiRemove(keys);
      } catch (error) {
        console.error('Error removing items from AsyncStorage:', error);
        throw error;
      }
    }
  }

  async getAllKeys(): Promise<string[]> {
    if (this.isWeb) {
      try {
        return Object.keys(localStorage);
      } catch (error) {
        console.error('Error getting keys from localStorage:', error);
        return [];
      }
    } else {
      try {
        return await AsyncStorage.getAllKeys();
      } catch (error) {
        console.error('Error getting keys from AsyncStorage:', error);
        return [];
      }
    }
  }

  async clear(): Promise<void> {
    if (this.isWeb) {
      try {
        localStorage.clear();
      } catch (error) {
        console.error('Error clearing localStorage:', error);
        throw error;
      }
    } else {
      try {
        await AsyncStorage.clear();
      } catch (error) {
        console.error('Error clearing AsyncStorage:', error);
        throw error;
      }
    }
  }
}

// Export a singleton instance
export const storage = new UniversalStorage();

// Export as default for convenience
export default storage;


