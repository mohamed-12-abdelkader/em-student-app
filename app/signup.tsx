import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import storage from '@/utils/storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { getDeviceIP } from '@/utils/device-ip';

const CATEGORY_OPTIONS = [
  { id: 'ابتدائي', label: 'ابتدائي', color: '#1E88E5' },
  { id: 'إعدادي', label: 'إعدادي', color: '#43A047' },
  { id: 'ثانوي', label: 'ثانوي', color: '#8E24AA' },
  { id: 'جامعة', label: 'جامعة', color: '#FB8C00' },
  { id: 'كورسات متنوعة', label: 'كورسات متنوعة', color: '#EC4899' },
];

const COURSE_CATEGORIES = [
  { id: 'برمجة', label: 'برمجة', icon: 'code' },
  { id: 'لغات', label: 'لغات', icon: 'language' },
  { id: 'إدارة وتسويق', label: 'إدارة وتسويق', icon: 'trending-up' },
  { id: 'بيزنس', label: 'بيزنس', icon: 'business' },
  { id: 'مهارات متنوعة', label: 'مهارات متنوعة', icon: 'psychology' },
];

const categoryGradeMap: Record<string, { id: number; name: string }[]> = {
  ابتدائي: [
    { id: 19, name: 'الصف الأول الابتدائي' },
    { id: 20, name: 'الصف الثاني الابتدائي' },
    { id: 21, name: 'الصف الثالث الابتدائي' },
    { id: 11, name: 'الصف الرابع الابتدائي' },
    { id: 12, name: 'الصف الخامس الابتدائي' },
    { id: 15, name: 'الصف السادس الابتدائي' },
  ],
  إعدادي: [
    { id: 1, name: 'الصف الأول الإعدادي' },
    { id: 2, name: 'الصف الثاني الإعدادي' },
    { id: 3, name: 'الصف الثالث الإعدادي' },
  ],
  ثانوي: [
    { id: 4, name: 'الصف الأول الثانوي' },
    { id: 5, name: 'الصف الثاني الثانوي' },
    { id: 6, name: 'الصف الثالث الثانوي' },
  ],
  جامعة: [
    { id: 7, name: 'الفرقة الأولى' },
    { id: 8, name: 'الفرقة الثانية' },
    { id: 9, name: 'الفرقة الثالثة' },
    { id: 10, name: 'الفرقة الرابعة' },
  ],
};

const steps = [
  { title: 'المعلومات الشخصية', description: 'أدخل اسمك الكامل', icon: 'person' as const },
  { title: 'معلومات الاتصال', description: 'أدخل أرقام الهواتف', icon: 'call' as const },
  { title: 'كلمة المرور', description: 'أنشئ كلمة مرور قوية', icon: 'lock' as const },
  { title: 'الفئة الدراسية', description: 'اختر فئتك الدراسية', icon: 'school' as const },
  { title: 'الصف الدراسي', description: 'حدد الصف المناسب', icon: 'menu-book' as const },
  { title: 'نوع الكورس', description: 'اختر نوع الكورس', icon: 'category' as const },
];

// Get actual step index based on category selection
const getActualStepIndex = (step: number, isCourseCategory: boolean): number => {
  if (step <= 3) return step; // Steps 0-3 are always shown
  if (isCourseCategory) {
    // For course category: skip step 4 (grade), show step 5 (course category)
    if (step === 4) return 5; // Map step 4 to step 5
    return step;
  } else {
    // For regular category: show step 4 (grade), skip step 5 (course category)
    if (step === 5) return 4; // Map step 5 to step 4
    return step;
  }
};

