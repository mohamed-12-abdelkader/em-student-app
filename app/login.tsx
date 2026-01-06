import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import { syncPushTokenWithServer } from '@/services/push-notifications';
import { getDeviceIP } from '@/utils/device-ip';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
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

const SUPPORT_WHATSAPP = [
  { label: '01111272393', wa: '201111272393' },
  { label: '01288781012', wa: '201288781012' },
  { label: '01210726096', wa: '201210726096' },
] as const;

const normalizePhone = (value: string) => value.replace(/[^\d]/g, '');

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ redirect?: string }>();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [checkingUser, setCheckingUser] = useState(true);

  const [error, setError] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [showDeviceIPModal, setShowDeviceIPModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const generateString = () => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let out = '';
    for (let i = 0; i < 30; i++) {
      const idx = Math.floor(Math.random() * chars.length);
      out += chars[idx];
    }
    return out;
  };

  const bgColors = useMemo(() => {
    if (colorScheme === 'dark') return [colors.background, colors.background] as const;
    return ['#EFF6FF', '#EEF2FF', '#FAF5FF'] as const;
  }, [colorScheme, colors.background]);

  const openWhatsApp = async (waNumber: string) => {
    const url = `https://wa.me/${waNumber}`;
    try {
      const ok = await Linking.canOpenURL(url);
      if (!ok) {
        setError('لا يمكن فتح واتساب على هذا الجهاز');
        return;
      }
      await Linking.openURL(url);
    } catch {
      setError('تعذر فتح واتساب');
    }
  };

  // Check if user is already logged in
  useEffect(() => {
    const checkUser = async () => {
      try {
        const user = await storage.getItem('user');
        const token = await storage.getItem('token');
        if (user && token) {
          router.replace('/(tabs)');
        } else {
          setCheckingUser(false);
        }
      } catch {
        setCheckingUser(false);
      }
    };
    checkUser();
  }, [router]);

  const handleLogin = async () => {
    setError('');
    setErrorMessage('');

    if (!identifier.trim() || !password.trim()) {
      setError('يجب ادخال جميع البيانات');
      return;
    }

    setLoading(true);
    try {
      // Web-like device fingerprint stored locally (AsyncStorage)
      const savedIp = await storage.getItem('ip');
      if (!savedIp) {
        await storage.setItem('ip', generateString());
      }

      const deviceIP = await getDeviceIP();
      const trimmedIdentifier = identifier.trim();

      // Match requested behavior: decide by presence of '@'
      const emailMode = trimmedIdentifier.includes('@');
      const requestData: any = emailMode
        ? { email: trimmedIdentifier, password: password.trim() }
        : { phone: normalizePhone(trimmedIdentifier), password: password.trim() };

      // Keep existing app behavior (server may require device_ip)
      if (deviceIP) requestData.device_ip = deviceIP;

      // Requested endpoint first, then fallback for compatibility
      let response: any;
      try {
        response = await baseUrl.post('api/login', requestData);
      } catch (e: any) {
        // Fallback to the previous endpoint if backend differs
        response = await baseUrl.post('/api/auth/login', requestData);
      }

      if (response.data?.token) {
        const token = String(response.data.token).trim();
        await storage.setItem('token', token);
      }

      if (response.data?.user) {
        const userData = typeof response.data.user === 'string' ? response.data.user : JSON.stringify(response.data.user);
        await storage.setItem('user', userData);
      }

      const nextRole =
        response.data?.user?.role ??
        (() => {
          try {
            if (typeof response.data?.user === 'string') return JSON.parse(response.data.user)?.role;
          } catch {}
          return null;
        })();

      if (response.data?.employee_data) {
        await storage.setItem('employee_data', JSON.stringify(response.data.employee_data));
      }

      await syncPushTokenWithServer();

      setShowSuccessModal(true);
      setTimeout(() => {
        setShowSuccessModal(false);
        const redirectTarget = params?.redirect;
        const destination =
          typeof redirectTarget === 'string' && redirectTarget.startsWith('/')
            ? redirectTarget
            : nextRole === 'teacher'
              ? '/teacher-home'
              : '/(tabs)';
        router.replace(destination);
      }, 1000);
    } catch (error: any) {
      console.error('Login error:', error);
      setShowErrorModal(true);

      if (error?.response) {
        const apiMsg = error?.response?.data?.msg ?? error?.response?.data?.message;
        if (apiMsg === 'You must login from the same device') {
          setError('لقد تجاوزت الحد المسموح لك من الاجهزة');
          setErrorMessage('لقد تجاوزت الحد المسموح لك من الاجهزة');
        } else {
          const msg = apiMsg || 'حدث خطأ أثناء تسجيل الدخول';
          setError(String(msg));
          setErrorMessage(String(msg));

          // Preserve old behavior if backend returns the Arabic device message
          if (String(msg).includes('غير مسموح لك بتسجيل الدخول من جهاز مختلف')) {
            setShowDeviceIPModal(true);
            setShowErrorModal(false);
          }
        }
      } else {
        setError('حدث خطأ في الاتصال بالخادم');
        setErrorMessage('حدث خطأ في الاتصال بالخادم');
      }
    } finally {
      setLoading(false);
    }
  };

  if (checkingUser) {
    return (
      <LinearGradient colors={bgColors} style={styles.bg}>
        <SafeAreaView style={styles.container} edges={['top']}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.text }]}>جاري التحقق...</Text>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={bgColors} style={styles.bg}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardView}>
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <View style={styles.content}>
              <View style={[styles.blob, styles.blobTop, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(37, 99, 235, 0.10)' }]} />
              <View style={[styles.blob, styles.blobBottom, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(168, 85, 247, 0.10)' }]} />

              <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                <View style={styles.header}>
                  <LinearGradient colors={['#667eea', '#3B82F6']} style={styles.iconCircle}>
                    <MaterialIcons name="lock" size={38} color="#FFFFFF" />
                  </LinearGradient>
                  <Text style={[styles.title, { color: colors.text }]}>مرحباً بعودتك</Text>
                  <Text style={[styles.subtitle, { color: colors.secondary }]}>سجّل دخولك للاستمرار في رحلة التعلم</Text>
                </View>

                {error ? (
                  <View
                    style={[
                      styles.inlineError,
                      { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FFEBEE', borderColor: colors.error },
                    ]}
                  >
                    <MaterialIcons name="error-outline" size={18} color={colors.error} />
                    <Text style={[styles.inlineErrorText, { color: colors.error }]} numberOfLines={3}>
                      {error}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.form}>
                  <Text style={[styles.label, { color: colors.text }]}>رقم الهاتف أو البريد الإلكتروني</Text>
                  <View style={[styles.inputWrap, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <MaterialIcons name="person" size={20} color={colors.secondary} />
                    <TextInput
                      style={[styles.input, { color: colors.text }]}
                      placeholder="ادخل رقم الهاتف أو البريد الإلكتروني"
                      placeholderTextColor={colors.secondary}
                      value={identifier}
                      onChangeText={setIdentifier}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      editable={!loading}
                      textAlign="right"
                      writingDirection="ltr"
                    />
                  </View>

                  <Text style={[styles.label, { color: colors.text, marginTop: 14 }]}>كلمة المرور</Text>
                  <View style={[styles.inputWrap, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
                    <MaterialIcons name="vpn-key" size={20} color={colors.secondary} />
                    <TextInput
                      style={[styles.input, { color: colors.text }]}
                      placeholder="أدخل كلمة المرور"
                      placeholderTextColor={colors.secondary}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      autoCapitalize="none"
                      editable={!loading}
                      textAlign="right"
                      writingDirection="ltr"
                    />
                  </View>

                  <TouchableOpacity onPress={handleLogin} disabled={loading} activeOpacity={0.85} style={styles.loginButtonWrap}>
                    <LinearGradient colors={['#667eea', '#3B82F6']} style={[styles.loginButton, loading && styles.loginButtonDisabled]}>
                      {loading ? (
                        <View style={styles.loginRow}>
                          <ActivityIndicator color="#FFFFFF" />
                          <Text style={styles.loginButtonText}>جاري تسجيل الدخول...</Text>
                        </View>
                      ) : (
                        <Text style={styles.loginButtonText}>تسجيل الدخول</Text>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>

                  <View style={styles.dividerRow}>
                    <View style={[styles.dividerLine, { backgroundColor: colors.cardBorder }]} />
                    <Text style={[styles.dividerText, { color: colors.secondary }]}>أو</Text>
                    <View style={[styles.dividerLine, { backgroundColor: colors.cardBorder }]} />
                  </View>

                  <TouchableOpacity
                    style={[styles.outlineButton, { borderColor: colorScheme === 'dark' ? colors.cardBorder : '#93C5FD' }]}
                    onPress={() => router.push('/signup')}
                    disabled={loading}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.outlineButtonText, { color: colors.primary }]}>إنشاء حساب جديد</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.linkButton} onPress={() => setShowSupportModal(true)} disabled={loading} activeOpacity={0.8}>
                    <Text style={[styles.linkText, { color: colors.primary }]}>هل نسيت كلمة المرور؟ تواصل مع الدعم</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.backButton} onPress={() => router.back()} disabled={loading} activeOpacity={0.8}>
                    <Text style={[styles.backButtonText, { color: colors.primary }]}>العودة</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={[styles.bottomHint, { color: colors.secondary }]}>انضم إلى آلاف الطلاب والطالبات في رحلة التعلم</Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Device IP Error Modal */}
        <Modal
          visible={showDeviceIPModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowDeviceIPModal(false)}
        >
          <View style={styles.deviceIPModalOverlay}>
            <View style={[styles.deviceIPModalContent, { backgroundColor: colors.cardBackground }]}>
              <View style={styles.deviceIPIconContainer}>
                <View style={[styles.deviceIPIconCircle, { backgroundColor: colors.error }]}>
                  <MaterialIcons name="security" size={48} color="#FFFFFF" />
                </View>
              </View>

              <Text style={[styles.deviceIPModalTitle, { color: colors.text }]}>جهاز غير مسموح</Text>

              <Text style={[styles.deviceIPModalMessage, { color: colors.secondary }]}>
                غير مسموح لك بتسجيل الدخول من جهاز مختلف. يرجى استخدام الجهاز الذي قمت بالتسجيل منه لأول مرة.
              </Text>

              <View
                style={[
                  styles.deviceIPInfoBox,
                  { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF3C7', borderColor: colors.warning },
                ]}
              >
                <MaterialIcons name="info-outline" size={20} color={colors.warning} />
                <Text style={[styles.deviceIPInfoText, { color: colors.warning }]}>
                  إذا كنت بحاجة لتغيير الجهاز، يرجى التواصل مع الإدارة
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.deviceIPModalButton, { backgroundColor: colors.primary }]}
                onPress={() => {
                  setShowDeviceIPModal(false);
                  setError('');
                  setErrorMessage('');
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.deviceIPModalButtonText}>حسناً</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Error Modal */}
        <Modal visible={showErrorModal} transparent animationType="fade" onRequestClose={() => setShowErrorModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
              <View style={[styles.modalHeader, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#FEF2F2' }]}>
                <View style={[styles.modalHeaderIcon, { backgroundColor: colors.error }]}>
                  <MaterialIcons name="error-outline" size={28} color="#FFFFFF" />
                </View>
                <Text style={[styles.modalTitle, { color: colorScheme === 'dark' ? colors.text : '#991B1B' }]}>خطأ في تسجيل الدخول</Text>
              </View>

              <View style={styles.modalBody}>
                <Text style={[styles.modalMessage, { color: colors.text }]}>
                  {errorMessage || 'رقم الهاتف/البريد الإلكتروني أو كلمة المرور غير صحيحة'}
                </Text>

                <View
                  style={[
                    styles.tipBox,
                    { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EFF6FF', borderColor: colorScheme === 'dark' ? colors.cardBorder : '#BFDBFE' },
                  ]}
                >
                  <Text style={[styles.tipTitle, { color: colors.primary }]}>معلومة مهمة</Text>
                  <Text style={[styles.tipText, { color: colors.secondary }]}>
                    لو نسيت كلمة المرور أو عندك مشكلة في الدخول، تواصل مع الدعم الفني وسنساعدك فوراً.
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.primaryModalButton, { backgroundColor: colors.primary }]}
                  onPress={() => {
                    setShowErrorModal(false);
                    setShowSupportModal(true);
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryModalButtonText}>تواصل مع الدعم الفني</Text>
                </TouchableOpacity>

                <View style={styles.modalActionsRow}>
                  <TouchableOpacity style={[styles.secondaryModalButton, { borderColor: colors.cardBorder }]} onPress={() => setShowErrorModal(false)} activeOpacity={0.85}>
                    <Text style={[styles.secondaryModalButtonText, { color: colors.text }]}>إعادة المحاولة</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.secondaryModalButton, { borderColor: colors.cardBorder }]}
                    onPress={() => {
                      setShowErrorModal(false);
                      router.push('/signup');
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.secondaryModalButtonText, { color: colors.text }]}>إنشاء حساب</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </Modal>

        {/* Support Modal */}
        <Modal visible={showSupportModal} transparent animationType="fade" onRequestClose={() => setShowSupportModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
              <View style={[styles.modalHeader, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#ECFDF5' }]}>
                <View style={[styles.modalHeaderIcon, { backgroundColor: colors.success }]}>
                  <MaterialIcons name="support-agent" size={28} color="#FFFFFF" />
                </View>
                <Text style={[styles.modalTitle, { color: colors.text }]}>تواصل مع الدعم الفني</Text>
              </View>

              <View style={styles.modalBody}>
                <Text style={[styles.modalMessage, { color: colors.secondary }]}>
                  اختر الطريقة المناسبة للتواصل — وسيتم مساعدتك بأسرع وقت.
                </Text>

                {SUPPORT_WHATSAPP.map((x) => (
                  <TouchableOpacity
                    key={x.wa}
                    style={[styles.whatsButton, { backgroundColor: '#16A34A' }]}
                    onPress={() => openWhatsApp(x.wa)}
                    activeOpacity={0.85}
                  >
                    <MaterialIcons name="whatsapp" size={20} color="#FFFFFF" />
                    <Text style={styles.whatsButtonText}>واتساب: {x.label}</Text>
                  </TouchableOpacity>
                ))}

                <TouchableOpacity
                  style={[styles.secondaryModalButtonFull, { borderColor: colors.cardBorder }]}
                  onPress={() => {
                    setShowSupportModal(false);
                    router.push('/support');
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.secondaryModalButtonText, { color: colors.text }]}>فتح الدعم داخل التطبيق</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.secondaryModalButtonFull, { borderColor: colors.cardBorder }]}
                  onPress={() => setShowSupportModal(false)}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.secondaryModalButtonText, { color: colors.text }]}>إغلاق</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Success Modal */}
        <Modal visible={showSuccessModal} transparent animationType="fade" onRequestClose={() => setShowSuccessModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
              <View style={[styles.modalHeader, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#ECFDF5' }]}>
                <View style={[styles.modalHeaderIcon, { backgroundColor: colors.success }]}>
                  <MaterialIcons name="check-circle" size={28} color="#FFFFFF" />
                </View>
                <Text style={[styles.modalTitle, { color: colors.text }]}>تم تسجيل الدخول بنجاح!</Text>
              </View>

              <View style={styles.modalBody}>
                <Text style={[styles.modalMessage, { color: colors.secondary }]}>سيتم تحويلك الآن…</Text>
                <View style={{ marginTop: 10 }}>
                  <ActivityIndicator color={colors.primary} />
                </View>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  bg: {
    flex: 1,
  },
  container: {
    flex: 1,
    direction: 'ltr',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    position: 'relative',
  },
  blob: {
    position: 'absolute',
    borderRadius: 999,
  },
  blobTop: {
    width: 120,
    height: 120,
    top: -18,
    right: -18,
  },
  blobBottom: {
    width: 90,
    height: 90,
    bottom: -10,
    left: -10,
  },
  card: {
    borderRadius: 26,
    padding: 22,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 6,
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    marginBottom: 18,
  },
  iconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 5,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined,
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
    lineHeight: 20,
  },
  inlineError: {
    flexDirection: 'row',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    marginBottom: 14,
    alignItems: 'flex-start',
  },
  inlineErrorText: {
    flex: 1,
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    lineHeight: 18,
  },
  form: {
    width: '100%',
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabicBold || undefined,
    textAlign: 'right',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    padding: 0,
  },
  loginButtonWrap: {
    marginTop: 18,
  },
  loginButton: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 4,
  },
  loginButtonDisabled: {
    opacity: 0.6,
  },
  loginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 14,
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    opacity: 0.9,
  },
  dividerText: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  outlineButton: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
  },
  outlineButtonText: {
    fontSize: 14,
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabicBold || undefined,
  },
  linkButton: {
    marginTop: 14,
    alignItems: 'center',
  },
  linkText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
    textDecorationLine: 'underline',
  },
  backButton: {
    marginTop: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  backButtonText: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
  },
  bottomHint: {
    marginTop: 14,
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },

  // Device IP Modal Styles
  deviceIPModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  deviceIPModalContent: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  deviceIPIconContainer: {
    marginBottom: 20,
  },
  deviceIPIconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  deviceIPModalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  deviceIPModalMessage: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  deviceIPInfoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 24,
    gap: 12,
    width: '100%',
  },
  deviceIPInfoText: {
    flex: 1,
    fontSize: 14,
    textAlign: 'right',
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  deviceIPModalButton: {
    width: '100%',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  deviceIPModalButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
  },

  // Generic Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: 18,
    justifyContent: 'center',
  },
  modalCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 8,
  },
  modalHeader: {
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalHeaderIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    fontFamily: Fonts?.arabicBold || Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
  modalBody: {
    padding: 18,
  },
  modalMessage: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  tipBox: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  tipTitle: {
    fontSize: 13,
    fontWeight: '800',
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabicBold || undefined,
    textAlign: 'right',
    marginBottom: 6,
  },
  tipText: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
  },
  primaryModalButton: {
    marginTop: 14,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryModalButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabicBold || undefined,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  secondaryModalButton: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryModalButtonFull: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryModalButtonText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabic || undefined,
  },
  whatsButton: {
    marginTop: 10,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    justifyContent: 'center',
  },
  whatsButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    fontFamily: Fonts?.arabicSemiBold || Fonts?.arabicBold || undefined,
  },
});



