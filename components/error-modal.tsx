import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  Linking,
  Alert,
} from 'react-native';
import { Fonts } from '@/constants/theme';
import { IconSymbol } from '@/components/ui/icon-symbol';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';

interface ErrorModalProps {
  visible: boolean;
  errorMessage?: string;
  onRetry: () => void;
  onClose: () => void;
  onCreateAccount?: () => void;
}

export function ErrorModal({
  visible,
  errorMessage,
  onRetry,
  onClose,
  onCreateAccount,
}: ErrorModalProps) {
  const handleWhatsApp = (phoneNumber: string) => {
    const url = `https://wa.me/${phoneNumber}`;
    Linking.openURL(url).catch((err) => {
      console.error('Error opening WhatsApp:', err);
      Alert.alert('خطأ', 'لا يمكن فتح واتساب');
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.modalContainer}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Error Icon */}
            <View style={styles.iconContainer}>
              <View style={styles.iconCircle}>
                <MaterialIcons name="lock-open" size={40} color="#FFFFFF" />
              </View>
            </View>

            {/* Error Title */}
            <Text style={styles.errorTitle}>خطأ في تسجيل الدخول</Text>

            {/* Error Message */}
            <View style={styles.errorMessageContainer}>
              <Text style={styles.errorMessage}>
                {errorMessage ||
                  'رقم الهاتف أو البريد الإلكتروني أو كلمة المرور غير صحيحة'}
              </Text>
              <Text style={styles.errorSubMessage}>
                يبدو أن البيانات المدخلة غير صحيحة. تأكد من صحة البيانات المدخلة
              </Text>
            </View>

            {/* Forgot Password Box */}
            <View style={styles.forgotPasswordBox}>
              <View style={styles.lightbulbContainer}>
                <View style={styles.lightbulbIcon}>
                  <MaterialIcons name="lightbulb-outline" size={24} color="#1E88E5" />
                </View>
              </View>
              <Text style={styles.forgotPasswordText}>
                لا تتذكر كلمة المرور أو رقم الهاتف ؟
              </Text>
              <Text style={styles.forgotPasswordSubText}>
                تواصل مع الدعم الفني وستساعدك في استعادة حسابك
              </Text>
            </View>

            {/* Technical Support Section */}
            <View style={styles.supportSection}>
              <View style={styles.supportHeader}>
                <MaterialIcons name="phone" size={20} color="#F44336" />
                <Text style={styles.supportTitle}>تواصل مع الدعم الفني:</Text>
              </View>

              {/* WhatsApp Buttons */}
              <TouchableOpacity
                style={styles.whatsappButton}
                onPress={() => handleWhatsApp('01111272393')}
                activeOpacity={0.8}
              >
                <MaterialIcons name="chat" size={20} color="#25D366" />
                <Text style={styles.whatsappText}>واتساب: 01111272393</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.whatsappButton}
                onPress={() => handleWhatsApp('01288781012')}
                activeOpacity={0.8}
              >
                <MaterialIcons name="chat" size={20} color="#25D366" />
                <Text style={styles.whatsappText}>واتساب: 01288781012</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.whatsappButton}
                onPress={() => handleWhatsApp('01210726096')}
                activeOpacity={0.8}
              >
                <MaterialIcons name="chat" size={20} color="#25D366" />
                <Text style={styles.whatsappText}>واتساب: 01210726096</Text>
              </TouchableOpacity>
            </View>

            {/* Action Buttons */}
            <View style={styles.actionButtons}>
              {onCreateAccount && (
                <TouchableOpacity
                  style={styles.createAccountButton}
                  onPress={onCreateAccount}
                  activeOpacity={0.8}
                >
                  <Text style={styles.createAccountText}>إنشاء حساب جديد</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.retryButton}
                onPress={onRetry}
                activeOpacity={0.8}
              >
                <Text style={styles.retryText}>إعادة المحاولة</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 15,
  },
  scrollContent: {
    padding: 24,
  },
  iconContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  iconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#F44336',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: '#F44336',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#F44336',
    textAlign: 'right',
    marginBottom: 16,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  errorMessageContainer: {
    marginBottom: 20,
  },
  errorMessage: {
    fontSize: 16,
    color: '#666',
    textAlign: 'right',
    marginBottom: 8,
    lineHeight: 24,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorSubMessage: {
    fontSize: 14,
    color: '#999',
    textAlign: 'right',
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  forgotPasswordBox: {
    backgroundColor: '#E3F2FD',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderRightWidth: 4,
    borderRightColor: '#1E88E5',
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  lightbulbContainer: {
    alignItems: 'flex-end',
    marginBottom: 12,
  },
  lightbulbIcon: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 8,
    shadowColor: '#1E88E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  forgotPasswordText: {
    fontSize: 16,
    color: '#1E88E5',
    fontWeight: '600',
    marginBottom: 6,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  forgotPasswordSubText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'right',
    lineHeight: 20,
    fontFamily: Fonts?.arabic || undefined,
  },
  supportSection: {
    backgroundColor: '#E8F5E9',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  supportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
    justifyContent: 'flex-end',
  },
  supportTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2E7D32',
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  whatsappButton: {
    backgroundColor: '#C8E6C9',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
    justifyContent: 'flex-end',
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  whatsappText: {
    fontSize: 16,
    color: '#2E7D32',
    fontWeight: '600',
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  createAccountButton: {
    flex: 1,
    backgroundColor: '#4CAF50',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  createAccountText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  retryButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#E0E0E0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  retryText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
});

