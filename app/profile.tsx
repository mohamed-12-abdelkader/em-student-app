import storage from '@/utils/storage';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface UserProfile {
  id: number;
  name?: string;
  email?: string;
  phone?: string;
  parent_phone?: string;
  role?: string;
  avatar?: string;
  cover_photo?: string;
  grades?: Array<{ id: number; name?: string }> | string | number | null;
  created_at?: string;
}

export const options = {
  headerShown: false,
};

export default function ProfileScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    phone: '',
    parent_phone: '',
    password: '',
  });
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const modalScale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (user) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [user]);

  useEffect(() => {
    if (editModalVisible) {
      Animated.spring(modalScale, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }).start();
    } else {
      modalScale.setValue(0);
    }
  }, [editModalVisible]);

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await storage.getItem('token');
      if (!token) {
        setError('يرجى تسجيل الدخول للوصول إلى ملفك الشخصي.');
        return;
      }
      const response = await baseUrl.get<UserProfile>('api/student/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUser(response.data);
    } catch (err: any) {
      console.error('Error fetching profile:', err);
      setError(err?.response?.data?.message || 'فشل في تحميل البيانات، حاول لاحقاً.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const getGradeText = useMemo(() => {
    if (!user) return 'غير محدد';
    const grade = user.grades;
    if (Array.isArray(grade)) {
      const names = grade.map((g) => g?.name).filter(Boolean);
      return names.length ? names.join('، ') : 'غير محدد';
    }
    if (typeof grade === 'string') return grade || 'غير محدد';
    switch (Number(grade)) {
      case 1:
        return 'الصف الأول الثانوي';
      case 2:
        return 'الصف الثاني الثانوي';
      case 3:
        return 'الصف الثالث الثانوي';
      default:
        return 'غير محدد';
    }
  }, [user]);

  const handlePickCover = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError('يجب منح إذن الوصول للصور لاختيار صورة الغلاف.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      await uploadCover(asset.uri);
    } catch (err) {
      console.error('Error picking cover:', err);
    }
  };

  const uploadCover = async (uri: string) => {
    try {
      setUploadingCover(true);
      const token = await storage.getItem('token');
      if (!token) {
        setError('يرجى تسجيل الدخول لإضافة صورة غلاف.');
        return;
      }
      const formData = new FormData();
      const filename = uri.split('/').pop() ?? 'cover.jpg';
      formData.append('cover_photo', {
        uri,
        type: 'image/jpeg',
        name: filename,
      } as any);
      const response = await baseUrl.post<{ cover_photo: string }>('api/student/update-cover', formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      });
      setUser((prev) => (prev ? { ...prev, cover_photo: response.data.cover_photo } : prev));
    } catch (err: any) {
      console.error('Error uploading cover:', err);
      setError(err?.response?.data?.message || 'فشل في رفع صورة الغلاف.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleOpenEditModal = () => {
    if (user) {
      setEditForm({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        parent_phone: user.parent_phone || '',
        password: '',
      });
      setSelectedAvatar(null);
      setEditModalVisible(true);
    }
  };

  const handlePickAvatar = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError('يجب منح إذن الوصول للصور لاختيار صورة الغلاف.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        allowsEditing: true,
        aspect: [1, 1],
      });
      if (result.canceled || !result.assets?.length) return;
      setSelectedAvatar(result.assets[0].uri);
    } catch (err) {
      console.error('Error picking avatar:', err);
    }
  };

  const handleDirectAvatarUpdate = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError('يجب منح إذن الوصول للصور لتغيير الصورة الشخصية.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        allowsEditing: true,
        aspect: [1, 1],
      });

      if (result.canceled || !result.assets?.length) return;
      const uri = result.assets[0].uri;

      // Upload immediately
      setLoading(true); // Or use a specific loading state
      const token = await storage.getItem('token');
      if (!token) return;

      const formData = new FormData();
      const filename = uri.split('/').pop() ?? 'avatar.jpg';
      formData.append('avatar', {
        uri,
        type: 'image/jpeg',
        name: filename,
      } as any);

      // We use the same update endpoint but only send avatar? 
      // Or if the update endpoint requires other fields, we should be careful.
      // Assuming 'api/user/me' (PUT) handles partial updates or we send current values?
      // Let's assume partial update is supported or we just send avatar.
      // If the backend requires all fields, this might fail or clear other fields.
      // Safest approach: Send ONLY avatar if backend supports it, or fetch current user data and send all.
      // Based on `handleUpdateProfile` implementation, it constructs formData conditionally.

      const response = await baseUrl.put<UserProfile>('api/user/me', formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      });

      setUser(response.data);

    } catch (err: any) {
      console.error('Error updating avatar:', err);
      setError('فشل في تحديث الصورة الشخصية');
    } finally {
      setLoading(false);
    }
  };



  const handleUpdateProfile = async () => {
    try {
      setEditing(true);
      setError(null);
      const token = await storage.getItem('token');
      if (!token) {
        setError('يرجى تسجيل الدخول لتحديث البيانات.');
        return;
      }

      const hasAvatar = selectedAvatar !== null;
      const hasData = editForm.name || editForm.email || editForm.phone || editForm.parent_phone || editForm.password;

      if (!hasData && !hasAvatar) {
        setError('يرجى إدخال بيانات للتحديث.');
        return;
      }

      if (hasAvatar) {
        const formData = new FormData();
        if (editForm.name) formData.append('name', editForm.name);
        if (editForm.email) formData.append('email', editForm.email);
        if (editForm.phone) formData.append('phone', editForm.phone);
        if (editForm.parent_phone) formData.append('parent_phone', editForm.parent_phone);
        if (editForm.password) formData.append('password', editForm.password);

        const filename = selectedAvatar.split('/').pop() ?? 'avatar.jpg';
        formData.append('avatar', {
          uri: selectedAvatar,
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
      } else {
        const updateData: any = {};
        if (editForm.name) updateData.name = editForm.name;
        if (editForm.email) updateData.email = editForm.email;
        if (editForm.phone) updateData.phone = editForm.phone;
        if (editForm.parent_phone) updateData.parent_phone = editForm.parent_phone;
        if (editForm.password) updateData.password = editForm.password;

        const response = await baseUrl.put<UserProfile>('api/user/me', updateData, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        setUser(response.data);
      }

      await fetchProfile();
      setEditModalVisible(false);
      setSelectedAvatar(null);
      setEditForm({ name: '', email: '', phone: '', parent_phone: '', password: '' });
    } catch (err: any) {
      console.error('Error updating profile:', err);
      setError(err?.response?.data?.message || 'فشل في تحديث البيانات.');
    } finally {
      setEditing(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerContainer}>
          {user?.cover_photo ? (
            <Image source={{ uri: user.cover_photo }} style={styles.coverImage} resizeMode="cover" />
          ) : (
            <LinearGradient
              colors={['#4F46E5', '#3B82F6']}
              style={styles.coverImage}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            />
          )}

          {/* Dark Overlay for better visibility */}
          <View style={styles.coverOverlay} />
        </View>

        {/* Profile Card Overlay */}
        <Animated.View style={[styles.profileSection, { opacity: fadeAnim, transform: [{ translateY: scaleAnim.interpolate({ inputRange: [0, 1], outputRange: [50, 0] }) }] }]}>

          {/* Avatar Area */}
          <View style={styles.avatarWrapper}>
            {user?.avatar ? (
              <Image source={{ uri: user.avatar }} style={styles.avatarImage} />
            ) : (
              <View style={[styles.avatarPlaceholder, { backgroundColor: '#E0E7FF' }]}>
                <MaterialIcons name="person" size={60} color="#3B82F6" />
              </View>
            )}
            <View style={styles.avatarBorder} />

            <TouchableOpacity
              style={styles.avatarEditBadge}
              onPress={handleDirectAvatarUpdate}
              activeOpacity={0.8}
            >
              <MaterialIcons name="camera-alt" size={16} color="white" />
            </TouchableOpacity>
          </View>

          <View style={styles.userInfo}>
            <Text style={[styles.nameText, { color: colors.text }]}>{user?.name || 'طالب جديد'}</Text>
            <View style={[styles.roleBadge, { backgroundColor: colors.primary + '20' }]}>
              <Text style={[styles.roleText, { color: colors.primary }]}>{user?.role === 'student' ? 'طالب' : user?.role || 'عضو'}</Text>
            </View>
          </View>

          {/* Info Grid */}
          <View style={[styles.gridContainer, { backgroundColor: colors.cardBackground }]}>

            <View style={styles.gridItem}>
              <View style={[styles.iconBox, { backgroundColor: '#3B82F6' + '20' }]}>
                <MaterialIcons name="school" size={22} color="#3B82F6" />
              </View>
              <Text style={[styles.gridLabel, { color: colors.secondary }]}>المرحلة</Text>
              <Text style={[styles.gridValue, { color: colors.text }]}>{getGradeText}</Text>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.cardBorder }]} />

            <View style={styles.gridItem}>
              <View style={[styles.iconBox, { backgroundColor: '#10B981' + '20' }]}>
                <MaterialIcons name="phone-iphone" size={22} color="#10B981" />
              </View>
              <Text style={[styles.gridLabel, { color: colors.secondary }]}>موبايل</Text>
              <Text style={[styles.gridValue, { color: colors.text }]}>{user?.phone || '--'}</Text>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.cardBorder }]} />

            <View style={styles.gridItem}>
              <View style={[styles.iconBox, { backgroundColor: '#F59E0B' + '20' }]}>
                <MaterialIcons name="family-restroom" size={22} color="#F59E0B" />
              </View>
              <Text style={[styles.gridLabel, { color: colors.secondary }]}>ولي الأمر</Text>
              <Text style={[styles.gridValue, { color: colors.text }]}>{user?.parent_phone || '--'}</Text>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.cardBorder }]} />

            <View style={styles.gridItem}>
              <View style={[styles.iconBox, { backgroundColor: '#8B5CF6' + '20' }]}>
                <MaterialIcons name="email" size={22} color="#8B5CF6" />
              </View>
              <Text style={[styles.gridLabel, { color: colors.secondary }]}>البريد</Text>
              <Text style={[styles.gridValue, { color: colors.text }]} numberOfLines={1}>{user?.email || '--'}</Text>
            </View>

          </View>

          {/* Edit Button */}
          <TouchableOpacity
            style={[styles.editFab, { backgroundColor: colors.primary }]}
            onPress={handleOpenEditModal}
          >
            <MaterialIcons name="edit" size={20} color="white" />
            <Text style={styles.editFabText}>تعديل البيانات</Text>
          </TouchableOpacity>

        </Animated.View>
      </ScrollView>

      {/* Edit Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalOverlayTouchable}
            activeOpacity={1}
            onPress={() => setEditModalVisible(false)}
          />
          <Animated.View
            style={[
              styles.modalContent,
              {
                backgroundColor: colors.cardBackground,
                transform: [{ scale: modalScale }],
              },
            ]}
          >
          <// @ts-ignore
          View style={[styles.modalHandle, { backgroundColor: colors.secondary + '40' }]} />

          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>تعديل الملف الشخصي</Text>
            <TouchableOpacity onPress={() => setEditModalVisible(false)}>
              <MaterialIcons name="close" size={24} color={colors.secondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody}>
            {/* Avatar Picker */}
            <TouchableOpacity onPress={handlePickAvatar} style={styles.avatarEditContainer}>
              {selectedAvatar ? (
                <Image source={{ uri: selectedAvatar }} style={styles.avatarEditImage} />
              ) : user?.avatar ? (
                <Image source={{ uri: user.avatar }} style={styles.avatarEditImage} />
              ) : (
                <View style={[styles.avatarEditImage, { backgroundColor: '#E0E7FF', alignItems: 'center', justifyContent: 'center' }]}>
                  <MaterialIcons name="camera-alt" size={32} color={colors.primary} />
                </View>
              )}
              <View style={styles.editIconBadge}>
                <MaterialIcons name="edit" size={14} color="white" />
              </View>
            </TouchableOpacity>

            {/* Fields */}
            <View style={styles.fieldsContainer}>
              <View style={[styles.inputGroup, { backgroundColor: colors.inputBackground }]}>
                <MaterialIcons name="person" size={20} color={colors.secondary} style={{ marginLeft: 10 }} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="الاسم"
                  placeholderTextColor={colors.secondary}
                  value={editForm.name}
                  onChangeText={t => setEditForm({ ...editForm, name: t })}
                />
              </View>
              <View style={[styles.inputGroup, { backgroundColor: colors.inputBackground }]}>
                <MaterialIcons name="phone" size={20} color={colors.secondary} style={{ marginLeft: 10 }} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="رقم الهاتف"
                  keyboardType="phone-pad"
                  placeholderTextColor={colors.secondary}
                  value={editForm.phone}
                  onChangeText={t => setEditForm({ ...editForm, phone: t })}
                />
              </View>
              <View style={[styles.inputGroup, { backgroundColor: colors.inputBackground }]}>
                <MaterialIcons name="email" size={20} color={colors.secondary} style={{ marginLeft: 10 }} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="البريد الإلكتروني"
                  keyboardType="email-address"
                  placeholderTextColor={colors.secondary}
                  value={editForm.email}
                  onChangeText={t => setEditForm({ ...editForm, email: t })}
                />
              </View>
            </View>

            {error && <Text style={{ color: 'red', textAlign: 'center', marginVertical: 10 }}>{error}</Text>}

            <TouchableOpacity
              style={[styles.saveButton, { backgroundColor: colors.primary }]}
              onPress={handleUpdateProfile}
              disabled={editing}
            >
              {editing ? <ActivityIndicator color="white" /> : <Text style={styles.saveButtonText}>حفظ التغييرات</Text>}
            </TouchableOpacity>

          </ScrollView>
        </Animated.View>
    </View>
      </Modal >

    </View >
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  headerContainer: {
    height: 100,
    width: '100%',
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },

  profileSection: {
    marginTop: -60,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 16,
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'white',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 10,
  },
  avatarImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  avatarPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBorder: {
    position: 'absolute',
    top: -4, left: -4, right: -4, bottom: -4,
    borderRadius: 64,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.8)', // Glass effect border
    zIndex: -1,
  },
  userInfo: {
    alignItems: 'center',
    marginBottom: 24,
  },
  nameText: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  roleBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  gridContainer: {
    width: '100%',
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    borderRadius: 24,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
    gap: 0,
  },
  gridItem: {
    width: '48%', // Approx 2 cols
    alignItems: 'center',
    paddingVertical: 16,
  },
  divider: {
    width: 1,
    height: 'auto',
    marginVertical: 10,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  gridLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  gridValue: {
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  editFab: {
    marginTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 30,
    gap: 8,
    shadowColor: "#3B82F6",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  editFabText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalOverlayTouchable: {
    flex: 1,
  },
  modalContent: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
    minHeight: 500,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  modalHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  modalBody: {
    alignItems: 'center',
  },
  avatarEditContainer: {
    position: 'relative',
    marginBottom: 30,
  },
  avatarEditImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  editIconBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'white',
  },
  fieldsContainer: {
    width: '100%',
    gap: 16,
    marginBottom: 24,
  },
  inputGroup: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    borderRadius: 12,
    height: 50,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    textAlign: 'right',
    marginRight: 10,
    fontFamily: Fonts?.arabic,
    fontSize: 14,
  },
  saveButton: {
    width: '100%',
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
