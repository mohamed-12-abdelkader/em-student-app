import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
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
  View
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
  const colorScheme = useColorScheme() ?? 'light';

  const colors = Colors[colorScheme as 'light' | 'dark'];
  const styles = useMemo(() => createStyles(colors, colorScheme), [colors, colorScheme]);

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
      const userStr = await storage.getItem('user');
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
      const token = await storage.getItem('token');
      const userStr = await storage.getItem('user');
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
      const token = await storage.getItem('token');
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
      const token = await storage.getItem('token');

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
      const token = await storage.getItem('token');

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
      const token = await storage.getItem('token');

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
      const token = await storage.getItem('token');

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
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.loadingCard, { backgroundColor: colors.cardBackground, shadowColor: colors.primary }]}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingTitle, { marginTop: 20 }]}>جاري تحميل البطولات...</Text>
        </View>
      </View>
    );
  }

  const activeLeagues = leagues.length;
  const userRank = "---"; // Placeholder for user rank logic if available

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Massive Hero Header */}
        <View style={styles.heroSection}>
          <LinearGradient
            colors={[colors.primary, '#1e293b']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroGradient}
          >
            <View style={styles.heroContent}>
              <View>
                <Text style={styles.heroSubtitle}>تحدى نفسك</Text>
                <Text style={styles.heroTitle}>الدوريات و البطولات</Text>
              </View>
              <View style={styles.heroIconCircle}>
                <MaterialIcons name="emoji-events" size={32} color={colors.primary} />
              </View>
            </View>

            {/* Floating Glass Stats */}
            <View style={styles.heroStatsRow}>
              <View style={styles.heroStatItem}>
                <Text style={styles.heroStatValue}>{activeLeagues}</Text>
                <Text style={styles.heroStatLabel}>بطولة نشطة</Text>
              </View>
              <View style={styles.heroStatDivider} />
              <View style={styles.heroStatItem}>
                <Text style={styles.heroStatValue}>{userRole === 'student' ? 'مشترك' : 'مدير'}</Text>
                <Text style={styles.heroStatLabel}>حالتك</Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* Action Bar */}
        {isAdmin && (
          <TouchableOpacity
            style={[styles.createFab, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
            onPress={() => {
              resetForm();
              setIsModalOpen(true);
            }}
            activeOpacity={0.8}
          >
            <MaterialIcons name="add" size={28} color="#FFFFFF" />
            <Text style={styles.createFabText}>إنشاء بطولة</Text>
          </TouchableOpacity>
        )}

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
            <MaterialIcons name="sports-esports" size={80} color={colors.secondary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد بطولات حالياً</Text>
            <Text style={[styles.emptySubtitle, { color: colors.secondary }]}>ترقب البطولات القادمة قريباً!</Text>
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
                colors={colors}
                isDark={colorScheme === 'dark'}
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
                <MaterialIcons name="close" size={24} color={colors.icon} />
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
                  <MaterialIcons name="image" size={20} color={colors.primary} />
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


            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 20 }}
              showsVerticalScrollIndicator={false}
            >
              {/* League Name */}
              <View style={styles.joinLeagueHeader}>
                <MaterialIcons name="sports-soccer" size={28} color={colors.primary} />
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
                    color={joinLeague?.price == null ? colors.success : colors.warning}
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
                      <MaterialIcons name="school" size={20} color={colors.primary} />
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
                <MaterialIcons name="close" size={18} color={colors.secondary} />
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
                <MaterialIcons name="check-circle" size={64} color={colors.success} />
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
  colors: any;
  isDark: boolean;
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
  formatPrice,
  colors,
  isDark
}: LeagueCardProps) {
  const isSubscribed = league.is_subscribed || league.is_enrolled;
  // Ticket style usually has a fixed height or auto height, let's use auto for body

  // Dynamic colors
  const activeColor = '#10B981';
  const primaryColor = '#3B82F6';
  const priceColor = league.price == null ? activeColor : '#F59E0B';

  return (
    <TouchableOpacity
      activeOpacity={0.95}
      onPress={isSubscribed || isAdmin ? onEnter : onJoin}
      style={[
        styles.leagueCard,
        {
          width: cardWidth,
          backgroundColor: colors.cardBackground,
          shadowColor: colors.shadow,
          shadowOpacity: isDark ? 0.3 : 0.1,
          shadowRadius: 15,
          elevation: 5,
        }
      ]}
    >
      {/* 1. Image Section (Top Half of Ticket) */}
      <View style={styles.cardImageContainer}>
        <Image
          source={{
            uri: league.image_url || 'https://via.placeholder.com/400x250/1e293b/ffffff?text=League'
          }}
          style={styles.cardCoverImage}
          contentFit="cover"
        />
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.7)']}
          style={StyleSheet.absoluteFill}
        />

        {/* Floating Grade Badge */}
        <View style={styles.cardGradeBadge}>
          <Text style={styles.cardGradeText}>
            {league.grade_name || `LVL ${league.grade_id}`}
          </Text>
        </View>

        {/* Status Strip (if subscribed) */}
        {isSubscribed && (
          <View style={styles.subscribedBanner}>
            <MaterialIcons name="verified" size={12} color="#fff" />
            <Text style={styles.subscribedText}>مشترك</Text>
          </View>
        )}
      </View>

      {/* 2. Ticket Separator (Dashed Line & Notches) */}
      <View style={styles.ticketSeparator}>
        <View style={[styles.ticketNotch, styles.ticketNotchLeft, { backgroundColor: colors.background }]} />
        <View style={styles.dashedLineContainer}>
          <View style={[styles.dashedLine, { borderColor: colors.border }]} />
        </View>
        <View style={[styles.ticketNotch, styles.ticketNotchRight, { backgroundColor: colors.background }]} />
      </View>

      {/* 3. Info Section (Bottom Half of Ticket) */}
      <View style={styles.cardInfoBody}>
        <View style={styles.cardHeaderRow}>
          <Text style={[styles.cardTitleNew, { color: colors.text }]} numberOfLines={1}>
            {league.name}
          </Text>
          <View style={[styles.priceTag, { backgroundColor: priceColor + '20' }]}>
            <Text style={[styles.priceTagText, { color: priceColor }]}>
              {formatPrice(league.price)}
            </Text>
          </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.cardStatsGrid}>
          <View style={styles.statItemNew}>
            <MaterialIcons name="sports-soccer" size={16} color={colors.secondary} />
            <Text style={[styles.statValueNew, { color: colors.text }]}>{league.matches_count}</Text>
            <Text style={[styles.statLabelNew, { color: colors.secondary }]}>مباراة</Text>
          </View>
          <View style={styles.verticalDivider} />
          <View style={styles.statItemNew}>
            <MaterialIcons name="event" size={16} color={colors.secondary} />
            <Text style={[styles.statValueNew, { color: colors.text, fontSize: 11 }]}>{formatDate(league.start_date)}</Text>
            <Text style={[styles.statLabelNew, { color: colors.secondary }]}>البداية</Text>
          </View>
        </View>

        {/* Action Button Row */}
        <View style={styles.cardActionRow}>
          {!isAdmin ? (
            <TouchableOpacity
              style={[
                styles.ticketActionButton,
                { backgroundColor: isSubscribed ? colors.surface : primaryColor }
              ]}
              onPress={isSubscribed ? onEnter : onJoin}
            >
              <Text style={[
                styles.ticketActionText,
                { color: isSubscribed ? colors.primary : '#FFF' }
              ]}>
                {isSubscribed ? 'دخول البطولة' : 'اشترك الآن'}
              </Text>
              <MaterialIcons
                name={isSubscribed ? "arrow-forward" : "add-circle-outline"}
                size={18}
                color={isSubscribed ? colors.primary : '#FFF'}
              />
            </TouchableOpacity>
          ) : (
            <View style={styles.adminActionRow}>
              <TouchableOpacity style={[styles.adminBtn, { backgroundColor: colors.primary }]} onPress={onEdit}>
                <MaterialIcons name="edit" size={18} color="#FFF" />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.adminBtn, { backgroundColor: '#EF4444' }]} onPress={onDelete}>
                <MaterialIcons name="delete" size={18} color="#FFF" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  // Hero Section
  heroSection: {
    marginBottom: 24,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  heroGradient: {
    paddingTop: 60,
    paddingBottom: 40,
    paddingHorizontal: 24,
  },
  heroContent: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 32,
  },
  heroSubtitle: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.7)',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'left',
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'left',
  },
  heroIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 10,
  },
  heroStatsRow: {
    flexDirection: 'row-reverse',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  heroStatItem: {
    flex: 1,
    alignItems: 'center',
  },
  heroStatDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginHorizontal: 10,
  },
  heroStatValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  heroStatLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    fontFamily: Fonts?.arabic || undefined,
    marginTop: 4,
  },

  // Create FAB
  createFab: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 20,
    marginBottom: 20,
    gap: 10,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  createFabText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },

  // Grid
  leaguesGrid: {
    paddingHorizontal: 20,
    gap: 20,
  },

  // Radical "Ticket" Card
  leagueCard: {
    borderRadius: 24,
    marginBottom: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(150, 150, 150, 0.2)',
  },
  cardImageContainer: {
    height: 140,
    width: '100%',
    position: 'relative',
  },
  cardCoverImage: {
    width: '100%',
    height: '100%',
  },
  cardGradeBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  cardGradeText: {
    color: '#E2E8F0',
    fontSize: 10,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  subscribedBanner: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: '#10B981',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  subscribedText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },

  // Ticket Separator
  ticketSeparator: {
    height: 20,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'transparent',
    marginTop: -10, // Pull up to overlap slightly or just bridge the gap
    zIndex: 1,
  },
  ticketNotch: {
    width: 20,
    height: 20,
    borderRadius: 10,
    position: 'absolute',
    top: 0,
    zIndex: 2,
  },
  ticketNotchLeft: {
    left: -10,
  },
  ticketNotchRight: {
    right: -10,
  },
  dashedLineContainer: {
    flex: 1,
    height: 1,
    overflow: 'hidden',
    marginHorizontal: 16,
    justifyContent: 'center',
  },
  dashedLine: {
    width: '100%',
    height: 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 1,
  },

  // Body
  cardInfoBody: {
    padding: 16,
    paddingTop: 8,
  },
  cardHeaderRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardTitleNew: {
    flex: 1,
    fontSize: 18,
    fontWeight: '900',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'left',
    marginLeft: 8,
  },
  priceTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  priceTagText: {
    fontWeight: 'bold',
    fontSize: 12,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  cardStatsGrid: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: 'rgba(150, 150, 150, 0.05)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 16,
    justifyContent: 'space-around',
  },
  statItemNew: {
    alignItems: 'center',
    gap: 4,
  },
  statValueNew: {
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  statLabelNew: {
    fontSize: 10,
    fontFamily: Fonts?.arabic || undefined,
  },
  verticalDivider: {
    width: 1,
    height: '80%',
    backgroundColor: 'rgba(150, 150, 150, 0.2)',
  },
  cardActionRow: {
    flexDirection: 'row-reverse',
  },
  ticketActionButton: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    gap: 8,
  },
  ticketActionText: {
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  adminActionRow: {
    flexDirection: 'row-reverse',
    gap: 8,
    width: '100%',
  },
  adminBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
  },

  // Loading & Error states
  loadingContainer: {
    flex: 1,
    paddingTop: 60,
  },
  loadingCard: {
    margin: 20,
    padding: 40,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingTitle: {
    fontSize: 18,
    fontFamily: Fonts?.arabicBold || undefined,
    color: '#FFFFFF',
  },
  errorState: {
    padding: 40,
    alignItems: 'center',
  },
  errorText: {
    marginTop: 10,
    fontSize: 16,
    color: '#EF4444',
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 20,
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: '#3B82F6',
    borderRadius: 10,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 50
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 20,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptySubtitle: {
    fontSize: 14,
    marginTop: 8,
    fontFamily: Fonts?.arabic || undefined,
  },

  // Modal styles (keeping mostly formatted but cleaner)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    maxHeight: '90%',
    paddingTop: 24,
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

const createStyles = (colors: typeof Colors.light, theme: 'light' | 'dark') => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  heroSection: {
    marginBottom: 24,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  heroGradient: {
    paddingTop: 60,
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  heroContent: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  heroSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    marginBottom: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  heroIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  heroStatsRow: {
    flexDirection: 'row-reverse',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 20,
    padding: 16,
    justifyContent: 'space-around',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  heroStatItem: {
    alignItems: 'center',
    minWidth: 80,
  },
  heroStatValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  heroStatLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  heroStatDivider: {
    width: 1,
    height: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingCard: {
    backgroundColor: colors.cardBackground,
    padding: 32,
    borderRadius: 24,
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  loadingTitle: {
    fontSize: 18,
    fontFamily: Fonts?.arabicBold || undefined,
    color: colors.text,
    textAlign: 'center',
  },
  leaguesGrid: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  createFab: {
    position: 'absolute',
    bottom: 24,
    left: 24,
    zIndex: 50,
    backgroundColor: colors.primary,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 28,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
    gap: 8,
  },
  createFabText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
    marginTop: 20,
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptySubtitle: {
    fontSize: 16,
    color: colors.secondary,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  errorText: {
    fontSize: 16,
    color: colors.error,
    marginBottom: 20,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    borderWidth: 1,
    borderColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryButtonText: {
    color: colors.primary,
    fontFamily: Fonts?.arabic || undefined,
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: theme === 'dark' ? 'rgba(0, 0, 0, 0.9)' : 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.cardBackground,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    maxHeight: '90%',
    paddingTop: 24,
  },
  modalHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardBorder,
  },
  joinModalHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: colors.cardBackground,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  joinModalIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  deleteModalHeader: {
    backgroundColor: colors.error,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 20,
    paddingBottom: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.text,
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
    color: colors.text,
    marginBottom: 8,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  formInput: {
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
    fontFamily: Fonts?.arabic || undefined,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  selectWrapper: {
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  selectText: {
    fontSize: 16,
    color: colors.text,
    fontFamily: Fonts?.arabic || undefined,
  },
  selectOptions: {
    maxHeight: 200,
    marginTop: 8,
    backgroundColor: colors.cardBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  selectOption: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardBorder,
  },
  selectOptionText: {
    fontSize: 16,
    color: colors.text,
    fontFamily: Fonts?.arabic || undefined,
  },
  imagePickerButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: theme === 'dark' ? colors.surfaceVariant : '#EBF4FF',
    borderWidth: 2,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 8,
    justifyContent: 'center',
  },
  imagePickerText: {
    color: colors.primary,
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
    backgroundColor: colors.error,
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
    borderTopColor: colors.cardBorder,
    gap: 12,
  },
  modalCancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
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
    borderColor: colors.cardBorder,
    gap: 6,
  },
  modalCancelButtonText: {
    color: colors.secondary,
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalSubmitButton: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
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
    backgroundColor: colors.error,
  },
  joinLeagueHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardBorder,
  },
  joinLeagueName: {
    flex: 1,
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.text,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  joinLeagueImageContainer: {
    width: '100%',
    height: 180,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 20,
    backgroundColor: theme === 'dark' ? colors.surfaceVariant : '#EFF6FF',
  },
  joinLeagueImage: {
    width: '100%',
    height: '100%',
  },
  joinPriceCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: theme === 'dark' ? colors.surfaceVariant : '#F8FAFC',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: 16,
  },
  joinPriceIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: colors.cardBackground,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: colors.shadow,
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
    color: colors.secondary,
    marginBottom: 6,
    fontFamily: Fonts?.arabic || undefined,
  },
  joinPriceValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.warning,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  joinPriceValueFree: {
    color: colors.success,
  },
  freeJoinBox: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    backgroundColor: theme === 'dark' ? 'rgba(16, 185, 129, 0.1)' : '#ECFDF5',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: colors.success,
    gap: 16,
  },
  freeJoinIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.cardBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  freeJoinContent: {
    flex: 1,
  },
  freeJoinTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme === 'dark' ? '#34D399' : '#065F46',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  freeJoinText: {
    fontSize: 14,
    color: theme === 'dark' ? '#D1FAE5' : '#047857',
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
    backgroundColor: theme === 'dark' ? colors.surfaceVariant : '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  joinInfoText: {
    fontSize: 13,
    color: colors.primary,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  joinConfirmButton: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.success,
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
    shadowColor: colors.success,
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
    color: colors.text,
    textAlign: 'center',
    marginTop: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  successModalContent: {
    backgroundColor: colors.cardBackground,
    borderRadius: 28,
    padding: 32,
    alignItems: 'center',
    marginHorizontal: 20,
    maxWidth: 400,
    shadowColor: colors.shadow,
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
    backgroundColor: theme === 'dark' ? 'rgba(16, 185, 129, 0.1)' : '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: colors.success,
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
    color: colors.text,
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
  },
  successSubtitle: {
    fontSize: 16,
    color: colors.secondary,
    marginBottom: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  successLeagueName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: 24,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
  },
  successInfoBox: {
    width: '100%',
    backgroundColor: theme === 'dark' ? colors.surfaceVariant : '#F8FAFC',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  successInfoItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  successInfoText: {
    fontSize: 15,
    color: colors.text,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  successButton: {
    width: '100%',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 16,
    gap: 8,
    marginBottom: 12,
    shadowColor: colors.primary,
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
    color: colors.secondary,
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
});

