import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
// @ts-ignore
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';

// ==================== Interfaces ====================
interface Subject {
  id: number;
  package_id: number;
  name: string;
  image?: string;
  created_at: string;
}

interface Package {
  id: number;
  name: string;
  image?: string;
  price: string;
  grade_id: number;
  grade_name: string;
  created_by: number;
  created_at: string;
  subjects: Subject[];
  is_activated?: boolean;
}

interface ActivationCode {
  id: number;
  code: string;
  package_id: number;
  package_name: string;
  max_uses: number;
  uses: number;
  expires_at: string | null;
  created_at: string;
  is_used: boolean;
  is_expired: boolean;
}

interface Student {
  id: number;
  name: string;
  email: string;
  phone: string;
  avatar: string | null;
  grade_name: string;
  activated_at: string;
  activation_code: string;
  is_active: boolean;
}

interface StudentsResponse {
  package_id: number;
  package_name: string;
  total: number;
  students: Student[];
}

interface ActivationCodesResponse {
  package_id: number;
  package_name: string;
  total: number;
  activation_codes: ActivationCode[];
}

interface PackageResponse {
  package: Package;
}

// ==================== Main Component ====================
export const options = {
  headerShown: false,
};

export default function PackageDetailsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const { id } = useLocalSearchParams<{ id?: string }>();
  const packageId = useMemo(() => {
    if (!id) return null;
    return Array.isArray(id) ? id[0] : id;
  }, [id]);

  const [packageData, setPackageData] = useState<Package | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Activation modal states
  const [activationModalVisible, setActivationModalVisible] = useState(false);
  const [activationMethod, setActivationMethod] = useState<'code' | 'qr' | null>(null);
  const [activationCode, setActivationCode] = useState('');
  const [activating, setActivating] = useState(false);

  // QR Scanner states
  const [qrScannerVisible, setQrScannerVisible] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [isScanning, setIsScanning] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);

  // Success modal state
  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [activatedPackageName, setActivatedPackageName] = useState<string>('');

  // Collapsible section states
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [sizeExpanded, setSizeExpanded] = useState(false);
  const [descriptionAnimation] = useState(new Animated.Value(0));
  const [sizeAnimation] = useState(new Animated.Value(0));

  // Control Panel States
  const [controlPanelVisible, setControlPanelVisible] = useState(false);
  const [currentTab, setCurrentTab] = useState<'students' | 'codes'>('codes');
  const [activationCodes, setActivationCodes] = useState<ActivationCode[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [studentsTotal, setStudentsTotal] = useState(0);
  const [isFetchingCodes, setIsFetchingCodes] = useState(false);
  const [isFetchingStudents, setIsFetchingStudents] = useState(false);
  const [isCreatingCodes, setIsCreatingCodes] = useState(false);
  const [codesCount, setCodesCount] = useState('1');
  const [codesExpiration, setCodesExpiration] = useState('');

  // Admin / Add Subject States
  const [isAdmin, setIsAdmin] = useState(false);
  const [createSubjectModalVisible, setCreateSubjectModalVisible] = useState(false);
  const [subjectActionLoading, setSubjectActionLoading] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [subjectFormData, setSubjectFormData] = useState({
    name: '',
    image: null as ImagePicker.ImagePickerAsset | null,
    imagePreview: '',
  });

  useEffect(() => {
    const checkRole = async () => {
      try {
        const userStr = await storage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          setIsAdmin(user.role === 'admin');
        }
      } catch (e) {
        console.log('Error checking role', e);
      }
    };
    checkRole();
  }, []);

  const fetchPackageDetails = useCallback(async (showSpinner = true) => {
    if (!packageId) return;

    try {
      if (showSpinner) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      const token = await storage.getItem('token');
      const response = await baseUrl.get<PackageResponse>(
        `/api/packages/${packageId}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      setPackageData(response.data.package || null);
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل تفاصيل الباقة';
      setError(errorMessage);
      setPackageData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [packageId]);

  useEffect(() => {
    fetchPackageDetails();
  }, [fetchPackageDetails]);

  const onRefresh = useCallback(() => {
    fetchPackageDetails(false);
  }, [fetchPackageDetails]);

  const formatPrice = (price: string): string => {
    const numPrice = parseFloat(price);
    if (isNaN(numPrice)) return price;
    return numPrice.toFixed(2);
  };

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

  // Open activation modal
  const openActivationModal = () => {
    setActivationModalVisible(true);
    setActivationMethod(null);
    setActivationCode('');
  };

  // Close activation modal
  const closeActivationModal = () => {
    setActivationModalVisible(false);
    setActivationMethod(null);
    setActivationCode('');
    setActivating(false);
  };

  // Activate by code
  const handleActivateByCode = async () => {
    if (!packageId || !activationCode.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال كود التفعيل');
      return;
    }

    if (activationCode.trim().length !== 8) {
      Alert.alert('خطأ', 'كود التفعيل يجب أن يكون 8 أرقام');
      return;
    }

    setActivating(true);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.post<{
        message: string;
        package: { id: number; name: string };
      }>(
        '/api/packages/activate',
        {
          package_id: Number(packageId),
          code: activationCode.trim(),
        },
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      setSuccessMessage(response.data.message || 'تم تفعيل الباقة بنجاح');
      setActivatedPackageName(response.data.package?.name || packageData?.name || '');
      closeActivationModal();
      setSuccessModalVisible(true);
      fetchPackageDetails(false);
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تفعيل الباقة';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setActivating(false);
    }
  };

  // Open QR scanner
  const openQrScanner = async () => {
    if (!permission) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert('خطأ', 'يجب السماح بالوصول إلى الكاميرا لمسح QR code');
        return;
      }
    } else if (!permission.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert('خطأ', 'يجب السماح بالوصول إلى الكاميرا لمسح QR code');
        return;
      }
    }

    setQrScannerVisible(true);
    setIsScanning(true);
    setHasScanned(false);
    setActivationModalVisible(false);
  };

  // Close QR scanner
  const closeQrScanner = () => {
    setQrScannerVisible(false);
    setIsScanning(false);
    setHasScanned(false);
  };

  // Handle QR scan
  const handleQrScan = async (result: BarcodeScanningResult) => {
    if (hasScanned || !isScanning || !packageId) return;

    try {
      const qrData = result.data;
      setHasScanned(true);
      setIsScanning(false);

      setActivating(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.post<{
        success: boolean;
        message: string;
        package: { id: number; name: string };
      }>(
        '/api/packages/scan-qr-activate',
        {
          qr_data: qrData,
        },
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      closeQrScanner();
      setSuccessMessage(response.data.message || 'تم تفعيل الباقة بنجاح');
      setActivatedPackageName(response.data.package?.name || packageData?.name || '');
      closeActivationModal();
      setSuccessModalVisible(true);
      fetchPackageDetails(false);
    } catch (err: any) {
      setHasScanned(false);
      setIsScanning(true);
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تفعيل الباقة';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setActivating(false);
    }
  };

  const openImageModal = (imageUri: string) => {
    // يمكن إضافة modal للصور لاحقاً
  };

  // Toggle description section
  const toggleDescription = () => {
    const toValue = descriptionExpanded ? 0 : 1;
    setDescriptionExpanded(!descriptionExpanded);
    Animated.timing(descriptionAnimation, {
      toValue,
      duration: 300,
      useNativeDriver: false,
    }).start();
  };

  // Toggle size section
  const toggleSize = () => {
    const toValue = sizeExpanded ? 0 : 1;
    setSizeExpanded(!sizeExpanded);
    Animated.timing(sizeAnimation, {
      toValue,
      duration: 300,
      useNativeDriver: false,
    }).start();
  };

  // Calculate package size (total subjects or other metrics)
  const getPackageSize = () => {
    const subjectsCount = packageData?.subjects?.length || 0;
    return {
      subjects: subjectsCount,
      totalSize: `${subjectsCount} مادة`,
      estimatedHours: subjectsCount * 10, // تقديري
    };
  };

  // --- Add Subject Logic ---
  const handleSubjectImagePick = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('تنبيه', 'يجب السماح بالوصول للصور');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setSubjectFormData({
          ...subjectFormData,
          image: result.assets[0],
          imagePreview: result.assets[0].uri,
        });
      }
    } catch (error) {
      console.error('Error picking image:', error);
    }
  };

  const handleSaveSubject = async () => {
    if (!subjectFormData.name.trim() || !packageId) {
      Alert.alert('تنبيه', 'يرجى إدخال اسم المادة');
      return;
    }

    try {
      setSubjectActionLoading(true);
      const token = await storage.getItem('token');
      const formData = new FormData();
      formData.append('name', subjectFormData.name);

      if (subjectFormData.image) {
        // @ts-ignore
        formData.append('image', {
          uri: subjectFormData.image.uri,
          type: subjectFormData.image.mimeType || 'image/jpeg',
          name: subjectFormData.image.fileName || 'subject-image.jpg',
        });
      }

      if (selectedSubject) {
        // Update existing subject
        await baseUrl.put(`/api/package-subjects/${selectedSubject.id}`, formData, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        });
        Alert.alert(' نجاح', 'تم تعديل المادة بنجاح');
      } else {
        // Create new subject
        await baseUrl.post(`/api/package-subjects/package/${packageId}`, formData, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        });
        Alert.alert('نجاح', 'تم إنشاء المادة بنجاح');
      }

      setCreateSubjectModalVisible(false);
      setSubjectFormData({ name: '', image: null, imagePreview: '' });
      setSelectedSubject(null);
      fetchPackageDetails(false);
    } catch (error: any) {
      console.error('Error saving subject:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'فشل حفظ المادة');
    } finally {
      setSubjectActionLoading(false);
    }
  };

  const openCreateSubjectModal = () => {
    setSelectedSubject(null);
    setSubjectFormData({ name: '', image: null, imagePreview: '' });
    setCreateSubjectModalVisible(true);
  };

  const openEditSubjectModal = (subject: Subject) => {
    setSelectedSubject(subject);
    setSubjectFormData({
      name: subject.name,
      image: null,
      imagePreview: subject.image ? (subject.image.startsWith('http') ? subject.image : `${baseUrl.defaults.baseURL}${subject.image}`) : '',
    });
    setCreateSubjectModalVisible(true);
  };

  const fetchActivationCodes = async () => {
    if (!packageId) return;
    try {
      setIsFetchingCodes(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.get<ActivationCodesResponse>(
        `/api/packages/${packageId}/activation-codes`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setActivationCodes(response.data.activation_codes || []);
    } catch (error) {
      console.error('Error fetching codes:', error);
      Alert.alert('خطأ', 'فشل تحميل أكواد التفعيل');
    } finally {
      setIsFetchingCodes(false);
    }
  };

  const fetchPackageStudents = async () => {
    if (!packageId) return;
    try {
      setIsFetchingStudents(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.get<StudentsResponse>(
        `/api/packages/${packageId}/students`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setStudents(response.data.students || []);
      setStudentsTotal(response.data.total || 0);
    } catch (error) {
      console.error('Error fetching students:', error);
      Alert.alert('خطأ', 'فشل تحميل قائمة الطلاب');
    } finally {
      setIsFetchingStudents(false);
    }
  };

  const generateActivationCodes = async () => {
    if (!packageId) return;
    const count = parseInt(codesCount);
    if (isNaN(count) || count < 1 || count > 100) {
      Alert.alert('خطأ', 'الرجاء إدخال عدد صحيح بين 1 و 100');
      return;
    }

    try {
      setIsCreatingCodes(true);
      const token = await storage.getItem('token');
      await baseUrl.post(
        `/api/packages/${packageId}/activation-codes`,
        {
          count: count,
          expires_at: codesExpiration ? codesExpiration : undefined // Handle strict date format if needed, simplistic for now
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      Alert.alert('نجاح', `تم إنشاء ${count} كود تفعيل بنجاح`);
      setCodesCount('1');
      fetchActivationCodes();
    } catch (error: any) {
      console.error('Error creating codes:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'فشل إنشاء الأكواد');
    } finally {
      setIsCreatingCodes(false);
    }
  };

  const handleDeleteSubject = (subject: Subject) => {
    Alert.alert(
      'حذف المادة',
      `هل أنت متأكد من حذف ${subject.name}؟`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await storage.getItem('token');
              await baseUrl.delete(`/api/package-subjects/${subject.id}`, {
                headers: { Authorization: `Bearer ${token}` },
              });
              Alert.alert('نجاح', 'تم حذف المادة بنجاح');
              fetchPackageDetails(false);
            } catch (error: any) {
              Alert.alert('خطأ', error.response?.data?.message || 'فشل حذف المادة');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.secondary }]}>جاري تحميل تفاصيل الباقة...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: colors.background }]}>
        <MaterialIcons name="error-outline" size={64} color={colors.error} />
        <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
        <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={() => fetchPackageDetails()}>
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!packageData) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: colors.background }]}>
        <MaterialIcons name="inventory-2" size={64} color={colors.secondary} />
        <Text style={[styles.errorText, { color: colors.error }]}>الباقة غير موجودة</Text>
        <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={() => router.back()}>
          <Text style={styles.retryButtonText}>رجوع</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >



        {/* Package Info Card */}


        {/* Description Section - Collapsible */}
        {/* Description Section - Collapsible */}
        <View style={[styles.collapsibleCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
          <TouchableOpacity
            style={[
              styles.collapsibleHeader,
              descriptionExpanded && { borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
            ]}
            onPress={toggleDescription}
            activeOpacity={0.7}
          >
            <View style={styles.collapsibleHeaderLeft}>
              <View style={[styles.collapsibleIconContainer, { backgroundColor: colors.primary + '15' }]}>
                <MaterialIcons name="description" size={22} color={colors.primary} />
              </View>
              <Text style={[styles.collapsibleTitle, { color: colors.text }]}>الوصف</Text>
            </View>
            <Animated.View
              style={{
                transform: [
                  {
                    rotate: descriptionAnimation.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0deg', '180deg'],
                    }),
                  },
                ],
              }}
            >
              <MaterialIcons name="expand-more" size={24} color={colors.secondary} />
            </Animated.View>
          </TouchableOpacity>

          <Animated.View
            style={{
              maxHeight: descriptionAnimation.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 500],
              }),
              opacity: descriptionAnimation,
              overflow: 'hidden',
            }}
          >
            <View style={styles.collapsibleContent}>
              <Text style={[styles.descriptionText, { color: colors.secondary }]}>
                {packageData.name} هي باقة تعليمية شاملة تحتوي على {packageData.subjects?.length || 0} مادة دراسية
                لطلاب {packageData.grade_name}. تم تصميم هذه الباقة بعناية لتوفير محتوى تعليمي عالي الجودة
                يساعد الطلاب على تحقيق أفضل النتائج في دراستهم. تشمل الباقة شرحاً مفصلاً لكل مادة
                مع تمارين واختبارات تفاعلية لضمان الفهم الكامل للمواد.
              </Text>
            </View>
          </Animated.View>
        </View>



        {/* Subjects Section */}
        {packageData.subjects && packageData.subjects.length > 0 && (
          <View style={styles.subjectsSection}>
            <View style={styles.sectionHeader}>

              {isAdmin && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.addSubjectButton, { backgroundColor: colors.primary }]}
                    onPress={() => {
                      setControlPanelVisible(true);
                      fetchActivationCodes();
                    }}
                  >
                    <Text style={styles.addSubjectButtonText}> لوحة التحكم </Text>
                    <MaterialIcons name="dashboard" size={20} color="white" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.addSubjectButton, { backgroundColor: colors.primary }]}
                    onPress={openCreateSubjectModal}
                  >
                    <MaterialIcons name="add" size={20} color="white" />
                    <Text style={styles.addSubjectButtonText}>إضافة مادة</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={styles.subjectsGrid}>
              {packageData.subjects.map((subject) => (
                <TouchableOpacity
                  key={subject.id}
                  style={[styles.subjectCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}
                  activeOpacity={0.8}
                  onPress={() => {
                    router.push(`/package/subject/${subject.id}` as never);
                  }}
                >
                  {subject.image ? (
                    <Image source={{ uri: subject.image }} style={[styles.subjectImage, { backgroundColor: colors.surfaceVariant }]} contentFit="cover" />
                  ) : (
                    <View style={[styles.subjectImagePlaceholder, { backgroundColor: colors.surfaceVariant }]}>
                      <MaterialIcons name="book" size={32} color={colors.primary} />
                    </View>
                  )}
                  <View style={styles.subjectCardOverlay}>
                    {isAdmin ? (
                      <View style={styles.adminSubjectActions}>
                        <TouchableOpacity
                          style={[styles.adminActionBtn, { backgroundColor: colors.primary }]}
                          onPress={(e) => {
                            e.stopPropagation();
                            openEditSubjectModal(subject);
                          }}
                        >
                          <MaterialIcons name="edit" size={20} color="white" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.adminActionBtn, { backgroundColor: colors.error }]}
                          onPress={(e) => {
                            e.stopPropagation();
                            handleDeleteSubject(subject);
                          }}
                        >
                          <MaterialIcons name="delete" size={20} color="white" />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <MaterialIcons name="arrow-forward" size={24} color="#FFFFFF" />
                    )}
                  </View>
                  <Text style={[styles.subjectName, { backgroundColor: colors.cardBackground, color: colors.text }]} numberOfLines={2}>
                    {subject.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Action Button */}

      </ScrollView>

      {/* Activation Modal - نفس الـ modal من packages.tsx */}
      <Modal
        visible={activationModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeActivationModal}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={closeActivationModal}
        >
          <TouchableOpacity activeOpacity={1} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeaderGradient}>
                <View style={styles.modalHeader}>
                  <View style={styles.modalHeaderIcon}>
                    <MaterialIcons name="inventory-2" size={28} color="#1E88E5" />
                  </View>
                  <View style={styles.modalHeaderTextContainer}>
                    <Text style={styles.modalTitle}>تفعيل الباقة</Text>
                    <Text style={styles.modalSubtitle} numberOfLines={1}>
                      {packageData.name}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={closeActivationModal}
                    style={styles.modalCloseButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <MaterialIcons name="close" size={24} color="#64748B" />
                  </TouchableOpacity>
                </View>
              </View>

              <ScrollView
                style={styles.modalScrollView}
                contentContainerStyle={styles.modalScrollContent}
                showsVerticalScrollIndicator={false}
              >
                {!activationMethod ? (
                  <View style={styles.activationMethodsContainer}>
                    <View style={styles.activationMethodsHeader}>
                      <MaterialIcons name="settings" size={24} color="#1E88E5" />
                      <Text style={styles.activationMethodsTitle}>اختر طريقة التفعيل</Text>
                    </View>
                    <Text style={styles.activationMethodsDescription}>
                      اختر الطريقة المناسبة لتفعيل الباقة
                    </Text>

                    <View style={styles.activationMethodsGrid}>
                      <TouchableOpacity
                        style={[styles.activationMethodCard, styles.activationMethodCardCode]}
                        onPress={() => setActivationMethod('code')}
                        activeOpacity={0.8}
                      >
                        <View style={[styles.activationMethodIconContainer, styles.activationMethodIconCode]}>
                          <MaterialIcons name="vpn-key" size={28} color="#1E88E5" />
                        </View>
                        <View style={styles.activationMethodCardContent}>
                          <Text style={styles.activationMethodCardTitle}>تفعيل بالكود</Text>
                          <Text style={styles.activationMethodCardSubtext} numberOfLines={1}>
                            أدخل كود التفعيل المكون من 8 أرقام
                          </Text>
                        </View>
                        <View style={styles.activationMethodCardArrow}>
                          <MaterialIcons name="arrow-back" size={18} color="#1E88E5" />
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.activationMethodCard, styles.activationMethodCardQr]}
                        onPress={openQrScanner}
                        activeOpacity={0.8}
                      >
                        <View style={[styles.activationMethodIconContainer, styles.activationMethodIconQr]}>
                          <MaterialIcons name="qr-code-scanner" size={28} color="#10B981" />
                        </View>
                        <View style={styles.activationMethodCardContent}>
                          <Text style={styles.activationMethodCardTitle}>تفعيل بـ QR Code</Text>
                          <Text style={styles.activationMethodCardSubtext} numberOfLines={1}>
                            امسح كود QR للتفعيل الفوري
                          </Text>
                        </View>
                        <View style={styles.activationMethodCardArrow}>
                          <MaterialIcons name="arrow-back" size={18} color="#10B981" />
                        </View>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : activationMethod === 'code' ? (
                  <View style={styles.codeActivationContainer}>
                    <TouchableOpacity
                      style={styles.backToMethodsButton}
                      onPress={() => setActivationMethod(null)}
                      disabled={activating}
                    >
                      <MaterialIcons name="arrow-forward" size={20} color="#1E88E5" />
                      <Text style={styles.backToMethodsText}>رجوع</Text>
                    </TouchableOpacity>

                    <View style={styles.codeActivationHeader}>
                      <View style={styles.codeActivationIcon}>
                        <MaterialIcons name="vpn-key" size={40} color="#1E88E5" />
                      </View>
                      <Text style={styles.codeActivationTitle}>أدخل كود التفعيل</Text>
                      <Text style={styles.codeActivationSubtitle}>
                        الكود مكون من 8 أرقام فقط
                      </Text>
                    </View>

                    <View style={styles.codeInputContainer}>
                      <TextInput
                        style={styles.codeInput}
                        value={activationCode}
                        onChangeText={(text) => {
                          const numericText = text.replace(/[^0-9]/g, '').slice(0, 8);
                          setActivationCode(numericText);
                        }}
                        placeholder="ــــــــ"
                        placeholderTextColor="#CBD5E1"
                        keyboardType="number-pad"
                        maxLength={8}
                        textAlign="center"
                        autoFocus
                        editable={!activating}
                      />
                      <View style={styles.codeInputIndicator}>
                        <Text style={styles.codeInputIndicatorText}>
                          {activationCode.length} / 8
                        </Text>
                      </View>
                    </View>

                    {activationCode.length > 0 && activationCode.length < 8 && (
                      <View style={styles.codeWarning}>
                        <MaterialIcons name="info-outline" size={16} color="#F59E0B" />
                        <Text style={styles.codeWarningText}>
                          يجب إدخال 8 أرقام بالكامل
                        </Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={[
                        styles.activateButtonLarge,
                        (activating || activationCode.length !== 8) && styles.activateButtonLargeDisabled,
                      ]}
                      onPress={handleActivateByCode}
                      disabled={activating || activationCode.length !== 8}
                      activeOpacity={0.8}
                    >
                      {activating ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <MaterialIcons name="check-circle" size={22} color="#FFFFFF" />
                          <Text style={styles.activateButtonLargeText}>تفعيل الباقة</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : null}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Create Subject Modal */}
      <Modal
        visible={createSubjectModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateSubjectModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, styles.createSubjectModalContent, { backgroundColor: colors.cardBackground }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{selectedSubject ? 'تعديل المادة' : 'إضافة مادة جديدة'}</Text>
              <TouchableOpacity onPress={() => setCreateSubjectModalVisible(false)} style={[styles.modalCloseButton, { backgroundColor: colors.surfaceVariant }]}>
                <MaterialIcons name="close" size={24} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBody}>
              <TouchableOpacity onPress={handleSubjectImagePick} style={[styles.imagePicker, { marginBottom: 20, backgroundColor: colors.surfaceVariant, borderColor: colors.cardBorder }]}>
                {subjectFormData.imagePreview ? (
                  <Image source={{ uri: subjectFormData.imagePreview }} style={styles.pickedImage} contentFit="cover" />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <View style={[styles.iconCircle, { backgroundColor: colors.primary + '15' }]}>
                      <MaterialIcons name="add-photo-alternate" size={32} color={colors.primary} />
                    </View>
                    <Text style={[styles.imagePlaceholderText, { color: colors.secondary }]}>{selectedSubject ? 'تغيير صورة المادة' : 'صورة المادة (اختياري)'}</Text>
                  </View>
                )}
              </TouchableOpacity>

              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.text }]}>اسم المادة <Text style={{ color: colors.error }}>*</Text></Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.cardBorder, color: colors.text }]}
                  placeholder="مثال: الرياضيات المتقدمة"
                  placeholderTextColor={colors.secondary + '80'}
                  value={subjectFormData.name}
                  onChangeText={t => setSubjectFormData({ ...subjectFormData, name: t })}
                />
              </View>

              <TouchableOpacity
                style={[styles.activateButton, { marginTop: 10, backgroundColor: colors.primary }]}
                onPress={handleSaveSubject}
                disabled={subjectActionLoading}
              >
                {subjectActionLoading ? <ActivityIndicator color="white" /> : (
                  <>
                    <Text style={styles.activateButtonText}>{selectedSubject ? 'حفظ التعديلات' : 'إنشاء المادة'}</Text>
                    <MaterialIcons name={selectedSubject ? 'save' : 'check'} size={24} color="white" />
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* QR Scanner Modal */}
      <Modal
        visible={qrScannerVisible}
        transparent
        animationType="slide"
        onRequestClose={closeQrScanner}
      >
        <View style={styles.qrScannerContainer}>
          <View style={styles.qrScannerHeader}>
            <Text style={styles.qrScannerTitle}>امسح QR Code</Text>
            <TouchableOpacity onPress={closeQrScanner} style={styles.qrScannerCloseButton}>
              <MaterialIcons name="close" size={28} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {permission?.granted ? (
            <CameraView
              style={styles.camera}
              facing="back"
              onBarcodeScanned={isScanning && !hasScanned ? handleQrScan : undefined}
              barcodeScannerSettings={{
                barcodeTypes: ['qr'],
              }}
            >
              <View style={styles.qrScannerOverlay}>
                <View style={styles.qrScannerFrame}>
                  <View style={[styles.qrCorner, styles.qrCornerTopLeft]} />
                  <View style={[styles.qrCorner, styles.qrCornerTopRight]} />
                  <View style={[styles.qrCorner, styles.qrCornerBottomLeft]} />
                  <View style={[styles.qrCorner, styles.qrCornerBottomRight]} />
                </View>
                <Text style={styles.qrScannerHint}>
                  ضع QR Code داخل الإطار لمسحه تلقائياً
                </Text>
              </View>
            </CameraView>
          ) : (
            <View style={styles.cameraPermissionContainer}>
              <MaterialIcons name="camera-alt" size={64} color="#9CA3AF" />
              <Text style={styles.cameraPermissionText}>يجب السماح بالوصول إلى الكاميرا</Text>
              <TouchableOpacity
                style={styles.requestPermissionButton}
                onPress={async () => {
                  const result = await requestPermission();
                  if (!result.granted) {
                    Alert.alert('خطأ', 'يجب السماح بالوصول إلى الكاميرا');
                  }
                }}
              >
                <Text style={styles.requestPermissionButtonText}>طلب الإذن</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>

      {/* Control Panel Modal */}
      <Modal
        visible={controlPanelVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setControlPanelVisible(false)}
      >
        <View style={[styles.controlPanelContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.controlPanelHeader, { borderBottomColor: colors.cardBorder }]}>
            <TouchableOpacity onPress={() => setControlPanelVisible(false)} style={styles.controlPanelCloseBtn}>
              <MaterialIcons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.controlPanelTitle, { color: colors.text }]}>لوحة التحكم</Text>
          </View>

          <View style={styles.controlPanelTabs}>
            <TouchableOpacity
              style={[
                styles.controlPanelTab,
                currentTab === 'codes' && { backgroundColor: colors.primary, borderColor: colors.primary },
                { borderColor: colors.cardBorder }
              ]}
              onPress={() => {
                setCurrentTab('codes');
                fetchActivationCodes();
              }}
            >
              <Text style={[styles.controlPanelTabText, currentTab === 'codes' ? { color: 'white' } : { color: colors.text }]}>أكواد التفعيل</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.controlPanelTab,
                currentTab === 'students' && { backgroundColor: colors.primary, borderColor: colors.primary },
                { borderColor: colors.cardBorder }
              ]}
              onPress={() => {
                setCurrentTab('students');
                fetchPackageStudents();
              }}
            >
              <Text style={[styles.controlPanelTabText, currentTab === 'students' ? { color: 'white' } : { color: colors.text }]}>الطلاب المشتركين</Text>
            </TouchableOpacity>
          </View>

          {currentTab === 'codes' && (
            <View style={styles.controlPanelContent}>
              <View style={[styles.generateCodesCard, { backgroundColor: colors.surfaceVariant, borderColor: colors.cardBorder }]}>
                <Text style={[styles.generateCodesTitle, { color: colors.text }]}>إنشاء أكواد جديدة</Text>
                <View style={styles.generateCodesRow}>
                  <TextInput
                    style={[styles.generateCodesInput, { backgroundColor: colors.inputBackground, color: colors.text, borderColor: colors.inputBorder }]}
                    placeholder="العدد"
                    placeholderTextColor={colors.secondary}
                    keyboardType="number-pad"
                    value={codesCount}
                    onChangeText={setCodesCount}
                  />
                  <TouchableOpacity
                    style={[styles.generateCodesBtn, { backgroundColor: colors.primary }]}
                    onPress={generateActivationCodes}
                    disabled={isCreatingCodes}
                  >
                    {isCreatingCodes ? (
                      <ActivityIndicator size="small" color="white" />
                    ) : (
                      <Text style={styles.generateCodesBtnText}>إنشاء</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              <ScrollView style={styles.codesList} contentContainerStyle={{ paddingBottom: 20 }}>
                {isFetchingCodes ? (
                  <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
                ) : activationCodes.length === 0 ? (
                  <Text style={[styles.noCodesText, { color: colors.secondary }]}>لا توجد أكواد تفعيل</Text>
                ) : (
                  activationCodes.map((codeItem) => (
                    <View key={codeItem.id} style={[styles.codeItemCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                      <View style={styles.codeItemHeader}>
                        <Text style={[styles.codeText, { color: colors.primary }]}>{codeItem.code}</Text>
                        <View style={[
                          styles.codeStatusBadge,
                          codeItem.is_used ? { backgroundColor: '#FEE2E2' } : { backgroundColor: '#D1FAE5' }
                        ]}>
                          <Text style={[
                            styles.codeStatusText,
                            codeItem.is_used ? { color: '#EF4444' } : { color: '#10B981' }
                          ]}>
                            {codeItem.is_used ? 'مستخدم' : 'متاح'}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.codeItemDetails}>
                        <Text style={[styles.codeDetailText, { color: colors.secondary }]}>
                          تاريخ إنشاء: {new Date(codeItem.created_at).toLocaleDateString('ar-EG')}
                        </Text>
                        {codeItem.expires_at && (
                          <Text style={[styles.codeDetailText, { color: colors.secondary }]}>
                            انتهاء: {new Date(codeItem.expires_at).toLocaleDateString('ar-EG')}
                          </Text>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          )}

          {currentTab === 'students' && (
            <View style={styles.controlPanelContent}>
              <View style={[styles.statsCard, { backgroundColor: colors.surfaceVariant, borderColor: colors.cardBorder }]}>
                <Text style={[styles.statsTitle, { color: colors.text }]}>إجمالي الطلاب: {studentsTotal}</Text>
              </View>

              <ScrollView style={styles.codesList} contentContainerStyle={{ paddingBottom: 20 }}>
                {isFetchingStudents ? (
                  <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
                ) : students.length === 0 ? (
                  <Text style={[styles.noCodesText, { color: colors.secondary }]}>لا يوجد طلاب مشتركين بعد</Text>
                ) : (
                  students.map((student) => (
                    <View key={student.id} style={[styles.studentCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                      <View style={styles.studentHeader}>
                        {student.avatar ? (
                          <Image source={{ uri: student.avatar }} style={styles.studentAvatar} />
                        ) : (
                          <View style={[styles.studentAvatarPlaceholder, { backgroundColor: colors.primary }]}>
                            <Text style={styles.studentInitials}>{student.name.charAt(0)}</Text>
                          </View>
                        )}
                        <View style={styles.studentInfo}>
                          <Text style={[styles.studentName, { color: colors.text }]}>{student.name}</Text>
                          <Text style={[styles.studentDetail, { color: colors.secondary }]}>{student.email}</Text>
                          <Text style={[styles.studentDetail, { color: colors.secondary }]}>{student.phone}</Text>
                        </View>
                        <View style={[
                          styles.statusBadge,
                          student.is_active ? { backgroundColor: '#D1FAE5' } : { backgroundColor: '#FEE2E2' }
                        ]}>
                          <Text style={[
                            styles.statusText,
                            student.is_active ? { color: '#10B981' } : { color: '#EF4444' }
                          ]}>
                            {student.is_active ? 'نشط' : 'غير نشط'}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.studentFooter, { borderTopColor: colors.cardBorder }]}>
                        <Text style={[styles.footerText, { color: colors.secondary }]}>
                          كود التفعيل: <Text style={{ fontWeight: 'bold', color: colors.primary }}>{student.activation_code}</Text>
                        </Text>
                        <Text style={[styles.footerText, { color: colors.secondary }]}>
                          تاريخ التفعيل: {new Date(student.activated_at).toLocaleDateString('ar-EG')}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          )}
        </View>
      </Modal>

      {/* Success Modal */}
      <Modal
        visible={successModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSuccessModalVisible(false)}
      >
        <View style={styles.successModalOverlay}>
          <View style={styles.successModalContent}>
            <View style={styles.successIconContainer}>
              <View style={styles.successIconCircle}>
                <MaterialIcons name="check-circle" size={64} color="#10B981" />
              </View>
              <View style={styles.successIconCheckmark}>
                <MaterialIcons name="check" size={32} color="#FFFFFF" />
              </View>
            </View>

            <Text style={styles.successTitle}>تم التفعيل بنجاح!</Text>

            <Text style={styles.successMessage}>{successMessage}</Text>

            <TouchableOpacity
              style={styles.successButton}
              onPress={() => {
                setSuccessModalVisible(false);
                setSuccessMessage('');
                fetchPackageDetails(false);
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.successButtonText}>ممتاز</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ==================== Styles ====================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#F5F7FA',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    color: '#EF4444',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  retryButton: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#1E88E5',
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  backButton: {
    marginRight: 12,
    padding: 8,
  },
  headerTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  headerRight: {
    width: 40,
  },
  imageContainer: {
    width: '100%',
    height: 300,
    position: 'relative',
  },
  packageImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#F1F5F9',
  },
  imagePlaceholder: {
    width: '100%',
    height: 300,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  activatedOverlay: {
    position: 'absolute',
    top: 16,
    right: 16,
  },
  activatedBadgeOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.95)',
    borderRadius: 20,
    gap: 6,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  activatedBadgeTextOverlay: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  activatedBadgePlaceholder: {
    position: 'absolute',
    top: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#10B981',
    borderRadius: 20,
    gap: 6,
  },
  activatedBadgeTextPlaceholder: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    marginBottom: 12,
    padding: 20,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  packageName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 20,
    textAlign: 'right',
    lineHeight: 32,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  infoRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  infoItem: {
    flex: 1,
    padding: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 8,
  },
  dateText: {
    fontSize: 14,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectsSection: {
    margin: 16,
    marginTop: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  subjectsCountBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectsCountText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1E88E5',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  addSubjectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E88E5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 6,
  },
  addSubjectButtonText: {
    color: 'white',
    fontFamily: Fonts?.arabicBold,
    fontSize: 12,
  },
  subjectsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  subjectCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    position: 'relative',
  },
  subjectImage: {
    width: '100%',
    height: 120,
    backgroundColor: '#F1F5F9',
  },
  subjectImagePlaceholder: {
    width: '100%',
    height: 120,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  subjectCardOverlay: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    zIndex: 10,
  },
  adminSubjectActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  adminActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  controlPanelButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlPanelContainer: {
    flex: 1,
    paddingTop: 50,
  },
  controlPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    gap: 12,
  },
  controlPanelCloseBtn: {
    padding: 8,
  },
  controlPanelTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  controlPanelTabs: {
    flexDirection: 'row',
    padding: 20,
    gap: 12,
  },
  controlPanelTab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
  },
  controlPanelTabText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  controlPanelContent: {
    flex: 1,
    paddingHorizontal: 20,
  },
  generateCodesCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 20,
  },
  generateCodesTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  generateCodesRow: {
    flexDirection: 'row',
    gap: 12,
  },
  generateCodesInput: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  generateCodesBtn: {
    width: 80,
    height: 48,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  generateCodesBtnText: {
    color: 'white',
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  codesList: {
    flex: 1,
  },
  noCodesText: {
    textAlign: 'center',
    marginTop: 40,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  codeItemCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  codeItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  codeText: {
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  codeStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  codeStatusText: {
    fontSize: 12,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  codeItemDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  codeDetailText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  // Student List Styles
  statsCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 20,
    alignItems: 'center',
  },
  statsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  studentCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  studentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  studentAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  studentAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  studentInitials: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  studentInfo: {
    flex: 1,
    gap: 2,
  },
  studentName: {
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  studentDetail: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  studentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectName: {
    padding: 14,
    fontSize: 16,
    fontWeight: '600',
    color: '#1E293B',
    textAlign: 'center',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    backgroundColor: '#FFFFFF',
  },
  actionContainer: {
    padding: 16,
    paddingTop: 0,
  },
  activateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    backgroundColor: '#1E88E5',
    borderRadius: 16,
    gap: 10,
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  activateButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  enterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    backgroundColor: '#10B981',
    borderRadius: 16,
    gap: 10,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  enterButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  // Modal Styles (from packages.tsx)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  modalHeaderGradient: {
    backgroundColor: '#F8FAFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingBottom: 4,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingTop: 24,
    gap: 12,
  },
  modalHeaderIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalHeaderTextContainer: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 2,
    fontFamily: Fonts?.arabic || undefined,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalScrollView: {
    maxHeight: 600,
  },
  modalScrollContent: {
    padding: 20,
  },
  activationMethodsContainer: {
    gap: 12,
  },
  activationMethodsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  activationMethodsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  activationMethodsDescription: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 16,
    lineHeight: 18,
    fontFamily: Fonts?.arabic || undefined,
  },
  activationMethodsGrid: {
    gap: 12,
  },
  activationMethodCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  activationMethodCardCode: {
    borderColor: '#DBEAFE',
    backgroundColor: '#F8FAFF',
  },
  activationMethodCardQr: {
    borderColor: '#D1FAE5',
    backgroundColor: '#F0FDF4',
  },
  activationMethodIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  activationMethodIconCode: {
    backgroundColor: '#E3F2FD',
  },
  activationMethodIconQr: {
    backgroundColor: '#D1FAE5',
  },
  activationMethodCardContent: {
    flex: 1,
  },
  activationMethodCardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 4,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  activationMethodCardSubtext: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  activationMethodCardArrow: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  codeActivationContainer: {
    gap: 24,
  },
  backToMethodsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 6,
  },
  backToMethodsText: {
    fontSize: 16,
    color: '#1E88E5',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  codeActivationHeader: {
    alignItems: 'center',
    gap: 12,
  },
  codeActivationIcon: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  codeActivationTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  codeActivationSubtitle: {
    fontSize: 15,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  codeInputContainer: {
    position: 'relative',
  },
  codeInput: {
    height: 72,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 3,
    borderColor: '#E2E8F0',
    fontSize: 32,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
    letterSpacing: 12,
    paddingHorizontal: 20,
  },
  codeInputIndicator: {
    position: 'absolute',
    bottom: 8,
    left: 20,
  },
  codeInputIndicatorText: {
    fontSize: 12,
    color: '#94A3B8',
    fontFamily: Fonts?.arabic || undefined,
  },
  codeWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    gap: 8,
  },
  codeWarningText: {
    flex: 1,
    fontSize: 13,
    color: '#92400E',
    fontFamily: Fonts?.arabic || undefined,
  },
  activateButtonLarge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    backgroundColor: '#1E88E5',
    borderRadius: 16,
    gap: 10,
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  activateButtonLargeDisabled: {
    opacity: 0.5,
    shadowOpacity: 0,
    elevation: 0,
  },
  activateButtonLargeText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  // QR Scanner Styles
  qrScannerContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  qrScannerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  qrScannerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  qrScannerCloseButton: {
    padding: 4,
  },
  camera: {
    flex: 1,
    width: '100%',
  },
  qrScannerOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qrScannerFrame: {
    width: 250,
    height: 250,
    position: 'relative',
  },
  qrCorner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#1E88E5',
    borderWidth: 4,
  },
  qrCornerTopLeft: {
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  qrCornerTopRight: {
    top: 0,
    right: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
  },
  qrCornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderRightWidth: 0,
    borderTopWidth: 0,
  },
  qrCornerBottomRight: {
    bottom: 0,
    right: 0,
    borderLeftWidth: 0,
    borderTopWidth: 0,
  },
  qrScannerHint: {
    marginTop: 40,
    fontSize: 16,
    color: '#FFFFFF',
    textAlign: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    fontFamily: Fonts?.arabic || undefined,
  },
  cameraPermissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  cameraPermissionText: {
    fontSize: 16,
    color: '#FFFFFF',
    marginTop: 16,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  requestPermissionButton: {
    marginTop: 24,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#1E88E5',
    borderRadius: 8,
  },
  requestPermissionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  // Success Modal Styles
  successModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  successModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 32,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  successIconContainer: {
    position: 'relative',
    marginBottom: 24,
  },
  successIconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  successIconCheckmark: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  successTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 16,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  successMessage: {
    fontSize: 16,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  successButton: {
    width: '100%',
    paddingVertical: 16,
    backgroundColor: '#10B981',
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  successButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  // Collapsible Section Styles
  collapsibleCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginTop: 12
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 18,
    paddingVertical: 16,

  },
  collapsibleHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  collapsibleIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F0F9FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  collapsibleTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  collapsibleContent: {
    paddingHorizontal: 18,
    paddingBottom: 18,
    paddingTop: 0,
  },
  descriptionText: {
    fontSize: 15,
    color: '#475569',
    lineHeight: 24,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  sizeInfoContainer: {
    gap: 12,
  },
  sizeInfoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sizeInfoLabel: {
    flex: 1,
    fontSize: 15,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  sizeInfoValue: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  // Create Subject Modal Styles
  createSubjectModalContent: {
    maxHeight: '85%',
  },
  modalBody: {
    padding: 24,
  },
  imagePicker: {
    width: '100%',
    height: 200,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    overflow: 'hidden',
    marginBottom: 24,
  },
  pickedImage: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
  },
  imagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imagePlaceholderText: {
    fontSize: 14,
    color: '#64748B',
    fontFamily: Fonts?.arabic || undefined,
  },
  formGroup: {
    marginBottom: 24,
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1E293B',
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1E293B',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
});
