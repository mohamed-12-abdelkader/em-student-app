import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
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

import { Fonts } from '@/constants/theme';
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

interface PackageResponse {
  package: Package;
}

// ==================== Main Component ====================
export const options = {
  headerShown: false,
};

export default function PackageDetailsScreen() {
  const router = useRouter();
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

  const fetchPackageDetails = useCallback(async (showSpinner = true) => {
    if (!packageId) return;
    
    try {
      if (showSpinner) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      const token = await AsyncStorage.getItem('token');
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
      const token = await AsyncStorage.getItem('token');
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
      const token = await AsyncStorage.getItem('token');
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

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1E88E5" />
        <Text style={styles.loadingText}>جاري تحميل تفاصيل الباقة...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerContainer}>
        <MaterialIcons name="error-outline" size={64} color="#EF4444" />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => fetchPackageDetails()}>
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!packageData) {
    return (
      <View style={styles.centerContainer}>
        <MaterialIcons name="inventory-2" size={64} color="#9CA3AF" />
        <Text style={styles.errorText}>الباقة غير موجودة</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => router.back()}>
          <Text style={styles.retryButtonText}>رجوع</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
     
    

        {/* Package Info Card */}
       

        {/* Description Section - Collapsible */}
        <View style={styles.collapsibleCard}>
          <TouchableOpacity
            style={[
              styles.collapsibleHeader,
              descriptionExpanded && { borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
            ]}
            onPress={toggleDescription}
            activeOpacity={0.7}
          >
            <View style={styles.collapsibleHeaderLeft}>
              <View style={styles.collapsibleIconContainer}>
                <MaterialIcons name="description" size={22} color="#1E88E5" />
              </View>
              <Text style={styles.collapsibleTitle}>الوصف</Text>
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
              <MaterialIcons name="expand-more" size={24} color="#64748B" />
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
              <Text style={styles.descriptionText}>
                {packageData.name} هي باقة تعليمية شاملة تحتوي على {packageData.subjects?.length || 0} مادة دراسية
                لطلاب {packageData.grade_name}. تم تصميم هذه الباقة بعناية لتوفير محتوى تعليمي عالي الجودة
                يساعد الطلاب على تحقيق أفضل النتائج في دراستهم. تشمل الباقة شرحاً مفصلاً لكل مادة
                مع تمارين واختبارات تفاعلية لضمان الفهم الكامل للمواد.
              </Text>
            </View>
          </Animated.View>
        </View>

        {/* Size Section - Collapsible */}
        <View style={styles.collapsibleCard}>
          <TouchableOpacity
            style={[
              styles.collapsibleHeader,
              sizeExpanded && { borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
            ]}
            onPress={toggleSize}
            activeOpacity={0.7}
          >
            <View style={styles.collapsibleHeaderLeft}>
              <View style={styles.collapsibleIconContainer}>
                <MaterialIcons name="info" size={22} color="#10B981" />
              </View>
              <Text style={styles.collapsibleTitle}>معلومات الحجم</Text>
            </View>
            <Animated.View
              style={{
                transform: [
                  {
                    rotate: sizeAnimation.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0deg', '180deg'],
                    }),
                  },
                ],
              }}
            >
              <MaterialIcons name="expand-more" size={24} color="#64748B" />
            </Animated.View>
          </TouchableOpacity>
          
          <Animated.View
            style={{
              maxHeight: sizeAnimation.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 300],
              }),
              opacity: sizeAnimation,
              overflow: 'hidden',
            }}
          >
            <View style={styles.collapsibleContent}>
              <View style={styles.sizeInfoContainer}>
                <View style={styles.sizeInfoItem}>
                  <MaterialIcons name="menu-book" size={20} color="#1E88E5" />
                  <Text style={styles.sizeInfoLabel}>عدد المواد</Text>
                  <Text style={styles.sizeInfoValue}>{getPackageSize().subjects} مادة</Text>
                </View>
                
                <View style={styles.sizeInfoItem}>
                  <MaterialIcons name="schedule" size={20} color="#F59E0B" />
                  <Text style={styles.sizeInfoLabel}>الساعات المقدرة</Text>
                  <Text style={styles.sizeInfoValue}>{getPackageSize().estimatedHours} ساعة</Text>
                </View>
                
                <View style={styles.sizeInfoItem}>
                  <MaterialIcons name="video-library" size={20} color="#8B5CF6" />
                  <Text style={styles.sizeInfoLabel}>المحتوى</Text>
                  <Text style={styles.sizeInfoValue}>فيديو + تمارين</Text>
                </View>
              </View>
            </View>
          </Animated.View>
        </View>

        {/* Subjects Section */}
        {packageData.subjects && packageData.subjects.length > 0 && (
          <View style={styles.subjectsSection}>
            <View style={styles.sectionHeader}>
              <MaterialIcons name="menu-book" size={24} color="#1E88E5" />
              <Text style={styles.sectionTitle}>المواد المتضمنة</Text>
              <View style={styles.subjectsCountBadge}>
                <Text style={styles.subjectsCountText}>{packageData.subjects.length}</Text>
              </View>
            </View>

            <View style={styles.subjectsGrid}>
              {packageData.subjects.map((subject) => (
                <TouchableOpacity
                  key={subject.id}
                  style={styles.subjectCard}
                  activeOpacity={0.8}
                  onPress={() => {
                    router.push(`/package/subject/${subject.id}` as never);
                  }}
                >
                  {subject.image ? (
                    <Image source={{ uri: subject.image }} style={styles.subjectImage} contentFit="cover" />
                  ) : (
                    <View style={styles.subjectImagePlaceholder}>
                      <MaterialIcons name="book" size={32} color="#1E88E5" />
                    </View>
                  )}
                  <View style={styles.subjectCardOverlay}>
                    <MaterialIcons name="arrow-forward" size={24} color="#FFFFFF" />
                  </View>
                  <Text style={styles.subjectName} numberOfLines={2}>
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
    marginBottom: 16,
    gap: 12,
  },
  sectionTitle: {
    flex: 1,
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
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(30, 136, 229, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    opacity: 0,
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
    marginTop:12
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
});
