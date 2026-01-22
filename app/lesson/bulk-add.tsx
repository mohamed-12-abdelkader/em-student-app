import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    LayoutAnimation,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    UIManager,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function BulkAddQuestionsScreen() {
    const router = useRouter();
    const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
    const colorScheme = useColorScheme() ?? 'light';
    const colors = Colors[colorScheme as 'light' | 'dark'];

    const [dimensions, setDimensions] = useState({ width: SCREEN_WIDTH });

    useEffect(() => {
        const subscription = Dimensions.addEventListener('change', ({ window }) => {
            setDimensions({ width: window.width });
        });
        return () => subscription?.remove();
    }, []);

    const isTablet = useMemo(() => dimensions.width >= 768, [dimensions.width]);
    const isSmallPhone = useMemo(() => dimensions.width < 375, [dimensions.width]);

    // Bulk Text Form States
    const [bulkQuestions, setBulkQuestions] = useState<any[]>([]);
    const [bulkTextLoading, setBulkTextLoading] = useState(false);
    const [expandedQuestionIndex, setExpandedQuestionIndex] = useState<number | null>(0);

    // Auto-add first question
    useEffect(() => {
        if (bulkQuestions.length === 0) {
            addBulkQuestion();
        }
    }, []);

    // Add new question to bulk form
    const addBulkQuestion = () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setBulkQuestions((prev) => [
            ...prev,
            {
                question_text: '',
                options: [
                    { option_index: 0, option_type: 'text', text_content: '' },
                    { option_index: 1, option_type: 'text', text_content: '' },
                    { option_index: 2, option_type: 'text', text_content: '' },
                    { option_index: 3, option_type: 'text', text_content: '' },
                ],
                correct_answer_index: 0,
                explanation: '',
                difficulty_level: 'medium',
                points: 1,
            },
        ]);
        setExpandedQuestionIndex(bulkQuestions.length);
    };

    const toggleExpandQuestion = (index: number) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setExpandedQuestionIndex(expandedQuestionIndex === index ? null : index);
    };

    // Remove question from bulk form
    const removeBulkQuestion = (index: number) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        const updatedQuestions = [...bulkQuestions];
        updatedQuestions.splice(index, 1);
        setBulkQuestions(updatedQuestions);
        if (expandedQuestionIndex === index) {
            setExpandedQuestionIndex(null);
        } else if (expandedQuestionIndex !== null && expandedQuestionIndex > index) {
            setExpandedQuestionIndex(expandedQuestionIndex - 1);
        }
    };

    // Update question field
    const updateBulkQuestion = (questionIndex: number, field: string, value: any) => {
        const updatedQuestions = [...bulkQuestions];
        if (field.startsWith('option_')) {
            const optionIndex = parseInt(field.split('_')[1]);
            updatedQuestions[questionIndex].options[optionIndex].text_content = value;
        } else {
            updatedQuestions[questionIndex][field] = value;
        }
        setBulkQuestions(updatedQuestions);
    };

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

    const handleBulkTextSubmit = async () => {
        // Validation
        let isValid = true;
        bulkQuestions.forEach((q, i) => {
            if (!q.question_text.trim()) {
                isValid = false;
                Alert.alert('خطأ', `يرجى إدخال نص السؤال لرقم ${i + 1}`);
                return;
            }
            q.options.forEach((opt: any, optIndex: number) => {
                if (!opt.text_content.trim()) {
                    isValid = false;
                    Alert.alert('خطأ', `يرجى إدخال الخيار ${String.fromCharCode(65 + optIndex)} للسؤال رقم ${i + 1}`);
                    return;
                }
            });
        });

        if (!isValid) return;

        setBulkTextLoading(true);
        try {
            const token = await storage.getItem('userToken');
            const response = await fetch(`${baseUrl}/teacher/questions/bulk`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    lesson_id: lessonId,
                    questions: bulkQuestions,
                }),
            });

            const data = await response.json();

            if (response.ok) {
                Alert.alert('تم بنجاح', 'تمت إضافة الأسئلة بنجاح', [
                    { text: 'حسناً', onPress: () => router.back() }
                ]);
            } else {
                Alert.alert('خطأ', data.message || 'فشل إضافة الأسئلة');
            }
        } catch (err) {
            Alert.alert('خطأ', 'حدث خطأ أثناء الاتصال بالخادم');
            console.error(err);
        } finally {
            setBulkTextLoading(false);
        }
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={[styles.header, { borderBottomColor: colors.cardBorder, padding: isTablet ? 24 : 16 }]}>
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={[styles.backButton, { borderColor: colors.cardBorder, padding: isTablet ? 12 : 8 }]}
                >
                    <MaterialIcons name="arrow-forward" size={isTablet ? 28 : 24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text, fontSize: isTablet ? 24 : 20 }]}>إضافة أسئلة متعددة</Text>
                <TouchableOpacity
                    onPress={handleBulkTextSubmit}
                    disabled={bulkTextLoading || bulkQuestions.length === 0}
                    style={[styles.saveButton, { opacity: bulkQuestions.length === 0 ? 0.5 : 1 }]}
                >
                    {bulkTextLoading ? <ActivityIndicator color={colors.primary} /> : <Text style={[styles.saveButtonText, { color: colors.primary, fontSize: isTablet ? 18 : 16 }]}>حفظ</Text>}
                </TouchableOpacity>
            </View>

            <ScrollView style={styles.content} contentContainerStyle={{ padding: isTablet ? 24 : 16, paddingBottom: 100 }}>
                <View style={[styles.bulkQuestionsList, { gap: isTablet ? 24 : 20 }]}>
                    {bulkQuestions.map((question, qIndex) => {
                        const isExpanded = expandedQuestionIndex === qIndex;
                        return (
                            <View key={qIndex} style={[styles.bulkQuestionCard, { backgroundColor: colors.surfaceVariant + '20', borderColor: colors.cardBorder, padding: 0, borderRadius: isTablet ? 18 : 16, overflow: 'hidden' }]}>
                                <TouchableOpacity
                                    onPress={() => toggleExpandQuestion(qIndex)}
                                    activeOpacity={0.7}
                                    style={[styles.bulkQuestionHeader, {
                                        marginBottom: 0,
                                        backgroundColor: isExpanded ? colors.primary + '10' : 'transparent',
                                        padding: isTablet ? 20 : 16,
                                        borderBottomWidth: isExpanded ? 1 : 0,
                                        borderBottomColor: colors.cardBorder
                                    }]}
                                >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                        <MaterialIcons name={isExpanded ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={24} color={colors.primary} />
                                        <Text style={[styles.bulkQuestionNumber, { color: colors.text, fontSize: isTablet ? 18 : isSmallPhone ? 14 : 16, flex: 1 }]} numberOfLines={1}>
                                            سؤال {qIndex + 1} {(!isExpanded && question.question_text) ? `- ${question.question_text}` : ''}
                                        </Text>
                                    </View>
                                    {bulkQuestions.length > 1 && (
                                        <TouchableOpacity
                                            onPress={() => removeBulkQuestion(qIndex)}
                                            style={[styles.removeQuestionButton, { backgroundColor: colors.error + '15', width: isTablet ? 40 : isSmallPhone ? 28 : 32, height: isTablet ? 40 : isSmallPhone ? 28 : 32 }]}
                                        >
                                            <MaterialIcons name="delete" size={isTablet ? 22 : isSmallPhone ? 16 : 18} color={colors.error} />
                                        </TouchableOpacity>
                                    )}
                                </TouchableOpacity>

                                {isExpanded && (
                                    <View style={{ padding: isTablet ? 20 : 16 }}>
                                        <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                                            <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>نص السؤال *</Text>
                                            <TextInput
                                                style={[styles.formInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                                                placeholder="أدخل نص السؤال"
                                                placeholderTextColor={colors.secondary}
                                                value={question.question_text}
                                                onChangeText={(text) => updateBulkQuestion(qIndex, 'question_text', text)}
                                                multiline
                                            />
                                        </View>

                                        <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                                            <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>الخيارات *</Text>
                                            {question.options.map((option: any, optIndex: number) => (
                                                <View key={optIndex} style={[styles.optionInputRow, { gap: isTablet ? 10 : 8, marginBottom: isTablet ? 14 : 12 }]}>
                                                    <View style={[styles.optionIndexBadge, { backgroundColor: colors.primary + '15', width: isTablet ? 36 : isSmallPhone ? 28 : 32, height: isTablet ? 36 : isSmallPhone ? 28 : 32 }]}>
                                                        <Text style={[styles.optionIndexBadgeText, { color: colors.primary, fontSize: isTablet ? 16 : isSmallPhone ? 12 : 14 }]}>
                                                            {String.fromCharCode(65 + optIndex)}
                                                        </Text>
                                                    </View>
                                                    <TextInput
                                                        style={[styles.optionInput, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 14 : 12, paddingVertical: isTablet ? 12 : 10, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, borderRadius: isTablet ? 12 : 10 }]}
                                                        placeholder={`الخيار ${String.fromCharCode(65 + optIndex)}`}
                                                        placeholderTextColor={colors.secondary}
                                                        value={option.text_content}
                                                        onChangeText={(text) => updateBulkQuestion(qIndex, `option_${optIndex}`, text)}
                                                    />
                                                    <TouchableOpacity
                                                        style={[styles.correctAnswerButton, { backgroundColor: question.correct_answer_index === optIndex ? colors.success : colors.surfaceVariant + '40', borderColor: question.correct_answer_index === optIndex ? colors.success : colors.cardBorder, width: isTablet ? 40 : isSmallPhone ? 32 : 36, height: isTablet ? 40 : isSmallPhone ? 32 : 36 }]}
                                                        onPress={() => updateBulkQuestion(qIndex, 'correct_answer_index', optIndex)}
                                                    >
                                                        <MaterialIcons
                                                            name={question.correct_answer_index === optIndex ? 'check-circle' : 'radio-button-unchecked'}
                                                            size={isTablet ? 24 : isSmallPhone ? 18 : 20}
                                                            color={question.correct_answer_index === optIndex ? '#FFFFFF' : colors.secondary}
                                                        />
                                                    </TouchableOpacity>
                                                </View>
                                            ))}
                                        </View>

                                        <View style={[styles.formGroup, { marginBottom: isTablet ? 24 : 20 }]}>
                                            <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>التوضيح</Text>
                                            <TextInput
                                                style={[styles.formTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, paddingHorizontal: isTablet ? 20 : 16, paddingVertical: isTablet ? 16 : 12, minHeight: isTablet ? 120 : 100, fontSize: isTablet ? 17 : isSmallPhone ? 14 : 15, borderRadius: isTablet ? 14 : 12 }]}
                                                placeholder="أدخل توضيح الإجابة (اختياري)"
                                                placeholderTextColor={colors.secondary}
                                                value={question.explanation}
                                                onChangeText={(text) => updateBulkQuestion(qIndex, 'explanation', text)}
                                                multiline
                                                numberOfLines={3}
                                            />
                                        </View>

                                        <View style={[styles.formRow, { gap: isTablet ? 16 : 12 }]}>
                                            <View style={[styles.formGroup, { flex: 1 }]}>
                                                <Text style={[styles.formLabel, { color: colors.text, fontSize: isTablet ? 16 : isSmallPhone ? 13 : 14, marginBottom: isTablet ? 10 : 8 }]}>مستوى الصعوبة</Text>
                                                <View style={[styles.difficultyButtons, { gap: isTablet ? 10 : 8 }]}>
                                                    {['easy', 'medium', 'hard'].map((level) => (
                                                        <TouchableOpacity
                                                            key={level}
                                                            style={[
                                                                styles.difficultyButton,
                                                                {
                                                                    backgroundColor: question.difficulty_level === level ? getDifficultyColor(level) : colors.surfaceVariant + '40',
                                                                    borderColor: question.difficulty_level === level ? getDifficultyColor(level) : colors.cardBorder,
                                                                    paddingVertical: isTablet ? 12 : 10,
                                                                    borderRadius: isTablet ? 12 : 10,
                                                                },
                                                            ]}
                                                            onPress={() => updateBulkQuestion(qIndex, 'difficulty_level', level)}
                                                        >
                                                            <Text
                                                                style={[
                                                                    styles.difficultyButtonText,
                                                                    { color: question.difficulty_level === level ? '#FFFFFF' : colors.text, fontSize: isTablet ? 14 : isSmallPhone ? 11 : 13 },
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
                                                    value={question.points?.toString() || '1'}
                                                    onChangeText={(text) => updateBulkQuestion(qIndex, 'points', parseInt(text) || 1)}
                                                    keyboardType="numeric"
                                                />
                                            </View>
                                        </View>
                                    </View>
                                )}
                            </View>
                        );
                    })}
                </View>

                <TouchableOpacity
                    onPress={addBulkQuestion}
                    style={[styles.addQuestionButton, { backgroundColor: colors.primary + '15', borderColor: colors.primary, paddingVertical: isTablet ? 18 : 14, borderRadius: isTablet ? 14 : 12, gap: isTablet ? 10 : 8 }]}
                >
                    <MaterialIcons name="add" size={isTablet ? 24 : isSmallPhone ? 18 : 20} color={colors.primary} />
                    <Text style={[styles.addQuestionButtonText, { color: colors.primary, fontSize: isTablet ? 17 : isSmallPhone ? 13 : 15 }]}>إضافة سؤال</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: 1,
    },
    backButton: {
        borderRadius: 8,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontWeight: 'bold',
        fontFamily: Fonts?.arabicBold,
    },
    saveButton: {
        paddingHorizontal: 12,
    },
    saveButtonText: {
        fontWeight: 'bold',
        fontFamily: Fonts?.arabicBold,
    },
    content: {
        flex: 1,
    },
    bulkQuestionsList: {
        marginBottom: 20,
    },
    bulkQuestionCard: {
        borderWidth: 1.5,
    },
    bulkQuestionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    bulkQuestionNumber: {
        fontWeight: 'bold',
        fontFamily: Fonts?.arabicBold,
    },
    removeQuestionButton: {
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    formGroup: {
        // marginBottom inherited from inline style, but base style here
    },
    formLabel: {
        fontWeight: '600',
        fontFamily: Fonts?.arabicSemiBold,
    },
    formInput: {
        borderWidth: 1.5,
        textAlign: 'right', // Arabic
    },
    formTextArea: {
        borderWidth: 1.5,
        textAlign: 'right', // Arabic
        textAlignVertical: 'top',
    },
    formRow: {
        flexDirection: 'row',
    },
    optionInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    optionIndexBadge: {
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 999,
    },
    optionIndexBadgeText: {
        fontWeight: 'bold',
        fontFamily: Fonts?.arabicBold,
    },
    optionInput: {
        flex: 1,
        borderWidth: 1.5,
    },
    correctAnswerButton: {
        borderRadius: 999,
        borderWidth: 1.5,
        justifyContent: 'center',
        alignItems: 'center',
    },
    difficultyButtons: {
        flexDirection: 'row',
    },
    difficultyButton: {
        flex: 1,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
    },
    difficultyButtonText: {
        fontWeight: '600',
        fontFamily: Fonts?.arabicSemiBold,
    },
    addQuestionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
    },
    addQuestionButtonText: {
        fontWeight: '600',
        fontFamily: Fonts?.arabicSemiBold,
    },
});
