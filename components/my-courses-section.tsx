import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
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
  View
} from 'react-native';
// @ts-ignore
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';

interface CourseItem {
  id: number;
  title: string;
  description?: string | null;
  avatar?: string | null;
  price: string;
  grade_id?: number;
  teacher_id?: number;
  created_at: string;
  type: 'course' | 'package';
}

interface MyEnrollmentsResponse {
  items: CourseItem[];
  courses_count: number;
  packages_count: number;
  total: number;
}

export function MyCoursesSection() {
  const router = useRouter();
  const [items, setItems] = useState<CourseItem[]>([]);
  const [coursesCount, setCoursesCount] = useState(0);
  const [packagesCount, setPackagesCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [activationResult, setActivationResult] = useState<{
    success: boolean;
    message: string;
    reason?: string;
    courseName?: string;
  } | null>(null);
  const [manualQrCode, setManualQrCode] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);
  
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenWidth(window.width);
    });
    return () => subscription?.remove();
  }, []);
  
  const getCardWidth = () => {
    // For a single item, take 90% of screen width
    if (items.length === 1) {
      return screenWidth * 0.9;
    }
    
    // For multiple cards, use 300px width
    return 300;
  };

  const toggleDescription = (courseId: number) => {
    setExpandedCards((prev) => ({
      ...prev,
      [courseId]: !prev[courseId],
    }));
  };

  const fetchCourses = async (options: { fullScreen?: boolean } = {}) => {
    const fullScreen = options.fullScreen ?? false;
    try {
      if (fullScreen) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      const response = await baseUrl.get<MyEnrollmentsResponse>('api/course/my-enrollments');

      if (response.data && response.data.items) {
        setItems(response.data.items || []);
        setCoursesCount(response.data.courses_count || 0);
        setPackagesCount(response.data.packages_count || 0);
        setTotal(response.data.total || 0);
      } else {
        setItems([]);
        setCoursesCount(0);
        setPackagesCount(0);
        setTotal(0);
      }
    } catch (err: any) {
      console.error('Error fetching courses:', err);
      const apiMessage = err?.response?.data?.message;

      if (
        err.sessionExpired ||
        apiMessage === 'Session expired or replaced' ||
        err?.response?.status === 401 ||
        apiMessage?.includes('expired') ||
        apiMessage?.includes('انتهت') ||
        apiMessage?.includes('غير صالح')
      ) {
        // Session expired - clear storage and redirect
        try {
          await AsyncStorage.multiRemove(['user', 'token', 'examAnswers', 'examTimeLeft']);
          router.replace('/login');
        } catch (e) {
          console.error('Error clearing storage:', e);
        }
        setItems([]);
        setCoursesCount(0);
        setPackagesCount(0);
        setTotal(0);
      } else {
        setError(apiMessage || 'حدث خطأ في تحميل الكورسات');
        setItems([]);
        setCoursesCount(0);
        setPackagesCount(0);
        setTotal(0);
      }
    } finally {
      if (fullScreen) {
        setLoading(false);
      } else {
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    fetchCourses({ fullScreen: true });
  }, []);

  // Reset scanner state when modal closes
  useEffect(() => {
    if (!isQrScannerOpen) {
      setIsScanning(false);
      setHasScanned(false);
    }
  }, [isQrScannerOpen]);

  const activateCourseWithQR = async (qrData: string) => {
    try {
      const response = await baseUrl.post('api/course/scan-qr-activate', {
        qr_data: qrData,
      });

      if (response.data.success) {
        setActivationResult({
          success: true,
          message: response.data.message || 'تم تفعيل الكورس بنجاح!',
          courseName: response.data.course_name || 'الكورس الجديد',
        });
        setShowSuccessModal(true);
        setIsQrScannerOpen(false);
        await fetchCourses();
      }
    } catch (err: any) {
      console.error('خطأ في تفعيل الكورس:', err);

      let errorMessage = err.response?.data?.message || 'حدث خطأ في تفعيل الكورس';
      let errorReason = err.response?.data?.reason || 'يرجى المحاولة مرة أخرى';

      if (
        errorMessage.includes('Activation code has been fully used') ||
        errorMessage.includes('fully used') ||
        errorMessage.includes('مستخدم من قبل')
      ) {
        errorMessage = 'هذا الكود مستخدم من قبل';
        errorReason =
          'تم استخدام كود التفعيل هذا مسبقاً. يرجى استخدام كود جديد أو التواصل مع الدعم الفني.';
      }

      setActivationResult({
        success: false,
        message: errorMessage,
        reason: errorReason,
      });
      setShowErrorModal(true);
      setIsQrScannerOpen(false);
    }
  };

  const handleQrCodeScanned = (data: string) => {
    if (hasScanned) return; // Prevent multiple scans
    
    setHasScanned(true);
    setIsScanning(false);
    setIsQrScannerOpen(false);
    activateCourseWithQR(data);
    
    // Reset after a delay
    setTimeout(() => {
      setHasScanned(false);
    }, 2000);
  };

  const openQrScannerModal = async () => {
    if (!permission) {
      const { status } = await requestPermission();
      if (status !== 'granted') {
        Alert.alert(
          'إذن الكاميرا',
          'نحتاج إلى إذن الكاميرا لمسح QR Code',
          [{ text: 'موافق' }]
        );
        return;
      }
    }
    
    if (permission && !permission.granted) {
      const { status } = await requestPermission();
      if (status !== 'granted') {
        Alert.alert(
          'إذن الكاميرا',
          'نحتاج إلى إذن الكاميرا لمسح QR Code',
          [{ text: 'موافق' }]
        );
        return;
      }
    }
    
    setIsQrScannerOpen(true);
    setIsScanning(true);
    setHasScanned(false);
  };

  const closeQrScanner = () => {
    setIsQrScannerOpen(false);
    setIsScanning(false);
    setHasScanned(false);
  };

  const handleBarCodeScanned = (result: BarcodeScanningResult) => {
    if (!hasScanned && isScanning && result.data) {
      handleQrCodeScanned(result.data);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const handleOpenCourse = (courseId: number) => {
    router.push(`/course/${courseId}` as never);
  };

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <View style={styles.loadingHeroCard}>
          <View style={styles.loadingHeroIcon}>
            <MaterialIcons name="menu-book" size={36} color="#FFFFFF" />
          </View>
          <Text style={styles.loadingHeroTitle}>جاري تجهيز كورساتك</Text>
          <Text style={styles.loadingHeroSubtitle}>
            نضبط أفضل التجارب التعليمية لك خلال لحظات قليلة
          </Text>
          <ActivityIndicator size="large" color="#FFFFFF" style={styles.loadingHeroSpinner} />
        </View>
        {Array.from({ length: 2 }).map((_, index) => (
          <View key={index} style={styles.skeletonCard}>
            <View style={styles.skeletonImage} />
            <View style={styles.skeletonContent}>
              <View style={styles.skeletonLineWide} />
              <View style={styles.skeletonLine} />
              <View style={styles.skeletonFooter}>
                <View style={styles.skeletonPill} />
                <View style={[styles.skeletonPill, styles.skeletonPillSecondary]} />
              </View>
            </View>
          </View>
        ))}
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View style={styles.errorContainer}>
        <MaterialIcons name="error-outline" size={48} color="#F44336" />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => fetchCourses({ fullScreen: true })}
        >
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {refreshing && (
        <View style={styles.refreshStatus}>
          <ActivityIndicator size="small" color="#FFFFFF" />
          <Text style={styles.refreshStatusText}>يتم تحديث الكورسات...</Text>
        </View>
      )}
      
      {/* Header Container */}
      <View style={styles.headerContainer}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <Text style={styles.title}>📚 كورساتي </Text>
            <Text style={styles.subtitle}>
              {total > 0 
                ? `إجمالي ${total} ${total === 1 ? 'عنصر' : 'عنصر'} (${coursesCount} كورس، ${packagesCount} باقة)`
                : 'جميع الكورسات والباقات المشترك بها'
              }
            </Text>
          </View>
        </View>

        {/* QR Code Activation Button */}
        <TouchableOpacity
          style={styles.qrButton}
          onPress={openQrScannerModal}
          activeOpacity={0.8}
          accessibilityLabel="فتح ماسح QR"
          testID="open-qr-scanner"
        >
          <View style={styles.qrButtonContent}>
            <View style={styles.qrIconContainer}>
              <MaterialIcons name="camera-alt" size={24} color="#FFFFFF" />
            </View>
            <View style={styles.qrTextContainer}>
              <Text style={styles.qrButtonTitle}>📱 امسح QR Code الآن</Text>
              <Text style={styles.qrButtonSubtitle}>لتفعيل كورس جديد وبدء التعلم</Text>
            </View>
            <MaterialIcons name="qr-code-scanner" size={28} color="#FFFFFF" style={{ opacity: 0.9 }} />
          </View>
        </TouchableOpacity>
      </View>

      {/* Items ScrollView */}
      {Array.isArray(items) && items.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.coursesScrollContent}
          style={styles.coursesScrollView}
        >
          {items.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.courseCard, { width: getCardWidth() }]}
              activeOpacity={0.9}
              onPress={() => {
                if (item.type === 'course') {
                  handleOpenCourse(item.id);
                } else {
                  router.push(`/package/${item.id}` as never);
                }
              }}
            >
              {/* Image Section */}
              <View style={styles.imageContainer}>
                {item.avatar ? (
                  <Image
                    source={{ uri: item.avatar }}
                    style={styles.courseImage}
                    contentFit="cover"
                  />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <MaterialIcons 
                      name={item.type === 'package' ? 'inventory-2' : 'menu-book'} 
                      size={48} 
                      color="#9CA3AF" 
                    />
                  </View>
                )}
                
                {/* Type Badge */}
                <View style={[styles.typeBadge, item.type === 'package' ? styles.typeBadgePackage : styles.typeBadgeCourse]}>
                  <Text style={styles.typeBadgeText}>
                    {item.type === 'package' ? 'باقة' : 'كورس'}
                  </Text>
                </View>
              </View>

              {/* Content Section */}
              <View style={styles.cardContent}>
                {/* Title and Price Row */}
                <View style={styles.titlePriceRow}>
                  <View style={styles.titleDescriptionContainer}>
                    <Text style={styles.courseTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    
                    {/* Description */}
                   
                  </View>
                  
                  {/* Price */}
                  <Text style={styles.priceText}>{parseFloat(item.price).toFixed(2)} جنيه</Text>
                </View>

                {/* Info - Grade */}
                {item.grade_id && (
                  <View style={styles.gradeContainer}>
                    <MaterialIcons name="school" size={16} color="#666" />
                    <Text style={styles.gradeText}>الصف {item.grade_id}</Text>
                  </View>
                )}

                {/* Action Button */}
                <TouchableOpacity
                  style={[styles.actionButton, item.type === 'package' && styles.actionButtonPackage]}
                  activeOpacity={0.8}
                  onPress={(e) => {
                    e.stopPropagation();
                    if (item.type === 'course') {
                      handleOpenCourse(item.id);
                    } else {
                      router.push(`/package/${item.id}` as never);
                    }
                  }}
                >
                  <MaterialIcons 
                    name={item.type === 'package' ? 'arrow-forward' : 'play-arrow'} 
                    size={20} 
                    color="#FFFFFF" 
                  />
                  <Text style={styles.actionButtonText}>
                    {item.type === 'package' ? 'فتح' : 'ابدأ'}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconContainer}>
            <MaterialIcons name="menu-book" size={64} color="#1E88E5" />
          </View>
          <Text style={styles.emptyTitle}>لا توجد كورسات أو باقات مشترك بها</Text>
          <Text style={styles.emptyText}>
            ابدأ رحلتك التعليمية الآن! قم بمسح QR Code لتفعيل كورس أو باقة جديدة
          </Text>
        </View>
      )}

      {/* QR Scanner Modal */}
      <Modal
        visible={isQrScannerOpen}
        transparent
        animationType="fade"
        onRequestClose={closeQrScanner}
      >
        <View style={styles.qrModalOverlay}>
          <View style={styles.qrModalContent}>
            <View style={styles.qrModalHeader}>
              <Text style={styles.qrModalTitle}>📱 امسح QR Code لتفعيل كورس جديد</Text>
              <TouchableOpacity
                style={styles.qrModalCloseButton}
                onPress={closeQrScanner}
              >
                <MaterialIcons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>
            
            {permission && permission.granted ? (
              <View style={styles.qrScannerContainer}>
                <CameraView
                  style={styles.camera}
                  facing="back"
                  onBarcodeScanned={hasScanned ? undefined : handleBarCodeScanned}
                  barcodeScannerSettings={{
                    barcodeTypes: ['qr'],
                  }}
                >
                  <View style={styles.qrScannerOverlay}>
                    <View style={styles.qrScannerFrame} />
                    {isScanning && !hasScanned && (
                      <Text style={styles.qrScannerHint}>
                        وجه الكاميرا نحو QR Code
                      </Text>
                    )}
                    {hasScanned && (
                      <View style={styles.qrScannerSuccess}>
                        <MaterialIcons name="check-circle" size={48} color="#4CAF50" />
                        <Text style={styles.qrScannerSuccessText}>تم قراءة الكود!</Text>
                      </View>
                    )}
                  </View>
                </CameraView>
              </View>
            ) : permission === null ? (
              <View style={styles.qrScannerContainer}>
                <ActivityIndicator size="large" color="#1E88E5" />
                <Text style={styles.qrScannerPlaceholder}>
                  جاري التحقق من الأذونات...
                </Text>
              </View>
            ) : (
              <View style={styles.qrScannerContainer}>
                <MaterialIcons name="camera-alt" size={64} color="#999" />
                <Text style={styles.qrScannerPlaceholder}>
                  يرجى السماح بالوصول إلى الكاميرا
                </Text>
                <TouchableOpacity
                  style={styles.qrPermissionButton}
                  onPress={requestPermission}
                >
                  <Text style={styles.qrPermissionButtonText}>السماح بالكاميرا</Text>
                </TouchableOpacity>
              </View>
            )}
            
            <TouchableOpacity
              style={styles.qrManualInputButton}
              onPress={() => {
                closeQrScanner();
                setShowManualInput(true);
              }}
            >
              <Text style={styles.qrManualInputText}>إدخال الكود يدوياً</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Manual QR Code Input Modal */}
      <Modal
        visible={showManualInput}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowManualInput(false);
          setManualQrCode('');
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>إدخال كود التفعيل</Text>
            <Text style={styles.modalMessage}>أدخل كود QR Code يدوياً</Text>
            <TextInput
              style={styles.qrInput}
              placeholder="أدخل كود التفعيل"
              placeholderTextColor="#999"
              value={manualQrCode}
              onChangeText={setManualQrCode}
              autoCapitalize="none"
              autoCorrect={false}
              textAlign="right"
            />
            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => {
                  setShowManualInput(false);
                  setManualQrCode('');
                }}
              >
                <Text style={[styles.modalButtonText, styles.cancelButtonText]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  if (manualQrCode.trim()) {
                    setShowManualInput(false);
                    handleQrCodeScanned(manualQrCode.trim());
                    setManualQrCode('');
                  }
                }}
              >
                <Text style={styles.modalButtonText}>تفعيل</Text>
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
          <View style={styles.modalContent}>
            <View style={styles.successIconContainer}>
              <MaterialIcons name="check-circle" size={60} color="#4CAF50" />
            </View>
            <Text style={styles.modalTitle}>تم تفعيل الكورس بنجاح! 🎉</Text>
            {activationResult?.courseName && (
              <Text style={styles.modalCourseName}>{activationResult.courseName}</Text>
            )}
            <Text style={styles.modalMessage}>{activationResult?.message}</Text>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => setShowSuccessModal(false)}
            >
              <Text style={styles.modalButtonText}>متابعة</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Error Modal */}
      <Modal
        visible={showErrorModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowErrorModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.errorIconContainer}>
              <MaterialIcons name="error-outline" size={60} color="#F44336" />
            </View>
            <Text style={styles.modalTitle}>لم يتم تفعيل الكورس</Text>
            <Text style={styles.modalMessage}>{activationResult?.message}</Text>
            {activationResult?.reason && (
              <View style={styles.errorReasonContainer}>
                <Text style={styles.errorReasonLabel}>🔍 السبب:</Text>
                <Text style={styles.errorReasonText}>{activationResult.reason}</Text>
              </View>
            )}
            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => setShowErrorModal(false)}
            >
              <Text style={styles.modalButtonText}>إغلاق</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 24,
    paddingHorizontal: 0,
    position: 'relative',
    backgroundColor: '#FFFFFF',
  },
  headerContainer: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  loadingScreen: {
    flex: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
    gap: 20,
    justifyContent: 'flex-start',
  },
  loadingHeroCard: {
    backgroundColor: '#1E88E5',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  loadingHeroIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignSelf: 'flex-end',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  loadingHeroTitle: {
    fontSize: 22,
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    textAlign: 'right',
  },
  loadingHeroSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    lineHeight: 20,
  },
  loadingHeroSpinner: {
    marginTop: 20,
  },
  skeletonCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    overflow: 'hidden',
  },
  skeletonImage: {
    width: '100%',
    height: 180,
    backgroundColor: '#E3F2FD',
  },
  skeletonContent: {
    padding: 16,
    gap: 12,
  },
  skeletonLineWide: {
    width: '80%',
    height: 16,
    borderRadius: 10,
    backgroundColor: '#E0E0E0',
  },
  skeletonLine: {
    width: '60%',
    height: 12,
    borderRadius: 10,
    backgroundColor: '#E6E6E6',
  },
  skeletonFooter: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  skeletonPill: {
    height: 30,
    borderRadius: 20,
    backgroundColor: '#E8F5E9',
    flex: 1,
    marginHorizontal: 4,
  },
  skeletonPillSecondary: {
    backgroundColor: '#FFF3E0',
  },
  refreshStatus: {
    position: 'absolute',
    top: 0,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(30, 136, 229, 0.95)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    zIndex: 10,
  },
  refreshStatusText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  errorContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    color: '#F44336',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#1E88E5',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  header: {
    marginBottom: 24,
  },
  headerContent: {
    alignItems: 'flex-end',
    direction:'ltr'
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1E88E5',
    marginBottom: 8,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  coursesScrollView: {
    flexGrow: 0,
  },
  coursesScrollContent: {
    direction: 'rtl',
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 20,
    flexDirection: 'row-reverse',
    alignItems: 'stretch',
  },
  courseCard: {
    direction:"ltr",
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    overflow: 'hidden',
    marginRight: 0,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    flexShrink: 0,
    minWidth: 300,
  },
  typeBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    zIndex: 10,
  },
  typeBadgeCourse: {
    backgroundColor: '#1E88E5',
  },
  typeBadgePackage: {
    backgroundColor: '#9333EA',
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  imageContainer: {
    width: '100%',
    height: 180,
    position: 'relative',
    overflow: 'hidden',
  },
  imagePlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  courseImage: {
    width: '100%',
    height: '100%',
  },
  cardContent: {
    padding: 16,
  },
  titlePriceRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 12,
  },
  titleDescriptionContainer: {
    flex: 1,
  },
  courseTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 6,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
    lineHeight: 24,
  },
  courseDescription: {
    fontSize: 13,
    color: '#666',
    textAlign: 'right',
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  gradeContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  gradeText: {
    fontSize: 13,
    color: '#666',
    fontFamily: Fonts?.arabic || undefined,
  },
  priceText: {
    color: '#1E88E5',
    fontSize: 17,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    flexShrink: 0,
  },
  actionButton: {
    backgroundColor: '#1E88E5',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 6,
    width: '90%',
    alignSelf: 'center',
    marginTop: 8,
  },
  actionButtonPackage: {
    backgroundColor: '#9333EA',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  emptyState: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  emptyText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    maxWidth: 300,
    fontFamily: Fonts?.arabic || undefined,
  },
  qrButton: {
    backgroundColor: '#1E88E5',
    borderRadius: 20,
    padding: 12,
    marginBottom: 24,
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 6,
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  qrButtonContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  qrIconContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 12,
    padding: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qrTextContainer: {
    flex: 1,
    alignItems: 'flex-end',
  },
  qrButtonTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 4,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  qrButtonSubtitle: {
    fontSize: 14,
    color: '#FFFFFF',
    opacity: 0.95,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  qrModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  qrModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    width: '100%',
    maxWidth: 400,
    overflow: 'hidden',
  },
  qrModalHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  qrModalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E88E5',
    flex: 1,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  qrModalCloseButton: {
    padding: 8,
  },
  qrScannerContainer: {
    height: 400,
    width: '100%',
    backgroundColor: '#000',
    position: 'relative',
    overflow: 'hidden',
  },
  camera: {
    flex: 1,
    width: '100%',
  },
  qrScannerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  qrScannerFrame: {
    width: 250,
    height: 250,
    borderWidth: 3,
    borderColor: '#1E88E5',
    borderRadius: 20,
    backgroundColor: 'transparent',
    position: 'absolute',
  },
  qrScannerHint: {
    position: 'absolute',
    bottom: 40,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    color: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 20,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  qrScannerSuccess: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(76, 175, 80, 0.9)',
    padding: 20,
    borderRadius: 20,
  },
  qrScannerSuccessText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 12,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
  },
  qrScannerPlaceholder: {
    fontSize: 16,
    color: '#666',
    marginTop: 16,
    marginBottom: 12,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  qrPermissionButton: {
    backgroundColor: '#1E88E5',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginTop: 16,
  },
  qrPermissionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  qrManualInputButton: {
    margin: 20,
    padding: 14,
    backgroundColor: '#1E88E5',
    borderRadius: 12,
    alignItems: 'center',
  },
  qrManualInputText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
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
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  successIconContainer: {
    marginBottom: 16,
  },
  errorIconContainer: {
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  modalCourseName: {
    fontSize: 18,
    color: '#4CAF50',
    marginBottom: 8,
    textAlign: 'center',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalMessage: {
    fontSize: 16,
    color: '#666',
    marginBottom: 20,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorReasonContainer: {
    backgroundColor: '#FFEBEE',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    width: '100%',
    borderLeftWidth: 4,
    borderLeftColor: '#F44336',
  },
  errorReasonLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#F44336',
    marginBottom: 8,
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
  errorReasonText: {
    fontSize: 14,
    color: '#666',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  modalButton: {
    backgroundColor: '#1E88E5',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
    flex: 1,
    alignItems: 'center',
  },
  modalButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalButtonsRow: {
    flexDirection: 'row-reverse',
    gap: 12,
    width: '100%',
    marginTop: 8,
  },
  cancelButton: {
    backgroundColor: '#E0E0E0',
  },
  cancelButtonText: {
    color: '#666',
  },
  qrInput: {
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#333',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    width: '100%',
    marginBottom: 20,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
});

