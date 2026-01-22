import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  RefreshControl,
  Image as RNImage,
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
import storage from '@/utils/storage';

export const options = {
  headerShown: false,
};

interface GeneralCourse {
  id: number;
  title: string;
  description: string;
  category: string;
  price: number;
  image?: string;
  created_by: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  is_enrolled: boolean;
  status: string; // "locked" or "unlocked"
}

interface ApiResponse {
  success: boolean;
  courses: GeneralCourse[];
  total: number;
  filter: string;
}


export default function GeneralCoursesScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [refreshing, setRefreshing] = useState(false);
  const [courses, setCourses] = useState<GeneralCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editCourse, setEditCourse] = useState<GeneralCourse | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    price: '',
    category: '',
    image: undefined as any,
  });
  const [editLoading, setEditLoading] = useState(false);

  // Create course modal state
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: '',
    description: '',
    price: '',
    category: '',
    image: undefined as any,
    imageUri: '',
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [createErrors, setCreateErrors] = useState<{ [key: string]: string } | null>(null);
  const handleCreateFormChange = (field: string, value: any) => {
    setCreateForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreateImagePick = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert('خطأ', 'يجب السماح بالوصول للصور');
      return;
    }
    const pickerResult = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
    });
    if (!pickerResult.canceled && pickerResult.assets && pickerResult.assets.length > 0) {
      const asset = pickerResult.assets[0];
      setCreateForm((prev) => ({
        ...prev,
        image: {
          uri: asset.uri,
          name: asset.fileName || 'course.jpg',
          type: asset.type || 'image/jpeg',
        },
        imageUri: asset.uri,
      }));
    }
  };

  const handleCreateSubmit = async () => {
    setCreateLoading(true);
    setCreateErrors(null);
    try {
      const token = await storage.getItem('token');
      const formData = new FormData();
      if (createForm.title) formData.append('title', createForm.title);
      if (createForm.description) formData.append('description', createForm.description);
      if (createForm.price) formData.append('price', createForm.price);
      if (createForm.category) formData.append('category', createForm.category);
      if (createForm.image && createForm.image.uri) {
        formData.append('image', createForm.image as any);
      }

      const response = await baseUrl.post('/api/general-courses', formData, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (response.data.success && response.data.course) {
        setCourses((prev) => [response.data.course, ...prev]);
        setCreateModalVisible(false);
        setCreateForm({ title: '', description: '', price: '', category: '', image: undefined, imageUri: '' });
        setCreateErrors(null);
      } else if (response.data.errors) {
        // Validation errors
        const errors: { [key: string]: string } = {};
        for (const err of response.data.errors) {
          if (err.path && err.path[0]) errors[err.path[0]] = err.message;
        }
        setCreateErrors(errors);
      } else {
        Alert.alert('خطأ', response.data.message || 'فشل في إنشاء الكورس');
      }
    } catch (err: any) {
      if (err?.response?.data?.errors) {
        const errors: { [key: string]: string } = {};
        for (const e of err.response.data.errors) {
          if (e.path && e.path[0]) errors[e.path[0]] = e.message;
        }
        setCreateErrors(errors);
      } else {
        Alert.alert('خطأ', err?.response?.data?.message || 'فشل في إنشاء الكورس');
      }
    } finally {
      setCreateLoading(false);
    }
  };
  // Create Modal UI
  const CATEGORY_OPTIONS = [
    { label: 'برمجة', value: 'برمجة' },
    { label: 'لغات', value: 'لغات' },
    { label: 'إدارة وتسويق', value: 'إدارة وتسويق' },
    { label: 'بيزنس', value: 'بيزنس' },
    { label: 'مهارات متنوعة', value: 'مهارات متنوعة' },
  ];

  const renderCreateModal = () => (
    <Modal
      visible={createModalVisible}
      animationType="slide"
      transparent
      onRequestClose={() => setCreateModalVisible(false)}
    >
      <View style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ backgroundColor: colors.cardBackground, borderRadius: 20, padding: 24, width: '92%', maxWidth: 420, elevation: 8 }}>
          <Text style={{ fontSize: 22, fontWeight: 'bold', color: colors.text, marginBottom: 18, textAlign: 'center', letterSpacing: 0.5 }}>إنشاء كورس جديد</Text>
          <TextInput
            style={{ borderWidth: 1, borderColor: createErrors?.title ? colors.error : colors.cardBorder, borderRadius: 10, marginBottom: 10, padding: 10, color: colors.text, fontSize: 16, backgroundColor: colors.inputBackground }}
            placeholder="العنوان *"
            value={createForm.title}
            onChangeText={(v) => handleCreateFormChange('title', v)}
            placeholderTextColor={colors.secondary}
          />
          {createErrors?.title && <Text style={{ color: colors.error, marginBottom: 6, fontSize: 13 }}>{createErrors.title}</Text>}
          <TextInput
            style={{ borderWidth: 1, borderColor: createErrors?.description ? colors.error : colors.cardBorder, borderRadius: 10, marginBottom: 10, padding: 10, color: colors.text, fontSize: 15, minHeight: 60, textAlignVertical: 'top', backgroundColor: colors.inputBackground }}
            placeholder="الوصف"
            value={createForm.description}
            onChangeText={(v) => handleCreateFormChange('description', v)}
            multiline
            placeholderTextColor={colors.secondary}
          />
          <TextInput
            style={{ borderWidth: 1, borderColor: createErrors?.price ? colors.error : colors.cardBorder, borderRadius: 10, marginBottom: 10, padding: 10, color: colors.text, fontSize: 16, backgroundColor: colors.inputBackground }}
            placeholder="السعر *"
            value={createForm.price}
            onChangeText={(v) => handleCreateFormChange('price', v.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholderTextColor={colors.secondary}
          />
          {createErrors?.price && <Text style={{ color: colors.error, marginBottom: 6, fontSize: 13 }}>{createErrors.price}</Text>}
          {/* Category select */}
          <View style={{ marginBottom: 10 }}>
            <Text style={{ color: colors.text, fontSize: 15, marginBottom: 4 }}>التصنيف *</Text>
            <View style={{ borderWidth: 1, borderColor: createErrors?.category ? colors.error : colors.cardBorder, borderRadius: 10, backgroundColor: colors.inputBackground }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', padding: 6, gap: 8 }}>
                {CATEGORY_OPTIONS.map(opt => (
                  <TouchableOpacity
                    key={opt.value}
                    style={{
                      backgroundColor: createForm.category === opt.value ? colors.primary : 'transparent',
                      borderRadius: 8,
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      marginRight: 6,
                      borderWidth: createForm.category === opt.value ? 0 : 1,
                      borderColor: colors.cardBorder,
                    }}
                    onPress={() => handleCreateFormChange('category', opt.value)}
                  >
                    <Text style={{ color: createForm.category === opt.value ? '#fff' : colors.text, fontWeight: 'bold', fontSize: 15 }}>{opt.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            {createErrors?.category && <Text style={{ color: colors.error, marginTop: 4, fontSize: 13 }}>{createErrors.category}</Text>}
          </View>
          {/* صورة الكورس */}
          <TouchableOpacity
            style={{ borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 10, marginBottom: 14, padding: 14, alignItems: 'center', backgroundColor: colors.inputBackground, flexDirection: 'row', justifyContent: 'center', gap: 8 }}
            onPress={handleCreateImagePick}
          >
            <MaterialIcons name="image" size={22} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 15 }}>إضافة صورة</Text>
          </TouchableOpacity>
          {createForm.imageUri ? (
            <RNImage source={{ uri: createForm.imageUri }} style={{ width: 120, height: 80, borderRadius: 10, alignSelf: 'center', marginBottom: 10 }} />
          ) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            <TouchableOpacity
              style={{ backgroundColor: colors.success, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 10, flex: 1, marginRight: 8, alignItems: 'center', elevation: 2 }}
              onPress={handleCreateSubmit}
              disabled={createLoading}
            >
              <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 17 }}>{createLoading ? 'جاري الإنشاء...' : 'إنشاء'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ backgroundColor: colors.error, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 10, flex: 1, marginLeft: 8, alignItems: 'center', elevation: 2 }}
              onPress={() => setCreateModalVisible(false)}
              disabled={createLoading}
            >
              <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 17 }}>إلغاء</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  // fetchCourses now only for refresh, uses current isAdmin
  const fetchCourses = async (adminOverride?: boolean) => {
    try {
      setError(null);
      setLoading(true);
      let response;
      const admin = typeof adminOverride === 'boolean' ? adminOverride : isAdmin;
      if (admin) {
        const token = await storage.getItem('token');
        response = await baseUrl.get<ApiResponse>('/api/general-courses', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      } else {
        response = await baseUrl.get<ApiResponse>('/api/general-courses/available');
      }
      if (response.data.success && response.data.courses) {
        setCourses(response.data.courses);
      } else {
        setError('فشل في جلب الكورسات');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'حدث خطأ أثناء جلب الكورسات');
      setCourses([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const checkUserRoleAndFetch = async () => {
      try {
        const userStr = await storage.getItem('user');
        let isAdminUser = false;
        if (userStr) {
          const user = JSON.parse(userStr);
          isAdminUser = user?.role === 'admin';
          setIsAdmin(isAdminUser);
        } else {
          setIsAdmin(false);
        }
        // fetch only after role is determined
        await fetchCourses(isAdminUser);
      } catch (err) {
        setIsAdmin(false);
        setError('حدث خطأ أثناء تحديد نوع المستخدم');
        setLoading(false);
      }
    };
    checkUserRoleAndFetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchCourses();
  };

  const handlePurchaseCourse = (courseId: number) => {
    // TODO: Implement purchase logic
    console.log('Purchase course:', courseId);
    // You can navigate to a purchase page or show a modal
    // router.push(`/purchase-course/${courseId}` as never);
  };

  const getCategoryColor = (category: string): string => {
    const categoryColors: Record<string, string> = {
      'برمجة': colors.primary,
      'لغات': colors.success,
      'إدارة وتسويق': colors.warning,
      'بيزنس': '#10B981',
      'مهارات متنوعة': '#EC4899',
      'إدارة أعمال': '#1E88E5',
      'تسويق': '#F59E0B',
      'تصميم': '#EC4899',
      'تقنية': '#10B981',
      'مالية': colors.error,
    };
    return categoryColors[category] || colors.secondary;
  };

  const handleEditCourse = (course: GeneralCourse) => {
    setEditCourse(course);
    setEditForm({
      title: course.title,
      description: course.description,
      price: course.price ? String(course.price) : '',
      category: course.category,
      image: undefined,
    });
    setEditModalVisible(true);
  };

  const handleEditFormChange = (field: string, value: any) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditImagePick = async () => {
    // Use expo-image-picker or similar here if needed
    Alert.alert('اختيار صورة', 'ميزة اختيار الصورة غير مفعلة في هذا النموذج التجريبي.');
  };

  const handleEditSubmit = async () => {
    if (!editCourse) return;
    setEditLoading(true);
    try {
      const token = await storage.getItem('token');
      const formData = new FormData();
      if (editForm.title) formData.append('title', editForm.title);
      if (editForm.description) formData.append('description', editForm.description);
      if (editForm.price) formData.append('price', editForm.price);
      if (editForm.category) formData.append('category', editForm.category);
      if (editForm.image) formData.append('image', editForm.image);

      const response = await baseUrl.put(`/api/general-courses/${editCourse.id}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Authorization: `Bearer ${token}`,
        },
      });
      if (response.data.success && response.data.course) {
        setCourses((prev) => prev.map((c) => (c.id === editCourse.id ? { ...c, ...response.data.course } : c)));
        setEditModalVisible(false);
        setEditCourse(null);
      } else {
        Alert.alert('خطأ', response.data.message || 'فشل في تحديث الكورس');
      }
    } catch (err: any) {
      Alert.alert('خطأ', err?.response?.data?.message || 'فشل في تحديث الكورس');
    } finally {
      setEditLoading(false);
    }
  };

  const handleDeleteCourse = async (courseId: number) => {
    Alert.alert(
      'تأكيد الحذف',
      'هل أنت متأكد أنك تريد حذف هذا الكورس؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await storage.getItem('token');
              const response = await baseUrl.delete(`/api/general-courses/${courseId}`, {
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              });
              if (response.data.success) {
                setCourses((prev) => prev.filter((c) => c.id !== courseId));
              } else {
                Alert.alert('خطأ', response.data.message || 'فشل في حذف الكورس');
              }
            } catch (err: any) {
              Alert.alert('خطأ', err?.response?.data?.message || 'فشل في حذف الكورس');
            }
          },
        },
      ]
    );
  };

  const renderCourseCard = (course: GeneralCourse) => {
    const categoryColor = getCategoryColor(course.category);
    const { width } = Dimensions.get('window');
    const cardWidth = width - 32;

    return (
      <TouchableOpacity
        key={course.id}
        style={[styles.courseCard, { width: cardWidth }]}
        onPress={() => {
          if (course.is_enrolled) {
            router.push(`/general-course/${course.id}` as never);
          }
        }}
        activeOpacity={0.8}
      >
        <View style={[styles.courseImageContainer, { backgroundColor: categoryColor + '20' }]}> 
          {course.image ? (
            <Image source={{ uri: course.image }} style={styles.courseImage} contentFit="cover" />
          ) : (
            <View style={[styles.courseImagePlaceholder, { backgroundColor: categoryColor }]}>
              <MaterialIcons name="school" size={48} color="#FFFFFF" />
            </View>
          )}
          <View style={[styles.categoryBadge, { backgroundColor: categoryColor }]}>
            <Text style={styles.categoryBadgeText}>{course.category}</Text>
          </View>
          {isAdmin && (
            <View style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                style={{ marginRight: 8, padding: 4, borderRadius: 20, backgroundColor: colors.warning }}
                onPress={() => handleEditCourse(course)}
                activeOpacity={0.7}
              >
                <MaterialIcons name="edit" size={22} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                style={{ padding: 4, borderRadius: 20, backgroundColor: colors.error }}
                onPress={() => handleDeleteCourse(course.id)}
                activeOpacity={0.7}
              >
                <MaterialIcons name="delete" size={22} color="#fff" />
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.courseContent}>
          <Text style={styles.courseTitle} numberOfLines={2}>
            {course.title}
          </Text>
          <Text style={styles.courseDescription} numberOfLines={2}>
            {course.description}
          </Text>

          <View style={styles.courseMeta}>
            <View style={styles.metaItem}>
              <MaterialIcons name="person" size={16} color={colors.secondary} />
              <Text style={styles.metaText}>{course.created_by_name}</Text>
            </View>
          </View>

          <View style={styles.courseFooter}>
            {course.status === 'locked' && !course.is_enrolled ? (
              <TouchableOpacity
                style={[styles.actionButton, { backgroundColor: categoryColor }]}
                onPress={() => handlePurchaseCourse(course.id)}
                activeOpacity={0.8}
              >
                <MaterialIcons name="shopping-cart" size={20} color="#FFFFFF" />
                <Text style={styles.actionButtonText}>شراء الكورس</Text>
                {course.price && (
                  <Text style={styles.priceInButton}> - {course.price.toFixed(2)} ج.م</Text>
                )}
              </TouchableOpacity>
            ) : course.is_enrolled ? (
              <TouchableOpacity
                style={[styles.actionButton, { backgroundColor: colors.success }]}
                onPress={() => router.push(`/general-course/${course.id}` as never)}
                activeOpacity={0.8}
              >
                <MaterialIcons name="play-circle-filled" size={20} color="#FFFFFF" />
                <Text style={styles.actionButtonText}>دخول للكورس</Text>
              </TouchableOpacity>
            ) : (
              course.price && (
                <View style={[styles.priceBadge, { backgroundColor: categoryColor }]}>
                  <Text style={styles.priceText}>{course.price.toFixed(2)} ج.م</Text>
                </View>
              )
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };
  // Edit Modal UI
  const renderEditModal = () => (
    <Modal
      visible={editModalVisible}
      animationType="slide"
      transparent
      onRequestClose={() => setEditModalVisible(false)}
    >
      <View style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ backgroundColor: colors.cardBackground, borderRadius: 16, padding: 24, width: '90%' }}>
          <Text style={{ fontSize: 20, fontWeight: 'bold', color: colors.text, marginBottom: 16, textAlign: 'center' }}>تعديل الكورس</Text>
          <TextInput
            style={{ borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 8, marginBottom: 12, padding: 8, color: colors.text }}
            placeholder="العنوان"
            value={editForm.title}
            onChangeText={(v) => handleEditFormChange('title', v)}
            placeholderTextColor={colors.secondary}
          />
          <TextInput
            style={{ borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 8, marginBottom: 12, padding: 8, color: colors.text, minHeight: 60, textAlignVertical: 'top' }}
            placeholder="الوصف"
            value={editForm.description}
            onChangeText={(v) => handleEditFormChange('description', v)}
            multiline
            placeholderTextColor={colors.secondary}
          />
          <TextInput
            style={{ borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 8, marginBottom: 12, padding: 8, color: colors.text }}
            placeholder="السعر"
            value={editForm.price}
            onChangeText={(v) => handleEditFormChange('price', v.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholderTextColor={colors.secondary}
          />
          <TextInput
            style={{ borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 8, marginBottom: 12, padding: 8, color: colors.text }}
            placeholder="التصنيف"
            value={editForm.category}
            onChangeText={(v) => handleEditFormChange('category', v)}
            placeholderTextColor={colors.secondary}
          />
          {/* صورة الكورس */}
          <TouchableOpacity
            style={{ borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 8, marginBottom: 12, padding: 12, alignItems: 'center', backgroundColor: colors.inputBackground }}
            onPress={handleEditImagePick}
          >
            <MaterialIcons name="image" size={22} color={colors.primary} />
            <Text style={{ color: colors.primary, marginTop: 4 }}>تغيير الصورة</Text>
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            <TouchableOpacity
              style={{ backgroundColor: colors.success, paddingHorizontal: 24, paddingVertical: 10, borderRadius: 8, flex: 1, marginRight: 8, alignItems: 'center' }}
              onPress={handleEditSubmit}
              disabled={editLoading}
            >
              <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>{editLoading ? 'جاري الحفظ...' : 'حفظ'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ backgroundColor: colors.error, paddingHorizontal: 24, paddingVertical: 10, borderRadius: 8, flex: 1, marginLeft: 8, alignItems: 'center' }}
              onPress={() => setEditModalVisible(false)}
              disabled={editLoading}
            >
              <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>إلغاء</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>جاري تحميل الكورسات...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.errorContainer}>
          <MaterialIcons name="error-outline" size={64} color={colors.error} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => fetchCourses()}>
            <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {renderEditModal()}
      {renderCreateModal()}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {courses.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="menu-book" size={64} color={colors.secondary} />
            <Text style={styles.emptyText}>لا توجد كورسات متاحة حالياً</Text>
          </View>
        ) : (
          <View style={styles.coursesGrid}>
            {courses.map(renderCourseCard)}
          </View>
        )}
      </ScrollView>
      {/* Floating Action Button for Admin */}
      {isAdmin && (
        <TouchableOpacity
          style={{
            position: 'absolute',
            bottom: 32,
            right: 24,
            backgroundColor: colors.primary,
            borderRadius: 32,
            width: 64,
            height: 64,
            justifyContent: 'center',
            alignItems: 'center',
            elevation: 6,
            shadowColor: colors.shadow,
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.18,
            shadowRadius: 8,
          }}
          onPress={() => setCreateModalVisible(true)}
          activeOpacity={0.85}
        >
          <MaterialIcons name="add" size={36} color="#fff" />
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: typeof Colors.light) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.cardBackground,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardBorder,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  headerIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.inputBackground,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.cardBorder,
  },
  headerText: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 4,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerSubtitle: {
    fontSize: 14,
    color: colors.secondary,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  coursesGrid: {
    gap: 16,
  },
  courseCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  courseImageContainer: {
    width: '100%',
    height: 180,
    position: 'relative',
    overflow: 'hidden',
  },
  courseImage: {
    width: '100%',
    height: '100%',
  },
  courseImagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  categoryBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  courseContent: {
    padding: 16,
  },
  courseTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
    textAlign: 'right',
    lineHeight: 24,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  courseDescription: {
    fontSize: 14,
    color: colors.secondary,
    marginBottom: 12,
    textAlign: 'right',
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  courseMeta: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 13,
    color: colors.secondary,
    fontFamily: Fonts?.arabic || undefined,
  },
  courseFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  studentsText: {
    fontSize: 13,
    color: colors.secondary,
    fontFamily: Fonts?.arabic || undefined,
  },
  priceBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  priceText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
    flex: 1,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  priceInButton: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.9,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  loadingText: {
    fontSize: 16,
    color: colors.secondary,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    gap: 16,
  },
  errorText: {
    fontSize: 16,
    color: colors.error,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    minHeight: 400,
  },
  emptyText: {
    fontSize: 18,
    color: colors.secondary,
    textAlign: 'center',
    marginTop: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
});

