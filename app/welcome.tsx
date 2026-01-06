import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

const featureHighlights = [
  { label: 'تقييم 4.9/5', icon: 'star-rate', color: '#FFD54F' },
  { label: '+10,000 طالب', icon: 'groups', color: '#BBDEFB' },
  { label: '+500 درس', icon: 'menu-book', color: '#C8E6C9' },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  return (
    <LinearGradient colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFF8E1']} style={styles.screen}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.pattern} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.card, { backgroundColor: colors.cardBackground }]}>
          <View style={styles.decorTopRight} />
          <View style={styles.decorBottomLeft} />
          <View style={styles.logoWrapper}>
            <LinearGradient colors={[colors.primary, colors.primary]} style={styles.logoCircle}>
              <MaterialIcons name="menu-book" size={48} color="#FFFFFF" />
            </LinearGradient>
          </View>

          <View style={styles.introText}>
            <Text style={[styles.title, { color: colors.text }]}>مرحباً بك في منصتنا التعليمية</Text>
            <Text style={[styles.subtitle, { color: colors.secondary }]}>
              ابدأ رحلتك التعليمية معنا. سجّل الدخول إذا كان لديك حساب، أو أنشئ حساباً
              جديداً لتستمتع بجميع المزايا.
            </Text>
          </View>

          <View style={[styles.questionBox, { backgroundColor: colors.surfaceVariant, borderColor: colors.cardBorder }]}>
            <Text style={[styles.questionLabel, { color: colors.text }]}>هل لديك حساب من قبل؟</Text>
            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: colors.success }]}
              activeOpacity={0.9}
              onPress={() => router.push('/login')}
            >
              <MaterialIcons name="login" size={22} color="#FFFFFF" />
              <Text style={styles.actionButtonText}>نعم، سجل الدخول</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: colors.primary }]}
              activeOpacity={0.9}
              onPress={() => router.push('/signup')}
            >
              <MaterialIcons name="person-add-alt-1" size={22} color="#FFFFFF" />
              <Text style={styles.actionButtonText}>لا، أنشئ حساب جديد</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.helperBox, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#E3F2FD', borderColor: colors.cardBorder }]}>
            <Text style={[styles.helperText, { color: colors.primary }]}>
              💡 غير متأكد؟ جرّب تسجيل الدخول أولاً. إن لم يكن لديك حساب سنرشدك لخطوات
              الإنشاء.
            </Text>
          </View>

          <Image
            source={{
              uri: 'https://cdn.jsdelivr.net/gh/alohe/em-assets/signup-illustration.png',
            }}
            style={styles.illustration}
            resizeMode="contain"
          />

          <View style={styles.featuresRow}>
            {featureHighlights.map((item) => (
              <View key={item.label} style={styles.featureItem}>
                <View style={[styles.featureIconCircle, { backgroundColor: item.color }]}>
                  <MaterialIcons name={item.icon as any} size={18} color="#1E293B" />
                </View>
                <Text style={styles.featureLabel}>{item.label}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    position: 'relative',
  },
  pattern: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.15,
    backgroundColor: 'transparent',
    backgroundImage:
      "url('data:image/svg+xml,%3Csvg width=\"60\" height=\"60\" viewBox=\"0 0 60 60\" xmlns=\"http://www.w3.org/2000/svg\"%3E%3Cg fill=\"none\" fill-rule=\"evenodd\"%3E%3Cg fill=\"%239C92AC\" fill-opacity=\"0.4\"%3E%3Ccircle cx=\"30\" cy=\"30\" r=\"4\"/%3E%3C/g%3E%3C/g%3E%3C/svg%3E')",
  } as any,
  scrollContent: {
    padding: 24,
    paddingBottom: 40,
    minHeight: '100%',
    justifyContent: 'center',
  },
  card: {
    borderRadius: 32,
    padding: 24,
    shadowColor: '#1E1E1E',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
    overflow: 'hidden',
  },
  decorTopRight: {
    position: 'absolute',
    width: 120,
    height: 120,
    backgroundColor: '#42A5F5',
    borderRadius: 60,
    top: -60,
    right: -60,
    opacity: 0.15,
  },
  decorBottomLeft: {
    position: 'absolute',
    width: 80,
    height: 80,
    backgroundColor: '#F06292',
    borderRadius: 40,
    bottom: -40,
    left: -40,
    opacity: 0.15,
  },
  logoWrapper: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  introText: {
    alignItems: 'center',
    gap: 12,
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 22,
    fontFamily: Fonts?.arabic || undefined,
  },
  questionBox: {
    borderRadius: 24,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  questionLabel: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 14,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  helperBox: {
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    marginBottom: 24,
  },
  helperText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  illustration: {
    width: '100%',
    height: 220,
    marginBottom: 16,
  },
  featuresRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
  },
  featureItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  featureIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureLabel: {
    fontSize: 13,
    color: '#1F2937',
    fontFamily: Fonts?.arabic || undefined,
  },
});

