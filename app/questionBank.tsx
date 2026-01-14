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
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ==================== Types ====================
interface QuestionBank {
  id: number;
  name: string;
  description?: string;
  image_url?: string;
  grade_id: number;
  grade_name: string;
  grade_level?: number | null;
  is_active?: boolean;
  created_by?: number;
  created_at?: string;
  updated_at?: string;
  subjects_count?: number;
  chapters_count?: number;
  lessons_count?: number;
  questions_count?: number;
}

interface QuestionBanksResponse {
  success: boolean;
  data: QuestionBank[];
}

interface Grade {
  id: number;
  name: string;
}

// ==================== Main Component ====================
export default function QuestionBankScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  // State
  const [questionBanks, setQuestionBanks] = useState<QuestionBank[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(20);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGradeId, setSelectedGradeId] = useState<number | null>(null);
  const [isActiveFilter, setIsActiveFilter] = useState<boolean | null>(null);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  // Edit/Delete Modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [selectedBank, setSelectedBank] = useState<QuestionBank | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formGradeId, setFormGradeId] = useState<number | null>(null);
  const [formIsActive, setFormIsActive] = useState<boolean>(true);
  const [formImage, setFormImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [formImageUrl, setFormImageUrl] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Fetch grades for filter
  const fetchGrades = useCallback(async () => {
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.get<{ grades: Grade[] }>('/api/users/grades', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      // Extract grades from response
      // Response structure: { grades: [...] }
      const gradesData = response.data?.grades || [];
      setGrades(Array.isArray(gradesData) ? gradesData : []);
    } catch (err) {
      console.error('Error fetching grades:', err);
      setGrades([]);
    }
  }, []);

  // Fetch question banks
  const fetchQuestionBanks = useCallback(
    async (page: number = 1, showSpinner: boolean = true) => {
      try {
        if (showSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setError(null);

        const token = await storage.getItem('token');
        const params: any = {
          page,
          limit,
        };

        if (searchTerm.trim()) {
          params.search = searchTerm.trim();
        }
        if (selectedGradeId) {
          params.grade_id = selectedGradeId;
        }
        if (isActiveFilter !== null) {
          params.is_active = isActiveFilter;
        }

        const response = await baseUrl.get<QuestionBanksResponse>('/api/question-banks', {
          params,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (response.data?.success && Array.isArray(response.data.data)) {
          const banks = response.data.data || [];
          setQuestionBanks(banks);
          setTotal(banks.length);
          setCurrentPage(page);
          // If we have pagination info, use it, otherwise calculate from data length
          setTotalPages(Math.max(1, Math.ceil(banks.length / limit)));
        } else if (response.data?.success && response.data.data) {
          // Fallback: if data is not an array, try to extract question_banks
          const data = response.data.data as any;
          if (data.question_banks && Array.isArray(data.question_banks)) {
            setQuestionBanks(data.question_banks);
            setTotal(data.total || data.question_banks.length);
            setCurrentPage(data.page || page);
            setTotalPages(data.totalPages || Math.ceil((data.total || data.question_banks.length) / limit));
          } else {
            throw new Error('فشل في جلب بيانات بنوك الأسئلة');
          }
        } else {
          throw new Error('فشل في جلب بيانات بنوك الأسئلة');
        }
      } catch (err: any) {
        console.error('Error fetching question banks:', err);
        const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل بنوك الأسئلة';
        setError(errorMessage);
        if (err.response?.status === 401) {
          router.replace('/login');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [searchTerm, selectedGradeId, isActiveFilter, limit, router]
  );

  useEffect(() => {
    fetchGrades();
  }, [fetchGrades]);

  useEffect(() => {
    fetchQuestionBanks(1, true);
  }, [fetchQuestionBanks]);

  const onRefresh = useCallback(() => {
    fetchQuestionBanks(currentPage, false);
  }, [fetchQuestionBanks, currentPage]);

  const handlePageChange = useCallback(
    (page: number) => {
      if (page >= 1 && page <= totalPages) {
        setCurrentPage(page);
        fetchQuestionBanks(page, true);
      }
    },
    [totalPages, fetchQuestionBanks]
  );

  const handleSearch = useCallback(() => {
    setCurrentPage(1);
    fetchQuestionBanks(1, true);
  }, [fetchQuestionBanks]);

  const handleFilterChange = useCallback(() => {
    setCurrentPage(1);
    fetchQuestionBanks(1, true);
  }, [fetchQuestionBanks]);

  const clearFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedGradeId(null);
    setIsActiveFilter(null);
    setCurrentPage(1);
  }, []);

  const formatDate = (dateString: string): string => {
    try {
      return new Date(dateString).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  // Open edit modal
  const openEditModal = useCallback(async (bank: QuestionBank) => {
    setSelectedBank(bank);
    setFormName(bank.name);
    setFormDescription(bank.description || '');
    setFormGradeId(bank.grade_id);
    setFormIsActive(bank.is_active ?? true);
    setFormImage(null);
    setFormImageUrl(bank.image_url || '');

    // Fetch full bank data for editing
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.get<{ success: boolean; data: QuestionBank }>(
        `/api/question-banks/${bank.id}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );

      if (response.data?.success && response.data.data) {
        const fullBank = response.data.data;
        setFormName(fullBank.name);
        setFormDescription(fullBank.description || '');
        setFormGradeId(fullBank.grade_id);
        setFormIsActive(fullBank.is_active ?? true);
        setFormImageUrl(fullBank.image_url || '');
      }
    } catch (err) {
      console.error('Error fetching bank details:', err);
    }

    setEditModalVisible(true);
  }, []);

  // Close edit modal
  const closeEditModal = useCallback(() => {
    setEditModalVisible(false);
    setSelectedBank(null);
    setFormName('');
    setFormDescription('');
    setFormGradeId(null);
    setFormIsActive(true);
    setFormImage(null);
    setFormImageUrl('');
  }, []);

  // Open create modal
  const openCreateModal = useCallback(() => {
    setSelectedBank(null);
    setFormName('');
    setFormDescription('');
    setFormGradeId(null);
    setFormIsActive(true);
    setFormImage(null);
    setFormImageUrl('');
    setCreateModalVisible(true);
  }, []);

  // Close create modal
  const closeCreateModal = useCallback(() => {
    setCreateModalVisible(false);
    setSelectedBank(null);
    setFormName('');
    setFormDescription('');
    setFormGradeId(null);
    setFormIsActive(true);
    setFormImage(null);
    setFormImageUrl('');
  }, []);

  // Pick image
  const pickImage = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('الصلاحيات', 'نحتاج إذن للوصول للصور.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.length) return;
    setFormImage(result.assets[0]);
    setFormImageUrl('');
  }, []);

  // Create bank
  const handleCreateBank = useCallback(async () => {
    if (!formName.trim() || !formGradeId) {
      Alert.alert('خطأ', 'يرجى إدخال اسم بنك الأسئلة والصف الدراسي');
      return;
    }

    setCreating(true);
    try {
      const token = await storage.getItem('token');
      const fd = new FormData();
      fd.append('name', formName.trim());
      if (formDescription.trim()) {
        fd.append('description', formDescription.trim());
      }
      fd.append('grade_id', String(formGradeId));
      fd.append('is_active', String(formIsActive));

      if (formImage?.uri) {
        const name = formImage.fileName || `bank-${Date.now()}.jpg`;
        const type = formImage.mimeType || 'image/jpeg';
        // @ts-ignore - React Native FormData file shape
        fd.append('image', { uri: formImage.uri, name, type });
      } else if (formImageUrl) {
        fd.append('image_url', formImageUrl);
      }

      await baseUrl.post('/api/question-banks', fd, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      });

      Alert.alert('نجح', 'تم إنشاء بنك الأسئلة بنجاح');
      closeCreateModal();
      fetchQuestionBanks(currentPage, false);
    } catch (err: any) {
      console.error('Error creating bank:', err);
      Alert.alert('خطأ', err.response?.data?.message || 'حدث خطأ أثناء إنشاء بنك الأسئلة');
    } finally {
      setCreating(false);
    }
  }, [formName, formDescription, formGradeId, formIsActive, formImage, formImageUrl, closeCreateModal, fetchQuestionBanks, currentPage]);

  // Update bank
  const handleUpdateBank = useCallback(async () => {
    if (!selectedBank || !formName.trim() || !formGradeId) {
      Alert.alert('خطأ', 'يرجى إدخال جميع البيانات المطلوبة');
      return;
    }

    setSaving(true);
    try {
      const token = await storage.getItem('token');
      const fd = new FormData();
      fd.append('name', formName.trim());
      if (formDescription.trim()) {
        fd.append('description', formDescription.trim());
      }
      fd.append('grade_id', String(formGradeId));
      fd.append('is_active', String(formIsActive));

      if (formImage?.uri) {
        const name = formImage.fileName || `bank-${Date.now()}.jpg`;
        const type = formImage.mimeType || 'image/jpeg';
        // @ts-ignore - React Native FormData file shape
        fd.append('image', { uri: formImage.uri, name, type });
      } else if (formImageUrl) {
        fd.append('image_url', formImageUrl);
      }

      await baseUrl.put(`/api/question-banks/${selectedBank.id}`, fd, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      });

      Alert.alert('نجح', 'تم تحديث بنك الأسئلة بنجاح');
      closeEditModal();
      fetchQuestionBanks(currentPage, false);
    } catch (err: any) {
      console.error('Error updating bank:', err);
      Alert.alert('خطأ', err.response?.data?.message || 'حدث خطأ أثناء تحديث بنك الأسئلة');
    } finally {
      setSaving(false);
    }
  }, [selectedBank, formName, formDescription, formGradeId, formIsActive, formImage, formImageUrl, closeEditModal, fetchQuestionBanks, currentPage]);

  // Delete bank
  const handleDeleteBank = useCallback(async (bank: QuestionBank) => {
    Alert.alert(
      'حذف بنك الأسئلة',
      `هل أنت متأكد من حذف "${bank.name}"؟\n\nملاحظة: لن يتم الحذف إذا كان هناك مواد/فصول/دروس/أسئلة مرتبطة بالبنك.`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              const token = await storage.getItem('token');
              await baseUrl.delete(`/api/question-banks/${bank.id}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
              });

              Alert.alert('نجح', 'تم حذف بنك الأسئلة بنجاح');
              fetchQuestionBanks(currentPage, false);
            } catch (err: any) {
              console.error('Error deleting bank:', err);
              const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء حذف بنك الأسئلة';
              Alert.alert('خطأ', errorMessage);
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  }, [fetchQuestionBanks, currentPage]);

  // Calculate grid columns
  const numColumns = SCREEN_WIDTH >= 768 ? 3 : SCREEN_WIDTH >= 480 ? 2 : 1;
  const cardWidth = (SCREEN_WIDTH - 32 - 12 * (numColumns - 1)) / numColumns;

  if (loading && questionBanks.length === 0) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.loadingScreen}
      >
        <SafeAreaView style={styles.loadingContainer} edges={['top']}>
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
              <MaterialIcons name="quiz" size={64} color={colors.primary} />
            </LinearGradient>
            <Text style={[styles.loadingTitle, { color: colors.text }]}>جاري التحميل...</Text>
            <Text style={[styles.loadingSubtitle, { color: colors.secondary }]}>جاري تحميل بنوك الأسئلة</Text>
            <View style={styles.loadingSpinnerContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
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
      

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Decorative Blobs */}
          <View style={[styles.blob, styles.blobTop, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(59,130,246,0.08)' }]} />
          <View style={[styles.blob, styles.blobBottom, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(168,85,247,0.08)' }]} />

          {/* Search Bar */}
          <View style={[styles.searchContainer, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
            <MaterialIcons name="search" size={20} color={colors.secondary} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="البحث بالاسم أو الوصف..."
              placeholderTextColor={colors.secondary}
              value={searchTerm}
              onChangeText={setSearchTerm}
              onSubmitEditing={handleSearch}
            />
            
            {searchTerm.length > 0 && (
              <TouchableOpacity onPress={() => { setSearchTerm(''); handleSearch(); }} style={styles.clearButton}>
                <MaterialIcons name="close" size={18} color={colors.secondary} />
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={handleSearch} style={[styles.searchButton, { backgroundColor: colors.primary }]}>
              <MaterialIcons name="search" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            
          </View>
   <TouchableOpacity
              onPress={openCreateModal}
              style={[styles.addButton, { backgroundColor: colors.primary }]}
            >
                <Text style={[styles.clearFiltersText, { color: '#FFFFFF' }]}>   إنشاء بنك أسئله جديد</Text>
           
            </TouchableOpacity>
          {/* Filters */}
          {showFilters && (
            <View style={[styles.filtersContainer, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
              <View style={styles.filtersHeader}>
                <Text style={[styles.filtersTitle, { color: colors.text }]}>الفلاتر</Text>
                <TouchableOpacity onPress={clearFilters} style={styles.clearFiltersButton}>
                  <MaterialIcons name="clear-all" size={18} color={colors.primary} />
                  <Text style={[styles.clearFiltersText, { color: colors.primary }]}>مسح الكل</Text>
                </TouchableOpacity>
              </View>

              {/* Grade Filter */}
              <View style={styles.filterRow}>
                <Text style={[styles.filterLabel, { color: colors.secondary }]}>الصف الدراسي</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.gradeFilterScroll}>
                  <TouchableOpacity
                    onPress={() => {
                      setSelectedGradeId(null);
                      handleFilterChange();
                    }}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: selectedGradeId === null ? colors.primary : colors.surfaceVariant,
                        borderColor: selectedGradeId === null ? colors.primary : colors.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.filterChipText, { color: selectedGradeId === null ? '#FFFFFF' : colors.text }]}>
                      الكل
                    </Text>
                  </TouchableOpacity>
                  {grades.map((grade) => (
                    <TouchableOpacity
                      key={grade.id}
                      onPress={() => {
                        setSelectedGradeId(grade.id);
                        handleFilterChange();
                      }}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selectedGradeId === grade.id ? colors.primary : colors.surfaceVariant,
                          borderColor: selectedGradeId === grade.id ? colors.primary : colors.cardBorder,
                        },
                      ]}
                    >
                      <Text style={[styles.filterChipText, { color: selectedGradeId === grade.id ? '#FFFFFF' : colors.text }]}>
                        {grade.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              {/* Active Status Filter */}
              <View style={styles.filterRow}>
                <Text style={[styles.filterLabel, { color: colors.secondary }]}>الحالة</Text>
                <View style={styles.statusFilterContainer}>
                  <TouchableOpacity
                    onPress={() => {
                      setIsActiveFilter(null);
                      handleFilterChange();
                    }}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: isActiveFilter === null ? colors.primary : colors.surfaceVariant,
                        borderColor: isActiveFilter === null ? colors.primary : colors.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.filterChipText, { color: isActiveFilter === null ? '#FFFFFF' : colors.text }]}>
                      الكل
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setIsActiveFilter(true);
                      handleFilterChange();
                    }}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: isActiveFilter === true ? colors.success : colors.surfaceVariant,
                        borderColor: isActiveFilter === true ? colors.success : colors.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.filterChipText, { color: isActiveFilter === true ? '#FFFFFF' : colors.text }]}>
                      نشط
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setIsActiveFilter(false);
                      handleFilterChange();
                    }}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: isActiveFilter === false ? colors.error : colors.surfaceVariant,
                        borderColor: isActiveFilter === false ? colors.error : colors.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.filterChipText, { color: isActiveFilter === false ? '#FFFFFF' : colors.text }]}>
                      غير نشط
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}

          {/* Statistics */}
      

          {/* Question Banks Grid */}
          {error && questionBanks.length === 0 ? (
            <View style={styles.emptyContainer}>
              <LinearGradient
                colors={[colors.error + '20', colors.error + '10']}
                style={styles.emptyIconWrapper}
              >
                <MaterialIcons name="error-outline" size={64} color={colors.error} />
              </LinearGradient>
              <Text style={[styles.emptyText, { color: colors.text }]}>{error}</Text>
              <TouchableOpacity
                onPress={() => fetchQuestionBanks(currentPage, true)}
                style={[styles.retryButton, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
              </TouchableOpacity>
            </View>
          ) : questionBanks.length === 0 ? (
            <View style={styles.emptyContainer}>
              <LinearGradient
                colors={[colors.primary + '20', colors.primary + '10']}
                style={styles.emptyIconWrapper}
              >
                <MaterialIcons name="quiz" size={64} color={colors.primary} />
              </LinearGradient>
              <Text style={[styles.emptyText, { color: colors.text }]}>
                {searchTerm || selectedGradeId || isActiveFilter !== null ? 'لا توجد نتائج للبحث' : 'لا توجد بنوك أسئلة حالياً'}
              </Text>
              <Text style={[styles.emptySubtext, { color: colors.secondary }]}>
                {searchTerm || selectedGradeId || isActiveFilter !== null ? 'جرب البحث بكلمات مختلفة أو غير الفلاتر' : 'لم يتم العثور على أي بنوك أسئلة مسجلة'}
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.questionBanksGrid}>
                {questionBanks.map((bank) => (
                  <TouchableOpacity
                    key={bank.id}
                    style={[
                      styles.bankCard,
                      {
                        width: cardWidth,
                        backgroundColor: colors.cardBackground,
                        borderColor: colors.cardBorder,
                      },
                    ]}
                    onPress={() => router.push({ pathname: '/question-bank/[id]', params: { id: String(bank.id) } } as never)}
                    activeOpacity={0.7}
                  >
                    <LinearGradient
                      colors={colorScheme === 'dark' ? ['transparent', 'transparent'] : ['rgba(59,130,246,0.03)', 'rgba(139,92,246,0.03)']}
                      style={styles.bankCardGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    />
                    
                    {/* Bank Image */}
                    <View style={styles.bankImageContainer}>
                      {bank.image_url ? (
                        <Image source={{ uri: bank.image_url }} style={styles.bankImage} contentFit="cover" />
                      ) : (
                        <LinearGradient
                          colors={[colors.primary + '30', colors.primary + '20']}
                          style={styles.bankImagePlaceholder}
                        >
                          <MaterialIcons name="quiz" size={40} color={colors.primary} />
                        </LinearGradient>
                      )}
                      {bank.is_active && (
                        <View style={[styles.activeBadge, { backgroundColor: colors.success }]}>
                          <MaterialIcons name="check-circle" size={16} color="#FFFFFF" />
                          <Text style={styles.activeBadgeText}>نشط</Text>
                        </View>
                      )}
                    </View>

                    {/* Bank Info */}
                    <View style={styles.bankInfo}>
                      <Text style={[styles.bankName, { color: colors.text }]} numberOfLines={2}>
                        {bank.name}
                      </Text>
                      {bank.description && (
                        <Text style={[styles.bankDescription, { color: colors.secondary }]} numberOfLines={2}>
                          {bank.description}
                        </Text>
                      )}
                    </View>

                    {/* Bank Details */}
                    <View style={styles.bankDetails}>
                      <View style={[styles.detailRow, styles.detailRowContainer]}>
                        <View style={[styles.detailIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                          <MaterialIcons name="school" size={14} color={colors.primary} />
                        </View>
                        <Text style={[styles.detailText, { color: colors.text }]} numberOfLines={1}>
                          {bank.grade_name}
                        </Text>
                      </View>
                      
                      {/* Statistics */}
                      {(bank.questions_count !== undefined || bank.subjects_count !== undefined || bank.chapters_count !== undefined || bank.lessons_count !== undefined) && (
                        <View style={styles.statsRow}>
                          {bank.questions_count !== undefined && (
                            <View style={[styles.statBadge, { backgroundColor: colors.primary + '15' }]}>
                              <MaterialIcons name="quiz" size={12} color={colors.primary} />
                              <Text style={[styles.statBadgeText, { color: colors.primary }]}>
                                {bank.questions_count} سؤال
                              </Text>
                            </View>
                          )}
                          {bank.subjects_count !== undefined && (
                            <View style={[styles.statBadge, { backgroundColor: colors.success + '15' }]}>
                              <MaterialIcons name="book" size={12} color={colors.success} />
                              <Text style={[styles.statBadgeText, { color: colors.success }]}>
                                {bank.subjects_count} مادة
                              </Text>
                            </View>
                          )}
                        </View>
                      )}
                      
                      {bank.created_at && (
                        <View style={[styles.detailRow, styles.detailRowContainer]}>
                          <View style={[styles.detailIconWrapper, { backgroundColor: colors.secondary + '15' }]}>
                            <MaterialIcons name="calendar-today" size={14} color={colors.secondary} />
                          </View>
                          <Text style={[styles.detailText, { color: colors.text }]} numberOfLines={1}>
                            {formatDate(bank.created_at)}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionButtons}>
                      <TouchableOpacity
                        style={[styles.actionButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                        onPress={() => openEditModal(bank)}
                        activeOpacity={0.8}
                      >
                        <MaterialIcons name="edit" size={18} color={colors.primary} />
                        <Text style={[styles.actionButtonText, { color: colors.primary }]}>تعديل</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.actionButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                        onPress={() => handleDeleteBank(bank)}
                        disabled={deleting}
                        activeOpacity={0.8}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={[styles.actionButtonText, { color: colors.error }]}>حذف</Text>
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Pagination */}
              {totalPages > 1 && (
                <View style={[styles.paginationContainer, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                  <Text style={[styles.paginationText, { color: colors.secondary }]}>
                    صفحة {currentPage} من {totalPages} ({total} بنك)
                  </Text>
                  <View style={styles.paginationButtons}>
                    <TouchableOpacity
                      style={[styles.paginationButton, { backgroundColor: currentPage === 1 ? colors.surfaceVariant : colors.primary }]}
                      onPress={() => handlePageChange(currentPage - 1)}
                      disabled={currentPage === 1}
                    >
                      <MaterialIcons
                        name="chevron-right"
                        size={20}
                        color={currentPage === 1 ? colors.secondary : '#FFFFFF'}
                      />
                    </TouchableOpacity>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum;
                      if (totalPages <= 5) {
                        pageNum = i + 1;
                      } else if (currentPage <= 3) {
                        pageNum = i + 1;
                      } else if (currentPage >= totalPages - 2) {
                        pageNum = totalPages - 4 + i;
                      } else {
                        pageNum = currentPage - 2 + i;
                      }
                      return (
                        <TouchableOpacity
                          key={pageNum}
                          style={[
                            styles.paginationButton,
                            {
                              backgroundColor: currentPage === pageNum ? colors.primary : colors.surfaceVariant,
                            },
                          ]}
                          onPress={() => handlePageChange(pageNum)}
                        >
                          <Text
                            style={[
                              styles.paginationButtonText,
                              { color: currentPage === pageNum ? '#FFFFFF' : colors.text },
                            ]}
                          >
                            {pageNum}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    <TouchableOpacity
                      style={[styles.paginationButton, { backgroundColor: currentPage === totalPages ? colors.surfaceVariant : colors.primary }]}
                      onPress={() => handlePageChange(currentPage + 1)}
                      disabled={currentPage === totalPages}
                    >
                      <MaterialIcons
                        name="chevron-left"
                        size={20}
                        color={currentPage === totalPages ? colors.secondary : '#FFFFFF'}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Create Modal */}
      <Modal
        visible={createModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeCreateModal}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>إضافة بنك أسئلة جديد</Text>
              <TouchableOpacity onPress={closeCreateModal}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                {/* Name */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>اسم بنك الأسئلة *</Text>
                  <View style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formInputText, { color: colors.text }]}
                      placeholder="أدخل اسم بنك الأسئلة"
                      placeholderTextColor={colors.secondary}
                      value={formName}
                      onChangeText={setFormName}
                    />
                  </View>
                </View>

                {/* Description */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الوصف</Text>
                  <View style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formTextAreaText, { color: colors.text }]}
                      placeholder="أدخل وصف بنك الأسئلة"
                      placeholderTextColor={colors.secondary}
                      value={formDescription}
                      onChangeText={setFormDescription}
                      multiline
                      numberOfLines={4}
                    />
                  </View>
                </View>

                {/* Grade */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الصف الدراسي *</Text>
                  <ScrollView 
                    horizontal 
                    showsHorizontalScrollIndicator={false}
                    nestedScrollEnabled={true}
                    style={styles.gradeSelectScroll}
                    contentContainerStyle={styles.gradeSelectScrollContent}
                  >
                    {grades.map((grade) => (
                      <TouchableOpacity
                        key={grade.id}
                        onPress={() => setFormGradeId(grade.id)}
                        style={[
                          styles.gradeSelectChip,
                          {
                            backgroundColor: formGradeId === grade.id ? colors.primary : colors.surfaceVariant,
                            borderColor: formGradeId === grade.id ? colors.primary : colors.cardBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.gradeSelectChipText, { color: formGradeId === grade.id ? '#FFFFFF' : colors.text }]}>
                          {grade.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>

                {/* Is Active */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الحالة</Text>
                  <View style={styles.statusToggleContainer}>
                    <TouchableOpacity
                      onPress={() => setFormIsActive(true)}
                      style={[
                        styles.statusToggle,
                        {
                          backgroundColor: formIsActive ? colors.success : colors.surfaceVariant,
                          borderColor: formIsActive ? colors.success : colors.cardBorder,
                        },
                      ]}
                    >
                      <MaterialIcons name="check-circle" size={18} color={formIsActive ? '#FFFFFF' : colors.secondary} />
                      <Text style={[styles.statusToggleText, { color: formIsActive ? '#FFFFFF' : colors.text }]}>
                        نشط
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setFormIsActive(false)}
                      style={[
                        styles.statusToggle,
                        {
                          backgroundColor: !formIsActive ? colors.error : colors.surfaceVariant,
                          borderColor: !formIsActive ? colors.error : colors.cardBorder,
                        },
                      ]}
                    >
                      <MaterialIcons name="cancel" size={18} color={!formIsActive ? '#FFFFFF' : colors.secondary} />
                      <Text style={[styles.statusToggleText, { color: !formIsActive ? '#FFFFFF' : colors.text }]}>
                        غير نشط
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Image */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>صورة بنك الأسئلة</Text>
                  <View style={styles.imageActions}>
                    <TouchableOpacity
                      onPress={pickImage}
                      style={[styles.imageButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                    >
                      <MaterialIcons name="image" size={18} color={colors.primary} />
                      <Text style={[styles.imageButtonText, { color: colors.primary }]}>اختيار صورة</Text>
                    </TouchableOpacity>
                    {(formImage || formImageUrl) && (
                      <TouchableOpacity
                        onPress={() => {
                          setFormImage(null);
                          setFormImageUrl('');
                        }}
                        style={[styles.imageButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={[styles.imageButtonText, { color: colors.error }]}>إزالة</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {(formImage?.uri || formImageUrl) && (
                    <View style={[styles.imagePreview, { borderColor: colors.cardBorder }]}>
                      <Image
                        source={{ uri: formImage?.uri || formImageUrl }}
                        style={styles.imagePreviewImage}
                        contentFit="cover"
                      />
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
              <TouchableOpacity
                onPress={closeCreateModal}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreateBank}
                disabled={creating}
                style={[styles.modalButton, styles.modalButtonSave, { backgroundColor: colors.primary }]}
              >
                {creating ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>إنشاء</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Edit Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeEditModal}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>تعديل بنك الأسئلة</Text>
              <TouchableOpacity onPress={closeEditModal}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                {/* Name */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>اسم بنك الأسئلة</Text>
                  <View style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formInputText, { color: colors.text }]}
                      placeholder="أدخل اسم بنك الأسئلة"
                      placeholderTextColor={colors.secondary}
                      value={formName}
                      onChangeText={setFormName}
                    />
                  </View>
                </View>

                {/* Description */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الوصف</Text>
                  <View style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <TextInput
                      style={[styles.formTextAreaText, { color: colors.text }]}
                      placeholder="أدخل وصف بنك الأسئلة"
                      placeholderTextColor={colors.secondary}
                      value={formDescription}
                      onChangeText={setFormDescription}
                      multiline
                      numberOfLines={4}
                    />
                  </View>
                </View>

                {/* Grade */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الصف الدراسي</Text>
                  <ScrollView 
                    horizontal 
                    showsHorizontalScrollIndicator={false}
                    nestedScrollEnabled={true}
                    style={styles.gradeSelectScroll}
                    contentContainerStyle={styles.gradeSelectScrollContent}
                  >
                    {grades.map((grade) => (
                      <TouchableOpacity
                        key={grade.id}
                        onPress={() => setFormGradeId(grade.id)}
                        style={[
                          styles.gradeSelectChip,
                          {
                            backgroundColor: formGradeId === grade.id ? colors.primary : colors.surfaceVariant,
                            borderColor: formGradeId === grade.id ? colors.primary : colors.cardBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.gradeSelectChipText, { color: formGradeId === grade.id ? '#FFFFFF' : colors.text }]}>
                          {grade.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>

                {/* Is Active */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>الحالة</Text>
                  <View style={styles.statusToggleContainer}>
                    <TouchableOpacity
                      onPress={() => setFormIsActive(true)}
                      style={[
                        styles.statusToggle,
                        {
                          backgroundColor: formIsActive ? colors.success : colors.surfaceVariant,
                          borderColor: formIsActive ? colors.success : colors.cardBorder,
                        },
                      ]}
                    >
                      <MaterialIcons name="check-circle" size={18} color={formIsActive ? '#FFFFFF' : colors.secondary} />
                      <Text style={[styles.statusToggleText, { color: formIsActive ? '#FFFFFF' : colors.text }]}>
                        نشط
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setFormIsActive(false)}
                      style={[
                        styles.statusToggle,
                        {
                          backgroundColor: !formIsActive ? colors.error : colors.surfaceVariant,
                          borderColor: !formIsActive ? colors.error : colors.cardBorder,
                        },
                      ]}
                    >
                      <MaterialIcons name="cancel" size={18} color={!formIsActive ? '#FFFFFF' : colors.secondary} />
                      <Text style={[styles.statusToggleText, { color: !formIsActive ? '#FFFFFF' : colors.text }]}>
                        غير نشط
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Image */}
                <View style={styles.formGroup}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>صورة بنك الأسئلة</Text>
                  <View style={styles.imageActions}>
                    <TouchableOpacity
                      onPress={pickImage}
                      style={[styles.imageButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}
                    >
                      <MaterialIcons name="image" size={18} color={colors.primary} />
                      <Text style={[styles.imageButtonText, { color: colors.primary }]}>اختيار صورة</Text>
                    </TouchableOpacity>
                    {(formImage || formImageUrl) && (
                      <TouchableOpacity
                        onPress={() => {
                          setFormImage(null);
                          setFormImageUrl('');
                        }}
                        style={[styles.imageButton, { backgroundColor: colors.error + '15', borderColor: colors.error }]}
                      >
                        <MaterialIcons name="delete" size={18} color={colors.error} />
                        <Text style={[styles.imageButtonText, { color: colors.error }]}>إزالة</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {(formImage?.uri || formImageUrl) && (
                    <View style={[styles.imagePreview, { borderColor: colors.cardBorder }]}>
                      <Image
                        source={{ uri: formImage?.uri || formImageUrl }}
                        style={styles.imagePreviewImage}
                        contentFit="cover"
                      />
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
              <TouchableOpacity
                onPress={closeEditModal}
                style={[styles.modalButton, styles.modalButtonCancel, { borderColor: colors.cardBorder }]}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleUpdateBank}
                disabled={saving}
                style={[styles.modalButton, styles.modalButtonSave, { backgroundColor: colors.primary }]}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>حفظ</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>
    </LinearGradient>
  );
}

// ==================== Styles ====================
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
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderBottomWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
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
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButton: {
    width: "100%",
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3, marginBottom:20
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 32,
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
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1.5,
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
    gap: 8,
  },
  searchIcon: {
    marginRight: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
  },
  clearButton: {
    padding: 4,
  },
  searchButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filtersContainer: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 18,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  filtersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  filtersTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  clearFiltersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
  },
  clearFiltersText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  filterRow: {
    marginBottom: 16,
  },
  filterLabel: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 8,
  },
  gradeFilterScroll: {
    flexDirection: 'row',
  },
  statusFilterContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    marginRight: 8,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
    justifyContent: 'flex-start',
  },
  statCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
    minWidth: 140,
    flex: 1,
    maxWidth: '48%',
  },
  statIconWrapper: {
    width: 68,
    height: 68,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  statValue: {
    fontSize: 34,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  statLabel: {
    fontSize: 15.5,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 4,
    opacity: 0.85,
  },
  questionBanksGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    justifyContent: 'flex-start',
    marginBottom: 24,
  },
  bankCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 4,
    minHeight: 280,
  },
  bankCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 24,
  },
  bankImageContainer: {
    alignItems: 'center',
    marginBottom: 12,
    position: 'relative',
  },
  bankImage: {
    width: '100%',
    height: 120,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  bankImagePlaceholder: {
    width: '100%',
    height: 120,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  activeBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  bankInfo: {
    marginBottom: 12,
  },
  bankName: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  bankDescription: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.8,
    lineHeight: 18,
  },
  bankDetails: {
    gap: 6,
    marginBottom: 14,
    width: '100%',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailRowContainer: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  detailIconWrapper: {
    width: 24,
    height: 24,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailText: {
    fontSize: 12.5,
    fontFamily: Fonts?.arabic || undefined,
    flex: 1,
    fontWeight: '500',
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  statBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  statBadgeText: {
    fontSize: 11,
    fontFamily: Fonts?.arabicSemiBold || undefined,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 100,
    gap: 20,
  },
  emptyIconWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    opacity: 0.8,
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.65,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  paginationContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderRadius: 18,
    borderWidth: 1.5,
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  paginationText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  paginationButtons: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  paginationButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  paginationButtonText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 6,
  },
  actionButtonText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    borderRadius: 24,
    borderWidth: 1.5,
    width: '100%',
    maxWidth: 500,
    maxHeight: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1.5,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalScrollView: {
    maxHeight: 400,
  },
  modalBody: {
    padding: 20,
  },
  formGroup: {
    marginBottom: 20,
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 8,
  },
  formInput: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  formInputText: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
  },
  formTextArea: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 100,
  },
  formTextAreaText: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    textAlignVertical: 'top',
  },
  gradeSelectScroll: {
    width: '100%',
  },
  gradeSelectScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 4,
  },
  gradeSelectChip: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    marginRight: 8,
    flexShrink: 0,
  },
  gradeSelectChipText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  statusToggleContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  statusToggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
  },
  statusToggleText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imageActions: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  imageButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
  },
  imageButtonText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imagePreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  imagePreviewImage: {
    width: '100%',
    height: '100%',
  },
  modalFooter: {
    flexDirection: 'row',
    padding: 20,
    borderTopWidth: 1.5,
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalButtonCancel: {
    borderWidth: 1.5,
  },
  modalButtonSave: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
});
