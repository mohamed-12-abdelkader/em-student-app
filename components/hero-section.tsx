import { IconSymbol } from '@/components/ui/icon-symbol';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { Dimensions, I18nManager, Image, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');

export function HeroSection() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const isRTL = I18nManager.isRTL;

  // Shared values for animations
  const decorativeRotate = useSharedValue(0);

  // Blue 500 Theme Constants
  const PRIMARY_BLUE = '#3B82F6';
  const DARK_BLUE = '#1e3a8a'; // blue-900
  const LIGHT_BLUE = '#60a5fa'; // blue-400

  useEffect(() => {
    // Subtle rotation for background elements
    decorativeRotate.value = withRepeat(
      withTiming(360, { duration: 25000, easing: Easing.linear }),
      -1
    );
  }, []);

  const animatedBgCircleStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${decorativeRotate.value}deg` }],
  }));

  return (
    <View style={[styles.container, isTablet && styles.containerTablet]}>
      {/* Background Layer - Blue 500 Dominant Gradient */}
      <LinearGradient
        colors={[DARK_BLUE, PRIMARY_BLUE, LIGHT_BLUE]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Decorative Glows */}
      <Animated.View style={[styles.glowOrb, styles.glowOrbTop, animatedBgCircleStyle]} />
      <View style={[styles.glowOrb, styles.glowOrbBottom]} />

      <View style={[
        styles.contentContainer,
        isTablet && styles.contentContainerTablet,
        isTablet && { flexDirection: isRTL ? 'row-reverse' : 'row' }
      ]}>

        {/* Hero Illustration */}
        <View style={[styles.illustrationContainer, isTablet && styles.illustrationContainerTablet]}>
          <Image
            source={require('@/assets/images/a2903be1-1c60-4edb-8090-9e487fc068e2.png')}
            style={[styles.illustration, isTablet && styles.illustrationTablet]}
            resizeMode="contain"
          />
          {/* Glass Card Badge */}
          <Animated.View
            entering={ZoomIn.delay(800).springify()}
            style={styles.floatingBadge}
          >
            <View style={styles.badgeRow}>
              <IconSymbol name="checkmark.seal.fill" size={20} color={PRIMARY_BLUE} />
              <Text style={styles.badgeText}>منصة معتمدة</Text>
            </View>
          </Animated.View>
        </View>

        {/* Text Content */}
        <View style={[
          styles.textWrapper,
          isTablet && styles.textWrapperTablet,
          isTablet && { alignItems: isRTL ? 'flex-start' : 'flex-end' }
        ]}>
          <Animated.Text
            entering={FadeInDown.delay(200).springify()}
            style={[styles.mainHeading, isTablet && styles.mainHeadingTablet]}
          >
            اكتشف مستقبل التعليم  <Text style={styles.highlightText}>EM Academy</Text>
          </Animated.Text>

          <Animated.Text
            entering={FadeInDown.delay(350).springify()}
            style={[styles.subHeading, isTablet && styles.subHeadingTablet]}
          >
            منصة تعليمية متكاملة تجمع بين أحدث تقنيات التعليم والذكاء الاصطناعي لضمان تفوقك.
          </Animated.Text>

          {/* Action Buttons */}
          <View style={[styles.actionsRow, isTablet && styles.actionsRowTablet]}>
            <Animated.View entering={FadeInDown.delay(500).springify()}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => router.push('/login')}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>ابدأ رحلتك</Text>
                <IconSymbol name="arrow.left" size={20} color={PRIMARY_BLUE} />
              </TouchableOpacity>
            </Animated.View>

            <Animated.View entering={FadeInDown.delay(600).springify()}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => router.push('/welcome')}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>جولة سريعة</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
        </View>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    position: 'relative',
    minHeight: 350, // Reduced height further
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 50, // Reduced top padding
  },
  glowOrb: {
    position: 'absolute',
    width: width * 1.5,
    height: width * 1.5,
    borderRadius: 999,
    opacity: 0.15,
  },
  glowOrbTop: {
    top: -width * 0.8,
    right: -width * 0.5,
    backgroundColor: '#93C5FD', // blue-300
  },
  glowOrbBottom: {
    bottom: -width * 0.8,
    left: -width * 0.5,
    backgroundColor: '#2563EB', // blue-600
  },
  contentContainer: {
    width: '90%',
    maxWidth: 600,
    zIndex: 10,
    alignItems: 'center',
    paddingVertical: 10, // Reduced vertical padding
  },
  illustrationContainer: {
    marginBottom: 20, // Reduced margin
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustration: {
    width: 300, // Slightly reduced size
    height: 250,
  },
  floatingBadge: {
    position: 'absolute',
    bottom: 15,
    right: -10,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 99,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 1)',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E3A8A',
    letterSpacing: 0.5,
  },
  textWrapper: {
    alignItems: 'center',
    marginBottom: 20,
  },
  mainHeading: {
    fontSize: 34, // Slightly smaller
    fontWeight: '800',
    color: '#F97316',
    textAlign: 'center',
    marginBottom: 10,
    lineHeight: 48,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  highlightText: {
    color: '#DBEAFE',
    textShadowColor: 'rgba(59, 130, 246, 0.6)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 15,
  },
  subHeading: {
    fontSize: 16,
    color: '#E0F2FE',
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: 10,
    marginBottom: 24,
    opacity: 0.95,
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  primaryButton: {
    backgroundColor: '#fff',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 99,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  primaryButtonText: {
    color: '#2563EB',
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryButton: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 99,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  secondaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  // Tablet Responsive Styles
  containerTablet: {
    minHeight: 500,
    justifyContent: 'center',
    paddingTop: 80,
  },
  contentContainerTablet: {
    justifyContent: 'space-between',
    alignItems: 'center',
    maxWidth: '92%',
    gap: 40,
    paddingVertical: 40,
  },
  illustrationContainerTablet: {
    flex: 1,
    marginBottom: 0,
    alignItems: 'center',
  },
  illustrationTablet: {
    width: 400,
    height: 350,
  },
  textWrapperTablet: {
    flex: 1.2,
    marginBottom: 0,
  },
  mainHeadingTablet: {
    fontSize: 42,
    lineHeight: 56,
    textAlign: 'right',
  },
  subHeadingTablet: {
    fontSize: 20,
    lineHeight: 32,
    textAlign: 'right',
    paddingHorizontal: 0,
  },
  actionsRowTablet: {
    justifyContent: 'flex-end',
    width: '100%',
  },
});
