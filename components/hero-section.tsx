import { IconSymbol } from '@/components/ui/icon-symbol';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { Dimensions, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');

export function HeroSection() {
  const router = useRouter();

  // Shared values for animations
  const contentOpacity = useSharedValue(0);
  const contentTranslateY = useSharedValue(50);
  const floatY = useSharedValue(0);
  const decorativeRotate = useSharedValue(0);

  // Blue 500 Theme Constants
  const PRIMARY_BLUE = '#3B82F6';
  const DARK_BLUE = '#1e3a8a'; // blue-900
  const LIGHT_BLUE = '#60a5fa'; // blue-400

  useEffect(() => {
    // Continuous floating animation for illustration
    floatY.value = withRepeat(
      withSequence(
        withTiming(-12, { duration: 2500, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 2500, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );

    // Subtle rotation for background elements
    decorativeRotate.value = withRepeat(
      withTiming(360, { duration: 20000, easing: Easing.linear }),
      -1
    );
  }, []);

  const animatedFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  const animatedBgCircleStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${decorativeRotate.value}deg` }],
  }));

  const features = [
    { icon: 'star.fill', label: 'جودة فائقة', color: '#FCD34D', delay: 400 }, // yellow-300
    { icon: 'video.fill', label: 'دروس تفاعلية', color: '#93C5FD', delay: 500 }, // blue-300
    { icon: 'brain.head.profile', label: 'ذكاء اصطناعي', color: '#F87171', delay: 600 }, // red-400
  ];

  return (
    <View style={styles.container}>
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

      <View style={styles.contentContainer}>

        {/* Hero Illustration */}
        <Animated.View style={[styles.illustrationContainer, animatedFloatStyle]}>
          <Image
            source={{ uri: 'https://cdn.jsdelivr.net/gh/alohe/em-assets/hero-illustration.png' }}
            style={styles.illustration}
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
        </Animated.View>

        {/* Text Content */}
        <View style={styles.textWrapper}>
          <Animated.Text
            entering={FadeInDown.delay(200).springify()}
            style={styles.mainHeading}
          >
            اكتشف مستقبل التعليم مع <Text style={styles.highlightText}>EM Academy</Text>
          </Animated.Text>

          <Animated.Text
            entering={FadeInDown.delay(350).springify()}
            style={styles.subHeading}
          >
            منصة تعليمية متكاملة تجمع بين أحدث تقنيات التعليم والذكاء الاصطناعي لضمان تفوقك.
          </Animated.Text>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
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

        {/* Features Grid */}
        <View style={styles.featuresContainer}>
          {features.map((item, index) => (
            <Animated.View
              key={index}
              entering={FadeInUp.delay(item.delay).springify().damping(12)}
              style={styles.featureItem}
            >
              <View style={[styles.iconContainer, { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
                <IconSymbol name={item.icon} size={24} color={item.color} />
              </View>
              <Text style={styles.featureText}>{item.label}</Text>
            </Animated.View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    position: 'relative',
    minHeight: 500,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 60,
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
    paddingVertical: 40,
  },
  illustrationContainer: {
    marginBottom: 35,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustration: {
    width: 290,
    height: 250,
  },
  floatingBadge: {
    position: 'absolute',
    bottom: 25,
    right: -12,
    backgroundColor: '#fff',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 99,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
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
  },
  textWrapper: {
    alignItems: 'center',
    marginBottom: 40,
  },
  mainHeading: {
    fontSize: 36,
    fontWeight: '800',
    color: '#F97316', // Orange 500
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 50,
  },
  highlightText: {
    color: '#DBEAFE', // blue-100
    textShadowColor: 'rgba(59, 130, 246, 0.5)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 10,
  },
  subHeading: {
    fontSize: 17,
    color: '#E0F2FE', // sky-100
    textAlign: 'center',
    lineHeight: 26,
    paddingHorizontal: 20,
    marginBottom: 32,
    opacity: 0.95,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  primaryButton: {
    backgroundColor: '#fff',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 36,
    borderRadius: 99,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  primaryButtonText: {
    color: '#2563EB', // blue-600
    fontSize: 17,
    fontWeight: '800',
  },
  secondaryButton: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  secondaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  featuresContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    width: '100%',
    gap: 10,
  },
  featureItem: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 24,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  iconContainer: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  featureText: {
    color: '#EFF6FF',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
});
