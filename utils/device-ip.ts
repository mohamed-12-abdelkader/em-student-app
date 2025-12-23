/**
 * Utility function to get unique device identifier
 * Returns a unique identifier for the device that persists across app sessions
 */

import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const DEVICE_ID_KEY = '@device_unique_id';

/**
 * Generate a simple UUID-like string
 */
const generateUUID = (): string => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

/**
 * Get unique device identifier
 * Priority:
 * 1. expo-constants installationId (unique per app installation)
 * 2. Stored device ID in AsyncStorage (persistent across sessions)
 * 3. Generate new UUID and store it
 */
export const getDeviceIP = async (): Promise<string | null> => {
  try {
    // First, try to get installationId from expo-constants
    // This is unique per app installation on the device
    if (Constants.installationId) {
      return Constants.installationId;
    }

    // If installationId is not available, check AsyncStorage for stored device ID
    const storedDeviceId = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (storedDeviceId) {
      return storedDeviceId;
    }

    // If no stored ID exists, generate a new UUID and store it
    const newDeviceId = generateUUID();
    await AsyncStorage.setItem(DEVICE_ID_KEY, newDeviceId);
    return newDeviceId;
  } catch (error) {
    console.error('Error getting device identifier:', error);
    
    // Fallback: try to use installationId directly without storage
    try {
      if (Constants.installationId) {
        return Constants.installationId;
      }
    } catch (e) {
      console.error('Error getting installationId:', e);
    }
    
    return null;
  }
};

