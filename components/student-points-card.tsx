import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface UserProfile {
  id: number;
  name?: string;
  username?: string;
  code?: string | number;
  student_code?: string | number;
  avatar?: string | null;
  student_avatar?: string | null;
  points?: number;
}

export function StudentPointsCard() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Fetch updated user data from API
  const fetchUserData = useCallback(async () => {
    try {
      const token = await storage.getItem('token');
      if (!token) {
        // Fallback to local storage if no token
        const storedUser = await storage.getItem('user');
        if (storedUser) {
          setUser(JSON.parse(storedUser));
        }
        setLoading(false);
        return;
      }

      const response = await baseUrl.get<UserProfile>('api/student/me', {
        headers: { Authorization: `Bearer ${token}` },
      });

      setUser(response.data);
      // Update local storage to keep it in sync
      await storage.setItem('user', JSON.stringify(response.data));
    } catch (err) {
      console.warn('Error fetching user info:', err);
      // Fallback to local storage on error
      const storedUser = await storage.getItem('user');
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  const handlePickAvatar = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('تنبيه', 'يجب منح إذن الوصول للصور لتغيير الصورة الشخصية.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        allowsEditing: true,
        aspect: [1, 1],
      });

      if (result.canceled || !result.assets?.length) return;

      await uploadAvatar(result.assets[0].uri);

    } catch (err) {
      console.error('Error picking avatar:', err);
      Alert.alert('خطأ', 'حدث خطأ أثناء اختيار الصورة');
    }
  };

  const uploadAvatar = async (uri: string) => {
    try {
      setUploading(true);
      const token = await storage.getItem('token');
      if (!token) return;

      const formData = new FormData();
      const filename = uri.split('/').pop() ?? 'avatar.jpg';
      formData.append('avatar', {
        uri,
        type: 'image/jpeg',
        name: filename,
      } as any);

      const response = await baseUrl.put<UserProfile>('api/user/me', formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      });

      setUser(response.data);
      await storage.setItem('user', JSON.stringify(response.data));
      Alert.alert('نجاح', 'تم تحديث الصورة الشخصية بنجاح');

    } catch (err: any) {
      console.error('Error uploading avatar:', err);
      Alert.alert('خطأ', 'فشل في تحديث الصورة الشخصية');
    } finally {
      setUploading(false);
    }
  };

  const studentName = user?.name || user?.username || 'الطالب';
  const studentCode = user?.student_code || user?.code || user?.id || '---';
  const avatarUrl = user?.avatar || user?.student_avatar;
  const points = user?.points || 0;

  return (
    <View style={styles.wrapper}>
      <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <View style={styles.avatarContainer}>
              <TouchableOpacity
                onPress={handlePickAvatar}
                disabled={uploading}
                activeOpacity={0.7}
              >
                {uploading ? (
                  <View style={[styles.avatarPlaceholder, { backgroundColor: colors.primary + '10' }]}>
                    <ActivityIndicator size="small" color={colors.primary} />
                  </View>
                ) : avatarUrl ? (
                  <Image
                    source={{ uri: avatarUrl }}
                    style={styles.avatar}
                    contentFit="cover"
                  />
                ) : (
                  <View style={[styles.avatarPlaceholder, { backgroundColor: colors.primary + '20' }]}>
                    <MaterialIcons name="person" size={20} color={colors.primary} />
                  </View>
                )}

                {/* Edit Badge */}
                <View style={[styles.editBadge, { backgroundColor: colors.primary }]}>
                  <MaterialIcons name="camera-alt" size={10} color="white" />
                </View>
              </TouchableOpacity>
            </View>
            <View>
              <Text style={[styles.welcomeText, { color: colors.text }]}>مرحباً {studentName}!</Text>
              <View style={[styles.pointsBadge, { backgroundColor: colors.primary + '15' }]}>
                <MaterialIcons name="stars" size={14} color={colors.primary} />
                <Text style={[styles.pointsText, { color: colors.primary }]}>النقاط: {points}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Footer */}
        <View style={[styles.footer, { borderTopColor: colors.cardBorder }]}>
          <View style={styles.footerContent}>
            <MaterialIcons name="badge" size={16} color={colors.primary} />
            <View style={[styles.codeContainer, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EFF6FF', borderColor: colorScheme === 'dark' ? colors.cardBorder : '#DBEAFE' }]}>
              <Text style={[styles.codeText, { color: colors.primary }]}>{studentCode}</Text>
            </View>
            <Text style={[styles.footerLabel, { color: colors.secondary }]}>كود الطالب:</Text>

          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    paddingHorizontal: 20,
    marginTop: -8,
    marginBottom: 12,
  },
  card: {
    borderRadius: 12,
    padding: 12,
    shadowColor: '#3B82F6',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
    borderWidth: 1,
  },
  header: {
    marginBottom: 8,
  },
  headerContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6, direction: 'ltr'
  },
  welcomeText: {
    fontSize: 15,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  footer: {
    paddingTop: 8,
    borderTopWidth: 1,
    marginTop: 8,
  },
  footerContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  footerLabel: {
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  avatarContainer: {
    marginRight: 0,
    marginLeft: 4,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#3B82F6',
  },
  avatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  pointsBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 4,
    marginTop: 2,
    alignSelf: 'flex-start',
  },
  pointsText: {
    fontSize: 12,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  codeContainer: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  codeText: {
    fontSize: 13,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  editBadge: {
    position: 'absolute',
    bottom: 0,
    right: -2,
    backgroundColor: '#3B82F6',
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'white',
    zIndex: 10,
  },
});
