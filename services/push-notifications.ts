import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import baseUrl from './api';

const EXPO_PUSH_TOKEN_KEY = 'expo-push-token';
const LAST_SYNC_SIGNATURE_KEY = 'last-push-token-signature';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldShowAlert: true,
    shouldSetBadge: false,
  }),
});

const getProjectId = () => {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ||
    Constants.expoConfig?.extra?.easProjectId ||
    Constants.easConfig?.projectId
  );
};

const ensureAndroidChannelAsync = async () => {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'التنبيهات العامة',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#FF231F7C',
  });
};

const isExpoGoEnvironment = () => {
  return Constants?.appOwnership === 'expo' || Constants?.executionEnvironment === 'storeClient';
};

export const registerForPushNotificationsAsync = async (): Promise<string | null> => {
  try {
    if (isExpoGoEnvironment()) {
      console.info(
        'Push notifications are not available inside Expo Go. Install a development build or standalone app to enable them.'
      );
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const permissionResult = await Notifications.requestPermissionsAsync();
      finalStatus = permissionResult.status;
    }

    if (finalStatus !== 'granted') {
      console.warn('Push notification permission was not granted');
      return null;
    }

    const projectId = getProjectId();
    if (!projectId) {
      console.warn('Missing EAS project ID. Push notifications require a valid projectId.');
      return null;
    }

    await ensureAndroidChannelAsync();

    const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenResult.data;
    console.log('Expo push token registered:', token);
    await AsyncStorage.setItem(EXPO_PUSH_TOKEN_KEY, token);
    return token;
  } catch (error) {
    if (error?.message?.includes('MISSING_INSTANCEID_SERVICE')) {
      console.warn(
        'Google Play services are missing or out of date on this device. Push notifications require Play Services / a real device.'
      );
      return null;
    }
    console.error('Error registering for push notifications:', error);
    return null;
  }
};

export const syncPushTokenWithServer = async () => {
  try {
    if (isExpoGoEnvironment()) {
      return;
    }

    const [userString, storedToken] = await Promise.all([
      AsyncStorage.getItem('user'),
      AsyncStorage.getItem(EXPO_PUSH_TOKEN_KEY),
    ]);

    if (!userString) {
      return;
    }

    const user = JSON.parse(userString);
    if (!user?.id) {
      return;
    }

    let token = storedToken;
    if (!token) {
      token = await registerForPushNotificationsAsync();
    }

    if (!token) {
      return;
    }

    const signature = `${user.id}:${token}`;
    const lastSignature = await AsyncStorage.getItem(LAST_SYNC_SIGNATURE_KEY);
    if (lastSignature === signature) {
      return;
    }

    await baseUrl.post('api/notifications/register-token', {
      expo_push_token: token,
      device_platform: Platform.OS,
    });

    await AsyncStorage.setItem(LAST_SYNC_SIGNATURE_KEY, signature);
  } catch (error) {
    console.error('Failed to sync push token with server:', error);
  }
};

