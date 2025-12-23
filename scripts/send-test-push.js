const axios = require('axios');
const fs = require('fs');
const path = require('path');

const USAGE = `
Usage:
  node scripts/send-test-push.js <ExpoPushToken> [title] [body] [route]

Example:
  node scripts/send-test-push.js ExponentPushToken[xxxxxxxxxxxxxx] "رسالة جديدة" "تم إضافة محاضرة جديدة" "/courses"
`;

const loadDefaultToken = () => {
  try {
    const filePath = path.resolve(__dirname, '../.expo-push-token');
    if (fs.existsSync(filePath)) {
      const token = fs.readFileSync(filePath, 'utf8').trim();
      if (token) {
        console.log('Using Expo push token from .expo-push-token file');
        return token;
      }
    }
  } catch (error) {
    console.warn('Failed to read .expo-push-token file:', error);
  }
  return null;
};

const [, , argToken, argTitle, argBody, argRoute] = process.argv;

const token = argToken || loadDefaultToken();
const title = argTitle || 'إشعار تجريبي';
const body = argBody || 'هذا إشعار تم إرساله من سكربت send-test-push';
const route = argRoute || '/(tabs)/index';

if (!token) {
  console.error('Expo push token is required.\n', USAGE);
  process.exit(1);
}

async function sendPushNotification() {
  try {
    const payload = {
      to: token,
      title,
      body,
      sound: 'default',
      priority: 'high',
      data: {
        route,
      },
    };

    const response = await axios.post('https://exp.host/--/api/v2/push/send', payload, {
      headers: {
        'Content-Type': 'application/json',
      },
    });

    console.log('Push notification response:', response.data);
  } catch (error) {
    console.error('Failed to send push notification:', error?.response?.data || error.message);
    process.exit(1);
  }
}

sendPushNotification();