export default function SignupScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [currentStep, setCurrentStep] = useState(0);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [courseCategory, setCourseCategory] = useState('');
  const [loading, setLoading] = useState(false);
  const [showExistingModal, setShowExistingModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const filteredGrades = useMemo(() => {
    if (!selectedCategory) return [];
    return categoryGradeMap[selectedCategory] || [];
  }, [selectedCategory]);

  const isCourseCategorySelected = selectedCategory === 'كورسات متنوعة';
  
  // Get the actual step content index based on current step and category
  const getStepContentIndex = () => {
    if (currentStep <= 3) return currentStep;
    if (isCourseCategorySelected) {
      // For course category: step 4 shows course category selection (step 5 content)
      return 5;
    } else {
      // For regular category: step 4 shows grade selection (step 4 content)
      return 4;
    }
  };

  const validateCurrentStep = () => {
    const contentIndex = getStepContentIndex();
    switch (contentIndex) {
      case 0:
        return name.trim().length > 0;
      case 1:
        return phone.trim().length >= 8 && parentPhone.trim().length >= 8;
      case 2:
        return password.length >= 6 && password === passwordConfirm;
      case 3:
        return !!selectedCategory;
      case 4:
        // Grade selection - only for regular categories
        return !!gradeId;
      case 5:
        // Course category selection - only for "كورسات متنوعة"
        return !!courseCategory;
      default:
        return false;
    }
  };

  const handleNext = () => {
    // Calculate max step based on category
    const maxStep = isCourseCategorySelected ? 4 : 4; // Both paths end at step 4 (but different content)
    
    if (currentStep < maxStep) {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleSubmit = async () => {
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanParentPhone = parentPhone.replace(/\D/g, '');

    // Validate based on category type
    if (isCourseCategorySelected) {
      if (!name || !cleanPhone || !cleanParentPhone || !password || !passwordConfirm || !courseCategory) {
        Alert.alert('تنبيه', 'يرجى ملء جميع الحقول.');
        return;
      }
    } else {
      if (!name || !cleanPhone || !cleanParentPhone || !password || !passwordConfirm || !gradeId || !selectedCategory) {
        Alert.alert('تنبيه', 'يرجى ملء جميع الحقول.');
        return;
      }
    }

    if (cleanPhone === cleanParentPhone) {
      Alert.alert('تنبيه', 'يجب أن يكون رقم هاتفك مختلفاً عن رقم ولي الأمر.');
      return;
    }

    setLoading(true);
    try {
      // Get device identifier
      const deviceIP = await getDeviceIP();
      
      // Prepare registration payload
      const registerPayload: any = {
        name: name.trim(),
        phone: cleanPhone,
        parent_phone: cleanParentPhone,
        password,
      };

      // Add course_category if "كورسات متنوعة" is selected
      if (isCourseCategorySelected) {
        registerPayload.course_category = courseCategory;
      } else {
        // Add grade_id and category for regular students
        registerPayload.grade_id = Number(gradeId);
        registerPayload.category = selectedCategory;
      }

      // Add device_ip if available (optional for registration)
      if (deviceIP) {
        registerPayload.device_ip = deviceIP;
      }

      const response = await baseUrl.post('api/users/register', registerPayload);

      if (response.data?.token) {
        // Clean and save token
        const token = String(response.data.token).trim();
        await storage.setItem('token', token);
        console.log('[Signup] Token saved successfully');
        
        // Verify token was saved
        const savedToken = await storage.getItem('token');
        if (!savedToken || savedToken !== token) {
          console.error('[Signup] Token verification failed!');
          throw new Error('Failed to save token');
        }
      }
      if (response.data?.user) {
        const userData = typeof response.data.user === 'string' 
          ? response.data.user 
          : JSON.stringify(response.data.user);
        await storage.setItem('user', userData);
        console.log('[Signup] User data saved successfully');
      }

      setShowSuccessModal(true);
    } catch (err: any) {
      const message = err?.response?.data?.message;
      if (message === 'Phone number already registered') {
        setShowExistingModal(true);
      } else {
        Alert.alert('خطأ', message || 'حدث خطأ أثناء إنشاء الحساب.');
      }
    } finally {
      setLoading(false);
    }
  };

  const renderStepContent = () => {
    // Use currentStep directly, but check isCourseCategorySelected for step 4
    switch (currentStep) {
      case 0:
        return (
          <View style={styles.stepContainer}>
            <StepHeader icon="person" title="الاسم الكامل" caption="سنحتاج إلى معرفة اسمك" />
            <InputField
              placeholder="مثال: أحمد محمد علي"
              value={name}
              onChangeText={setName}
              icon="badge"
            />
          </View>
        );
      case 1:
        return (
          <View style={styles.stepContainer}>
            <StepHeader
              icon="call"
              title="معلومات الاتصال"
              caption="أدخل رقم هاتفك ورقم ولي الأمر"
            />
            <InputField
              placeholder="رقم الهاتف"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              icon="smartphone"
            />
            <InputField
              placeholder="رقم هاتف ولي الأمر"
              value={parentPhone}
              onChangeText={setParentPhone}
              keyboardType="phone-pad"
              icon="phone-iphone"
            />
          </View>
        );
      case 2:
        return (
          <View style={styles.stepContainer}>
            <StepHeader icon="lock" title="كلمة المرور" caption="احرص على اختيار كلمة مرور قوية" />
            <InputField
              placeholder="كلمة المرور"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              icon="lock"
            />
            <InputField
              placeholder="تأكيد كلمة المرور"
              value={passwordConfirm}
              onChangeText={setPasswordConfirm}
              secureTextEntry
              icon="lock"
            />
            {passwordConfirm.length > 0 && (
              <Text
                style={[
                  styles.helperInline,
                  { color: password === passwordConfirm ? '#43A047' : '#E53935' },
                ]}
              >
                {password === passwordConfirm ? '✓ كلمات المرور متطابقة' : 'كلمات المرور مختلفة'}
              </Text>
            )}
          </View>
        );
      case 3:
        return (
          <View style={styles.stepContainer}>
            <StepHeader icon="school" title="الفئة الدراسية" caption="اختر الفئة التي تنتمي إليها" />
            <View style={styles.cardGrid}>
              {Array.from({ length: Math.ceil(CATEGORY_OPTIONS.length / 2) }).map((_, rowIndex) => {
                const rowItems = CATEGORY_OPTIONS.slice(rowIndex * 2, rowIndex * 2 + 2);
                return (
                  <View key={`row-${rowIndex}`} style={styles.cardRow}>
                    {rowItems.map((option) => {
                      const active = selectedCategory === option.id;
                      const iconName =
                        option.id === 'جامعة'
                          ? 'school'
                          : option.id === 'ثانوي'
                          ? 'menu-book'
                          : option.id === 'إعدادي'
                          ? 'class'
                          : option.id === 'كورسات متنوعة'
                          ? 'category'
                          : 'child-care';
                      return (
                        <TouchableOpacity
                          key={option.id}
                          style={[
                            styles.categoryCard,
                            { borderColor: active ? option.color : '#E2E8F0' },
                            active && { backgroundColor: `${option.color}22` },
                          ]}
                          activeOpacity={0.85}
                          onPress={() => {
                            setSelectedCategory(option.id);
                            setGradeId('');
                            setCourseCategory('');
                          }}
                        >
                          <View style={[styles.categoryIcon, { backgroundColor: `${option.color}33` }]}>
                            <MaterialIcons
                              name={iconName as keyof typeof MaterialIcons.glyphMap}
                              size={24}
                              color={option.color}
                            />
                          </View>
                          <Text style={styles.categoryLabel}>{option.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                    {rowItems.length < 2 && <View style={styles.categoryCardPlaceholder} />}
                  </View>
                );
              })}
            </View>
          </View>
        );
      case 4:
        // Show grade selection only if not course category
        if (isCourseCategorySelected) {
          // Show course category selection instead (case 5 content)
          return (
            <View style={styles.stepContainer}>
              <StepHeader icon="category" title="نوع الكورس" caption="اختر نوع الكورس الذي تريد دراسته" />
              <View style={styles.gradeList}>
                {COURSE_CATEGORIES && COURSE_CATEGORIES.length > 0 ? COURSE_CATEGORIES.map((category) => {
                  const active = courseCategory === category.id;
                  const categoryColors: Record<string, string> = {
                    'برمجة': '#8B5CF6',
                    'لغات': '#1E88E5',
                    'إدارة وتسويق': '#F59E0B',
                    'بيزنس': '#10B981',
                    'مهارات متنوعة': '#EC4899',
                  };
                  const categoryColor = categoryColors[category.id] || '#EC4899';
                  
                  return (
                    <TouchableOpacity
                      key={category.id}
                      style={[
                        styles.gradeItem,
                        { 
                          borderColor: active ? categoryColor : '#E0E0E0',
                          borderWidth: active ? 2 : 1,
                        },
                        active && { backgroundColor: categoryColor + '15' },
                      ]}
                      onPress={() => setCourseCategory(category.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.courseCategoryItem}>
                        <View style={[
                          styles.courseCategoryIcon,
                          { backgroundColor: active ? categoryColor + '20' : '#F1F5F9' }
                        ]}>
                          <MaterialIcons
                            name={category.icon as keyof typeof MaterialIcons.glyphMap}
                            size={24}
                            color={active ? categoryColor : '#64748B'}
                          />
                        </View>
                        <Text style={[
                          styles.gradeText, 
                          active && { color: categoryColor, fontWeight: '700' }
                        ]}>
                          {category.label}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                }) : (
                  <View style={styles.emptyState}>
                    <Text style={styles.hintText}>لا توجد تصنيفات متاحة</Text>
                  </View>
                )}
              </View>
            </View>
          );
        }
        // Show grade selection for regular categories
        return (
          <View style={styles.stepContainer}>
            <StepHeader icon="menu-book" title="الصف الدراسي" caption="اختر الصف المناسب" />
            <View style={styles.gradeList}>
              {filteredGrades.map((grade) => {
                const active = gradeId === String(grade.id);
                return (
                  <TouchableOpacity
                    key={grade.id}
                    style={[
                      styles.gradeItem,
                      { borderColor: active ? '#1E88E5' : '#E0E0E0' },
                      active && { backgroundColor: '#E3F2FD' },
                    ]}
                    onPress={() => setGradeId(String(grade.id))}
                  >
                    <Text style={[styles.gradeText, active && { color: '#1E88E5' }]}>
                      {grade.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {!selectedCategory && (
                <Text style={styles.hintText}>اختر الفئة الدراسية أولاً لعرض الصفوف.</Text>
              )}
            </View>
          </View>
        );
      case 5:
        // This case should never be reached in normal flow
        // Step 4 handles both grade and course category based on selection
        return null;
      default:
        return null;
    }
  };

  // Calculate progress based on actual steps
  const totalSteps = isCourseCategorySelected ? 5 : 5; // Both have 5 steps (0-4)
  const progress = (currentStep / (totalSteps - 1)) * 100;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <LinearGradient colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant] : ['#EEF2FF', '#E0F2FE']} style={styles.screen}>
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
        <KeyboardAvoidingView
          style={styles.keyboardAvoiding}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
        >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.formCard, { backgroundColor: colors.cardBackground }]}>
          <View style={[styles.progressBarTrack, { backgroundColor: colors.surfaceVariant }]}>
            <View style={[styles.progressBarFill, { width: `${progress}%`, backgroundColor: colors.primary }]} />
          </View>
          <Text style={[styles.stepIndicator, { color: colors.secondary }]}>
            الخطوة {currentStep + 1} من {totalSteps}
          </Text>

          <View style={styles.stepBadges}>
            {steps.slice(0, totalSteps).map((step, index) => {
              // Skip step 5 badge if not course category, skip step 4 badge if course category
              if (!isCourseCategorySelected && index === 5) return null;
              if (isCourseCategorySelected && index === 4) return null;
              
              const isDone = index < currentStep;
              const isActive = index === currentStep;
              
              // For course category, show step 5 icon when on step 4
              let iconIndex = index;
              if (isCourseCategorySelected && currentStep === 4 && index === 4) {
                iconIndex = 5; // Show course category icon
              }
              
              return (
                <View
                  key={step.title}
                  style={[
                    styles.stepBadge,
                    isDone && styles.stepBadgeDone,
                    isActive && styles.stepBadgeActive,
                  ]}
                >
                  <MaterialIcons
                    name={isDone ? 'check' : steps[iconIndex].icon}
                    size={18}
                    color={isDone || isActive ? '#FFFFFF' : '#94A3B8'}
                  />
                </View>
              );
            })}
          </View>

          {renderStepContent()}

          <View style={styles.navigationRow}>
            {currentStep > 0 && (
              <TouchableOpacity style={styles.secondaryAction} onPress={handlePrev}>
                <Text style={styles.secondaryActionText}>السابق</Text>
              </TouchableOpacity>
            )}
            {(() => {
              // Determine if we should show "Next" or "Submit"
              // Both paths end at step 4 (but show different content)
              const isLastStep = currentStep === 4;
              
              return !isLastStep ? (
                <TouchableOpacity
                  style={[
                    styles.primaryAction,
                    !validateCurrentStep() && { opacity: 0.5 },
                  ]}
                  onPress={handleNext}
                  disabled={!validateCurrentStep()}
                >
                  <Text style={styles.primaryActionText}>التالي</Text>
                </TouchableOpacity>
              ) : (
              <TouchableOpacity
                style={[
                  styles.primaryAction,
                  !validateCurrentStep() && { opacity: 0.5 },
                ]}
                onPress={handleSubmit}
                disabled={!validateCurrentStep() || loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryActionText}>إنشاء الحساب</Text>
                )}
              </TouchableOpacity>
              );
            })()}
          </View>

          <View style={styles.loginHint}>
            <Text style={styles.loginHintText}>
              لديك حساب بالفعل؟{' '}
              <Text style={styles.loginLink} onPress={() => router.push('/login')}>
                سجل الدخول
              </Text>
            </Text>
          </View>
        </View>
        </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>

      <Modal visible={showExistingModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <LinearGradient colors={['#1E88E5', '#673AB7']} style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <MaterialIcons name="error-outline" size={36} color="#FFFFFF" />
            </View>
            <Text style={styles.modalTitle}>لديك حساب بالفعل!</Text>
            <Text style={styles.modalMessage}>
              رقم الهاتف {phone} مسجل لدينا، يمكنك الانتقال فوراً لتسجيل الدخول.
            </Text>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: '#FFFFFF' }]}
              onPress={() => {
                setShowExistingModal(false);
                router.push('/login');
              }}
            >
              <Text style={[styles.modalButtonText, { color: '#1E88E5' }]}>تسجيل الدخول</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, { borderColor: '#FFFFFF', borderWidth: 1 }]}
              onPress={() => setShowExistingModal(false)}
            >
              <Text style={[styles.modalButtonText, { color: '#FFFFFF' }]}>إلغاء</Text>
            </TouchableOpacity>
          </LinearGradient>
        </View>
      </Modal>

      <Modal visible={showSuccessModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <LinearGradient colors={['#00C6FF', '#0072FF']} style={styles.successCard}>
            <View style={styles.successGlow} />
            <View style={styles.successIconRing}>
              <MaterialIcons name="celebration" size={42} color="#FFFFFF" />
            </View>
            <Text style={styles.successTitle}>تهانينا! تم إنشاء الحساب</Text>
            <Text style={styles.successSubtitle}>
              صار لديك حساب جاهز للانطلاق، استكشف الكورسات وابدأ التعلم فوراً.
            </Text>
            <View style={styles.successButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.successPrimary]}
                onPress={() => {
                  setShowSuccessModal(false);
                  router.replace('/(tabs)');
                }}
              >
                <Text style={[styles.modalButtonText, { color: '#0F172A' }]}>ابدأ الآن</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.successSecondary]}
                onPress={() => {
                  setShowSuccessModal(false);
                  router.replace('/welcome');
                }}
              >
                <Text style={styles.secondaryActionText}>اكتشف المزيد</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const StepHeader = ({
  icon,
  title,
  caption,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
  caption: string;
}) => (
  <View style={styles.stepHeader}>
    <View style={styles.stepHeaderIcon}>
      <MaterialIcons name={icon} size={20} color="#1E88E5" />
    </View>
    <Text style={styles.stepHeaderTitle}>{title}</Text>
    <Text style={styles.stepHeaderCaption}>{caption}</Text>
  </View>
);

const InputField = (props: any) => {
  const { icon, ...rest } = props;
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  return (
    <View style={[styles.inputWrapper, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
      <MaterialIcons name={icon} size={20} color={colors.secondary} />
      <TextInput
        placeholderTextColor={colors.secondary}
        style={[styles.input, { color: colors.text }]}
        {...rest}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  keyboardAvoiding: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#EEF2FF',
  },
  screen: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 20,
  },
  formCard: {
    borderRadius: 28,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  progressBarTrack: {
    height: 8,
    borderRadius: 4,
    marginBottom: 8,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  stepIndicator: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  stepBadges: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  stepBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeDone: {
    backgroundColor: '#1E88E5',
    borderColor: '#1E88E5',
  },
  stepBadgeActive: {
    backgroundColor: '#1E88E5',
    borderColor: '#1E88E5',
  },
  stepContainer: {
    gap: 16,
    marginBottom: 20,
  },
  stepHeader: {
    alignItems: 'center',
    gap: 6,
  },
  stepHeaderIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepHeaderTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  stepHeaderCaption: {
    fontSize: 14,
    color: '#607D8B',
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  inputWrapper: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    height: 50,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  helperInline: {
    fontSize: 13,
    textAlign: 'right',
    fontFamily: Fonts?.arabic || undefined,
  },
  cardGrid: {
    gap: 12,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  categoryCard: {
    flex: 1,
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 2,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 6,
  },
  categoryCardPlaceholder: {
    flex: 1,
  },
  categoryIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryIconText: {
    fontSize: 18,
    fontWeight: '700',
  },
  categoryLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  gradeList: {
    gap: 12,
  },
  gradeItem: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  gradeText: {
    textAlign: 'right',
    fontSize: 15,
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  courseCategoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    justifyContent: 'flex-end',
    width: '100%',
  },
  courseCategoryIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hintText: {
    textAlign: 'center',
    color: '#FB8C00',
    marginTop: 4,
    fontFamily: Fonts?.arabic || undefined,
  },
  emptyState: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navigationRow: {
    flexDirection: 'row-reverse',
    gap: 12,
    marginTop: 10,
  },
  primaryAction: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#1E88E5',
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  secondaryAction: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    backgroundColor: '#FFFFFF',
  },
  secondaryActionText: {
    color: '#1F2937',
    fontSize: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  loginHint: {
    marginTop: 16,
    alignItems: 'center',
  },
  loginHintText: {
    color: '#4B5563',
    fontSize: 14,
  },
  loginLink: {
    color: '#1E88E5',
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    gap: 16,
  },
  modalIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 14,
    color: '#E3F2FD',
    textAlign: 'center',
    lineHeight: 20,
  },
  modalButton: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
  },
  modalButtonText: {
    fontSize: 16,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  successCard: {
    width: '100%',
    borderRadius: 32,
    padding: 24,
    alignItems: 'center',
    overflow: 'hidden',
    gap: 16,
  },
  successGlow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(255,255,255,0.15)',
    top: -40,
    right: -30,
  },
  successIconRing: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  successSubtitle: {
    fontSize: 15,
    color: '#E3F2FD',
    textAlign: 'center',
    lineHeight: 22,
    fontFamily: Fonts?.arabic || undefined,
  },
  successButtons: {
    width: '100%',
    gap: 12,
  },
  successPrimary: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
  },
  successSecondary: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    backgroundColor: 'transparent',
  },
});

