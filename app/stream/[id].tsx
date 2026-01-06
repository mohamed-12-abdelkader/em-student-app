import storage from '@/utils/storage';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as ScreenCapture from 'expo-screen-capture';
import * as ScreenOrientation from 'expo-screen-orientation';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView } from 'react-native-webview';

export const options = {
  headerShown: false,
};

export default function StreamWebView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const streamId = id;
  const [url, setUrl] = useState<string>('');
  const [isLandscape, setIsLandscape] = useState(false);

  // Prevent screenshots and screen recording when screen is focused
  useFocusEffect(
    useCallback(() => {
      ScreenCapture.preventScreenCaptureAsync().catch((error) => {
        console.error('Error preventing screen capture:', error);
      });

      return () => {
        ScreenCapture.allowScreenCaptureAsync().catch((error) => {
          console.error('Error allowing screen capture:', error);
        });
      };
    }, [])
  );

  useEffect(() => {
    const buildUrl = async () => {
      if (!streamId) {
        Alert.alert('خطأ', 'معرّف البث غير متوفر');
        return;
      }

      try {
        const storedToken = await storage.getItem('token');
        let cleanToken = '';
        if (storedToken) {
          cleanToken = storedToken.trim().replace(/^\"|\"$/g, '').replace(/^\'|\'$/g, '');
        }

        // Base stream URL (matching existing usage)
        const base = 'https://stream.e-monline.online/stream';
        const built = cleanToken ? `${base}/${streamId}?t=${cleanToken}` : `${base}/${streamId}`;
        setUrl(built);
      } catch (err) {
        console.error('Error building stream url:', err);
        setUrl(`https://stream.e-monline.online/stream/${streamId}`);
      }
    };

    buildUrl();
  }, [streamId]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const o = await ScreenOrientation.getOrientationAsync();
        if (!mounted) return;
        setIsLandscape(
          o === ScreenOrientation.Orientation.LANDSCAPE_LEFT || o === ScreenOrientation.Orientation.LANDSCAPE_RIGHT
        );
      } catch (e) {
        // ignore
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const toggleOrientation = async () => {
    try {
      if (!isLandscape) {
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
        setIsLandscape(true);
      } else {
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
        setIsLandscape(false);
      }
    } catch (err) {
      console.warn('Orientation lock error', err);
    }
  };

  // Ensure we restore portrait on unmount
  useEffect(() => {
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);

  if (!url) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1E88E5" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.rotateButton} onPress={toggleOrientation} accessibilityLabel="Toggle orientation">
        <Text style={styles.rotateButtonText}>{isLandscape ? 'عمودي' : 'أفقي'}</Text>
      </TouchableOpacity>
      <WebView
        source={{ uri: url }}
        style={styles.webview}
        startInLoadingState={true}
        renderLoading={() => (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#1E88E5" />
          </View>
        )}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        allowsFullscreenVideo={true}
        mediaPlaybackRequiresUserAction={false}
        onError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          console.warn('WebView error: ', nativeEvent);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  webview: {
    flex: 1,
  },
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000000',
  },
  rotateButton: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  rotateButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
