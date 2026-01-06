import storage from '@/utils/storage';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useColorScheme } from '@/hooks/use-color-scheme';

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

  const renderField = (icon: string, label: string, value?: string, gradientColors?: string[], iconColor?: string) => {
    const fieldGradient = gradientColors || [colors.primary + '20', colors.primary + '10'];
    const iconColorValue = iconColor || colors.primary;
    
    return (
      <Animated.View
        style={[
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <TouchableOpacity 
          activeOpacity={0.7}
          style={[styles.fieldCard, { 
            backgroundColor: colorScheme === 'dark' 
              ? 'rgba(255, 255, 255, 0.05)' 
              : '#FFFFFF',
            borderColor: colors.cardBorder,
            shadowColor: colors.primary,
          }]}
        >
          <LinearGradient
            colors={fieldGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.fieldIconWrapper}
          >
            <MaterialIcons name={icon as any} size={22} color={iconColorValue} />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={[styles.fieldLabel, { color: colors.secondary }]}>{label}</Text>
            <Text style={[styles.fieldValue, { color: colors.text }]} numberOfLines={2}>
              {value || 'غير متوفر'}
            </Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  const formattedDate = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'غير متوفر';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView 
        style={{ flex: 1 }} 
        contentContainerStyle={styles.scrollContent} 
        showsVerticalScrollIndicator={false}
      >
        {/* Cover Photo Section with Blur Overlay */}
        {user && (
          <View style={styles.coverSection}>
            {user.cover_photo ? (
              <>
                <Image 
                  source={{ uri: user.cover_photo }} 
                  style={styles.coverImage}
                  resizeMode="cover"
                />
                <LinearGradient
                  colors={['transparent', 'rgba(0,0,0,0.3)']}
                  style={styles.coverGradientOverlay}
                />
              </>
            ) : (
              <LinearGradient
                colors={colorScheme === 'dark' 
                  ? ['#1E3A5F', '#1E293B', '#0F172A']
                  : ['#667EEA', '#764BA2', '#F093FB']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.coverGradient}
              >
                <View style={styles.coverPattern}>
                  <View style={[styles.coverCircle, { top: -50, right: -50 }]} />
                  <View style={[styles.coverCircle, { bottom: -30, left: -30, width: 100, height: 100 }]} />
                </View>
              </LinearGradient>
            )}
            <View style={styles.coverEditButtonBlur}>
              <TouchableOpacity 
                style={styles.coverEditButton}
                onPress={handlePickCover}
                disabled={uploadingCover}
              >
                {uploadingCover ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialIcons name="camera-alt" size={18} color="#FFFFFF" />
                    <Text style={styles.coverEditText}>تغيير الغلاف</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Profile Card with Glassmorphism */}
        <Animated.View
          style={[
            styles.profileCardWrapper,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <View style={[styles.profileCard, { 
            backgroundColor: colorScheme === 'dark'
              ? 'rgba(30, 41, 59, 0.95)'
              : 'rgba(255, 255, 255, 0.95)',
            borderColor: colors.cardBorder,
          }]}>
            {loading ? (
              <View style={styles.centerBlock}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={[styles.centerText, { color: colors.secondary }]}>جاري تحميل البيانات...</Text>
              </View>
            ) : error ? (
              <View style={styles.centerBlock}>
                <View style={[styles.errorIconContainer, { backgroundColor: colors.error + '20' }]}>
                  <MaterialIcons name="error-outline" size={48} color={colors.error} />
                </View>
                <Text style={[styles.errorText, { color: colors.error, marginTop: 16 }]}>{error}</Text>
              </View>
            ) : user ? (
              <>
                {/* Avatar Section with Glow */}
                <View style={styles.avatarSection}>
                  <View style={styles.avatarContainer}>
                    <View style={[styles.avatarGlow, { backgroundColor: colors.primary + '30' }]} />
                    <View style={[styles.avatarBorder, { borderColor: colors.cardBackground }]}>
                      {user.avatar ? (
                        <Image 
                          source={{ uri: user.avatar }} 
                          style={[styles.avatarImage, { borderColor: colors.cardBackground }]} 
                        />
                      ) : (
                        <LinearGradient
                          colors={[colors.primary + '40', colors.primary + '20']}
                          style={[styles.avatarPlaceholder, { borderColor: colors.cardBackground }]}
                        >
                          <MaterialIcons name="person" size={52} color={colors.primary} />
                        </LinearGradient>
                      )}
                    </View>
                    <View style={[styles.avatarBadge, { backgroundColor: colors.success }]}>
                      <View style={[styles.avatarBadgeInner, { backgroundColor: '#FFFFFF' }]} />
                    </View>
                  </View>
                  <View style={styles.userInfoSection}>
                    <Text style={[styles.userName, { color: colors.text }]}>{user.name || 'اسم المستخدم'}</Text>
                    <View style={[styles.userRoleContainer, { backgroundColor: colors.primary + '15' }]}>
                      <MaterialIcons 
                        name={user.role === 'student' ? 'school' : 'person'} 
                        size={16} 
                        color={colors.primary} 
                      />
                      <Text style={[styles.userRole, { color: colors.primary }]}>
                        {user.role === 'student' ? 'طالب' : user.role || 'عضو'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Edit Button */}
                <TouchableOpacity 
                  style={styles.editButton} 
                  onPress={handleOpenEditModal} 
                  activeOpacity={0.8}
                >
                  <LinearGradient
                    colors={[colors.primary, colors.primary + 'DD', colors.primary + 'BB']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.editButtonGradient}
                  >
                    <MaterialIcons name="edit" size={20} color="#FFFFFF" />
                    <Text style={styles.editButtonText}>تعديل البيانات</Text>
                  </LinearGradient>
                </TouchableOpacity>

                {/* Contact Information Section */}
                <View style={styles.sectionContainer}>
                  <View style={styles.sectionHeader}>
                    <LinearGradient
                      colors={[colors.primary + '20', colors.primary + '10']}
                      style={styles.sectionIconWrapper}
                    >
                      <MaterialIcons name="contact-mail" size={20} color={colors.primary} />
                    </LinearGradient>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>معلومات التواصل</Text>
                  </View>
                  {renderField('alternate-email', 'البريد الإلكتروني', user?.email || 'غير متوفر', ['#E3F2FD', '#BBDEFB'], '#1976D2')}
                  {renderField('phone-android', 'رقم الهاتف', user?.phone || 'غير متوفر', ['#E8F5E9', '#C8E6C9'], '#388E3C')}
                  {renderField('supervisor-account', 'رقم ولي الأمر', user?.parent_phone || 'غير متوفر', ['#FFF3E0', '#FFE0B2'], '#F57C00')}
                </View>

                {/* Educational Information Section */}
                <View style={styles.sectionContainer}>
                  <View style={styles.sectionHeader}>
                    <LinearGradient
                      colors={[colors.primary + '20', colors.primary + '10']}
                      style={styles.sectionIconWrapper}
                    >
                      <MaterialIcons name="menu-book" size={20} color={colors.primary} />
                    </LinearGradient>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>المعلومات التعليمية</Text>
                  </View>
                  {renderField('school', 'الصف الدراسي', getGradeText, ['#F3E5F5', '#E1BEE7'], '#7B1FA2')}
                  {renderField('event', 'تاريخ الانضمام', formattedDate, ['#E0F2F1', '#B2DFDB'], '#00796B')}
                </View>
              </>
            ) : (
              <View style={styles.centerBlock}>
                <View style={[styles.emptyIconContainer, { backgroundColor: colors.surfaceVariant }]}>
                  <MaterialIcons name="person-outline" size={64} color={colors.secondary} />
                </View>
                <Text style={[styles.centerText, { color: colors.secondary, marginTop: 16 }]}>لا يوجد بيانات متاحة حالياً.</Text>
              </View>
            )}
          </View>
        </Animated.View>
      </ScrollView>

      {/* Enhanced Edit Profile Modal */}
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
                backgroundColor: colorScheme === 'dark'
                  ? 'rgba(30, 41, 59, 0.98)'
                  : 'rgba(255, 255, 255, 0.98)',
                borderTopColor: colors.cardBorder,
                transform: [{ scale: modalScale }],
              },
            ]}
          >
            {/* Modal Handle */}
            <View style={[styles.modalHandle, { backgroundColor: colors.secondary + '60' }]} />
            
            {/* Modal Header */}
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <View style={styles.modalHeaderContent}>
                <LinearGradient
                  colors={[colors.primary + '25', colors.primary + '15']}
                  style={styles.modalTitleIcon}
                >
                  <MaterialIcons name="edit" size={22} color={colors.primary} />
                </LinearGradient>
                <Text style={[styles.modalTitle, { color: colors.text }]}>تعديل البيانات الشخصية</Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setEditModalVisible(false);
                  setSelectedAvatar(null);
                  setError(null);
                }}
                style={[styles.modalCloseButton, { backgroundColor: colors.surfaceVariant }]}
                activeOpacity={0.7}
              >
                <MaterialIcons name="close" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.modalScroll} 
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
            >
              {/* Avatar Section */}
              <View style={[styles.avatarEditSection, { borderBottomColor: colors.cardBorder }]}>
                <TouchableOpacity 
                  onPress={handlePickAvatar} 
                  style={styles.avatarEditButton}
                  activeOpacity={0.8}
                >
                  <View style={styles.avatarEditContainer}>
                    {selectedAvatar ? (
                      <Image source={{ uri: selectedAvatar }} style={styles.avatarEditImage} />
                    ) : user?.avatar ? (
                      <Image source={{ uri: user.avatar }} style={styles.avatarEditImage} />
                    ) : (
                      <LinearGradient
                        colors={[colors.primary + '40', colors.primary + '20']}
                        style={styles.avatarEditPlaceholder}
                      >
                        <MaterialIcons name="camera-alt" size={40} color={colors.primary} />
                      </LinearGradient>
                    )}
                    <LinearGradient
                      colors={[colors.primary, colors.primary + 'DD']}
                      style={styles.avatarEditOverlay}
                    >
                      <MaterialIcons name="edit" size={18} color="#FFFFFF" />
                    </LinearGradient>
                  </View>
                </TouchableOpacity>
                <Text style={[styles.avatarEditText, { color: colors.secondary }]}>
                  اضغط لتغيير الصورة الشخصية
                </Text>
              </View>

              {/* Form Fields */}
              <View style={styles.formSection}>
                {[
                  { icon: 'person', label: 'الاسم', key: 'name', keyboardType: 'default' as const },
                  { icon: 'alternate-email', label: 'البريد الإلكتروني', key: 'email', keyboardType: 'email-address' as const },
                  { icon: 'phone-android', label: 'رقم الهاتف', key: 'phone', keyboardType: 'phone-pad' as const },
                  { icon: 'supervisor-account', label: 'رقم ولي الأمر', key: 'parent_phone', keyboardType: 'phone-pad' as const },
                  { icon: 'lock-outline', label: 'كلمة المرور الجديدة', key: 'password', keyboardType: 'default' as const, secure: true, optional: true },
                ].map((field) => (
                  <View key={field.key} style={styles.formFieldContainer}>
                    <View style={styles.formFieldHeader}>
                      <LinearGradient
                        colors={[colors.primary + '20', colors.primary + '10']}
                        style={styles.formFieldIconWrapper}
                      >
                        <MaterialIcons name={field.icon as any} size={18} color={colors.primary} />
                      </LinearGradient>
                      <Text style={[styles.formLabel, { color: colors.text }]}>
                        {field.label}
                        {field.optional && (
                          <Text style={{ color: colors.secondary, fontSize: 12 }}> (اختياري)</Text>
                        )}
                      </Text>
                    </View>
                    <TextInput
                      style={[styles.formInput, { 
                        backgroundColor: colors.inputBackground, 
                        borderColor: colors.inputBorder, 
                        color: colors.text 
                      }]}
                      value={editForm[field.key as keyof typeof editForm]}
                      onChangeText={(text) => setEditForm({ ...editForm, [field.key]: text })}
                      placeholder={`أدخل ${field.label}`}
                      placeholderTextColor={colors.secondary}
                      keyboardType={field.keyboardType}
                      secureTextEntry={field.secure}
                      autoCapitalize={field.key === 'email' ? 'none' : 'words'}
                    />
                  </View>
                ))}
              </View>

              {error && (
                <View style={[styles.errorContainer, { 
                  backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEE2E2',
                  borderColor: colors.error + '40',
                }]}>
                  <MaterialIcons name="error-outline" size={20} color={colors.error} />
                  <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
                </View>
              )}

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={[styles.modalButton, { 
                    backgroundColor: colors.surfaceVariant,
                    borderColor: colors.cardBorder,
                  }]}
                  onPress={() => {
                    setEditModalVisible(false);
                    setSelectedAvatar(null);
                    setError(null);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.cancelButtonText, { color: colors.text }]}>إلغاء</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton]}
                  onPress={handleUpdateProfile}
                  disabled={editing}
                  activeOpacity={0.8}
                >
                  <LinearGradient
                    colors={editing ? [colors.secondary, colors.secondary] : [colors.primary, colors.primary + 'DD']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.saveButtonGradient}
                  >
                    {editing ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <MaterialIcons name="check" size={18} color="#FFFFFF" />
                        <Text style={styles.saveButtonText}>حفظ التغييرات</Text>
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  coverSection: {
    height: 240,
    position: 'relative',
    marginBottom: -70,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverGradient: {
    width: '100%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  coverPattern: {
    ...StyleSheet.absoluteFillObject,
  },
  coverCircle: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  coverGradientOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  coverEditButtonBlur: {
    position: 'absolute',
    top: 16,
    right: 16,
    borderRadius: 24,
    overflow: 'hidden',
    zIndex: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    backdropFilter: 'blur(10px)',
  },
  coverEditButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  coverEditText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  profileCardWrapper: {
    marginHorizontal: 16,
    marginTop: 0,
  },
  profileCard: {
    padding: 28,
    paddingTop: 90,
    borderRadius: 32,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 12,
    overflow: 'hidden',
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  avatarContainer: {
    marginBottom: 20,
    position: 'relative',
  },
  avatarGlow: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    top: -15,
    left: -15,
    opacity: 0.6,
  },
  avatarBorder: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 12,
  },
  avatarImage: {
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 4,
  },
  avatarPlaceholder: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
  },
  avatarBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  avatarBadgeInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  userInfoSection: {
    alignItems: 'center',
  },
  userName: {
    fontSize: 28,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
    marginBottom: 10,
  },
  userRoleContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 24,
  },
  userRole: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'center',
  },
  sectionContainer: {
    marginTop: 32,
  },
  sectionHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  sectionIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  fieldCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 14,
    gap: 16,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  fieldIconWrapper: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    marginBottom: 4,
  },
  fieldValue: {
    fontSize: 17,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
  centerBlock: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  centerText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.5,
  },
  errorText: {
    fontSize: 16,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
  },
  editButton: {
    borderRadius: 18,
    marginTop: 28,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  editButtonGradient: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 28,
    gap: 10,
  },
  editButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  modalOverlayTouchable: {
    flex: 1,
  },
  modalContent: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    maxHeight: '94%',
    minHeight: '70%',
    borderTopWidth: 1,
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 20,
  },
  modalHandle: {
    width: 48,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 24,
    paddingTop: 16,
    borderBottomWidth: 1,
  },
  modalHeaderContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 14,
    flex: 1,
  },
  modalTitleIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
    flex: 1,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    flexGrow: 1,
  },
  modalScrollContent: {
    paddingBottom: 24,
  },
  avatarEditSection: {
    alignItems: 'center',
    paddingVertical: 32,
    borderBottomWidth: 1,
  },
  avatarEditButton: {
    marginBottom: 14,
  },
  avatarEditContainer: {
    width: 130,
    height: 130,
    borderRadius: 65,
    position: 'relative',
    borderWidth: 5,
    borderColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  avatarEditImage: {
    width: '100%',
    height: '100%',
    borderRadius: 60,
  },
  avatarEditPlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditOverlay: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  avatarEditText: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
  },
  formSection: {
    padding: 24,
    paddingBottom: 0,
  },
  formFieldContainer: {
    marginBottom: 24,
  },
  formFieldHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  formFieldIconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formLabel: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
  formInput: {
    borderWidth: 2,
    borderRadius: 16,
    padding: 18,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    minHeight: 56,
  },
  modalButtons: {
    flexDirection: 'row-reverse',
    gap: 14,
    padding: 24,
    paddingTop: 24,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  modalButton: {
    flex: 1,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  saveButtonGradient: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    gap: 10,
  },
  cancelButtonText: {
    fontSize: 17,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    paddingVertical: 18,
    textAlign: 'center',
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  errorContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    marginHorizontal: 24,
    marginTop: 20,
    marginBottom: 12,
    borderWidth: 1,
  },
  errorText: {
    flex: 1,
    fontSize: 15,
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
});
