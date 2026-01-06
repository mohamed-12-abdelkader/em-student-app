import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    Animated,
    Dimensions,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const getDimensions = () => {
  const { width, height } = Dimensions.get('window');
  // Force landscape orientation
  return width > height ? { width, height } : { width: height, height: width };
};

export default function AILearningScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [isPaused, setIsPaused] = useState(false);
  const [question, setQuestion] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(true);
  const [dimensions, setDimensions] = useState(getDimensions());

  // Handle orientation changes
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setDimensions(window.width > window.height 
        ? { width: window.width, height: window.height }
        : { width: window.height, height: window.width }
      );
    });
    return () => subscription?.remove();
  }, []);

  // Animation for speaking indicator
  const pulseAnim = React.useRef(new Animated.Value(1)).current;

  React.useEffect(() => {
    if (isSpeaking) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [isSpeaking]);

  const handlePause = () => {
    setIsPaused(true);
    setIsSpeaking(false);
  };

  const handleResume = () => {
    setIsPaused(false);
    setIsSpeaking(true);
  };

  const handleReExplain = () => {
    setIsSpeaking(true);
    setIsPaused(false);
    // Reset animation
    pulseAnim.setValue(1);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.surface }]} edges={['top', 'bottom']}>
      {/* Top Navigation Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.cardBackground, borderBottomColor: colors.cardBorder }]}>
        <View style={styles.topBarContent}>
          <View style={styles.topBarLeft}>
            <Ionicons name="school" size={24} color={colors.primary} />
            <Text style={[styles.topBarTitle, { color: colors.text }]}>فهم نظرية فيثاغورس</Text>
          </View>
          <View style={styles.subjectBadge}>
            <Text style={styles.subjectBadgeText}>رياضيات</Text>
          </View>
          <View style={styles.progressContainer}>
            <Text style={[styles.progressText, { color: colors.secondary }]}>التقدم: 3 / 7</Text>
            <View style={styles.progressDots}>
              <View style={[styles.progressDot, styles.progressDotActive]} />
              <View style={[styles.progressDot, styles.progressDotActive]} />
              <View style={[styles.progressDot, styles.progressDotActive]} />
              <View style={styles.progressDot} />
              <View style={styles.progressDot} />
              <View style={styles.progressDot} />
              <View style={styles.progressDot} />
            </View>
          </View>
        </View>
      </View>

      {/* Main Content Area */}
      <View style={styles.mainContent}>
        {/* Left Panel - AI Tutor */}
        <View style={[styles.leftPanel, { backgroundColor: colorScheme === 'dark' ? '#1E293B' : '#E0F2FE', borderRightColor: colors.cardBorder }]}>
          <View style={styles.characterContainer}>
            {/* Character Avatar - Using the provided image */}
            <Image
              source={require('@/assets/images/426274aa-ba18-461f-aa5f-641d275e4616.png')}
              style={styles.characterAvatar}
              contentFit="contain"
              transition={200}
            />
            
            {/* Speaking Indicator */}
            {isSpeaking && (
              <Animated.View
                style={[
                  styles.speakingIndicator,
                  { transform: [{ scale: pulseAnim }] },
                ]}
              >
                <View style={styles.speakingIndicatorContent}>
                  <Ionicons name="mic" size={14} color="#FFFFFF" />
                  <Text style={styles.speakingText}>يتحدث...</Text>
                </View>
              </Animated.View>
            )}
          </View>
        </View>

        {/* Right Panel - Content */}
        <ScrollView
          style={[styles.rightPanel, { backgroundColor: colors.background }]}
          contentContainerStyle={styles.rightPanelContent}
          showsVerticalScrollIndicator={false}
          horizontal={false}
        >
          {/* Empty Content Frame - Ready for content */}
          <View style={[styles.emptyContentFrame, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
            {/* Background Gradient */}
            <LinearGradient
              colors={['#F8FAFC', '#F0F9FF', '#FFFFFF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.frameGradient}
            />
            
            {/* Decorative Elements */}
            <View style={styles.decorativeCircle1} />
            <View style={styles.decorativeCircle2} />
            <View style={styles.decorativeCircle3} />
            
            {/* Top Accent Line */}
            <View style={styles.topAccentLine} />
          </View>
        </ScrollView>
      </View>

      {/* Bottom Control Bar */}
      <View style={[styles.bottomBar, { backgroundColor: colors.cardBackground, borderTopColor: colors.cardBorder }]}>
        <TouchableOpacity style={styles.micButtonCircle} activeOpacity={0.7}>
          <Ionicons name="mic" size={20} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={[styles.inputContainer, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder }]}>
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="اسأل الذكي الاصطناعي سؤالاً..."
            placeholderTextColor={colors.secondary}
            value={question}
            onChangeText={setQuestion}
            textAlign="right"
          />
          <Ionicons name="chevron-down" size={18} color={colors.secondary} />
        </View>

        <View style={styles.controlButtons}>
          {isPaused ? (
            <TouchableOpacity style={styles.controlButton} onPress={handleResume} activeOpacity={0.7}>
              <Ionicons name="play" size={20} color="#3B82F6" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.controlButton} onPress={handlePause} activeOpacity={0.7}>
              <Ionicons name="pause" size={20} color="#3B82F6" />
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.controlButton} onPress={handleReExplain} activeOpacity={0.7}>
            <Ionicons name="refresh" size={20} color="#3B82F6" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.nextButton} onPress={() => router.back()} activeOpacity={0.8}>
          <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  topBar: {
    borderBottomWidth: 1,
    height: 60,
  },
  topBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    height: '100%',
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || 'System',
  },
  subjectBadge: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    marginHorizontal: 12,
  },
  subjectBadgeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || 'System',
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressText: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || 'System',
  },
  progressDots: {
    flexDirection: 'row',
    gap: 4,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#CBD5E1',
  },
  progressDotActive: {
    backgroundColor: '#10B981',
  },
  mainContent: {
    flex: 1,
    flexDirection: 'row',
    width: '100%',
    height: '100%',
  },
  leftPanel: {
    borderRightWidth: 1,
    padding: 20,
    justifyContent: 'center',
    alignItems: 'center',
    width: '33%',
  },
  characterContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
  },
  characterAvatar: {
    width: '100%',
    height: '75%',
    maxWidth: 300,
    maxHeight: 450,
    marginBottom: 20,
  },
  speakingIndicator: {
    marginTop: 12,
  },
  speakingIndicatorContent: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10B981',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  speakingText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || 'System',
  },
  rightPanel: {
    flex: 1,
    width: '67%',
  },
  rightPanelContent: {
    padding: 20,
    paddingBottom: 20,
    flex: 1,
  },
  emptyContentFrame: {
    flex: 1,
    minHeight: 400,
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 2,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 6,
  },
  frameGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.7,
  },
  topAccentLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: '#3B82F6',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  decorativeCircle1: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#3B82F6',
    opacity: 0.08,
  },
  decorativeCircle2: {
    position: 'absolute',
    bottom: -60,
    left: -60,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: '#60A5FA',
    opacity: 0.06,
  },
  decorativeCircle3: {
    position: 'absolute',
    top: '30%',
    left: '50%',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#93C5FD',
    opacity: 0.05,
    transform: [{ translateX: -50 }, { translateY: -50 }],
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    gap: 12,
    height: 70,
  },
  micButtonCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts?.arabic || 'System',
  },
  controlButtons: {
    flexDirection: 'row',
    gap: 6,
  },
  controlButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F0F9FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  nextButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
});

