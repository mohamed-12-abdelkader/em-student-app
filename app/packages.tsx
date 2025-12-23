import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
// @ts-ignore
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';

import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';

// ==================== Interfaces ====================
interface Subject {
  id: number;
  name: string;
  description?: string;
}

interface Package {
  id: number;
  name: string;
  image?: string;
  price: string;
  grade_id: number;
  grade_name: string;
  created_by: number;
  created_by_name: string;
  subjects: Subject[];
  is_activated?: boolean;
  created_at: string;
}

interface PackagesResponse {
  packages: Package[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    has_more: boolean;
  };
}

// ==================== Main Component ====================
export default function PackagesScreen() {
  const router = useRouter();
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PackagesResponse['pagination'] | null>(null);
  
  // Activation modal states
  const [activationModalVisible, setActivationModalVisible] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<Package | null>(null);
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

  const fetchPackages = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      const token = await AsyncStorage.getItem('token');
      const response = await baseUrl.get<PackagesResponse>(
        '/api/packages',
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      setPackages(response.data.packages || []);
      setPagination(response.data.pagination || null);
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تحميل الباقات';
      setError(errorMessage);
      setPackages([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPackages();
  }, [fetchPackages]);

  const onRefresh = useCallback(() => {
    fetchPackages(false);
  }, [fetchPackages]);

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
  const openActivationModal = (pkg: Package) => {
    setSelectedPackage(pkg);
    setActivationModalVisible(true);
    setActivationMethod(null);
    setActivationCode('');
  };

  // Close activation modal
  const closeActivationModal = () => {
    setActivationModalVisible(false);
    setSelectedPackage(null);
    setActivationMethod(null);
    setActivationCode('');
    setActivating(false);
  };

  // Activate by code
  const handleActivateByCode = async () => {
    if (!selectedPackage || !activationCode.trim()) {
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
          package_id: selectedPackage.id,
          code: activationCode.trim(),
        },
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );

      setSuccessMessage(response.data.message || 'تم تفعيل الباقة بنجاح');
      setActivatedPackageName(response.data.package?.name || selectedPackage.name);
      closeActivationModal();
      setSuccessModalVisible(true);
      fetchPackages(false);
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
    if (hasScanned || !isScanning || !selectedPackage) return;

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
      setActivatedPackageName(response.data.package?.name || selectedPackage?.name || '');
      closeActivationModal();
      setSuccessModalVisible(true);
      fetchPackages(false);
    } catch (err: any) {
      setHasScanned(false);
      setIsScanning(true);
      const errorMessage = err.response?.data?.message || 'حدث خطأ أثناء تفعيل الباقة';
      Alert.alert('خطأ', errorMessage);
    } finally {
      setActivating(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1E88E5" />
        <Text style={styles.loadingText}>جاري تحميل الباقات...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerContainer}>
        <MaterialIcons name="error-outline" size={64} color="#EF4444" />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => fetchPackages()}>
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
 

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {packages.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="inventory-2" size={64} color="#9CA3AF" />
            <Text style={styles.emptyTitle}>لا توجد باقات متاحة</Text>
            <Text style={styles.emptyText}>سيتم إضافة باقات جديدة قريباً</Text>
          </View>
        ) : (
          <>
            {pagination && pagination.total > 0 && (
              <View style={styles.infoBar}>
                <Text style={styles.infoText}>
                  إجمالي الباقات: {pagination.total}
                </Text>
              </View>
            )}

            <View style={styles.packagesGrid}>
              {packages.map((pkg) => (
                <TouchableOpacity
                  key={pkg.id}
                  style={styles.packageCard}
                  activeOpacity={0.8}
                  onPress={() => {
                    router.push(`/package/${pkg.id}` as never);
                  }}
                >
                  {/* Type Badge */}
                  <View style={styles.typeBadge}>
                    <MaterialIcons name="inventory-2" size={14} color="#FFFFFF" />
                    <Text style={styles.typeBadgeText}>باقة</Text>
                  </View>

                  {/* Package Image */}
                  <View style={styles.imageContainer}>
                    {pkg.image ? (
                      <Image source={{ uri: pkg.image }} style={styles.packageImage} contentFit="cover" />
                    ) : (
                      <View style={styles.packageImagePlaceholder}>
                        <MaterialIcons name="inventory-2" size={48} color="#9CA3AF" />
                      </View>
                    )}
                    <View style={styles.imageOverlay}>
                      <View style={styles.playIconContainer}>
                        <MaterialIcons name="arrow-forward" size={48} color="#FFFFFF" />
                      </View>
                    </View>
                  </View>

                  {/* Package Content */}
                  <View style={styles.packageContent}>
                    {/* Package Name */}
                    <Text style={styles.packageName} numberOfLines={2}>
                      {pkg.name}
                    </Text>

                    {/* Stats Container */}
                    <View style={styles.statsContainer}>
                      <View style={styles.statItem}>
                        <MaterialIcons name="inventory-2" size={16} color="#1E88E5" />
                        <Text style={styles.statText}>باقة تعليمية</Text>
                      </View>
                      <View style={styles.statItem}>
                        <MaterialIcons name="school" size={16} color="#666" />
                        <Text style={styles.statText}>{pkg.grade_name}</Text>
                      </View>
                    </View>

                    {/* Subjects */}
                    {pkg.subjects && pkg.subjects.length > 0 && (
                      <View style={styles.subjectsContainer}>
                        <View style={styles.subjectsList}>
                          {pkg.subjects.slice(0, 3).map((subject) => (
                            <View key={subject.id} style={styles.subjectTag}>
                              <MaterialIcons name="book" size={14} color="#10B981" />
                              <Text style={styles.subjectText} numberOfLines={1}>
                                {subject.name}
                              </Text>
                            </View>
                          ))}
                          {pkg.subjects.length > 3 && (
                            <View style={styles.subjectTag}>
                              <Text style={styles.moreSubjectsText}>+{pkg.subjects.length - 3} أكثر</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    )}

                    {/* Footer Container */}
                    <View style={styles.footerContainer}>
                      <View style={styles.priceBadge}>
                        <Text style={styles.priceText}>{formatPrice(pkg.price)} جنيه 💰</Text>
                      </View>
                      {pkg.created_at && (
                        <View style={styles.dateContainer}>
                          <MaterialIcons name="calendar-today" size={14} color="#666" />
                          <Text style={styles.dateText}>{formatDate(pkg.created_at)}</Text>
                        </View>
                      )}
                    </View>

                    {/* Action Button */}
                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        pkg.is_activated && styles.actionButtonActivated,
                      ]}
                      activeOpacity={0.8}
                      onPress={(e) => {
                        e.stopPropagation();
                        if (pkg.is_activated) {
                          router.push(`/package/${pkg.id}` as never);
                        } else {
                          openActivationModal(pkg);
                        }
                      }}
                    >
                      <MaterialIcons
                        name={pkg.is_activated ? 'arrow-forward' : 'shopping-cart'}
                        size={20}
                        color="#FFFFFF"
                      />
                      <Text style={styles.actionButtonText}>
                        {pkg.is_activated ? 'دخول الباقة' : 'اشتراك'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
      </ScrollView>

      {/* Activation Modal */}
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
              {/* Header with gradient */}
              <View style={styles.modalHeaderGradient}>
                <View style={styles.modalHeader}>
                  <View style={styles.modalHeaderIcon}>
                    <MaterialIcons name="inventory-2" size={28} color="#1E88E5" />
                  </View>
                  <View style={styles.modalHeaderTextContainer}>
                    <Text style={styles.modalTitle}>تفعيل الباقة</Text>
                    {selectedPackage && (
                      <Text style={styles.modalSubtitle} numberOfLines={1}>
                        {selectedPackage.name}
                      </Text>
                    )}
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
              style={styles.cameraView}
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
            
            {activatedPackageName && (
              <View style={styles.successPackageInfo}>
                <MaterialIcons name="inventory-2" size={20} color="#1E88E5" />
                <Text style={styles.successPackageName} numberOfLines={2}>
                  {activatedPackageName}
                </Text>
              </View>
            )}
            
            <Text style={styles.successMessage}>{successMessage}</Text>
            
            <TouchableOpacity
              style={styles.successButton}
              onPress={() => {
                setSuccessModalVisible(false);
                setSuccessMessage('');
                setActivatedPackageName('');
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  infoBar: {
    padding: 12,
    backgroundColor: '#E0F2FE',
    borderRadius: 8,
    marginBottom: 16,
  },
  infoText: {
    fontSize: 14,
    color: '#0C4A6E',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'center',
  },
  packagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  packageCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    overflow: 'hidden',
    width: '100%',
    position: 'relative',
  },
  typeBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 4,
    zIndex: 10,
    backgroundColor: '#9333EA',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imageContainer: {
    width: '100%',
    height: 200,
    position: 'relative',
  },
  packageImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#F1F5F9',
  },
  packageImagePlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    opacity: 0,
  },
  playIconContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 30,
    padding: 8,
  },
  packageContent: {
    padding: 16,
  },
  packageName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  statsContainer: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8,
  },
  statItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  statText: {
    fontSize: 12,
    color: '#666',
    fontFamily: Fonts?.arabic || undefined,
  },
  subjectsContainer: {
    marginBottom: 12,
  },
  subjectsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  subjectTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#D1FAE5',
    borderRadius: 16,
    gap: 4,
  },
  subjectText: {
    fontSize: 12,
    color: '#065F46',
    fontFamily: Fonts?.arabic || undefined,
    maxWidth: 100,
  },
  moreSubjectsText: {
    fontSize: 12,
    color: '#065F46',
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  footerContainer: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  priceBadge: {
    backgroundColor: '#4CAF50',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  priceText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  dateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateText: {
    fontSize: 12,
    color: '#666',
    fontFamily: Fonts?.arabic || undefined,
  },
  actionButton: {
    backgroundColor: '#9333EA',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#9333EA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  actionButtonActivated: {
    backgroundColor: '#10B981',
    shadowColor: '#10B981',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    marginTop: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    marginTop: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyText: {
    fontSize: 16,
    color: '#64748B',
    marginTop: 8,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  // Modal Styles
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
  activationMethodCardContent: {
    flex: 1,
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
  cameraView: {
    flex: 1,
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
  successPackageInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    marginBottom: 16,
    gap: 8,
    maxWidth: '100%',
  },
  successPackageName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#1E88E5',
    textAlign: 'center',
    fontFamily: Fonts?.arabicSemiBold || undefined,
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
});

