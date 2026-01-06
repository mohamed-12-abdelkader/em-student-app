import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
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
const CARD_WIDTH = (width - 100) / 3.2;

const QuickLinksSection = () => {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  // blue.500 = #3B82F6
  const blue500 = '#3B82F6';

  const quickLinks: QuickLink[] = [
      {
      to: '/messages',
      icon: <Ionicons name="chatbubble-ellipses" size={22} color="#FFFFFF" />,
      label: 'الرسائل',
      gradientColors: [blue500, '#93C5FD'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/profile',
      icon: <Ionicons name="person-circle" size={22} color="#FFFFFF" />,
      label: 'الملف الشخصي',
      gradientColors: [blue500, '#60A5FA'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/social',
      icon: <MaterialCommunityIcons name="account-group" size={22} color="#FFFFFF" />,
      label: 'EM Social',
      gradientColors: [blue500, '#93C5FD'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/lectures_taple',
      icon: <MaterialCommunityIcons name="calendar-clock" size={22} color="#FFFFFF" />,
      label: 'جدول المحاضرات',
      gradientColors: ['#2563EB', blue500],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/question_bank',
      icon: <MaterialCommunityIcons name="bookshelf" size={22} color="#FFFFFF" />,
      label: 'بنك الأسئلة',
      gradientColors: [blue500, '#60A5FA'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/results',
      icon: <MaterialCommunityIcons name="chart-line" size={22} color="#FFFFFF" />,
      label: 'نتائج الامتحانات',
      gradientColors: ['#1D4ED8', blue500],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/packages',
      icon: <FontAwesome5 name="gift" size={20} color="#FFFFFF" />,
      label: 'الباقات',
      gradientColors: [blue500, '#93C5FD'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/general-courses',
      icon: <MaterialCommunityIcons name="book-open-variant" size={22} color="#FFFFFF" />,
      label: 'كورسات عامة',
      gradientColors: [blue500, '#60A5FA'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
  
    {
      to: '/leagues',
      icon: <MaterialCommunityIcons name="tournament" size={22} color="#FFFFFF" />,
      label: 'الدوريات',
      gradientColors: [blue500, '#60A5FA'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
    {
      to: '/ai-learning',
      icon: <MaterialCommunityIcons name="robot" size={22} color="#FFFFFF" />,
      label: 'التعلم التفاعلي',
      gradientColors: [blue500, '#93C5FD'],
      cardBackground: 'rgba(59, 130, 246, 0.08)',
    },
  
  ];

  const handleLinkPress = (route: string) => {
    router.push(route as any);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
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
                <View style={[styles.cardBackground, { backgroundColor: colors.cardBackground }]} />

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
                  top: -40,
                  right: -40,
                  width: 100,
                  height: 100,
                }]} />
                <View style={[styles.decorativeBlob, {
                  backgroundColor: link.gradientColors[1] + '10',
                  bottom: -30,
                  left: -30,
                  width: 90,
                  height: 90,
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
                  <Text style={[styles.linkLabel, { color: colors.text }]} numberOfLines={2}>
                    {link.label}
                  </Text>
                </View>
                
                {/* Bottom Action Button */}
              
                {/* Subtle Border Glow */}
                <View style={[styles.borderGlow, {
                  borderColor: colorScheme === 'dark' ? colors.cardBorder : link.gradientColors[0] + '25',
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
    paddingVertical: 12,
  },
  scrollView: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 12,
    paddingRight: 16,
  },
  cardWrapper: {
    marginVertical: 6,
  },
  linkCard: {
    width: CARD_WIDTH,
    height: 100,
    borderRadius: 20,
    padding: 0,
    position: 'relative',
    overflow: 'hidden',
  },
  cardBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  cardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  decorativeBlob: {
    position: 'absolute',
    borderRadius: 1000,
    opacity: 0.6,
  },
  topGradientBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  iconSection: {
    paddingTop: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    position: 'relative',
    zIndex: 2,
  },
  iconGlow: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 14,
    zIndex: 1,
  },
  iconGradient: {
    width: 42,
    height: 42,
    borderRadius: 12,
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
    borderRadius: 12,
  },
  labelSection: {
    paddingHorizontal: 10,
    paddingBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 28,
    zIndex: 2,
  },
  linkLabel: {
    fontSize: 11.5,
    color: '#0F172A',
    textAlign: 'center',
    fontWeight: '700',
    lineHeight: 16,
    fontFamily: Fonts?.arabicBold || 'System',
    letterSpacing: 0.2,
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
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
});

export { QuickLinksSection };

