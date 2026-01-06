import storage from '@/utils/storage';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as ScreenCapture from 'expo-screen-capture';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

export default function VideoWebView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const videoId = id;
  const [url, setUrl] = useState<string>('');

  // Prevent screenshots and screen recording when screen is focused
  useFocusEffect(
    useCallback(() => {
      // Enable screen capture prevention when entering the screen
      ScreenCapture.preventScreenCaptureAsync().catch((error) => {
        console.error('Error preventing screen capture:', error);
      });

      // Cleanup: allow screen capture when leaving the screen
      return () => {
        ScreenCapture.allowScreenCaptureAsync().catch((error) => {
          console.error('Error allowing screen capture:', error);
        });
      };
    }, [])
  );

  useEffect(() => {
    const loadToken = async () => {
      try {
        const storedToken = await storage.getItem('token');
        if (storedToken) {
          // Clean token (remove any whitespace or quotes)
          const cleanToken = storedToken.trim().replace(/^["']|["']$/g, '');
          
          // Build URL with token
          const videoUrl = `https://e-monline.online/video/${videoId}/${cleanToken}`;
          setUrl(videoUrl);
        } else {
          // Build URL without token if not available
          const videoUrl = `https://e-monline.online/video/${videoId}`;
          setUrl(videoUrl);
        }
      } catch (error) {
        console.error('Error loading token:', error);
        // Build URL without token on error
        const videoUrl = `https://e-monline.online/video/${videoId}`;
        setUrl(videoUrl);
      }
    };

    loadToken();
  }, [videoId]);

  // Don't render WebView until URL is ready
  if (!url) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1E88E5" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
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
});

