import { ErrorModal } from '@/components/error-modal';
import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';
import { syncPushTokenWithServer } from '@/services/push-notifications';
import { getDeviceIP } from '@/utils/device-ip';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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

export default function LoginScreen() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showDeviceIPModal, setShowDeviceIPModal] = useState(false);
  const [showSuccessIcon, setShowSuccessIcon] = useState(false);
  const [checkingUser, setCheckingUser] = useState(true);

  // Check if user is already logged in
  useEffect(() => {
    const checkUser = async () => {
      try {
        const user = await AsyncStorage.getItem('user');
        const token = await AsyncStorage.getItem('token');
        
        if (user && token) {
          // User is already logged in, redirect to home
          router.replace('/(tabs)');
        } else {
          setCheckingUser(false);
        }
      } catch (error) {
        console.error('Error checking user:', error);
        setCheckingUser(false);
      }
    };

    checkUser();
  }, [router]);

  const handleLogin = async () => {
    // Reset error
    setError('');

    // Validation
    if (!phone.trim()) {
      setError('يرجى إدخال رقم التليفون');
      return;
    }

    if (!password.trim()) {
      setError('يرجى إدخال كلمة المرور');
      return;
    }

    setLoading(true);

    try {
      // Get device IP address
      const deviceIP = await getDeviceIP();
      
      // Prepare login payload
      const loginPayload: any = {
        phone: phone.trim(),
        password: password.trim(),
      };

      // Add device_ip if available (required for students)
      if (deviceIP) {
        loginPayload.device_ip = deviceIP;
      }

      const response = await baseUrl.post('/api/auth/login', loginPayload);

      // Success
      if (response.data) {
        // Save token and user data
        if (response.data.token) {
          await AsyncStorage.setItem('token', response.data.token);
        }
        if (response.data.user) {
          await AsyncStorage.setItem('user', JSON.stringify(response.data.user));
        }

        await syncPushTokenWithServer();

        // Show success icon
        setShowSuccessIcon(true);
        
        // Show success message and navigate after delay
        setTimeout(() => {
          setShowSuccessIcon(false);
          router.replace('/(tabs)');
        }, 2000);
      }
    } catch (err: any) {
      // Handle error
      let errorMessage = 'حدث خطأ أثناء تسجيل الدخول';

      if (err.response) {
        // Server responded with error
        const status = err.response.status;
        const data = err.response.data;
        
        // Handle 403 Forbidden - Different device IP
        if (status === 403 && data?.message) {
          errorMessage = data.message;
          
          // Check if it's the device IP error message
          if (errorMessage.includes('غير مسموح لك بتسجيل الدخول من جهاز مختلف')) {
            setShowDeviceIPModal(true);
            setError('');
            setErrorMessage('');
            return; // Don't show regular error modal
          }
        } else {
          errorMessage = data?.message || data?.error || `خطأ: ${status}`;
        }
      } else if (err.request) {
        // Request was made but no response
        errorMessage = 'لا يوجد اتصال بالإنترنت';
      } else {
        // Something else happened
        errorMessage = err.message || errorMessage;
      }

      setError(errorMessage);
      setErrorMessage(errorMessage);
      setShowErrorModal(true);
    } finally {
      setLoading(false);
    }
  };

  // Show loading while checking user
  if (checkingUser) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1E88E5" />
          <Text style={styles.loadingText}>جاري التحقق...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            {showSuccessIcon && (
              <View style={styles.header}>
                <View style={styles.successIconContainer}>
                  <View style={styles.successIconCircle}>
                    <MaterialIcons name="check-circle" size={60} color="#FFFFFF" />
                  </View>
                  <Text style={styles.successTitle}>تم تسجيل الدخول بنجاح!</Text>
                  <Text style={styles.successSubtitle}>جاري التوجيه...</Text>
                </View>
              </View>
            )}

            {/* Error Message */}
            {error ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* Form */}
            <View style={styles.form}>
              {/* Phone Input */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>رقم التليفون</Text>
                <TextInput
                  style={styles.input}
                  placeholder="أدخل رقم التليفون"
                  placeholderTextColor="#999"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  autoCapitalize="none"
                  editable={!loading}
                />
              </View>

              {/* Password Input */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>كلمة المرور</Text>
                <TextInput
                  style={styles.input}
                  placeholder="أدخل كلمة المرور"
                  placeholderTextColor="#999"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  editable={!loading}
                />
              </View>

              {/* Login Button */}
              <TouchableOpacity
                style={[styles.loginButton, loading && styles.loginButtonDisabled]}
                onPress={handleLogin}
                disabled={loading}
                activeOpacity={0.8}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.loginButtonText}>تسجيل الدخول</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.signupLinkButton}
                onPress={() => router.push('/signup')}
                disabled={loading}
              >
                <Text style={styles.signupLinkText}>ليس لديك حساب؟ أنشئ حسابك الآن</Text>
              </TouchableOpacity>

              {/* Back Button */}
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => router.back()}
                disabled={loading}
              >
                <Text style={styles.backButtonText}>العودة</Text>
              </TouchableOpacity>
            </View>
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
          <View style={styles.deviceIPModalContent}>
            <View style={styles.deviceIPIconContainer}>
              <View style={styles.deviceIPIconCircle}>
                <MaterialIcons name="security" size={48} color="#FFFFFF" />
              </View>
            </View>
            
            <Text style={styles.deviceIPModalTitle}>جهاز غير مسموح</Text>
            
            <Text style={styles.deviceIPModalMessage}>
              غير مسموح لك بتسجيل الدخول من جهاز مختلف. يرجى استخدام الجهاز الذي قمت بالتسجيل منه لأول مرة.
            </Text>
            
            <View style={styles.deviceIPInfoBox}>
              <MaterialIcons name="info-outline" size={20} color="#F59E0B" />
              <Text style={styles.deviceIPInfoText}>
                إذا كنت بحاجة لتغيير الجهاز، يرجى التواصل مع الإدارة
              </Text>
            </View>
            
            <TouchableOpacity
              style={styles.deviceIPModalButton}
              onPress={() => {
                setShowDeviceIPModal(false);
                setError('');
                setErrorMessage('');
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.deviceIPModalButtonText}>حسناً</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Error Modal */}
      <ErrorModal
        visible={showErrorModal}
        errorMessage={errorMessage}
        onRetry={() => {
          setShowErrorModal(false);
          setError('');
          setErrorMessage('');
        }}
        onClose={() => {
          setShowErrorModal(false);
          setError('');
          setErrorMessage('');
        }}
        onCreateAccount={() => {
          setShowErrorModal(false);
          // TODO: Navigate to signup page
          console.log('Navigate to signup');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    direction:"ltr"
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
    maxWidth: 400,
    alignSelf: 'center',
  },
  header: {
    marginBottom: 32,
    alignItems: 'center',
  },
  errorContainer: {
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#F44336',
  },
  errorText: {
    color: '#F44336',
    fontSize: 14,
    textAlign: 'center',
    fontFamily: Fonts?.arabic || undefined,
  },
  form: {
    width: '100%',
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
    fontFamily: Fonts?.arabicSemiBold || undefined,
    textAlign: 'right',
  },
  input: {
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#333',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  loginButton: {
    backgroundColor: '#1E88E5',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  loginButtonDisabled: {
    opacity: 0.6,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  signupLinkButton: {
    marginTop: 12,
    alignItems: 'center',
  },
  signupLinkText: {
    color: '#1E88E5',
    fontSize: 15,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  backButton: {
    marginTop: 16,
    padding: 12,
    alignItems: 'center',
  },
  backButtonText: {
    color: '#1E88E5',
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
    fontFamily: Fonts?.arabic || undefined,
    textAlign: 'center',
  },
  successIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  successIconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginBottom: 8,
    fontFamily: Fonts?.arabicBold || undefined,
    textAlign: 'center',
  },
  successSubtitle: {
    fontSize: 16,
    color: '#666',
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
    backgroundColor: '#FFFFFF',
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
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  deviceIPModalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 16,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  deviceIPModalMessage: {
    fontSize: 16,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  deviceIPInfoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEF3C7',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 24,
    gap: 12,
    width: '100%',
  },
  deviceIPInfoText: {
    flex: 1,
    fontSize: 14,
    color: '#92400E',
    textAlign: 'right',
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  deviceIPModalButton: {
    width: '100%',
    backgroundColor: '#1E88E5',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1E88E5',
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
});

