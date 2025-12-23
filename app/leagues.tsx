import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

interface League {
  id: number;
  name: string;
  description?: string;
  image_url?: string;
  grade_id: number;
  grade_name?: string;
  matches_count: number;
  start_date: string;
  end_date: string;
  price: number | null;
  is_visible: boolean;
  is_subscribed?: boolean;
  is_enrolled?: boolean;
  created_at: string;
}

interface Grade {
  id: number;
  name: string;
}

export default function LeaguesScreen() {
  const router = useRouter();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string>('student');
  const [isAdmin, setIsAdmin] = useState(false);
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);
  
  // Create/Edit Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingLeague, setEditingLeague] = useState<League | null>(null);
  const [creating, setCreating] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    gradeId: '',
    matchesCount: '',
    startDate: '',
    endDate: '',
    description: '',
    price: '',
  });
  const [imageFile, setImageFile] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  
  // Join Modal States (Student)
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [joinLeague, setJoinLeague] = useState<League | null>(null);
  const [joining, setJoining] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successLeagueName, setSuccessLeagueName] = useState<string>('');
  const [successLeagueId, setSuccessLeagueId] = useState<number | null>(null);
  
  // Delete Confirmation
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  
  // Grades
  const [grades, setGrades] = useState<Grade[]>([]);
  const [gradesLoading, setGradesLoading] = useState(false);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenWidth(window.width);
    });
    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    checkUserRole();
    fetchLeagues();
    fetchGrades();
  }, []);

  const checkUserRole = async () => {
    try {
      const userStr = await AsyncStorage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        setUserRole(user?.role || 'student');
        setIsAdmin(user?.role === 'admin' || user?.role === 'teacher');
      }
    } catch (err) {
      console.error('Error checking user role:', err);
    }
  };

  const fetchLeagues = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await AsyncStorage.getItem('token');
      const userStr = await AsyncStorage.getItem('user');
      const user = userStr ? JSON.parse(userStr) : null;
      const role = user?.role || 'student';
      const endpoint = role === 'student' ? '/api/leagues/student' : '/api/leagues';
      
      const response = await baseUrl.get(endpoint, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      const data = Array.isArray(response?.data) 
        ? response.data 
        : (response?.data?.data || []);
      setLeagues(data);
    } catch (err: any) {
      console.error('Error fetching leagues:', err);
      setError('حدث خطأ في تحميل الدوريات');
      setLeagues([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchGrades = async () => {
    try {
      setGradesLoading(true);
      const token = await AsyncStorage.getItem('token');
      const response = await baseUrl.get('/api/users/grades', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      setGrades(response?.data?.grades || []);
    } catch (err) {
      console.error('Error fetching grades:', err);
    } finally {
      setGradesLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      gradeId: '',
      matchesCount: '',
      startDate: '',
      endDate: '',
      description: '',
      price: '',
    });
    setImageFile(null);
    setImagePreview(null);
    setIsEditMode(false);
    setEditingLeague(null);
  };

  const handleEdit = (league: League) => {
    setIsEditMode(true);
    setEditingLeague(league);
    setFormData({
      name: league.name || '',
      gradeId: league.grade_id?.toString() || '',
      matchesCount: league.matches_count?.toString() || '',
      startDate: league.start_date || '',
      endDate: league.end_date || '',
      description: league.description || '',
      price: league.price != null ? league.price.toString() : '',
    });
    setImagePreview(league.image_url || null);
    setIsModalOpen(true);
  };

  const handlePickImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('إذن مطلوب', 'نحتاج إلى إذن للوصول إلى الصور');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setImageFile(result.assets[0].uri);
        setImagePreview(result.assets[0].uri);
      }
    } catch (err) {
      console.error('Error picking image:', err);
      Alert.alert('خطأ', 'فشل في اختيار الصورة');
    }
  };

  const handleCreate = async () => {
    try {
      setCreating(true);
      const token = await AsyncStorage.getItem('token');
      
      const form = new FormData();
      if (formData.name) form.append('name', formData.name);
      if (formData.gradeId) form.append('grade_id', formData.gradeId);
      if (formData.matchesCount) form.append('matches_count', formData.matchesCount);
      if (formData.startDate) form.append('start_date', formData.startDate);
      if (formData.endDate) form.append('end_date', formData.endDate);
      if (formData.description) form.append('description', formData.description);
      if (formData.price !== '') form.append('price', formData.price || '0');
      
      if (imageFile) {
        const filename = imageFile.split('/').pop() || 'image.jpg';
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : `image/jpeg`;
        form.append('image', {
          uri: imageFile,
          name: filename,
          type,
        } as any);
      }

      await baseUrl.post('/api/leagues', form, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'multipart/form-data',
        },
      });

      Alert.alert('نجح', 'تم إنشاء الدوري بنجاح');
      await fetchLeagues();
      setIsModalOpen(false);
      resetForm();
    } catch (err: any) {
      console.error('Error creating league:', err);
      Alert.alert('خطأ', err?.response?.data?.message || 'فشل في إنشاء الدوري');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdate = async () => {
    if (!editingLeague) return;
    
    try {
      setCreating(true);
      const token = await AsyncStorage.getItem('token');
      
      const form = new FormData();
      if (formData.name) form.append('name', formData.name);
      if (formData.gradeId) form.append('grade_id', formData.gradeId);
      if (formData.matchesCount) form.append('matches_count', formData.matchesCount);
      if (formData.startDate) form.append('start_date', formData.startDate);
      if (formData.endDate) form.append('end_date', formData.endDate);
      if (formData.description) form.append('description', formData.description);
      if (formData.price !== '') form.append('price', formData.price || '0');
      
      if (imageFile) {
        const filename = imageFile.split('/').pop() || 'image.jpg';
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : `image/jpeg`;
        form.append('image', {
          uri: imageFile,
          name: filename,
          type,
        } as any);
      }

      await baseUrl.put(`/api/leagues/${editingLeague.id}`, form, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'multipart/form-data',
        },
      });

      Alert.alert('نجح', 'تم تحديث الدوري بنجاح');
      await fetchLeagues();
      setIsModalOpen(false);
      resetForm();
    } catch (err: any) {
      console.error('Error updating league:', err);
      Alert.alert('خطأ', err?.response?.data?.message || 'فشل في تحديث الدوري');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (leagueId: number) => {
    try {
      setDeleting(true);
      const token = await AsyncStorage.getItem('token');
      
      await baseUrl.delete(`/api/leagues/${leagueId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      Alert.alert('نجح', 'تم حذف الدوري بنجاح');
      await fetchLeagues();
      setDeleteConfirm(null);
    } catch (err: any) {
      console.error('Error deleting league:', err);
      Alert.alert('خطأ', 'فشل في حذف الدوري');
    } finally {
      setDeleting(false);
    }
  };

  const handleJoin = async () => {
    if (!joinLeague) return;
    
    try {
      setJoining(true);
      const token = await AsyncStorage.getItem('token');
      
      await baseUrl.post(`/api/leagues/${joinLeague.id}/join`, {}, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      setSuccessLeagueName(joinLeague.name);
      setSuccessLeagueId(joinLeague.id);
      setIsJoinModalOpen(false);
      setJoinLeague(null);
      setShowSuccessModal(true);
      await fetchLeagues();
    } catch (err: any) {
      console.error('Error joining league:', err);
      Alert.alert('خطأ', err?.response?.data?.message || 'فشل في الاشتراك في الدوري');
    } finally {
      setJoining(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const formatPrice = (value: number | null) => {
    if (value === null || value === undefined) return 'مجاني';
    return `${value.toLocaleString('ar-EG')} ج.م`;
  };

  const getColumnsCount = () => {
    if (screenWidth >= 1024) return 3;
    if (screenWidth >= 768) return 2;
    return 1;
  };

  const columnsCount = getColumnsCount();
  const cardWidth: number = columnsCount > 1 
    ? (screenWidth - 40 - (columnsCount - 1) * 16) / columnsCount
    : screenWidth - 40;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.loadingCard}>
          <View style={styles.loadingIconContainer}>
            <MaterialIcons name="emoji-events" size={64} color="#FFFFFF" />
          </View>
          <Text style={styles.loadingTitle}>جاري تحميل الدوريات</Text>
          <Text style={styles.loadingSubtitle}>نحضر لك أفضل الدوريات التعليمية...</Text>
          <ActivityIndicator size="large" color="#FFFFFF" style={styles.loadingSpinner} />
        </View>
        {Array.from({ length: 3 }).map((_, index) => (
          <View key={index} style={styles.skeletonCard}>
            <View style={styles.skeletonImage} />
            <View style={styles.skeletonContent}>
              <View style={styles.skeletonTitle} />
              <View style={styles.skeletonText} />
            </View>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Modern Header with Gradient */}
      <View style={styles.headerWrapper}>
        <View style={styles.headerGradient}>
          <View style={styles.headerContent}>
            <View style={styles.headerTop}>
              <View style={styles.headerIconWrapper}>
                <MaterialIcons name="emoji-events" size={28} color="#FFFFFF" />
              </View>
              <View style={styles.headerTextWrapper}>
                <Text style={styles.headerTitle}>الدوريات التعليمية</Text>
                <View style={styles.headerStatsRow}>
                  <View style={styles.headerStatBadge}>
                    <MaterialIcons name="list" size={16} color="#FFFFFF" />
                    <Text style={styles.headerStatText}>{leagues.length} دوري</Text>
                  </View>
                </View>
              </View>
            </View>
            {isAdmin && (
              <TouchableOpacity
                style={styles.createButton}
                onPress={() => {
                  resetForm();
                  setIsModalOpen(true);
                }}
                activeOpacity={0.8}
              >
                <View style={styles.createButtonGradient}>
                  <MaterialIcons name="add-circle" size={22} color="#FFFFFF" />
                  <Text style={styles.createButtonText}>إنشاء دوري جديد</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      <ScrollView 
        style={styles.scrollView} 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {error && leagues.length === 0 ? (
          <View style={styles.errorState}>
            <MaterialIcons name="error-outline" size={64} color="#F44336" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={fetchLeagues}>
              <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        ) : leagues.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconContainer}>
              <MaterialIcons name="emoji-events" size={80} color="#3B82F6" />
            </View>
            <Text style={styles.emptyTitle}>لا توجد دوريات حالياً</Text>
            {isAdmin && (
              <TouchableOpacity
                style={styles.createButton}
                onPress={() => {
                  resetForm();
                  setIsModalOpen(true);
                }}
              >
                <MaterialIcons name="add" size={20} color="#FFFFFF" />
                <Text style={styles.createButtonText}>إنشاء دوري الآن</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View 
            style={[
              styles.leaguesGrid,
              {
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
              }
            ]}
          >
            {leagues.map((league) => (
              <LeagueCard
                key={league.id}
                league={league}
                cardWidth={cardWidth}
                isAdmin={isAdmin}
                onEdit={() => handleEdit(league)}
                onDelete={() => setDeleteConfirm(league.id)}
                onJoin={() => {
                  setJoinLeague(league);
                  setIsJoinModalOpen(true);
                }}
                onEnter={() => router.push(`/league/${league.id}` as never)}
                formatDate={formatDate}
                formatPrice={formatPrice}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Create/Edit Modal */}
      <Modal
        visible={isModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setIsModalOpen(false);
          resetForm();
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isEditMode ? 'تعديل الدوري' : 'إنشاء دوري جديد'}
              </Text>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => {
                  setIsModalOpen(false);
                  resetForm();
                }}
              >
                <MaterialIcons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>اسم الدوري</Text>
                <TextInput
                  style={styles.formInput}
                  value={formData.name}
                  onChangeText={(text) => setFormData(prev => ({ ...prev, name: text }))}
                  placeholder="مثال: دوري العلوم المتقدم"
                />
              </View>

              <View style={styles.formRow}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>الصف الدراسي</Text>
                  <View style={styles.selectWrapper}>
                    <Text style={styles.selectText}>
                      {grades.find(g => g.id.toString() === formData.gradeId)?.name || 'اختر الصف'}
                    </Text>
                  </View>
                  <ScrollView style={styles.selectOptions}>
                    {grades.map((grade) => (
                      <TouchableOpacity
                        key={grade.id}
                        style={styles.selectOption}
                        onPress={() => setFormData(prev => ({ ...prev, gradeId: grade.id.toString() }))}
                      >
                        <Text style={styles.selectOptionText}>{grade.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>

                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>عدد المباريات</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.matchesCount}
                    onChangeText={(text) => setFormData(prev => ({ ...prev, matchesCount: text }))}
                    placeholder="5"
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={styles.formRow}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>تاريخ البداية</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.startDate}
                    onChangeText={(text) => setFormData(prev => ({ ...prev, startDate: text }))}
                    placeholder="YYYY-MM-DD"
                  />
                </View>

                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>تاريخ النهاية</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.endDate}
                    onChangeText={(text) => setFormData(prev => ({ ...prev, endDate: text }))}
                    placeholder="YYYY-MM-DD"
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>الوصف (اختياري)</Text>
                <TextInput
                  style={[styles.formInput, styles.textArea]}
                  value={formData.description}
                  onChangeText={(text) => setFormData(prev => ({ ...prev, description: text }))}
                  placeholder="وصف مفصل عن الدوري وأهدافه..."
                  multiline
                  numberOfLines={4}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>السعر (جنيه مصري) - اتركه فارغاً ليكون مجاني</Text>
                <TextInput
                  style={styles.formInput}
                  value={formData.price}
                  onChangeText={(text) => setFormData(prev => ({ ...prev, price: text }))}
                  placeholder="99"
                  keyboardType="numeric"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>صورة الدوري (اختياري)</Text>
                <TouchableOpacity style={styles.imagePickerButton} onPress={handlePickImage}>
                  <MaterialIcons name="image" size={20} color="#3B82F6" />
                  <Text style={styles.imagePickerText}>اختر صورة</Text>
                </TouchableOpacity>
                {imagePreview && (
                  <View style={styles.imagePreview}>
                    <Image source={{ uri: imagePreview }} style={styles.imagePreviewImage} />
                    <TouchableOpacity
                      style={styles.removeImageButton}
                      onPress={() => {
                        setImageFile(null);
                        setImagePreview(null);
                      }}
                    >
                      <MaterialIcons name="close" size={20} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => {
                  setIsModalOpen(false);
                  resetForm();
                }}
              >
                <Text style={styles.modalCancelButtonText}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitButton, creating && styles.modalSubmitButtonDisabled]}
                onPress={isEditMode ? handleUpdate : handleCreate}
                disabled={creating}
              >
                {creating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitButtonText}>
                    {isEditMode ? 'حفظ التغييرات' : 'إنشاء الدوري'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Join Modal */}
      <Modal
        visible={isJoinModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setIsJoinModalOpen(false);
          setJoinLeague(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {/* Header with Icon */}
            <View style={styles.joinModalHeader}>
              <View style={styles.joinModalIconContainer}>
                <MaterialIcons name="emoji-events" size={48} color="#FFFFFF" />
              </View>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => {
                  setIsJoinModalOpen(false);
                  setJoinLeague(null);
                }}
              >
                <MaterialIcons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.modalBody}
              contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 20 }}
              showsVerticalScrollIndicator={false}
            >
              {/* League Name */}
              <View style={styles.joinLeagueHeader}>
                <MaterialIcons name="sports-soccer" size={28} color="#3B82F6" />
                <Text style={styles.joinLeagueName}>{joinLeague?.name}</Text>
              </View>

              {/* League Image */}
              {joinLeague?.image_url && (
                <View style={styles.joinLeagueImageContainer}>
                  <Image
                    source={{ uri: joinLeague.image_url }}
                    style={styles.joinLeagueImage}
                    contentFit="cover"
                  />
                </View>
              )}

              {/* Price Card */}
              <View style={styles.joinPriceCard}>
                <View style={styles.joinPriceIconWrapper}>
                  <MaterialIcons 
                    name={joinLeague?.price == null ? "celebration" : "attach-money"} 
                    size={32} 
                    color={joinLeague?.price == null ? "#10B981" : "#F59E0B"} 
                  />
                </View>
                <View style={styles.joinPriceContent}>
                  <Text style={styles.joinPriceLabel}>سعر الاشتراك</Text>
                  <Text style={[
                    styles.joinPriceValue,
                    joinLeague?.price == null && styles.joinPriceValueFree
                  ]}>
                    {formatPrice(joinLeague?.price || null)}
                  </Text>
                </View>
              </View>

              {/* Free Join Message */}
              {joinLeague?.price == null && (
                <View style={styles.freeJoinBox}>
                  <View style={styles.freeJoinIconWrapper}>
                    <MaterialIcons name="check-circle" size={32} color="#10B981" />
                  </View>
                  <View style={styles.freeJoinContent}>
                    <Text style={styles.freeJoinTitle}>🎉 الدوري مجاني!</Text>
                    <Text style={styles.freeJoinText}>
                      يمكنك الاشتراك في هذا الدوري مجاناً والاستمتاع بجميع المباريات والميزات
                    </Text>
                  </View>
                </View>
              )}

              {/* League Info */}
              {joinLeague && (
                <View style={styles.joinLeagueInfo}>
                  <View style={styles.joinInfoItem}>
                    <MaterialIcons name="sports-soccer" size={20} color="#3B82F6" />
                    <Text style={styles.joinInfoText}>
                      {joinLeague.matches_count} مباراة
                    </Text>
                  </View>
                  {joinLeague.grade_name && (
                    <View style={styles.joinInfoItem}>
                      <MaterialIcons name="school" size={20} color="#3B82F6" />
                      <Text style={styles.joinInfoText}>{joinLeague.grade_name}</Text>
                    </View>
                  )}
                </View>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.joinCancelButton}
                onPress={() => {
                  setIsJoinModalOpen(false);
                  setJoinLeague(null);
                }}
                activeOpacity={0.7}
              >
                <MaterialIcons name="close" size={18} color="#64748B" />
                <Text style={styles.modalCancelButtonText}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.joinConfirmButton, joining && styles.modalSubmitButtonDisabled]}
                onPress={handleJoin}
                disabled={joining}
                activeOpacity={0.8}
              >
                {joining ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialIcons name="rocket-launch" size={20} color="#FFFFFF" />
                    <Text style={styles.joinConfirmButtonText}>تأكيد الاشتراك</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Success Modal */}
      <Modal
        visible={showSuccessModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSuccessModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.successModalContent}>
            <View style={styles.successIconContainer}>
              <View style={styles.successIconCircle}>
                <MaterialIcons name="check-circle" size={64} color="#10B981" />
              </View>
              <View style={styles.successStarsContainer}>
                <MaterialIcons name="star" size={24} color="#FCD34D" style={styles.successStar1} />
                <MaterialIcons name="star" size={20} color="#FCD34D" style={styles.successStar2} />
                <MaterialIcons name="star" size={22} color="#FCD34D" style={styles.successStar3} />
              </View>
            </View>

            <Text style={styles.successTitle}>🎉 تم الاشتراك بنجاح!</Text>
            <Text style={styles.successSubtitle}>مرحباً بك في</Text>
            <Text style={styles.successLeagueName}>{successLeagueName}</Text>

            <View style={styles.successInfoBox}>
              <View style={styles.successInfoItem}>
                <MaterialIcons name="sports-soccer" size={24} color="#3B82F6" />
                <Text style={styles.successInfoText}>ابدأ المباريات الآن</Text>
              </View>
              <View style={styles.successInfoItem}>
                <MaterialIcons name="emoji-events" size={24} color="#F59E0B" />
                <Text style={styles.successInfoText}>احصل على النقاط</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.successButton}
              onPress={() => {
                setShowSuccessModal(false);
                if (successLeagueId) {
                  router.push(`/league/${successLeagueId}` as never);
                }
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons name="arrow-forward" size={20} color="#FFFFFF" />
              <Text style={styles.successButtonText}>عرض الدوري</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.successCloseButton}
              onPress={() => setShowSuccessModal(false)}
              activeOpacity={0.7}
            >
              <Text style={styles.successCloseButtonText}>متابعة</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={deleteConfirm !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteConfirm(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={[styles.modalHeader, styles.deleteModalHeader]}>
              <Text style={styles.modalTitle}>تأكيد الحذف</Text>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setDeleteConfirm(null)}
              >
                <MaterialIcons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <MaterialIcons name="delete-outline" size={64} color="#EF4444" />
              <Text style={styles.deleteConfirmText}>
                هل أنت متأكد؟ سيتم حذف الدوري نهائياً مع جميع المباريات المرتبطة به.
              </Text>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setDeleteConfirm(null)}
              >
                <Text style={styles.modalCancelButtonText}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitButton, styles.deleteButton, deleting && styles.modalSubmitButtonDisabled]}
                onPress={() => deleteConfirm && handleDelete(deleteConfirm)}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialIcons name="delete" size={20} color="#FFFFFF" />
                    <Text style={styles.modalSubmitButtonText}>حذف نهائي</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

interface LeagueCardProps {
  league: League;
  cardWidth: number;
  isAdmin: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onJoin: () => void;
  onEnter: () => void;
  formatDate: (date: string) => string;
  formatPrice: (price: number | null) => string;
}

function LeagueCard({ 
  league, 
  cardWidth, 
  isAdmin, 
  onEdit, 
  onDelete, 
  onJoin, 
  onEnter,
  formatDate,
  formatPrice 
}: LeagueCardProps) {
  const isSubscribed = league.is_subscribed || league.is_enrolled;

  return (
    <View style={[styles.leagueCard, { width: cardWidth }]}>
      {/* Image Section */}
      <View style={styles.leagueImageWrapper}>
        <Image
          source={{
            uri: league.image_url || 'https://via.placeholder.com/400x250/3B82F6/ffffff?text=الدوري'
          }}
          style={styles.leagueImage}
          contentFit="cover"
        />
        
        {/* Badges */}
        <View style={styles.badgesContainer}>
          <View style={[styles.badge, league.price == null ? styles.badgeGreen : styles.badgeOrange]}>
            <Text style={styles.badgeText}>
              {formatPrice(league.price)}
            </Text>
          </View>
        </View>

        <View style={styles.statusBadgesContainer}>
          {typeof league.is_visible !== 'undefined' && (
            <View style={[styles.badge, league.is_visible ? styles.badgeBlue : styles.badgeGray]}>
              <Text style={styles.badgeText}>
                {league.is_visible ? 'ظاهر' : 'مخفي'}
              </Text>
            </View>
          )}
          {typeof league.is_subscribed !== 'undefined' && (
            <View style={[styles.badge, league.is_subscribed ? styles.badgeGreen : styles.badgeGray]}>
              <Text style={styles.badgeText}>
                {league.is_subscribed ? 'مشترك' : 'غير مشترك'}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Content Section */}
      <View style={styles.leagueContent}>
        <Text style={styles.leagueTitle} numberOfLines={2}>
          {league.name}
        </Text>
        
        {league.description && (
          <Text style={styles.leagueDescription} numberOfLines={2}>
            {league.description}
          </Text>
        )}

        {/* Stats */}
        <View style={styles.leagueStats}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{league.matches_count}</Text>
            <Text style={styles.statLabel}>مباراة</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statDate} numberOfLines={2}>
              {formatDate(league.start_date)} → {formatDate(league.end_date)}
            </Text>
          </View>
        </View>

        {/* Grade Badge */}
        <View style={styles.gradeBadgeContainer}>
          <View style={styles.gradeBadge}>
            <MaterialIcons name="school" size={16} color="#3B82F6" />
            <Text style={styles.gradeBadgeText}>
              {league.grade_name || `الصف ${league.grade_id}`}
            </Text>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.leagueActions}>
          {isAdmin ? (
            <View style={styles.adminActions}>
              <TouchableOpacity style={styles.editButton} onPress={onEdit}>
                <MaterialIcons name="edit" size={18} color="#FFFFFF" />
                <Text style={styles.editButtonText}>تعديل</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteButtonSmall} onPress={onDelete}>
                <MaterialIcons name="delete" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : (
            isSubscribed ? (
              <TouchableOpacity style={styles.enterButton} onPress={onEnter}>
                <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />
                <Text style={styles.enterButtonText}>عرض التفاصيل</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.joinButton} onPress={onJoin}>
                <MaterialIcons name="person-add" size={18} color="#FFFFFF" />
                <Text style={styles.joinButtonText}>اشترك</Text>
              </TouchableOpacity>
            )
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: 20,
  },
  loadingCard: {
    backgroundColor: '#3B82F6',
    borderRadius: 28,
    padding: 40,
    alignItems: 'center',
    marginBottom: 24,
    marginHorizontal: 20,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 12,
  },
  loadingIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  loadingTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  loadingSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  loadingSpinner: {
    marginTop: 8,
  },
  skeletonCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    marginHorizontal: 20,
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  skeletonImage: {
    width: '100%',
    height: 200,
    backgroundColor: '#E2E8F0',
  },
  skeletonContent: {
    padding: 20,
    gap: 12,
  },
  skeletonTitle: {
    height: 24,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    width: '70%',
  },
  skeletonText: {
    height: 16,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    width: '90%',
  },
  headerWrapper: {
    backgroundColor: '#FFFFFF',
    paddingBottom: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  headerGradient: {
    backgroundColor: '#3B82F6',
    paddingTop: 12,
    paddingBottom: 20,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerContent: {
    maxWidth: '100%',
  },
  headerTop: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  headerIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  headerTextWrapper: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.15)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  headerSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.95)',
    fontFamily: Fonts?.arabic || undefined,
  },
  headerStatsRow: {
    flexDirection: 'row-reverse',
    gap: 6,
    marginTop: 4,
  },
  headerStatBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  headerStatText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  createButton: {
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  createButtonGradient: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 14,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  createButtonText: {
    color: '#3B82F6',
    fontSize: 15,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  leaguesGrid: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  leagueCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E0F2FE',
  },
  leagueImageWrapper: {
    width: '100%',
    height: 180,
    position: 'relative',
    backgroundColor: '#EFF6FF',
  },
  leagueImage: {
    width: '100%',
    height: '100%',
  },
  badgesContainer: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  statusBadgesContainer: {
    position: 'absolute',
    top: 12,
    left: 12,
    gap: 8,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    marginBottom: 4,
  },
  badgeGreen: {
    backgroundColor: '#10B981',
  },
  badgeOrange: {
    backgroundColor: '#F59E0B',
  },
  badgeBlue: {
    backgroundColor: '#3B82F6',
  },
  badgeGray: {
    backgroundColor: '#6B7280',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  leagueContent: {
    padding: 18,
  },
  leagueTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 10,
    fontFamily: Fonts?.arabicBold || undefined,
    lineHeight: 26,
  },
  leagueDescription: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 14,
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  leagueStats: {
    flexDirection: 'row-reverse',
    gap: 10,
    marginBottom: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  statBox: {
    flex: 1,
    backgroundColor: '#F0F9FF',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  statValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#3B82F6',
    marginBottom: 4,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  statLabel: {
    fontSize: 11,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  statDate: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1E40AF',
    textAlign: 'center',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  gradeBadgeContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  gradeBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    gap: 8,
  },
  gradeBadgeText: {
    color: '#1E40AF',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  leagueActions: {
    marginTop: 8,
  },
  adminActions: {
    flexDirection: 'row-reverse',
    gap: 12,
  },
  editButton: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    borderRadius: 14,
    gap: 6,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  editButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  deleteButtonSmall: {
    width: 44,
    height: 44,
    backgroundColor: '#EF4444',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  enterButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3B82F6',
    paddingVertical: 14,
    borderRadius: 16,
    gap: 8,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  enterButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  joinButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 16,
    gap: 8,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  joinButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  errorState: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  errorText: {
    marginTop: 16,
    fontSize: 18,
    color: '#F44336',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyState: {
    paddingVertical: 80,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  emptyIconContainer: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '90%',
    paddingTop: 20,
  },
  modalHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  joinModalHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  joinModalIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  deleteModalHeader: {
    backgroundColor: '#EF4444',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 20,
    paddingBottom: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalCloseButton: {
    padding: 4,
  },
  modalBody: {
    maxHeight: 500,
  },
  modalBodyContent: {
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  formGroup: {
    marginBottom: 20,
  },
  formRow: {
    flexDirection: 'row-reverse',
    gap: 12,
    marginBottom: 20,
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 8,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  formInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#0F172A',
    fontFamily: Fonts?.arabic || undefined,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  selectWrapper: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  selectText: {
    fontSize: 16,
    color: '#0F172A',
    fontFamily: Fonts?.arabic || undefined,
  },
  selectOptions: {
    maxHeight: 200,
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  selectOption: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  selectOptionText: {
    fontSize: 16,
    color: '#0F172A',
    fontFamily: Fonts?.arabic || undefined,
  },
  imagePickerButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#EBF4FF',
    borderWidth: 2,
    borderColor: '#3B82F6',
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 8,
    justifyContent: 'center',
  },
  imagePickerText: {
    color: '#3B82F6',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imagePreview: {
    marginTop: 12,
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  imagePreviewImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  removeImageButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#EF4444',
    borderRadius: 20,
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalFooter: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 12,
  },
  modalCancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinCancelButton: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  modalCancelButtonText: {
    color: '#64748B',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalSubmitButton: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3B82F6',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  modalSubmitButtonDisabled: {
    opacity: 0.6,
  },
  modalSubmitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  deleteButton: {
    backgroundColor: '#EF4444',
  },
  joinLeagueHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  joinLeagueName: {
    flex: 1,
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  joinLeagueImageContainer: {
    width: '100%',
    height: 180,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 20,
    backgroundColor: '#EFF6FF',
  },
  joinLeagueImage: {
    width: '100%',
    height: '100%',
  },
  joinPriceCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 16,
  },
  joinPriceIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  joinPriceContent: {
    flex: 1,
  },
  joinPriceLabel: {
    fontSize: 14,
    color: '#64748B',
    marginBottom: 6,
    fontFamily: Fonts?.arabic || undefined,
  },
  joinPriceValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#F59E0B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  joinPriceValueFree: {
    color: '#10B981',
  },
  freeJoinBox: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    backgroundColor: '#ECFDF5',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#10B981',
    gap: 16,
  },
  freeJoinIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  freeJoinContent: {
    flex: 1,
  },
  freeJoinTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#065F46',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  freeJoinText: {
    fontSize: 14,
    color: '#047857',
    lineHeight: 22,
    fontFamily: Fonts?.arabic || undefined,
  },
  joinLeagueInfo: {
    flexDirection: 'row-reverse',
    gap: 12,
    marginTop: 8,
  },
  joinInfoItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  joinInfoText: {
    fontSize: 13,
    color: '#1E40AF',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  joinConfirmButton: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  joinConfirmButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  deleteConfirmText: {
    fontSize: 16,
    color: '#0F172A',
    textAlign: 'center',
    marginTop: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  successModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 32,
    alignItems: 'center',
    marginHorizontal: 20,
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.3,
    shadowRadius: 30,
    elevation: 20,
  },
  successIconContainer: {
    position: 'relative',
    marginBottom: 24,
  },
  successIconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#10B981',
  },
  successStarsContainer: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  successStar1: {
    position: 'absolute',
    top: -10,
    right: 20,
  },
  successStar2: {
    position: 'absolute',
    top: 10,
    left: -5,
  },
  successStar3: {
    position: 'absolute',
    bottom: -5,
    right: -5,
  },
  successTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
  },
  successSubtitle: {
    fontSize: 16,
    color: '#64748B',
    marginBottom: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  successLeagueName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#3B82F6',
    marginBottom: 24,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
  },
  successInfoBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  successInfoItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  successInfoText: {
    fontSize: 15,
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  successButton: {
    width: '100%',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3B82F6',
    paddingVertical: 16,
    borderRadius: 16,
    gap: 8,
    marginBottom: 12,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  successButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  successCloseButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  successCloseButtonText: {
    color: '#64748B',
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
});

