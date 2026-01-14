import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type Teacher = {
  id: number;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  description?: string;
  avatar?: string;
  courses_count: number;
  students_count: number;
  created_at: string;
  grades?: { id: number; name: string }[];
  facebook_url?: string;
  youtube_url?: string;
  tiktok_url?: string;
  whatsapp_number?: string;
};

type Grade = {
  id: number;
  name: string;
};

export default function AdminManagementScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);

  const [editFormData, setEditFormData] = useState({
    name: '',
    email: '',
    phone: '',
    description: '',
    subject: '',
    grade_ids: [] as string[],
    avatar: '',
    avatarPreview: '',
    avatarFile: null as ImagePicker.ImagePickerAsset | null,
    facebook_url: '',
    youtube_url: '',
    tiktok_url: '',
    whatsapp_number: '',
  });

  const fetchTeachers = useCallback(async () => {
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.get('/api/users/teachers', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setTeachers(response.data.teachers || []);
    } catch (error: any) {
      console.error('Error fetching teachers:', error);
      if (error.response?.status === 401) {
        router.replace('/login');
      } else {
        Alert.alert('خطأ', 'فشل في جلب بيانات المدرسين');
      }
    }
  }, [router]);

  const fetchGrades = useCallback(async () => {
    try {
      const response = await baseUrl.get('/api/users/grades');
      setGrades(response.data.grades || []);
    } catch (error) {
      console.error('Error fetching grades:', error);
    }
  }, []);

  const loadData = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (mode === 'initial') {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        await Promise.all([fetchTeachers(), fetchGrades()]);
      } catch (error) {
        console.error('Error loading data:', error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fetchTeachers, fetchGrades]
  );

  useEffect(() => {
    loadData('initial');
  }, [loadData]);

  const onRefresh = useCallback(() => {
    loadData('refresh');
  }, [loadData]);

  const handleDeleteTeacher = async () => {
    if (!selectedTeacher) return;

    try {
      setDeleteLoading(true);
      const token = await storage.getItem('token');
      await baseUrl.delete(`/api/users/teachers/${selectedTeacher.id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      Alert.alert('نجح', 'تم حذف المدرس بنجاح');
      setTeachers((prev) => prev.filter((teacher) => teacher.id !== selectedTeacher.id));
      setDeleteModalVisible(false);
      setSelectedTeacher(null);
    } catch (error: any) {
      console.error('Error deleting teacher:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'فشل في حذف المدرس');
    } finally {
      setDeleteLoading(false);
    }
  };

  const openDeleteDialog = (teacher: Teacher) => {
    setSelectedTeacher(teacher);
    setDeleteModalVisible(true);
  };

  const openEditModal = (teacher: Teacher) => {
    setSelectedTeacher(teacher);
    const selectedGradeIds = teacher.grades && Array.isArray(teacher.grades)
      ? teacher.grades.map((g) => g.id.toString())
      : [];

    setEditFormData({
      name: teacher.name,
      email: teacher.email,
      phone: teacher.phone || '',
      description: teacher.description || '',
      subject: teacher.subject,
      grade_ids: selectedGradeIds,
      avatar: teacher.avatar || '',
      avatarPreview: teacher.avatar
        ? teacher.avatar.startsWith('http')
          ? teacher.avatar
          : `http://localhost:8000/${teacher.avatar.replace(/^\/+/, '')}`
        : '',
      avatarFile: null,
      facebook_url: teacher.facebook_url || '',
      youtube_url: teacher.youtube_url || '',
      tiktok_url: teacher.tiktok_url || '',
      whatsapp_number: teacher.whatsapp_number || '',
    });
    setEditModalVisible(true);
  };

  const handleEditInputChange = (field: string, value: any) => {
    setEditFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleAvatarChange = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('صلاحية مطلوبة', 'يجب السماح بالوصول إلى الصور');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setEditFormData((prev) => ({
          ...prev,
          avatarPreview: result.assets[0].uri,
          avatarFile: result.assets[0],
        }));
      }
    } catch (error) {
      console.error('Error picking image:', error);
    }
  };

  const handleSaveEdit = async () => {
    if (!selectedTeacher) return;

    try {
      setEditLoading(true);
      const token = await storage.getItem('token');

      const gradeIds = Array.isArray(editFormData.grade_ids)
        ? editFormData.grade_ids.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id))
        : [];

      let updateData: any;
      let headers: any = {
        Authorization: `Bearer ${token}`,
      };

      if (editFormData.avatarFile) {
        // FormData for image upload
        const formData = new FormData();
        formData.append('name', editFormData.name);
        formData.append('email', editFormData.email);
        formData.append('phone', editFormData.phone || '');
        formData.append('description', editFormData.description || '');
        formData.append('subject', editFormData.subject);
        if (gradeIds.length > 0) {
          formData.append('grade_ids', JSON.stringify(gradeIds));
        }
        formData.append('facebook_url', editFormData.facebook_url || '');
        formData.append('youtube_url', editFormData.youtube_url || '');
        formData.append('tiktok_url', editFormData.tiktok_url || '');
        formData.append('whatsapp_number', editFormData.whatsapp_number || '');

        // Append image file
        const fileUri = editFormData.avatarFile.uri;
        const fileName = editFormData.avatarFile.fileName || `image-${Date.now()}.jpg`;
        const fileType = editFormData.avatarFile.mimeType || 'image/jpeg';

        formData.append('avatar', {
          uri: fileUri,
          type: fileType,
          name: fileName,
        } as any);

        updateData = formData;
        headers['Content-Type'] = 'multipart/form-data';
      } else {
        // JSON for text-only update
        updateData = {
          name: editFormData.name,
          email: editFormData.email,
          phone: editFormData.phone || '',
          description: editFormData.description || '',
          subject: editFormData.subject,
          grade_ids: gradeIds,
          facebook_url: editFormData.facebook_url || '',
          youtube_url: editFormData.youtube_url || '',
          tiktok_url: editFormData.tiktok_url || '',
          whatsapp_number: editFormData.whatsapp_number || '',
        };
        headers['Content-Type'] = 'application/json';
      }

      await baseUrl.put(`/api/users/teachers/${selectedTeacher.id}`, updateData, {
        headers,
      });

      Alert.alert('نجح', 'تم تحديث بيانات المدرس بنجاح');

      // Update in list
      const updatedGrades = gradeIds
        .map((id) => grades.find((g) => g.id === id))
        .filter(Boolean) as Grade[];

      setTeachers((prev) =>
        prev.map((teacher) =>
          teacher.id === selectedTeacher.id
            ? {
                ...teacher,
                name: editFormData.name,
                email: editFormData.email,
                phone: editFormData.phone,
                description: editFormData.description,
                subject: editFormData.subject,
                avatar: editFormData.avatarPreview || teacher.avatar,
                facebook_url: editFormData.facebook_url,
                youtube_url: editFormData.youtube_url,
                tiktok_url: editFormData.tiktok_url,
                whatsapp_number: editFormData.whatsapp_number,
                grades: updatedGrades,
              }
            : teacher
        )
      );

      setEditModalVisible(false);
      setSelectedTeacher(null);
    } catch (error: any) {
      console.error('Error updating teacher:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'فشل في تحديث بيانات المدرس');
    } finally {
      setEditLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const getTeacherAvatarUrl = (avatar?: string) => {
    if (!avatar) return undefined;
    if (avatar.startsWith('http')) return avatar;
    if (avatar.startsWith('/')) return `http://localhost:8000${avatar}`;
    return `http://localhost:8000/${avatar}`;
  };

  const totalCourses = teachers.reduce((sum, teacher) => sum + (teacher.courses_count || 0), 0);
  const totalStudents = teachers.reduce((sum, teacher) => sum + (teacher.students_count || 0), 0);

  // Calculate grid columns
  const numColumns = SCREEN_WIDTH >= 768 ? 3 : SCREEN_WIDTH >= 480 ? 2 : 1;
  const cardWidth = (SCREEN_WIDTH - 32 - 12 * (numColumns - 1)) / numColumns;

  if (loading) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.loadingScreen}
      >
        <SafeAreaView style={styles.loadingContainer} edges={['top']}>
          {/* Animated Background Blobs */}
          <View style={[styles.loadingBlob, styles.loadingBlob1, { backgroundColor: colorScheme === 'dark' ? colors.primary + '15' : 'rgba(59,130,246,0.1)' }]} />
          <View style={[styles.loadingBlob, styles.loadingBlob2, { backgroundColor: colorScheme === 'dark' ? '#8B5CF6' + '15' : 'rgba(139,92,246,0.1)' }]} />
          
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.loadingCard, { borderColor: colors.cardBorder }]}
          >
            <LinearGradient
              colors={[colors.primary + '20', colors.primary + '10']}
              style={styles.loadingIconWrapper}
            >
              <MaterialIcons name="admin-panel-settings" size={64} color={colors.primary} />
            </LinearGradient>
            <Text style={[styles.loadingTitle, { color: colors.text }]}>جاري التحميل...</Text>
            <Text style={[styles.loadingSubtitle, { color: colors.secondary }]}>يرجى الانتظار قليلاً</Text>
            <View style={styles.loadingSpinnerContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
            <View style={styles.loadingDots}>
              <View style={[styles.loadingDot, { backgroundColor: colors.primary }]} />
              <View style={[styles.loadingDot, { backgroundColor: colors.primary }]} />
              <View style={[styles.loadingDot, { backgroundColor: colors.primary }]} />
            </View>
          </LinearGradient>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Header */}
        <LinearGradient
          colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
          style={[styles.header, { borderBottomColor: colors.cardBorder }]}
        >
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.primary + '20' }]}>
            <MaterialIcons name="admin-panel-settings" size={28} color={colors.primary} />
          </View>
          <View style={styles.headerTextWrapper}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>إدارة المدرسين</Text>
            <Text style={[styles.headerSubtitle, { color: colors.secondary }]}>
              عرض وإدارة جميع المدرسين في المنصة
            </Text>
          </View>
        </View>
        </LinearGradient>

        <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Decorative Blobs */}
        <View style={[styles.blob, styles.blobTop, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(59,130,246,0.08)' }]} />
        <View style={[styles.blob, styles.blobBottom, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(168,85,247,0.08)' }]} />

        {/* Statistics Cards */}
        <View style={styles.statsContainer}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.primary + '20', colors.primary + '10'] : ['#3B82F6', '#2563EB']}
            style={[styles.statCard, { width: cardWidth }]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={[styles.statIconWrapper, { backgroundColor: colorScheme === 'dark' ? colors.primary + '30' : 'rgba(255,255,255,0.25)' }]}>
              <MaterialIcons name="people" size={32} color={colorScheme === 'dark' ? colors.primary : '#FFFFFF'} />
            </View>
            <Text style={[styles.statValue, { color: colorScheme === 'dark' ? colors.primary : '#FFFFFF' }]}>{teachers.length}</Text>
            <Text style={[styles.statLabel, { color: colorScheme === 'dark' ? colors.secondary : 'rgba(255,255,255,0.9)' }]}>إجمالي المدرسين</Text>
            <Text style={[styles.statHelp, { color: colorScheme === 'dark' ? colors.secondary : 'rgba(255,255,255,0.7)' }]}>مدرس نشط</Text>
          </LinearGradient>

          {/* All Students Card */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => router.push('/all-students' as never)}
            style={{ width: cardWidth }}
          >
            <LinearGradient
              colors={colorScheme === 'dark' ? ['#8B5CF6' + '20', '#8B5CF6' + '10'] : ['#8B5CF6', '#7C3AED']}
              style={[styles.statCard, { width: '100%' }]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <View style={[styles.statIconWrapper, { backgroundColor: colorScheme === 'dark' ? '#8B5CF6' + '30' : 'rgba(255,255,255,0.25)' }]}>
                <MaterialIcons name="school" size={32} color={colorScheme === 'dark' ? '#8B5CF6' : '#FFFFFF'} />
              </View>
              <Text style={[styles.statLabel, { color: colorScheme === 'dark' ? colors.secondary : 'rgba(255,255,255,0.9)' }]}>كل الطلاب</Text>
              <Text style={[styles.statHelp, { color: colorScheme === 'dark' ? colors.secondary : 'rgba(255,255,255,0.7)' }]}>اضغط للعرض</Text>
              <MaterialIcons 
                name="arrow-forward" 
                size={20} 
                color={colorScheme === 'dark' ? '#8B5CF6' : '#FFFFFF'} 
                style={{ marginTop: 8, opacity: 0.9 }}
              />
            </LinearGradient>
          </TouchableOpacity>

          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.success + '20', colors.success + '10'] : ['#10B981', '#059669']}
            style={[styles.statCard, { width: cardWidth }]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={[styles.statIconWrapper, { backgroundColor: colorScheme === 'dark' ? colors.success + '30' : 'rgba(255,255,255,0.25)' }]}>
              <MaterialIcons name="menu-book" size={32} color={colorScheme === 'dark' ? colors.success : '#FFFFFF'} />
            </View>
            <Text style={[styles.statValue, { color: colorScheme === 'dark' ? colors.success : '#FFFFFF' }]}>{totalCourses}</Text>
            <Text style={[styles.statLabel, { color: colorScheme === 'dark' ? colors.secondary : 'rgba(255,255,255,0.9)' }]}>إجمالي الكورسات</Text>
            <Text style={[styles.statHelp, { color: colorScheme === 'dark' ? colors.secondary : 'rgba(255,255,255,0.7)' }]}>كورس متاح</Text>
          </LinearGradient>

          <LinearGradient
            colors={colorScheme === 'dark' ? ['#8B5CF6' + '20', '#8B5CF6' + '10'] : ['#8B5CF6', '#7C3AED']}
            style={[styles.statCard, { width: cardWidth }]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={[styles.statIconWrapper, { backgroundColor: colorScheme === 'dark' ? '#8B5CF6' + '30' : 'rgba(255,255,255,0.25)' }]}>
              <MaterialIcons name="school" size={32} color={colorScheme === 'dark' ? '#8B5CF6' : '#FFFFFF'} />
            </View>
            <Text style={[styles.statValue, { color: colorScheme === 'dark' ? '#8B5CF6' : '#FFFFFF' }]}>{totalStudents}</Text>
            <Text style={[styles.statLabel, { color: colorScheme === 'dark' ? colors.secondary : 'rgba(255,255,255,0.9)' }]}>إجمالي الطلاب</Text>
            <Text style={[styles.statHelp, { color: colorScheme === 'dark' ? colors.secondary : 'rgba(255,255,255,0.7)' }]}>طالب مسجل</Text>
          </LinearGradient>
        </View>

        {/* Teachers Grid */}
        {teachers.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="people-outline" size={64} color={colors.secondary} />
            <Text style={[styles.emptyText, { color: colors.secondary }]}>لا يوجد مدرسين حالياً</Text>
          </View>
        ) : (
          <View style={styles.teachersGrid}>
            {teachers.map((teacher) => (
              <View
                key={teacher.id}
                style={[
                  styles.teacherCard,
                  {
                    width: cardWidth,
                    backgroundColor: colors.cardBackground,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                <LinearGradient
                  colors={colorScheme === 'dark' ? ['transparent', 'transparent'] : ['rgba(59,130,246,0.03)', 'rgba(139,92,246,0.03)']}
                  style={styles.teacherCardGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                />
                {/* Avatar */}
                <View style={styles.teacherAvatarContainer}>
                  {teacher.avatar ? (
                    <View style={styles.teacherAvatarWrapper}>
                      <Image
                        source={{ uri: getTeacherAvatarUrl(teacher.avatar) }}
                        style={styles.teacherAvatar}
                        contentFit="cover"
                      />
                      <LinearGradient
                        colors={['transparent', 'rgba(0,0,0,0.1)']}
                        style={styles.avatarGradient}
                      />
                    </View>
                  ) : (
                    <LinearGradient
                      colors={[colors.primary + '30', colors.primary + '20']}
                      style={styles.teacherAvatarPlaceholder}
                    >
                      <MaterialIcons name="person" size={40} color={colors.primary} />
                    </LinearGradient>
                  )}
                </View>

                {/* Teacher Info */}
                <View style={styles.teacherInfo}>
                  <Text style={[styles.teacherName, { color: colors.text }]} numberOfLines={1}>
                    {teacher.name}
                  </Text>
                  <View style={[styles.teacherBadge, { backgroundColor: colors.primary + '20' }]}>
                    <Text style={[styles.teacherBadgeText, { color: colors.primary }]}>{teacher.subject}</Text>
                  </View>
                </View>

                {/* Contact Info */}
                <View style={styles.teacherContact}>
                  <View style={styles.contactRow}>
                    <MaterialIcons name="email" size={14} color={colors.primary} />
                    <Text style={[styles.contactText, { color: colors.text }]} numberOfLines={1}>
                      {teacher.email}
                    </Text>
                  </View>
                  {teacher.phone && (
                    <View style={styles.contactRow}>
                      <MaterialIcons name="phone" size={14} color={colors.success} />
                      <Text style={[styles.contactText, { color: colors.text }]}>{teacher.phone}</Text>
                    </View>
                  )}
                  {teacher.whatsapp_number && (
                    <View style={styles.contactRow}>
                      <MaterialIcons name="phone" size={14} color="#25D366" />
                      <Text style={[styles.contactText, { color: colors.text }]}>
                        واتساب: {teacher.whatsapp_number}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Social Links */}
                {(teacher.facebook_url || teacher.youtube_url || teacher.tiktok_url) && (
                  <View style={styles.socialLinks}>
                    {teacher.facebook_url && (
                      <TouchableOpacity
                        style={[styles.socialButton, { borderColor: colors.primary }]}
                        onPress={() => Linking.openURL(teacher.facebook_url!)}
                      >
                        <Text style={[styles.socialButtonText, { color: colors.primary }]}>📘</Text>
                      </TouchableOpacity>
                    )}
                    {teacher.youtube_url && (
                      <TouchableOpacity
                        style={[styles.socialButton, { borderColor: '#EF4444' }]}
                        onPress={() => Linking.openURL(teacher.youtube_url!)}
                      >
                        <Text style={[styles.socialButtonText, { color: '#EF4444' }]}>📺</Text>
                      </TouchableOpacity>
                    )}
                    {teacher.tiktok_url && (
                      <TouchableOpacity
                        style={[styles.socialButton, { borderColor: '#8B5CF6' }]}
                        onPress={() => Linking.openURL(teacher.tiktok_url!)}
                      >
                        <Text style={[styles.socialButtonText, { color: '#8B5CF6' }]}>🎵</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {/* Description */}
                {teacher.description && (
                  <Text style={[styles.teacherDescription, { color: colors.secondary }]} numberOfLines={2}>
                    {teacher.description}
                  </Text>
                )}

                {/* Stats */}
                <View style={styles.teacherStats}>
                  <View style={styles.statItem}>
                    <MaterialIcons name="menu-book" size={16} color={colors.success} />
                    <Text style={[styles.teacherStatValue, { color: colors.success }]}>{teacher.courses_count}</Text>
                    <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>كورس</Text>
                  </View>
                  <View style={styles.statItem}>
                    <MaterialIcons name="school" size={16} color="#8B5CF6" />
                    <Text style={[styles.teacherStatValue, { color: '#8B5CF6' }]}>{teacher.students_count}</Text>
                    <Text style={[styles.teacherStatLabel, { color: colors.secondary }]}>طالب</Text>
                  </View>
                </View>

                {/* Created Date */}
                <View style={styles.createdDate}>
                  <MaterialIcons name="calendar-today" size={12} color={colors.secondary} />
                  <Text style={[styles.createdDateText, { color: colors.secondary }]}>
                    انضم في {formatDate(teacher.created_at)}
                  </Text>
                </View>

                {/* Action Buttons */}
                <View style={styles.actionButtons}>
                  <LinearGradient
                    colors={[colors.primary + '20', colors.primary + '10']}
                    style={[styles.actionButton, { borderColor: colors.primary }]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <TouchableOpacity
                      style={styles.actionButtonContent}
                      onPress={() => openEditModal(teacher)}
                    >
                      <MaterialIcons name="edit" size={18} color={colors.primary} />
                      <Text style={[styles.actionButtonText, { color: colors.primary }]}>تعديل</Text>
                    </TouchableOpacity>
                  </LinearGradient>
                  <LinearGradient
                    colors={[colors.error + '20', colors.error + '10']}
                    style={[styles.actionButton, { borderColor: colors.error }]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <TouchableOpacity
                      style={styles.actionButtonContent}
                      onPress={() => openDeleteDialog(teacher)}
                    >
                      <MaterialIcons name="delete" size={18} color={colors.error} />
                      <Text style={[styles.actionButtonText, { color: colors.error }]}>حذف</Text>
                    </TouchableOpacity>
                  </LinearGradient>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      </SafeAreaView>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={deleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalIconWrapper, { backgroundColor: colors.error + '20' }]}>
              <MaterialIcons name="warning" size={32} color={colors.error} />
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>حذف المدرس</Text>
            <Text style={[styles.modalMessage, { color: colors.text }]}>
              هل أنت متأكد من حذف المدرس{' '}
              <Text style={[styles.modalBold, { color: colors.error }]}>{selectedTeacher?.name}</Text>؟ هذا الإجراء
              لا يمكن التراجع عنه.
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.surfaceVariant }]}
                onPress={() => {
                  setDeleteModalVisible(false);
                  setSelectedTeacher(null);
                }}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.error }]}
                onPress={handleDeleteTeacher}
                disabled={deleteLoading}
              >
                {deleteLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalButtonTextDelete}>حذف</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Edit Modal */}
      <Modal
        visible={editModalVisible}
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <LinearGradient
          colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
          style={styles.modalContainer}
        >
          <SafeAreaView style={styles.modalSafeArea} edges={['top']}>
            <LinearGradient
              colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
              style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}
            >
            <TouchableOpacity onPress={() => setEditModalVisible(false)}>
              <MaterialIcons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.modalHeaderTitle, { color: colors.text }]}>تعديل بيانات المدرس</Text>
            <View style={{ width: 24 }} />
          </LinearGradient>

          <ScrollView style={styles.editModalContent} contentContainerStyle={styles.editModalScrollContent}>
            {/* Avatar */}
            <View style={styles.editAvatarSection}>
              <Text style={[styles.editLabel, { color: colors.text }]}>صورة المدرس</Text>
              <View style={styles.editAvatarContainer}>
                {editFormData.avatarPreview ? (
                  <Image source={{ uri: editFormData.avatarPreview }} style={styles.editAvatar} contentFit="cover" />
                ) : editFormData.avatar ? (
                  <Image source={{ uri: getTeacherAvatarUrl(editFormData.avatar) }} style={styles.editAvatar} contentFit="cover" />
                ) : (
                  <View style={[styles.editAvatarPlaceholder, { backgroundColor: colors.surfaceVariant }]}>
                    <MaterialIcons name="person" size={40} color={colors.secondary} />
                  </View>
                )}
                <TouchableOpacity
                  style={[styles.changeAvatarButton, { backgroundColor: colors.primary }]}
                  onPress={handleAvatarChange}
                >
                  <MaterialIcons name="camera-alt" size={18} color="#FFFFFF" />
                  <Text style={styles.changeAvatarText}>تغيير الصورة</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Name and Email */}
            <View style={styles.editFormRow}>
              <View style={styles.editFormField}>
                <Text style={[styles.editLabel, { color: colors.text }]}>اسم المدرس *</Text>
                <TextInput
                  style={[styles.editInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={editFormData.name}
                  onChangeText={(value) => handleEditInputChange('name', value)}
                  placeholder="أدخل اسم المدرس"
                  placeholderTextColor={colors.secondary}
                />
              </View>
              <View style={styles.editFormField}>
                <Text style={[styles.editLabel, { color: colors.text }]}>البريد الإلكتروني *</Text>
                <TextInput
                  style={[styles.editInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={editFormData.email}
                  onChangeText={(value) => handleEditInputChange('email', value)}
                  placeholder="أدخل البريد الإلكتروني"
                  placeholderTextColor={colors.secondary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
            </View>

            {/* Phone and Subject */}
            <View style={styles.editFormRow}>
              <View style={styles.editFormField}>
                <Text style={[styles.editLabel, { color: colors.text }]}>رقم الهاتف</Text>
                <TextInput
                  style={[styles.editInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                  value={editFormData.phone}
                  onChangeText={(value) => handleEditInputChange('phone', value)}
                  placeholder="أدخل رقم الهاتف"
                  placeholderTextColor={colors.secondary}
                  keyboardType="phone-pad"
                />
              </View>
              <View style={styles.editFormField}>
                <Text style={[styles.editLabel, { color: colors.text }]}>المادة الدراسية *</Text>
                <View style={[styles.editSelect, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                  <Text style={[styles.editSelectText, { color: colors.text }]}>{editFormData.subject || 'اختر المادة'}</Text>
                  <MaterialIcons name="arrow-drop-down" size={24} color={colors.secondary} />
                </View>
                {/* Subject Picker - Simplified for now */}
                <View style={styles.subjectOptions}>
                  {['رياضيات', 'فيزياء', 'كيمياء', 'أحياء', 'تاريخ', 'جغرافيا', 'لغة عربية', 'لغة إنجليزية', 'فلسفة', 'اقتصاد'].map((subject) => (
                    <TouchableOpacity
                      key={subject}
                      style={[
                        styles.subjectOption,
                        {
                          backgroundColor: editFormData.subject === subject ? colors.primary + '20' : colors.surfaceVariant,
                          borderColor: editFormData.subject === subject ? colors.primary : colors.cardBorder,
                        },
                      ]}
                      onPress={() => handleEditInputChange('subject', subject)}
                    >
                      <Text style={[styles.subjectOptionText, { color: editFormData.subject === subject ? colors.primary : colors.text }]}>
                        {subject}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

            {/* Description */}
            <View style={styles.editFormField}>
              <Text style={[styles.editLabel, { color: colors.text }]}>الوصف</Text>
              <TextInput
                style={[
                  styles.editTextarea,
                  { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text },
                ]}
                value={editFormData.description}
                onChangeText={(value) => handleEditInputChange('description', value)}
                placeholder="أدخل وصفاً مختصراً عن المدرس"
                placeholderTextColor={colors.secondary}
                multiline
                numberOfLines={3}
              />
            </View>

            {/* Grades */}
            <View style={styles.editFormField}>
              <Text style={[styles.editLabel, { color: colors.text }]}>الصفوف الدراسية</Text>
              <Text style={[styles.editHelpText, { color: colors.secondary }]}>اختر الصفوف الدراسية التي يدرسها المدرس</Text>
              <View style={styles.gradesContainer}>
                {grades.map((grade) => {
                  const isSelected = editFormData.grade_ids.includes(grade.id.toString());
                  return (
                    <TouchableOpacity
                      key={grade.id}
                      style={[
                        styles.gradeChip,
                        {
                          backgroundColor: isSelected ? colors.primary + '20' : colors.surfaceVariant,
                          borderColor: isSelected ? colors.primary : colors.cardBorder,
                        },
                      ]}
                      onPress={() => {
                        const newGradeIds = isSelected
                          ? editFormData.grade_ids.filter((id) => id !== grade.id.toString())
                          : [...editFormData.grade_ids, grade.id.toString()];
                        handleEditInputChange('grade_ids', newGradeIds);
                      }}
                    >
                      <Text style={[styles.gradeChipText, { color: isSelected ? colors.primary : colors.text }]}>
                        {grade.name}
                      </Text>
                      {isSelected && <MaterialIcons name="check" size={16} color={colors.primary} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Social Links */}
            <View style={styles.editFormField}>
              <Text style={[styles.editSectionTitle, { color: colors.text }]}>الروابط الاجتماعية</Text>
              <View style={styles.editFormRow}>
                <View style={styles.editFormField}>
                  <Text style={[styles.editLabel, { color: colors.text }]}>رابط الفيسبوك</Text>
                  <TextInput
                    style={[styles.editInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                    value={editFormData.facebook_url}
                    onChangeText={(value) => handleEditInputChange('facebook_url', value)}
                    placeholder="https://facebook.com/teacher"
                    placeholderTextColor={colors.secondary}
                    keyboardType="url"
                    autoCapitalize="none"
                  />
                </View>
                <View style={styles.editFormField}>
                  <Text style={[styles.editLabel, { color: colors.text }]}>رابط اليوتيوب</Text>
                  <TextInput
                    style={[styles.editInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                    value={editFormData.youtube_url}
                    onChangeText={(value) => handleEditInputChange('youtube_url', value)}
                    placeholder="https://youtube.com/teacher"
                    placeholderTextColor={colors.secondary}
                    keyboardType="url"
                    autoCapitalize="none"
                  />
                </View>
              </View>
              <View style={styles.editFormRow}>
                <View style={styles.editFormField}>
                  <Text style={[styles.editLabel, { color: colors.text }]}>رابط التيك توك</Text>
                  <TextInput
                    style={[styles.editInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                    value={editFormData.tiktok_url}
                    onChangeText={(value) => handleEditInputChange('tiktok_url', value)}
                    placeholder="https://tiktok.com/@teacher"
                    placeholderTextColor={colors.secondary}
                    keyboardType="url"
                    autoCapitalize="none"
                  />
                </View>
                <View style={styles.editFormField}>
                  <Text style={[styles.editLabel, { color: colors.text }]}>رقم الواتساب</Text>
                  <TextInput
                    style={[styles.editInput, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, color: colors.text }]}
                    value={editFormData.whatsapp_number}
                    onChangeText={(value) => handleEditInputChange('whatsapp_number', value)}
                    placeholder="01234567890"
                    placeholderTextColor={colors.secondary}
                    keyboardType="phone-pad"
                  />
                </View>
              </View>
            </View>
          </ScrollView>

          <View style={[styles.editModalFooter, { backgroundColor: colors.cardBackground, borderTopColor: colors.cardBorder }]}>
            <TouchableOpacity
              style={[styles.editModalButton, { backgroundColor: colors.surfaceVariant }]}
              onPress={() => setEditModalVisible(false)}
            >
              <Text style={[styles.editModalButtonText, { color: colors.text }]}>إلغاء</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.editModalButton, { backgroundColor: colors.primary }]}
              onPress={handleSaveEdit}
              disabled={editLoading}
            >
              {editLoading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <MaterialIcons name="save" size={18} color="#FFFFFF" />
                  <Text style={styles.editModalButtonTextSave}>حفظ التغييرات</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>
        </LinearGradient>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingScreen: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingCard: {
    borderRadius: 28,
    borderWidth: 1.5,
    padding: 48,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 12,
    overflow: 'hidden',
  },
  loadingIconWrapper: {
    width: 112,
    height: 112,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  loadingTitle: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  loadingSubtitle: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 32,
    textAlign: 'center',
    opacity: 0.8,
  },
  loadingSpinnerContainer: {
    marginBottom: 20,
  },
  loadingDots: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  loadingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    opacity: 0.6,
  },
  loadingBlob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.4,
  },
  loadingBlob1: {
    width: 300,
    height: 300,
    top: -100,
    right: -100,
  },
  loadingBlob2: {
    width: 250,
    height: 250,
    bottom: -80,
    left: -80,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 18,
    borderBottomWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerIconWrapper: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  headerTextWrapper: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
    position: 'relative',
  },
  blob: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    opacity: 0.6,
  },
  blobTop: {
    top: -50,
    right: -50,
  },
  blobBottom: {
    bottom: -50,
    left: -50,
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
    justifyContent: 'flex-start',
  },
  statCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  statIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  statValue: {
    fontSize: 32,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  statLabel: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 4,
  },
  statHelp: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.8,
  },
  teachersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'flex-start',
  },
  teacherCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 4,
  },
  teacherCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  teacherAvatarContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  teacherAvatarWrapper: {
    position: 'relative',
    borderRadius: 50,
    overflow: 'hidden',
  },
  teacherAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  avatarGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 30,
  },
  teacherAvatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  teacherInfo: {
    alignItems: 'center',
    marginBottom: 12,
  },
  teacherName: {
    fontSize: 19,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  teacherBadge: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  teacherBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  teacherContact: {
    gap: 8,
    marginBottom: 12,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contactText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    flex: 1,
  },
  socialLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  socialButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.5)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  socialButtonText: {
    fontSize: 16,
  },
  teacherDescription: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 12,
    textAlign: 'center',
  },
  teacherStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  statItem: {
    alignItems: 'center',
    gap: 4,
  },
  teacherStatValue: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  teacherStatLabel: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  createdDate: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginBottom: 12,
  },
  createdDateText: {
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  actionButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  actionButtonText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 16,
  },
  emptyText: {
    fontSize: 17,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.7,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    borderRadius: 28,
    borderWidth: 1.5,
    padding: 32,
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 12,
  },
  modalIconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 16,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  modalMessage: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    lineHeight: 26,
    marginBottom: 28,
    textAlign: 'center',
    opacity: 0.9,
  },
  modalBold: {
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  modalButtonText: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalButtonTextDelete: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    color: '#FFFFFF',
  },
  modalContainer: {
    flex: 1,
  },
  modalSafeArea: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  editModalContent: {
    flex: 1,
  },
  editModalScrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  editAvatarSection: {
    marginBottom: 24,
  },
  editLabel: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 8,
  },
  editAvatarContainer: {
    alignItems: 'center',
    gap: 12,
  },
  editAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  editAvatarPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  changeAvatarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  changeAvatarText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  editFormRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  editFormField: {
    flex: 1,
    marginBottom: 16,
  },
  editInput: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  editTextarea: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    minHeight: 100,
    textAlignVertical: 'top',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  editSelect: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editSelectText: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  subjectOption: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  subjectOptionText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  editHelpText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 8,
  },
  gradesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  gradeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  gradeChipText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  editSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 12,
  },
  editModalFooter: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderTopWidth: 1,
  },
  editModalButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  editModalButtonText: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  editModalButtonTextSave: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    color: '#FFFFFF',
  },
});

