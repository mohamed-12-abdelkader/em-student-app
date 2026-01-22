import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    UIManager,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

export const options = {
    headerShown: false,
};

export default function AddImageQuestionScreen() {
    const router = useRouter();
    const { lessonId } = useLocalSearchParams<{ lessonId?: string }>();
    const colorScheme = useColorScheme() ?? 'light';
    const colors = Colors[colorScheme as 'light' | 'dark'];

    // Responsive dimensions
    const [dimensions, setDimensions] = useState({ width: SCREEN_WIDTH, height: SCREEN_HEIGHT });

    useEffect(() => {
        const subscription = Dimensions.addEventListener('change', ({ window }) => {
            setDimensions({ width: window.width, height: window.height });
        });
        return () => subscription?.remove();
    }, []);

    // Determine device type
    const isTablet = useMemo(() => dimensions.width >= 768, [dimensions.width]);
    const isSmallPhone = useMemo(() => dimensions.width < 375, [dimensions.width]);

    // Responsive values
    const responsiveValues = useMemo(() => ({
        padding: isTablet ? 24 : isSmallPhone ? 12 : 16,
        gap: isTablet ? 24 : isSmallPhone ? 12 : 20,
        iconSize: isTablet ? 28 : isSmallPhone ? 20 : 24,
        buttonHeight: isTablet ? 52 : isSmallPhone ? 40 : 44,
        titleSize: isTablet ? 24 : isSmallPhone ? 16 : 18,
        imageChoiceWidth: isTablet
            ? (dimensions.width - 96) / 2
            : isSmallPhone
                ? (dimensions.width - 48) / 2
                : (dimensions.width - 64) / 2,
        imageChoiceHeight: isTablet ? 180 : isSmallPhone ? 120 : 140,
    }), [dimensions.width, isTablet, isSmallPhone]);

    // State
    const [imageChoicesLoading, setImageChoicesLoading] = useState(false);
    const [imageChoicesForm, setImageChoicesForm] = useState({
        question_text: '',
        correct_answer_index: 0,
        explanation: '',
        difficulty_level: 'medium' as 'easy' | 'medium' | 'hard',
        points: 1,
    });
    const [imageChoicesOptions, setImageChoicesOptions] = useState<ImagePicker.ImagePickerAsset[]>([]);

    // Pick image for image choices
    const pickImageChoice = useCallback(async (index: number) => {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
            Alert.alert('الصلاحيات', 'نحتاج إذن للوصول للصور.');
            return;
        }
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            quality: 0.85,
        });
        if (result.canceled || !result.assets?.length) return;
        const newOptions = [...imageChoicesOptions];
        newOptions[index] = result.assets[0];
        setImageChoicesOptions(newOptions);
    }, [imageChoicesOptions]);

    // Submit image choices question
    const handleImageChoicesSubmit = useCallback(async () => {
        if (!lessonId || !imageChoicesForm.question_text.trim()) {
            Alert.alert('خطأ', 'يرجى إدخال نص السؤال');
            return;
        }

        // Check if we have 4 images (options 0, 1, 2, 3 must be present)
        let hasFourImages = true;
        for (let i = 0; i < 4; i++) {
            if (!imageChoicesOptions[i]) {
                hasFourImages = false;
                break;
            }
        }

        if (!hasFourImages) {
            Alert.alert('خطأ', 'يرجى رفع 4 صور للخيارات');
            return;
        }

        setImageChoicesLoading(true);
        try {
            const token = await storage.getItem('token');
            if (!token) {
                Alert.alert('خطأ', 'يجب تسجيل الدخول أولاً');
                setImageChoicesLoading(false);
                return;
            }

            const submitFormData = new FormData();
            submitFormData.append('question_text', imageChoicesForm.question_text.trim());
            submitFormData.append('lesson_id', lessonId);
            submitFormData.append('correct_answer_index', imageChoicesForm.correct_answer_index.toString());
            submitFormData.append('explanation', imageChoicesForm.explanation?.trim() || '');
            submitFormData.append('difficulty_level', imageChoicesForm.difficulty_level);
            submitFormData.append('points', imageChoicesForm.points.toString());

            for (let i = 0; i < 4; i++) {
                if (imageChoicesOptions[i]?.uri) {
                    const name = imageChoicesOptions[i].fileName || `option_${i}_${Date.now()}.jpg`;
                    const type = imageChoicesOptions[i].mimeType || 'image/jpeg';
                    // @ts-ignore - React Native FormData file shape
                    submitFormData.append(`option_${i}`, { uri: imageChoicesOptions[i].uri, name, type });
                }
            }

            const response = await baseUrl.post<{ success: boolean; message: string; data: any }>(
                '/api/question-bank-v2/image-choices',
                submitFormData,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        'Content-Type': 'multipart/form-data',
                    },
                }
            );

            if (response.data?.success) {
                Alert.alert('نجح', response.data.message || 'تم إضافة السؤال بنجاح', [
                    { text: 'حسناً', onPress: () => router.back() }
                ]);
            } else {
                throw new Error('فشل في إضافة السؤال');
            }
        } catch (error: any) {
            console.error('Error adding image choices question:', error);
            const errorMessage = error.response?.data?.message || 'حدث خطأ في إضافة السؤال';
            Alert.alert('خطأ', errorMessage);
        } finally {
            setImageChoicesLoading(false);
        }
    }, [lessonId, imageChoicesForm, imageChoicesOptions, router]);

    const getDifficultyColor = (level: string) => {
        switch (level) {
            case 'easy': return colors.success;
            case 'medium': return colors.warning;
            case 'hard': return colors.error;
            default: return colors.secondary;
        }
    };

    const getDifficultyText = (level: string) => {
        switch (level) {
            case 'easy': return 'سهل';
            case 'medium': return 'متوسط';
            case 'hard': return 'صعب';
            default: return level;
        }
    };

    return (
        <LinearGradient
            colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
            style={styles.container}
        >
            <Stack.Screen options={{ headerShown: false }} />
            <SafeAreaView style={styles.safeArea} edges={['top']}>
                {/* Header */}
                <View style={[styles.header, { backgroundColor: colors.cardBackground, borderBottomColor: colors.cardBorder, paddingHorizontal: responsiveValues.padding, paddingVertical: isTablet ? 16 : 12 }]}>
                    <View style={styles.headerTopRow}>
                        <TouchableOpacity
                            onPress={() => router.back()}
                            style={[styles.backButton, { backgroundColor: colors.surfaceVariant + '40', borderColor: colors.cardBorder, width: responsiveValues.buttonHeight, height: responsiveValues.buttonHeight }]}
                            activeOpacity={0.7}
                        >
                            <MaterialIcons name="arrow-back" size={responsiveValues.iconSize} color={colors.text} />
                        </TouchableOpacity>
                        <View style={[styles.headerContent, { flex: 1, marginLeft: 16 }]}>
                            <Text style={[styles.headerTitle, { color: colors.text, fontSize: responsiveValues.titleSize }]} numberOfLines={1}>
                                إضافة سؤال صور
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={handleImageChoicesSubmit}
                            disabled={imageChoicesLoading}
                            style={[
                                styles.saveButton,
                                { backgroundColor: colors.primary, opacity: imageChoicesLoading ? 0.7 : 1, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, height: responsiveValues.buttonHeight, justifyContent: 'center' }
                            ]}
                        >
                            {imageChoicesLoading ? (
                                <ActivityIndicator color="#FFFFFF" size="small" />
                            ) : (
                                <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: isTablet ? 16 : 14 }}>حفظ</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: responsiveValues.padding }}>
                    {/* Question Text */}
                    <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder, padding: responsiveValues.padding, borderRadius: 16, marginBottom: 20 }]}>
                        <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                            <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>نص السؤال *</Text>
                            <TextInput
                                style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                                placeholder="أدخل نص السؤال"
                                placeholderTextColor={colors.secondary}
                                value={imageChoicesForm.question_text}
                                onChangeText={(text) => setImageChoicesForm({ ...imageChoicesForm, question_text: text })}
                                multiline
                            />
                        </View>

                        {/* Options Grid */}
                        <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                            <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>صور الخيارات * (4 صور)</Text>
                            <View style={[styles.imageChoicesGrid, { gap: isTablet ? 16 : 12 }]}>
                                {[0, 1, 2, 3].map((index) => (
                                    <View key={index} style={[styles.imageChoiceItem, { width: responsiveValues.imageChoiceWidth }]}>
                                        <TouchableOpacity
                                            style={[styles.imageChoiceButton, { backgroundColor: colors.surfaceVariant + '40', borderColor: colors.cardBorder, height: responsiveValues.imageChoiceHeight, borderRadius: isTablet ? 14 : 12 }]}
                                            onPress={() => pickImageChoice(index)}
                                        >
                                            {imageChoicesOptions[index] ? (
                                                <Image source={{ uri: imageChoicesOptions[index].uri }} style={styles.imageChoicePreview} contentFit="cover" />
                                            ) : (
                                                <View style={styles.imageChoicePlaceholder}>
                                                    <MaterialIcons name="add-photo-alternate" size={isTablet ? 40 : isSmallPhone ? 28 : 32} color={colors.secondary} />
                                                    <Text style={[styles.imageChoicePlaceholderText, { color: colors.secondary, fontSize: isTablet ? 20 : isSmallPhone ? 14 : 16 }]}>
                                                        Option {String.fromCharCode(65 + index)}
                                                    </Text>
                                                </View>
                                            )}
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[styles.correctAnswerButton, { backgroundColor: imageChoicesForm.correct_answer_index === index ? colors.success : colors.surfaceVariant + '40', borderColor: imageChoicesForm.correct_answer_index === index ? colors.success : colors.cardBorder, width: isTablet ? 40 : isSmallPhone ? 32 : 36, height: isTablet ? 40 : isSmallPhone ? 32 : 36, position: 'absolute', bottom: isTablet ? 8 : 6, right: isTablet ? 8 : 6 }]}
                                            onPress={() => setImageChoicesForm({ ...imageChoicesForm, correct_answer_index: index })}
                                        >
                                            <MaterialIcons
                                                name={imageChoicesForm.correct_answer_index === index ? 'check-circle' : 'radio-button-unchecked'}
                                                size={isTablet ? 20 : isSmallPhone ? 14 : 16}
                                                color={imageChoicesForm.correct_answer_index === index ? '#FFFFFF' : colors.secondary}
                                            />
                                        </TouchableOpacity>
                                    </View>
                                ))}
                            </View>
                        </View>

                        {/* Explanation */}
                        <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                            <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>التوضيح</Text>
                            <TextInput
                                style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, minHeight: isTablet ? 120 : 100, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                                placeholder="أدخل توضيح الإجابة (اختياري)"
                                placeholderTextColor={colors.secondary}
                                value={imageChoicesForm.explanation}
                                onChangeText={(text) => setImageChoicesForm({ ...imageChoicesForm, explanation: text })}
                                multiline
                                numberOfLines={3}
                            />
                        </View>

                        {/* Difficulty and Points */}
                        <View style={[styles.formRow, { gap: isTablet ? 16 : 12, flexDirection: 'row' }]}>
                            <View style={[styles.formGroup, { flex: 1 }]}>
                                <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>مستوى الصعوبة</Text>
                                <View style={[styles.difficultyButtons, { gap: isTablet ? 10 : 8, flexDirection: 'row' }]}>
                                    {['easy', 'medium', 'hard'].map((level) => (
                                        <TouchableOpacity
                                            key={level}
                                            style={[
                                                styles.difficultyButton,
                                                {
                                                    backgroundColor: imageChoicesForm.difficulty_level === level ? getDifficultyColor(level) : colors.surfaceVariant + '40',
                                                    borderColor: imageChoicesForm.difficulty_level === level ? getDifficultyColor(level) : colors.cardBorder,
                                                    paddingVertical: isTablet ? 12 : 10,
                                                    borderRadius: isTablet ? 12 : 10,
                                                    flex: 1,
                                                    alignItems: 'center'
                                                },
                                            ]}
                                            onPress={() => setImageChoicesForm({ ...imageChoicesForm, difficulty_level: level as any })}
                                        >
                                            <Text
                                                style={[
                                                    styles.difficultyButtonText,
                                                    { color: imageChoicesForm.difficulty_level === level ? '#FFFFFF' : colors.text, fontSize: isTablet ? 14 : isSmallPhone ? 11 : 13 },
                                                ]}
                                            >
                                                {getDifficultyText(level)}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>
                            <View style={[styles.formGroup, { flex: 1 }]}>
                                <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>النقاط</Text>
                                <TextInput
                                    style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                                    placeholder="1"
                                    placeholderTextColor={colors.secondary}
                                    value={imageChoicesForm.points.toString()}
                                    onChangeText={(text) => setImageChoicesForm({ ...imageChoicesForm, points: parseInt(text) || 1 })}
                                    keyboardType="numeric"
                                />
                            </View>
                        </View>
                    </View>
                </ScrollView>
            </SafeAreaView>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    safeArea: {
        flex: 1,
    },
    header: {
        borderBottomWidth: 1,
    },
    headerTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    backButton: {
        borderRadius: 12,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerContent: {
        justifyContent: 'center',
    },
    headerTitle: {
        fontFamily: 'Tajawal-Bold',
    },
    card: {
        borderWidth: 1,
    },
    formGroup: {
        // marginBottom: 20,
    },
    formLabel: {
        fontFamily: 'Tajawal-Medium',
        textAlign: 'left',
    },
    formInput: {
        fontFamily: 'Tajawal-Regular',
        textAlign: 'right',
        borderWidth: 1,
    },
    formTextArea: {
        fontFamily: 'Tajawal-Regular',
        textAlign: 'right',
        borderWidth: 1,
        textAlignVertical: 'top',
    },
    formRow: {
        flexDirection: 'row',
    },
    difficultyButtons: {
        flexDirection: 'row',
    },
    difficultyButton: {
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    difficultyButtonText: {
        fontFamily: 'Tajawal-Medium',
    },
    imageChoicesGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    imageChoiceItem: {
        marginBottom: 0,
        position: 'relative',
    },
    imageChoiceButton: {
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    imageChoicePreview: {
        width: '100%',
        height: '100%',
    },
    imageChoicePlaceholder: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    imageChoicePlaceholderText: {
        fontFamily: 'Tajawal-Medium',
        marginTop: 8,
    },
    correctAnswerButton: {
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 999,
    },
    saveButton: {
        justifyContent: 'center',
        alignItems: 'center'
    }
});
