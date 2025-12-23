import { IconSymbol } from '@/components/ui/icon-symbol';
import { Fonts } from '@/constants/theme';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export function HeroSection() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      {/* Background Pattern Overlay */}
      <View style={styles.patternOverlay} />
      
      <View style={styles.contentContainer}>
        {/* Top Banner */}
        <TouchableOpacity style={styles.topBanner} activeOpacity={0.8}>
          <Text style={styles.topBannerText}>منصة التعليم الرائدة في مصر والوطن العربي</Text>
          <IconSymbol name="arrow.right" size={16} color="#FF6B35" />
        </TouchableOpacity>

        {/* Main Heading */}
        <View style={styles.headingContainer}>
          <Text style={styles.mainHeading}>
            اكتشف مستقبل التعليم{' '}
            <Text style={styles.highlightedText}>مع EM Academy</Text>
          </Text>
        </View>

        {/* Body Text */}
        <View style={styles.bodyTextContainer}>
          <Text style={styles.bodyText}>
            انضم إلى آلاف الطلاب الذين يطورون مهاراتهم ويحققون أهدافهم التعليمية من خلال منصة{' '}
            <Text style={styles.highlightedText}>EM Academy</Text> المتطورة. نقدم لك تجربة تعليمية فريدة تجمع بين{' '}
            <Text style={styles.highlightedText}>التكنولوجيا الحديثة</Text> و{' '}
            <Text style={styles.highlightedText}>المحتوى التعليمي المتميز</Text> لضمان نجاحك.
          </Text>
        </View>

        {/* CTA Buttons */}
        <View style={styles.ctaContainer}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => router.push('/login')}
            activeOpacity={0.8}
          >
            <IconSymbol name="arrow.left" size={20} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>سجل الدخول</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => router.push('/welcome')}
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryButtonText}>ابدأ رحلتك الآن</Text>
            <IconSymbol name="arrow.right" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Feature Cards */}
        <View style={styles.featuresContainer}>
          <View style={styles.featureCard}>
            <View style={styles.featureContent}>
              <Text style={styles.featureText}>تعلم ذكي بالذكاء الاصطناعي</Text>
              <IconSymbol name="brain.head.profile" size={24} color="#FF6B35" />
            </View>
          </View>

          <View style={styles.featureCard}>
            <View style={styles.featureContent}>
              <Text style={styles.featureText}>محاضرون محترفون معتمدون</Text>
              <IconSymbol name="star.fill" size={24} color="#FF6B35" />
            </View>
          </View>

          <View style={styles.featureCard}>
            <View style={styles.featureContent}>
              <Text style={styles.featureText}>شهادات معتمدة ومعترف بها</Text>
              <IconSymbol name="trophy.fill" size={24} color="#FF6B35" />
            </View>
          </View>

          <View style={styles.featureCard}>
            <View style={styles.featureContent}>
              <Text style={styles.featureText}>محتوى تعليمي متميز</Text>
              <IconSymbol name="book.fill" size={24} color="#FF6B35" />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1E88E5',
    position: 'relative',
  },
  patternOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.1,
    backgroundColor: '#64B5F6',
  },
  contentContainer: {
    padding: 20,
  },
  topBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  topBannerText: {
    fontSize: 14,
    color: '#11181C',
    fontWeight: '600',
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  headingContainer: {
    marginBottom: 20,
  },
  mainHeading: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textAlign: 'right',
    lineHeight: 42,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  highlightedText: {
    color: '#FF6B35',
  },
  bodyTextContainer: {
    marginBottom: 32,
  },
  bodyText: {
    fontSize: 16,
    color: '#FFFFFF',
    textAlign: 'right',
    lineHeight: 26,
    fontFamily: Fonts?.arabic || undefined,
  },
  ctaContainer: {
    flexDirection: 'row-reverse',
    gap: 12,
    marginBottom: 32,
    justifyContent: 'center',
  },
  primaryButton: {
    backgroundColor: '#FF6B35',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  secondaryButton: {
    backgroundColor: '#64B5F6',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  secondaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  featuresContainer: {
    gap: 12,
    marginBottom: 20,
  },
  featureCard: {
    backgroundColor: '#64B5F6',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  featureContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  featureText: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
    fontFamily: Fonts?.arabicMedium || undefined,
  },
});
