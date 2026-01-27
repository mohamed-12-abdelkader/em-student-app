import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions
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
  type: 'course' | 'package' | 'general_course';
}

interface MyEnrollmentsResponse {
  items: CourseItem[];
  courses_count: number;
  packages_count: number;
  total: number;
}

type FilterType = 'all' | 'course' | 'package';

export function MyCoursesSection() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const [items, setItems] = useState<CourseItem[]>([]);
  const [coursesCount, setCoursesCount] = useState(0);
  const [packagesCount, setPackagesCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Responsive layout
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  useEffect(() => {
    // Optional: Any side effect when dimensions change
  }, [width]);

  // Card Dimensions Constants
  const itemCardWidth = isTablet ? 340 : 280;
  const itemCardHeight = isTablet ? 340 : 270;
  const itemImageHeight = isTablet ? 200 : 160;

  // States for UI
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');

  // QR & Activation States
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
  const [isPackageActivation, setIsPackageActivation] = useState(false);

  const fetchCourses = async (options: { fullScreen?: boolean } = {}) => {
    const fullScreen = options.fullScreen ?? false;
    try {
      if (fullScreen) setLoading(true);
      else setRefreshing(true);

      const response = await baseUrl.get<MyEnrollmentsResponse>('api/course/my-enrollments');
      if (response.data?.items) {
        setItems(response.data.items);
        setCoursesCount(response.data.courses_count || 0);
        setPackagesCount(response.data.packages_count || 0);
        setTotal(response.data.total || 0);
      } else {
        setItems([]);
      }
    } catch (err: any) {
      console.error('Error fetching courses:', err);
      // Basic error handling for session expiry
      if (err?.response?.status === 401 || err?.sessionExpired) {
        try {
          await storage.multiRemove(['user', 'token', 'examAnswers', 'examTimeLeft']);
          router.replace('/login');
        } catch (e) { }
      }
    } finally {
      if (fullScreen) setLoading(false);
      else setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchCourses({ fullScreen: true });
  }, []);

  useEffect(() => {
    if (!isQrScannerOpen) {
      setIsScanning(false);
      setHasScanned(false);
    }
  }, [isQrScannerOpen]);

  // QR Logic
  const activateCourseWithQR = async (qrData: string) => {
    try {
      const endpoint = isPackageActivation ? 'api/packages/scan-qr-activate' : 'api/course/scan-qr-activate';
      const response = await baseUrl.post(endpoint, { qr_data: qrData });

      if (response.data.success) {
        setActivationResult({
          success: true,
          message: response.data.message || (isPackageActivation ? 'تم تفعيل الباقة بنجاح!' : 'تم تفعيل الكورس بنجاح!'),
          courseName: response.data.course_name,
        });
        setShowSuccessModal(true);
        setIsQrScannerOpen(false);
        fetchCourses();
      }
    } catch (err: any) {
      let errorMessage = err.response?.data?.message || 'حدث خطأ في عملية التفعيل';
      setActivationResult({
        success: false,
        message: errorMessage,
        reason: err.response?.data?.reason,
      });
      setShowErrorModal(true);
      setIsQrScannerOpen(false);
    }
  };

  const handleQrCodeScanned = (data: string) => {
    if (hasScanned) return;
    setHasScanned(true);
    setIsScanning(false);
    setIsQrScannerOpen(false);
    activateCourseWithQR(data);
    setTimeout(() => setHasScanned(false), 2000);
  };

  const openQrScannerModal = async () => {
    if (!permission?.granted) {
      const { status } = await requestPermission();
      if (status !== 'granted') return Alert.alert('تنبيه', 'نحتاج صلاحية الكاميرا');
    }
    setIsQrScannerOpen(true);
    setIsScanning(true);
  };

  // Filtration logic
  const filteredItems = items.filter(item => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'course') return item.type === 'course' || item.type === 'general_course';
    if (activeFilter === 'package') return item.type === 'package';
    return true;
  });

  const handleOpenItem = (item: CourseItem) => {
    if (item.type === 'course') router.push(`/course/${item.id}` as never);
    else if (item.type === 'general_course') router.push(`/general-course/${item.id}` as never);
    else router.push(`/package/${item.id}` as never);
  };

  const renderFilterTab = (key: FilterType, label: string) => {
    const isActive = activeFilter === key;
    return (
      <TouchableOpacity
        onPress={() => setActiveFilter(key)}
        style={[
          styles.filterTab,
          isActive && { backgroundColor: colors.primary },
          !isActive && { backgroundColor: colors.surfaceVariant, borderWidth: 1, borderColor: 'transparent' }
        ]}
      >
        <Text style={[
          styles.filterText,
          isActive ? { color: '#FFF' } : { color: colors.secondary }
        ]}>
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderCard = ({ item }: { item: CourseItem }) => {
    const isPackage = item.type === 'package';

    // Calculate width based on number of items
    const isSingleItem = filteredItems.length === 1;

    // Use calculated dimensions
    const finalCardWidth = isSingleItem
      ? (isTablet ? 350 : width - 40) // 350 for tablet, full width minus padding for mobile
      : itemCardWidth;

    return (
      <Pressable
        style={({ pressed }) => [
          styles.cardContainer,
          {
            width: finalCardWidth,
            height: itemCardHeight,
            backgroundColor: colors.cardBackground,
            borderColor: 'rgba(0,0,0,0.04)', // subtle border
            borderWidth: 1,
            transform: [{ scale: pressed ? 0.98 : 1 }],
            // Premium Shadow
            shadowColor: colors.shadow,
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.12,
            shadowRadius: 16,
            elevation: 8,
            alignSelf: 'flex-start', // Align to start
          }
        ]}
        onPress={() => handleOpenItem(item)}
      >
        <View style={[styles.cardImageWrapper, { height: itemImageHeight }]}>
          <Image
            source={{ uri: item.avatar || undefined }}
            style={styles.cardImage}
            contentFit="cover"
            transition={300}
          />
          {/* Dark Gradient Overlay for text visibility if needed, or just style */}
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.3)']}
            style={styles.cardGradient}
          />

          <View style={[styles.typeBadge, { backgroundColor: 'rgba(255,255,255,0.95)' }]}>
            <View style={[styles.typeDot, { backgroundColor: isPackage ? '#4CAF50' : colors.primary }]} />
            <Text style={[styles.typeBadgeText, { color: '#000' }]}>{isPackage ? 'باقة' : 'كورس'}</Text>
          </View>

          <View style={styles.playButtonOverlay}>
            <View style={styles.playButton}>
              <MaterialIcons name="play-arrow" size={28} color="#FFF" style={{ marginLeft: 3 }} />
            </View>
          </View>
        </View>

        <View style={styles.cardContent}>
          <View style={styles.cardHeaderRow}>
            {item.grade_id && (
              <View style={[styles.gradeTag, { backgroundColor: colors.surfaceVariant }]}>
                <MaterialIcons name="school" size={10} color={colors.secondary} />
                <Text style={[styles.gradeTagText, { color: colors.secondary }]}>
                  الصف {item.grade_id}
                </Text>
              </View>
            )}

            {/* Price moved to top-right (visually left in RTL) for better balance */}
            <Text style={[styles.cardPrice, { color: colors.primary }]}>
              {parseFloat(item.price) > 0 ? `${parseFloat(item.price)} ج.م` : 'مجاني'}
            </Text>
          </View>

          <Text
            style={[
              styles.cardTitle,
              { color: colors.text, fontSize: isTablet ? 18 : 15, height: isTablet ? 54 : 42, lineHeight: isTablet ? 27 : 21 }
            ]}
            numberOfLines={2}
          >
            {item.title}
          </Text>

          {/* Footer just for the arrow now */}
          <View style={styles.cardFooter}>
            <Text style={{ fontSize: 12, color: colors.secondary, fontFamily: Fonts?.arabic }}>
              اضغط للمشاهدة
            </Text>
            <View style={styles.arrowButton}>
              <MaterialIcons name="arrow-back" size={16} color={colors.text} style={{ transform: [{ scaleX: -1 }] }} />
            </View>
          </View>
        </View>
      </Pressable>
    );
  };

  const renderEmptyState = () => (
    <View style={[styles.emptyContainer, { backgroundColor: colors.surfaceVariant }]}>
      <View style={styles.emptyIconContainer}>
        <MaterialIcons name="auto-stories" size={48} color={colors.primary} style={{ opacity: 0.8 }} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد اشتراكات حالياً</Text>
      <Text style={[styles.emptySubtitle, { color: colors.secondary }]}>
        ابدأ رحلتك التعليمية بتفعيل كود جديد
      </Text>
      <TouchableOpacity
        style={[styles.emptyButton, { backgroundColor: colors.primary }]}
        onPress={openQrScannerModal}
      >
        <MaterialIcons name="qr-code-scanner" size={20} color="#FFF" />
        <Text style={styles.emptyButtonText}>تفعيل كود جديد</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.sectionContainer, { backgroundColor: colors.background }]}>
      {/* Header Section */}
      {/* Header Section - Redesigned */}
      <View style={styles.headerRow}>
        <View style={styles.headerTitleContainer}>
          <View style={[styles.headerIconContainer, { backgroundColor: colors.primary + '10', borderColor: colors.primary + '20', borderWidth: 1 }]}>
            <MaterialIcons name="local-library" size={22} color={colors.primary} />
          </View>
          <View>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>مكتبتي التعليمية</Text>
              <View style={{ backgroundColor: colors.primary, width: 6, height: 6, borderRadius: 3 }} />
            </View>
            <Text style={[styles.sectionSubtitle, { color: colors.secondary }]}>
              {total > 0 ? `${total} محتوى نشط` : 'ابدأ التعلم الآن'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.scanButtonRefined, { borderColor: colors.primary + '30', borderWidth: 1, backgroundColor: colors.background }]}
          onPress={openQrScannerModal}
          activeOpacity={0.7}
        >
          <View style={styles.scanButtonContent}>
            <View style={[styles.scanIconCircle, { backgroundColor: colors.primary + '15' }]}>
              <MaterialIcons name="qr-code-scanner" size={16} color={colors.primary} />
            </View>
            <Text style={[styles.scanButtonText, { color: colors.primary }]}>تفعيل كود</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Filters */}
      {items.length > 0 && (
        <View style={styles.filtersContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersContent}>
            {renderFilterTab('all', 'الكل')}
            {renderFilterTab('course', 'الكورسات')}
            {renderFilterTab('package', 'الباقات')}
          </ScrollView>
        </View>
      )}

      {/* Content List */}
      <View style={styles.listContainer}>
        {loading ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.loadingContainer}>
            {[1, 2].map(i => (
              <View key={i} style={[styles.skeletonCard, { backgroundColor: colors.surfaceVariant }]} />
            ))}
          </ScrollView>
        ) : filteredItems.length > 0 ? (
          <FlatList
            horizontal
            data={filteredItems}
            keyExtractor={(item) => item.id.toString()}
            renderItem={renderCard}
            contentContainerStyle={styles.listContent}
            showsHorizontalScrollIndicator={false}
            snapToInterval={filteredItems.length === 1 ? undefined : itemCardWidth + 14}
            decelerationRate="fast"
            scrollEnabled={filteredItems.length > 1}
          />
        ) : (
          renderEmptyState()
        )}
      </View>

      {/* Modals - Simplified & Refined */}
      <Modal visible={isQrScannerOpen} transparent animationType="slide" onRequestClose={() => setIsQrScannerOpen(false)}>
        <View style={styles.fullScreenModal}>
          <View style={[styles.scannerHeader, { backgroundColor: '#000' }]}>
            <TouchableOpacity onPress={() => setIsQrScannerOpen(false)} style={styles.closeButton}>
              <MaterialIcons name="close" size={28} color="#FFF" />
            </TouchableOpacity>
            <Text style={styles.scannerHeaderText}>مسح كود التفعيل</Text>
            <View style={{ width: 28 }} />
          </View>

          <View style={styles.scannerBody}>
            {/* Toggle Switch inside Scanner */}
            <View style={styles.scannerToggleContainer}>
              <Pressable
                style={[styles.scannerToggleOption, !isPackageActivation && styles.scannerToggleActive]}
                onPress={() => setIsPackageActivation(false)}
              >
                <Text style={[styles.scannerToggleText, !isPackageActivation && styles.scannerToggleTextActive]}>كورس</Text>
              </Pressable>
              <Pressable
                style={[styles.scannerToggleOption, isPackageActivation && styles.scannerToggleActive]}
                onPress={() => setIsPackageActivation(true)}
              >
                <Text style={[styles.scannerToggleText, isPackageActivation && styles.scannerToggleTextActive]}>باقة</Text>
              </Pressable>
            </View>

            <CameraView
              style={styles.cameraPreview}
              facing="back"
              onBarcodeScanned={isScanning && !hasScanned ? handleBarCodeScanned : undefined}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            >
              <View style={styles.scanFrameContainer}>
                <View style={[styles.scanFrame, { borderColor: isPackageActivation ? '#4CAF50' : '#2196F3' }]} />
                <Text style={styles.scanInstruction}>وجه الكاميرا نحو الكود</Text>
              </View>
            </CameraView>
          </View>

          <View style={[styles.scannerFooter, { backgroundColor: '#000' }]}>
            <TouchableOpacity style={styles.manualInputBtn} onPress={() => { setIsQrScannerOpen(false); setShowManualInput(true); }}>
              <MaterialIcons name="keyboard" size={24} color="#FFF" />
              <Text style={styles.manualInputText}>إدخال الكود يدوياً</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Manual Input Modal */}
      <Modal visible={showManualInput} transparent animationType="fade" onRequestClose={() => setShowManualInput(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.dialogModal, { backgroundColor: colors.background }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>تفعيل كود</Text>

            <View style={styles.dialogSwitchRow}>
              <Text style={{ color: colors.text, fontFamily: Fonts?.arabic }}>نوع التفعيل:</Text>
              <View style={styles.miniToggle}>
                <TouchableOpacity onPress={() => setIsPackageActivation(false)} style={[styles.miniToggleBtn, !isPackageActivation && { backgroundColor: colors.primary }]}>
                  <Text style={[styles.miniToggleText, !isPackageActivation && { color: '#FFF' }]}>كورس</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setIsPackageActivation(true)} style={[styles.miniToggleBtn, isPackageActivation && { backgroundColor: '#4CAF50' }]}>
                  <Text style={[styles.miniToggleText, isPackageActivation && { color: '#FFF' }]}>باقة</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TextInput
              placeholder="أدخل الكود هنا"
              placeholderTextColor={colors.secondary}
              style={[styles.dialogInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={manualQrCode}
              onChangeText={setManualQrCode}
              textAlign="right"
            />

            <View style={styles.dialogActions}>
              <TouchableOpacity style={[styles.dialogBtn, { backgroundColor: colors.surfaceVariant }]} onPress={() => setShowManualInput(false)}>
                <Text style={{ color: colors.text }}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dialogBtn, { backgroundColor: colors.primary }]}
                onPress={() => {
                  if (manualQrCode) handleQrCodeScanned(manualQrCode);
                  setShowManualInput(false);
                }}
              >
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>تفعيل</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Result Modals */}
      <Modal visible={showSuccessModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.resultCard, { backgroundColor: colors.background }]}>
            <View style={styles.successIconBg}>
              <MaterialIcons name="check" size={40} color="#FFF" />
            </View>
            <Text style={[styles.resultTitle, { color: colors.text }]}>تم التفعيل بنجاح</Text>
            <Text style={[styles.resultMsg, { color: colors.secondary }]}>{activationResult?.message}</Text>
            <TouchableOpacity style={[styles.confirmBtn, { backgroundColor: colors.primary }]} onPress={() => setShowSuccessModal(false)}>
              <Text style={styles.confirmBtnText}>متابعة</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showErrorModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.resultCard, { backgroundColor: colors.background }]}>
            <View style={[styles.successIconBg, { backgroundColor: '#F44336' }]}>
              <MaterialIcons name="priority-high" size={40} color="#FFF" />
            </View>
            <Text style={[styles.resultTitle, { color: colors.text }]}>عفواً</Text>
            <Text style={[styles.resultMsg, { color: colors.secondary }]}>{activationResult?.message}</Text>
            {activationResult?.reason && (
              <Text style={[styles.resultReason, { color: colors.secondary }]}>{activationResult.reason}</Text>
            )}
            <TouchableOpacity style={[styles.confirmBtn, { backgroundColor: colors.error || '#F44336' }]} onPress={() => setShowErrorModal(false)}>
              <Text style={styles.confirmBtnText}>حاول مرة أخرى</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );

  function handleBarCodeScanned(result: BarcodeScanningResult) {
    if (result.data) handleQrCodeScanned(result.data);
  }
}

