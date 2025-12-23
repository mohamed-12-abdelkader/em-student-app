import { Fonts } from '@/constants/theme';
import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React from 'react';
import { Animated, Dimensions, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface QuickLink {
  to: string;
  icon: React.ReactNode;
  label: string;
  gradientColors: string[];
  cardBackground: string;
  iconSize?: number;
}

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 90) / 2.15;

const QuickLinksSection = () => {
  const router = useRouter();

  // blue.500 = #3B82F6
  const blue500 = '#3B82F6';

  const quickLinks: QuickLink[] = [
      {
      to: '/messages',
      icon: <Ionicons name="chatbubble-ellipses" size={34} color="#FFFFFF" />,
      label: 'الرسائل',
      gradientColors: [blue500, '#93C5FD'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/profile',
      icon: <Ionicons name="person-circle" size={36} color="#FFFFFF" />,
      label: 'الملف الشخصي',
      gradientColors: [blue500, '#60A5FA'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/social',
      icon: <MaterialCommunityIcons name="account-group" size={34} color="#FFFFFF" />,
      label: 'EM Social',
      gradientColors: [blue500, '#93C5FD'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/lectures_taple',
      icon: <MaterialCommunityIcons name="calendar-clock" size={34} color="#FFFFFF" />,
      label: 'جدول المحاضرات',
      gradientColors: ['#2563EB', blue500],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/question_bank',
      icon: <MaterialCommunityIcons name="bookshelf" size={34} color="#FFFFFF" />,
      label: 'بنك الأسئلة',
      gradientColors: [blue500, '#60A5FA'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/results',
      icon: <MaterialCommunityIcons name="chart-line" size={36} color="#FFFFFF" />,
      label: 'نتائج الامتحانات',
      gradientColors: ['#1D4ED8', blue500],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/packages',
      icon: <FontAwesome5 name="gift" size={32} color="#FFFFFF" />,
      label: 'الباقات',
      gradientColors: [blue500, '#93C5FD'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/general-courses',
      icon: <MaterialCommunityIcons name="book-open-variant" size={34} color="#FFFFFF" />,
      label: 'كورسات عامة',
      gradientColors: [blue500, '#60A5FA'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
  
    {
      to: '/leagues',
      icon: <MaterialCommunityIcons name="tournament" size={34} color="#FFFFFF" />,
      label: 'الدوريات',
      gradientColors: [blue500, '#60A5FA'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
  
  ];

  const handleLinkPress = (route: string) => {
    router.push(route as any);
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        style={styles.scrollView}
      >
        {quickLinks.map((link, index) => {
          const scaleAnim = React.useRef(new Animated.Value(1)).current;

          const handlePressIn = () => {
            Animated.spring(scaleAnim, {
              toValue: 0.95,
              useNativeDriver: true,
            }).start();
          };

          const handlePressOut = () => {
            Animated.spring(scaleAnim, {
              toValue: 1,
              useNativeDriver: true,
            }).start();
          };

          return (
            <Animated.View
              key={index}
              style={[
                styles.cardWrapper,
                { transform: [{ scale: scaleAnim }] }
              ]}
            >
              <TouchableOpacity
                style={[styles.linkCard]}
                onPress={() => handleLinkPress(link.to)}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                activeOpacity={1}
              >
                {/* Main Background */}
                <View style={styles.cardBackground} />

                {/* Gradient Overlay */}
                <LinearGradient
                  colors={[link.gradientColors[0] + '15', link.gradientColors[1] + '10', 'transparent', '#FFFFFF']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.cardGradient}
                />

                {/* Decorative Background Elements */}
                <View style={[styles.decorativeBlob, {
                  backgroundColor: link.gradientColors[0] + '10',
                  top: -50,
                  right: -50,
                  width: 140,
                  height: 140,
                }]} />
                <View style={[styles.decorativeBlob, {
                  backgroundColor: link.gradientColors[1] + '10',
                  bottom: -40,
                  left: -40,
                  width: 120,
                  height: 120,
                }]} />

                {/* Top Gradient Bar */}
                <LinearGradient
                  colors={[link.gradientColors[0], link.gradientColors[1]]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.topGradientBar}
                />

                {/* Icon Section */}
                <View style={styles.iconSection}>
                  {/* Glow Effect Behind Icon */}
                  <View style={[styles.iconGlow, {
                    backgroundColor: link.gradientColors[0] + '25',
                  }]} />
                  
                  {/* Icon Container */}
                  <LinearGradient
                    colors={link.gradientColors as any}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.iconGradient}
                  >
                    {link.icon}
                    
                    {/* Shine Overlay on Icon */}
                    <LinearGradient
                      colors={['rgba(255, 255, 255, 0.4)', 'transparent']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.iconShineGradient}
                    />
                  </LinearGradient>
                </View>
                
                {/* Label Section */}
                <View style={styles.labelSection}>
                  <Text style={styles.linkLabel} numberOfLines={2}>
                    {link.label}
                  </Text>
                </View>
                
                {/* Bottom Action Button */}
              
                {/* Subtle Border Glow */}
                <View style={[styles.borderGlow, {
                  borderColor: link.gradientColors[0] + '25',
                }]} />
              </TouchableOpacity>
            </Animated.View>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 36,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  scrollView: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 20,
    paddingRight: 20,
  },
  cardWrapper: {
    marginVertical: 8,
  },
  linkCard: {
    width: CARD_WIDTH,
    height: 150,
    borderRadius: 36,
    padding: 0,
    backgroundColor: '#FFFFFF',
    position: 'relative',
    overflow: 'hidden',
  },
  cardBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 36,
  },
  cardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 36,
  },
  decorativeBlob: {
    position: 'absolute',
    borderRadius: 1000,
    opacity: 0.7,
  },
  topGradientBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 6,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
  },
  iconSection: {
    paddingTop: 18,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    position: 'relative',
    zIndex: 2,
  },
  iconGlow: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 24,
    zIndex: 1,
  },
  iconGradient: {
    width: 70,
    height: 70,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    position: 'relative',
    overflow: 'hidden',
  },
  iconShineGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 22,
  },
  labelSection: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    zIndex: 2,
  },
  linkLabel: {
    fontSize: 15,
    color: '#0F172A',
    textAlign: 'center',
    fontWeight: '700',
    lineHeight: 20,
    fontFamily: Fonts?.arabicBold || 'System',
    letterSpacing: 0.3,
  },
  bottomSection: {
    position: 'absolute',
    bottom: 18,
    right: 18,
    zIndex: 3,
  },
  actionButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  borderGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 36,
    borderWidth: 2,
    borderColor: 'rgba(0, 0, 0, 0.05)',
  },
});

export { QuickLinksSection };
