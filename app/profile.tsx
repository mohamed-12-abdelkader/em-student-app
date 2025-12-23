import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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

import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';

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

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await AsyncStorage.getItem('token');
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
      const token = await AsyncStorage.getItem('token');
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
        setError('يجب منح إذن الوصول للصور لاختيار الصورة الشخصية.');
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

  const handleUpdateProfile = async () => {
    try {
      setEditing(true);
      setError(null);
      const token = await AsyncStorage.getItem('token');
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
        // Use FormData when avatar is selected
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
        // Use JSON when no avatar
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

      // Refresh profile data to get latest information
      await fetchProfile();

      setEditModalVisible(false);
      setSelectedAvatar(null);
      setEditForm({
        name: '',
        email: '',
        phone: '',
        parent_phone: '',
        password: '',
      });
    } catch (err: any) {
      console.error('Error updating profile:', err);
      setError(err?.response?.data?.message || 'فشل في تحديث البيانات.');
    } finally {
      setEditing(false);
    }
  };

  const renderField = (icon: string, label: string, value?: string) => (
    <View style={styles.fieldCard}>
      <View style={styles.fieldIconWrapper}>
        <MaterialIcons name={icon as any} size={24} color="#1E88E5" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <Text style={styles.fieldValue}>{value || 'غير متوفر'}</Text>
      </View>
    </View>
  );

  const formattedDate = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'غير متوفر';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        <View style={styles.profileCard}>
          {loading ? (
            <View style={styles.centerBlock}>
              <ActivityIndicator size="large" color="#1E88E5" />
              <Text style={styles.centerText}>جاري تحميل البيانات...</Text>
            </View>
          ) : error ? (
            <View style={styles.centerBlock}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : user ? (
            <>
              <View style={styles.avatarSection}>
                <View style={styles.avatarContainer}>
                  {user.avatar ? (
                    <Image source={{ uri: user.avatar }} style={styles.avatarImage} />
                  ) : (
                    <View style={styles.avatarPlaceholder}>
                      <MaterialIcons name="person" size={42} color="#1E88E5" />
                    </View>
                  )}
                </View>
                <View style={styles.userInfoSection}>
                  <Text style={styles.userName}>{user.name || 'اسم المستخدم'}</Text>
                  <Text style={styles.userRole}>{user.role === 'student' ? 'طالب' : user.role || 'عضو'}</Text>
                </View>
              </View>

              <TouchableOpacity style={styles.editButton} onPress={handleOpenEditModal} activeOpacity={0.8}>
                <MaterialIcons name="edit" size={20} color="#FFFFFF" />
                <Text style={styles.editButtonText}>تعديل البيانات</Text>
              </TouchableOpacity>

              <Text style={styles.sectionTitle}>معلومات التواصل</Text>
              {renderField('alternate-email', 'البريد الإلكتروني', user?.email || 'غير متوفر')}
              {renderField('phone-android', 'رقم الهاتف', user?.phone || 'غير متوفر')}
              {renderField('supervisor-account', 'رقم ولي الأمر', user?.parent_phone || 'غير متوفر')}

              <Text style={styles.sectionTitle}>المعلومات التعليمية</Text>
              {renderField('school', 'الصف الدراسي', getGradeText)}
              {renderField('event', 'تاريخ الانضمام', formattedDate)}
            </>
          ) : (
            <View style={styles.centerBlock}>
              <Text style={styles.centerText}>لا يوجد بيانات متاحة حالياً.</Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>تعديل البيانات الشخصية</Text>
              <TouchableOpacity
                onPress={() => setEditModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <MaterialIcons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {/* Avatar Section */}
              <View style={styles.avatarEditSection}>
                <TouchableOpacity onPress={handlePickAvatar} style={styles.avatarEditButton}>
                  {selectedAvatar ? (
                    <Image source={{ uri: selectedAvatar }} style={styles.avatarEditImage} />
                  ) : user?.avatar ? (
                    <Image source={{ uri: user.avatar }} style={styles.avatarEditImage} />
                  ) : (
                    <View style={styles.avatarEditPlaceholder}>
                      <MaterialIcons name="camera-alt" size={32} color="#1E88E5" />
                    </View>
                  )}
                  <View style={styles.avatarEditOverlay}>
                    <MaterialIcons name="edit" size={20} color="#FFFFFF" />
                  </View>
                </TouchableOpacity>
                <Text style={styles.avatarEditText}>تغيير الصورة الشخصية</Text>
              </View>

              {/* Form Fields */}
              <View style={styles.formSection}>
                <Text style={styles.formLabel}>الاسم</Text>
                <TextInput
                  style={styles.formInput}
                  value={editForm.name}
                  onChangeText={(text) => setEditForm({ ...editForm, name: text })}
                  placeholder="أدخل الاسم"
                  placeholderTextColor="#94A3B8"
                />

                <Text style={styles.formLabel}>البريد الإلكتروني</Text>
                <TextInput
                  style={styles.formInput}
                  value={editForm.email}
                  onChangeText={(text) => setEditForm({ ...editForm, email: text })}
                  placeholder="أدخل البريد الإلكتروني"
                  placeholderTextColor="#94A3B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />

                <Text style={styles.formLabel}>رقم الهاتف</Text>
                <TextInput
                  style={styles.formInput}
                  value={editForm.phone}
                  onChangeText={(text) => setEditForm({ ...editForm, phone: text })}
                  placeholder="أدخل رقم الهاتف"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                />

                <Text style={styles.formLabel}>رقم ولي الأمر</Text>
                <TextInput
                  style={styles.formInput}
                  value={editForm.parent_phone}
                  onChangeText={(text) => setEditForm({ ...editForm, parent_phone: text })}
                  placeholder="أدخل رقم ولي الأمر"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                />

                <Text style={styles.formLabel}>كلمة المرور الجديدة (اختياري)</Text>
                <TextInput
                  style={styles.formInput}
                  value={editForm.password}
                  onChangeText={(text) => setEditForm({ ...editForm, password: text })}
                  placeholder="أدخل كلمة المرور الجديدة"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry
                />
              </View>

              {error && (
                <View style={styles.errorContainer}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.cancelButton]}
                  onPress={() => {
                    setEditModalVisible(false);
                    setSelectedAvatar(null);
                    setError(null);
                  }}
                >
                  <Text style={styles.cancelButtonText}>إلغاء</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, styles.saveButton]}
                  onPress={handleUpdateProfile}
                  disabled={editing}
                >
                  {editing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveButtonText}>حفظ التغييرات</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FB',
  },
  scrollContent: {
    paddingBottom: 40,
  },
  coverCard: {
    margin: 16,
    marginBottom: 0,
    borderRadius: 24,
    overflow: 'hidden',
    height: 200,
    position: 'relative',
  },
  coverGradient: {
    width: '100%',
    height: '100%',
  },
  coverButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 2,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(15,23,42,0.7)',
    borderRadius: 20,
  },
  coverButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverPlaceholderText: {
    marginTop: 8,
    color: 'rgba(255,255,255,0.8)',
    fontFamily: Fonts?.arabic || undefined,
  },
  profileCard: {
    marginHorizontal: 16,
    marginTop: -50,
    padding: 24,
    paddingTop: 70,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  avatarContainer: {
    marginBottom: 16,
  },
  avatarImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  avatarPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#E3F2FD',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  userInfoSection: {
    alignItems: 'center',
  },
  userName: {
    fontSize: 24,
    color: '#0F172A',
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
    marginBottom: 6,
  },
  userRole: {
    fontSize: 16,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  sectionTitle: {
    marginTop: 24,
    marginBottom: 16,
    fontSize: 20,
    color: '#0F172A',
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  fieldCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 18,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
    gap: 14,
  },
  fieldIconWrapper: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#E3F2FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 13,
    color: '#94A3B8',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  fieldValue: {
    marginTop: 4,
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
  centerBlock: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  centerText: {
    marginTop: 12,
    fontSize: 16,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorText: {
    fontSize: 16,
    color: '#EF4444',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
  },
  editButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E88E5',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginTop: 24,
    gap: 8,
  },
  editButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '95%',
    minHeight: '60%',
  },
  modalHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalCloseButton: {
    padding: 4,
  },
  modalScroll: {
    flexGrow: 1,
    paddingBottom: 20,
    paddingHorizontal: 0,
  },
  avatarEditSection: {
    alignItems: 'center',
    paddingVertical: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  avatarEditButton: {
    width: 100,
    height: 100,
    borderRadius: 50,
    position: 'relative',
    marginBottom: 12,
  },
  avatarEditImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  avatarEditPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#E3F2FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditOverlay: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1E88E5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  avatarEditText: {
    fontSize: 14,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  formSection: {
    padding: 20,
    paddingBottom: 0,
  },
  formLabel: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
  formInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: '#0F172A',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  modalButtons: {
    flexDirection: 'row-reverse',
    gap: 12,
    padding: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    backgroundColor: '#F1F5F9',
  },
  cancelButtonText: {
    color: '#64748B',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  saveButton: {
    backgroundColor: '#1E88E5',
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  errorContainer: {
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 8,
    marginHorizontal: 20,
    marginTop: 12,
  },
});