const styles = StyleSheet.create({
  sectionContainer: {
    paddingVertical: 24,
  },
  headerRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    alignItems: 'center',
    marginBottom: 20, direction: "ltr"
  },
  headerTitleContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  headerIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: Fonts?.arabicBold,
    textAlign: 'right',
  },
  sectionSubtitle: {
    fontSize: 12,
    fontFamily: Fonts?.arabic,
    textAlign: 'right',
    marginTop: 2,
    opacity: 0.7,
  },
  scanButtonRefined: {
    borderRadius: 20,
    overflow: 'hidden',
    // Removed shadow for a cleaner outline look requested
  },
  scanButtonContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 8,
  },
  scanIconCircle: {
    width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center'
  },
  scanButtonText: {
    fontSize: 13,
    fontFamily: Fonts?.arabicBold,
  },
  filtersContainer: {
    marginBottom: 24,
  },
  filtersContent: {
    paddingHorizontal: 20,
    gap: 10,
    flexDirection: 'row-reverse'
  },
  filterTab: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  filterText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic,
  },
  listContainer: {
    minHeight: 250,
  },
  listContent: {
    paddingHorizontal: 20,
    gap: 14,
    flexDirection: 'row-reverse',
    paddingBottom: 24, // Shadow space
  },
  loadingContainer: {
    paddingHorizontal: 20,
    gap: 16,
    flexDirection: 'row-reverse',
  },
  skeletonCard: {
    width: 280,
    height: 260,
    borderRadius: 24,
    opacity: 0.5,
  },

  // Card
  cardContainer: {
    // Width set dynamically in render
    borderRadius: 24,
    marginVertical: 10, // Increased for shadow room
    overflow: 'visible', // Changed to visible for shadow to show outside on Android if using elevation properly, but 'hidden' needed for image radius.
    // We will keep hidden and use outer view if needed, but for now standard shadown on iOS works.
    direction: "ltr",
    backgroundColor: '#fff',
  },
  cardImageWrapper: {
    height: 150,
    width: '100%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#f0f0f0',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardGradient: {
    position: 'absolute',
    left: 0, right: 0, bottom: 0, height: 80,
  },
  typeBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  typeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  typeBadgeText: {
    fontSize: 11,
    fontFamily: Fonts?.arabicBold,
  },
  playButtonOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  cardContent: {
    padding: 14,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 8,
  },
  cardHeaderRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gradeTag: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  gradeTagText: {
    fontSize: 10,
    fontFamily: Fonts?.arabic,
  },
  cardTitle: {
    fontSize: 15,
    fontFamily: Fonts?.arabicBold,
    textAlign: 'right',
    height: 42, // Fix height for uniformity
    lineHeight: 21,
  },
  cardFooter: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  cardPrice: {
    fontSize: 14,
    fontFamily: Fonts?.arabicBold,
  },
  arrowButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    fontSize: 12,
    fontFamily: Fonts?.arabicBold,
  },

  // Empty State
  emptyContainer: {
    width: '90%',
    alignSelf: 'center',
    borderRadius: 24,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderStyle: 'dashed',
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.1)',
  },
  emptyIconContainer: {
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: Fonts?.arabicBold,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: Fonts?.arabic,
    textAlign: 'center',
    marginBottom: 24,
  },
  emptyButton: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 30,
    alignItems: 'center',
  },
  emptyButtonText: {
    color: '#FFF',
    fontSize: 15,
    fontFamily: Fonts?.arabicBold,
  },

  // Full Screen Scanner
  fullScreenModal: { flex: 1, backgroundColor: '#000' },
  scannerHeader: { height: 100, paddingTop: 40, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  scannerHeaderText: { color: '#FFF', fontSize: 18, fontFamily: Fonts?.arabicBold },
  closeButton: { padding: 8 },
  scannerBody: { flex: 1, position: 'relative' },
  cameraPreview: { flex: 1, width: '100%' },
  scanFrameContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scanFrame: { width: 250, height: 250, borderWidth: 2, borderRadius: 20, backgroundColor: 'transparent' },
  scanInstruction: { color: '#FFF', marginTop: 20, fontFamily: Fonts?.arabic, backgroundColor: 'rgba(0,0,0,0.5)', padding: 8, borderRadius: 8 },

  scannerToggleContainer: { position: 'absolute', top: 20, alignSelf: 'center', zIndex: 10, flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 25, padding: 4 },
  scannerToggleOption: { paddingVertical: 8, paddingHorizontal: 20, borderRadius: 20 },
  scannerToggleActive: { backgroundColor: '#FFF' },
  scannerToggleText: { color: '#FFF', fontFamily: Fonts?.arabicBold },
  scannerToggleTextActive: { color: '#000' },

  scannerFooter: { padding: 30, alignItems: 'center' },
  manualInputBtn: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  manualInputText: { color: '#FFF', fontFamily: Fonts?.arabicBold, textDecorationLine: 'underline' },

  // Dialogs
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  dialogModal: { width: '100%', borderRadius: 24, padding: 24 },
  dialogTitle: { fontSize: 20, fontFamily: Fonts?.arabicBold, textAlign: 'center', marginBottom: 24 },
  dialogInput: { width: '100%', height: 50, borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, fontFamily: Fonts?.arabic, marginBottom: 24 },
  dialogActions: { flexDirection: 'row', gap: 12 },
  dialogBtn: { flex: 1, height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },

  dialogSwitchRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, width: '100%' },
  miniToggle: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.05)', borderRadius: 10, padding: 2 },
  miniToggleBtn: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8 },
  miniToggleText: { fontFamily: Fonts?.arabic, fontSize: 12, color: '#666' },

  // Success/Error Card
  resultCard: { width: '85%', borderRadius: 30, padding: 30, alignItems: 'center' },
  successIconBg: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#4CAF50', justifyContent: 'center', alignItems: 'center', marginBottom: 20, shadowColor: "#4CAF50", shadowOpacity: 0.3, shadowRadius: 10, elevation: 10 },
  resultTitle: { fontSize: 22, fontFamily: Fonts?.arabicBold, marginBottom: 10 },
  resultMsg: { fontSize: 16, fontFamily: Fonts?.arabic, textAlign: 'center', marginBottom: 20, lineHeight: 24 },
  resultReason: { fontSize: 13, fontFamily: Fonts?.arabic, textAlign: 'center', marginBottom: 20, color: '#f44336' },
  confirmBtn: { width: '100%', height: 50, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  confirmBtnText: { color: '#FFF', fontFamily: Fonts?.arabicBold, fontSize: 16 },
});
