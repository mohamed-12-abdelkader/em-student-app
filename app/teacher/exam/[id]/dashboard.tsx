import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/* 
  Response Logic:
  GET /api/exams/:examId/questions
  {
    "questions": [
      {
        "id": 15,
        "exam_id": 101,
        "type": "TEXT",
        "question_text": "...",
        "option_a": "...", ...
        "correct_answer": "A",
        ...
      }
    ]
  }

  POST /api/exams/:examId/questions
  Body:
  {
    "type": "TEXT",
    "questionText": "...",
    "optionA": "...",
    "optionB": "...",
    "optionC": "...",
    "optionD": "...",
    "correctAnswer": "A"
  }
*/

interface Question {
    id: number;
    type: string;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_answer: string;
}

export default function TeacherExamDashboard() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const colorScheme = useColorScheme() ?? 'light';
    const colors = Colors[colorScheme as 'light' | 'dark'];

    const [questions, setQuestions] = useState<Question[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [adding, setAdding] = useState(false);

    // Form State
    const [formVisible, setFormVisible] = useState(false);
    const [questionText, setQuestionText] = useState('');
    const [optionA, setOptionA] = useState('');
    const [optionB, setOptionB] = useState('');
    const [optionC, setOptionC] = useState('');
    const [optionD, setOptionD] = useState('');
    const [correctAnswer, setCorrectAnswer] = useState<'A' | 'B' | 'C' | 'D'>('A');

    const fetchQuestions = useCallback(async () => {
        if (!id) return;
        try {
            const token = await storage.getItem('token');
            const res = await baseUrl.get<{ questions: Question[] }>(`/api/exams/${id}/questions`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            setQuestions(res.data?.questions || []);
        } catch (e: any) {
            console.error('Fetch questions error:', e);
            Alert.alert('خطأ', 'تعذر تحميل الأسئلة');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [id]);

    useEffect(() => {
        fetchQuestions();
    }, [fetchQuestions]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchQuestions();
    };

    const handleAddQuestion = async () => {
        if (!questionText.trim() || !optionA.trim() || !optionB.trim() || !optionC.trim() || !optionD.trim()) {
            Alert.alert('بيانات ناقصة', 'يرجى ملء جميع الحقول');
            return;
        }

        setAdding(true);
        try {
            const token = await storage.getItem('token');
            const payload = {
                type: 'TEXT',
                questionText: questionText.trim(),
                optionA: optionA.trim(),
                optionB: optionB.trim(),
                optionC: optionC.trim(),
                optionD: optionD.trim(),
                correctAnswer,
            };

            await baseUrl.post(`/api/exams/${id}/questions`, payload, {
                headers: { Authorization: `Bearer ${token}` },
            });

            Alert.alert('تم بنجاح', 'تم إضافة السؤال بنجاح');
            setFormVisible(false);
            // Reset form
            setQuestionText('');
            setOptionA('');
            setOptionB('');
            setOptionC('');
            setOptionD('');
            setCorrectAnswer('A');

            fetchQuestions();
        } catch (e: any) {
            console.error('Add question error:', e);
            Alert.alert('خطأ', e?.response?.data?.message || 'حدث خطأ أثناء إضافة السؤال');
        } finally {
            setAdding(false);
        }
    };

    const renderQuestionItem = ({ item, index }: { item: Question; index: number }) => {
        return (
            <View style={[styles.questionCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                <View style={styles.questionHeader}>
                    <View style={[styles.questionBadge, { backgroundColor: colors.primary }]}>
                        <Text style={styles.questionBadgeText}>سؤال {index + 1}</Text>
                    </View>
                    <View style={[styles.typeBadge, { backgroundColor: colors.surfaceVariant }]}>
                        <Text style={[styles.typeBadgeText, { color: colors.secondary }]}>{item.type === 'TEXT' ? 'نصي' : item.type}</Text>
                    </View>
                </View>

                <Text style={[styles.questionText, { color: colors.text }]}>{item.question_text}</Text>

                <View style={styles.optionsGrid}>
                    {[
                        { key: 'A', text: item.option_a },
                        { key: 'B', text: item.option_b },
                        { key: 'C', text: item.option_c },
                        { key: 'D', text: item.option_d },
                    ].map((opt) => {
                        const isCorrect = item.correct_answer === opt.key;
                        return (
                            <View
                                key={opt.key}
                                style={[
                                    styles.optionRow,
                                    isCorrect ? { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' } : { borderColor: colors.cardBorder }
                                ]}
                            >
                                <View style={[
                                    styles.optionLetter,
                                    isCorrect ? { backgroundColor: '#16A34A' } : { backgroundColor: colors.surfaceVariant }
                                ]}>
                                    <Text style={[styles.optionLetterText, isCorrect ? { color: '#FFF' } : { color: colors.secondary }]}>
                                        {opt.key}
                                    </Text>
                                </View>
                                <Text style={[styles.optionText, { color: colors.text, flex: 1 }]}>
                                    {opt.text}
                                </Text>
                                {isCorrect && <MaterialIcons name="check-circle" size={18} color="#16A34A" />}
                            </View>
                        )
                    })}
                </View>
            </View>
        );
    };

    return (
        <LinearGradient colors={colors.backgroundGradient || ['#F8FAFF', '#EEF2FF']} style={{ flex: 1 }}>
            <Stack.Screen options={{ headerShown: false }} />
            <SafeAreaView style={{ flex: 1 }} edges={['top']}>
                {/* Header */}
                <View style={[styles.header, { borderBottomColor: colors.cardBorder, backgroundColor: colors.cardBackground }]}>
                    <View style={{ width: 40 }} />
                    <Text style={[styles.headerTitle, { color: colors.text }]}>لوحة تحكم الامتحان</Text>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                        <MaterialIcons name="arrow-forward" size={24} color={colors.text} />
                    </TouchableOpacity>
                </View>

                <View style={styles.content}>
                    <View style={styles.actionsRow}>
                        <TouchableOpacity
                            style={[styles.addBtn, { backgroundColor: colors.primary }]}
                            onPress={() => setFormVisible(true)}
                        >
                            <MaterialIcons name="add" size={20} color="#FFF" />
                            <Text style={styles.addBtnText}>إضافة سؤال جديد</Text>
                        </TouchableOpacity>
                    </View>

                    {loading ? (
                        <View style={styles.center}>
                            <ActivityIndicator size="large" color={colors.primary} />
                        </View>
                    ) : (
                        <FlatList
                            data={questions}
                            renderItem={renderQuestionItem}
                            keyExtractor={(item) => item.id.toString()}
                            contentContainerStyle={styles.listContent}
                            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
                            ListEmptyComponent={
                                <View style={styles.emptyState}>
                                    <MaterialIcons name="quiz" size={48} color={colors.secondary} />
                                    <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد أسئلة مضافة حتى الآن</Text>
                                </View>
                            }
                        />
                    )}
                </View>

                {/* Add Question Modal */}
                <Modal visible={formVisible} animationType="slide" transparent onRequestClose={() => setFormVisible(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                            <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
                                <Text style={[styles.modalTitle, { color: colors.text }]}>إضافة سؤال جديد</Text>
                                <TouchableOpacity onPress={() => setFormVisible(false)}>
                                    <MaterialIcons name="close" size={24} color={colors.secondary} />
                                </TouchableOpacity>
                            </View>

                            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
                                <Text style={[styles.label, { color: colors.text }]}>نص السؤال</Text>
                                <TextInput
                                    style={[styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text, minHeight: 80 }]}
                                    placeholder="اكتب السؤال هنا..."
                                    placeholderTextColor={colors.secondary}
                                    multiline
                                    textAlign="right"
                                    value={questionText}
                                    onChangeText={setQuestionText}
                                />

                                <Text style={[styles.label, { color: colors.text }]}>الخيارات</Text>
                                <View style={styles.optionsInputs}>
                                    <View style={styles.optionInputRow}>
                                        <View style={[styles.optionBadge, { backgroundColor: colors.surfaceVariant }]}>
                                            <Text style={[styles.optionBadgeText, { color: colors.secondary }]}>A</Text>
                                        </View>
                                        <TextInput
                                            style={[styles.input, { flex: 1, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text }]}
                                            placeholder="الخيار الأول"
                                            placeholderTextColor={colors.secondary}
                                            textAlign="right"
                                            value={optionA}
                                            onChangeText={setOptionA}
                                        />
                                    </View>
                                    <View style={styles.optionInputRow}>
                                        <View style={[styles.optionBadge, { backgroundColor: colors.surfaceVariant }]}>
                                            <Text style={[styles.optionBadgeText, { color: colors.secondary }]}>B</Text>
                                        </View>
                                        <TextInput
                                            style={[styles.input, { flex: 1, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text }]}
                                            placeholder="الخيار الثاني"
                                            placeholderTextColor={colors.secondary}
                                            textAlign="right"
                                            value={optionB}
                                            onChangeText={setOptionB}
                                        />
                                    </View>
                                    <View style={styles.optionInputRow}>
                                        <View style={[styles.optionBadge, { backgroundColor: colors.surfaceVariant }]}>
                                            <Text style={[styles.optionBadgeText, { color: colors.secondary }]}>C</Text>
                                        </View>
                                        <TextInput
                                            style={[styles.input, { flex: 1, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text }]}
                                            placeholder="الخيار الثالث"
                                            placeholderTextColor={colors.secondary}
                                            textAlign="right"
                                            value={optionC}
                                            onChangeText={setOptionC}
                                        />
                                    </View>
                                    <View style={styles.optionInputRow}>
                                        <View style={[styles.optionBadge, { backgroundColor: colors.surfaceVariant }]}>
                                            <Text style={[styles.optionBadgeText, { color: colors.secondary }]}>D</Text>
                                        </View>
                                        <TextInput
                                            style={[styles.input, { flex: 1, backgroundColor: colors.inputBackground, borderColor: colors.inputBorder, color: colors.text }]}
                                            placeholder="الخيار الرابع"
                                            placeholderTextColor={colors.secondary}
                                            textAlign="right"
                                            value={optionD}
                                            onChangeText={setOptionD}
                                        />
                                    </View>
                                </View>

                                <Text style={[styles.label, { color: colors.text }]}>الإجابة الصحيحة</Text>
                                <View style={styles.correctSelectRow}>
                                    {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                                        <TouchableOpacity
                                            key={opt}
                                            style={[
                                                styles.correctOptionBtn,
                                                correctAnswer === opt
                                                    ? { backgroundColor: colors.primary, borderColor: colors.primary }
                                                    : { backgroundColor: colors.surfaceVariant, borderColor: colors.cardBorder }
                                            ]}
                                            onPress={() => setCorrectAnswer(opt)}
                                        >
                                            <Text style={[
                                                styles.correctOptionText,
                                                correctAnswer === opt ? { color: '#FFF' } : { color: colors.text }
                                            ]}>{opt}</Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>

                                <View style={{ height: 20 }} />
                            </ScrollView>

                            <View style={[styles.modalFooter, { borderTopColor: colors.cardBorder }]}>
                                <TouchableOpacity
                                    style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                                    onPress={handleAddQuestion}
                                    disabled={adding}
                                >
                                    {adding ? (
                                        <ActivityIndicator color="#FFF" />
                                    ) : (
                                        <Text style={styles.submitBtnText}>حفظ السؤال</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>

            </SafeAreaView>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    header: {
        height: 56,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        borderBottomWidth: 1,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        fontFamily: 'Cairo_700Bold',
    },
    backBtn: {
        padding: 8,
    },
    content: {
        flex: 1,
    },
    actionsRow: {
        padding: 16,
    },
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
        borderRadius: 8,
        gap: 8,
    },
    addBtnText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: 'bold',
        fontFamily: 'Cairo_700Bold',
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        padding: 16,
        paddingTop: 0,
        gap: 16,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 40,
        gap: 16,
    },
    emptyText: {
        fontSize: 16,
        fontFamily: 'Cairo_500Medium',
    },
    questionCard: {
        padding: 16,
        borderRadius: 12,
        borderWidth: 1,
        gap: 12,
    },
    questionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    questionBadge: {
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 12,
    },
    questionBadgeText: {
        color: '#FFF',
        fontSize: 12,
        fontWeight: 'bold',
        fontFamily: 'Cairo_700Bold',
    },
    typeBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    typeBadgeText: {
        fontSize: 12,
        fontFamily: 'Cairo_500Medium',
    },
    questionText: {
        fontSize: 16,
        fontFamily: 'Cairo_600SemiBold',
        textAlign: 'right',
        lineHeight: 24,
    },
    optionsGrid: {
        gap: 8,
        marginTop: 8,
    },
    optionRow: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        padding: 8,
        borderWidth: 1,
        borderRadius: 8,
        gap: 8,
    },
    optionLetter: {
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    optionLetterText: {
        fontSize: 12,
        fontWeight: 'bold',
        fontFamily: 'Cairo_700Bold',
    },
    optionText: {
        fontSize: 14,
        fontFamily: 'Cairo_500Medium',
        textAlign: 'right',
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        height: '80%',
        paddingBottom: 20,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
        borderBottomWidth: 1,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        fontFamily: 'Cairo_700Bold',
    },
    modalBody: {
        padding: 16,
        flex: 1,
    },
    modalFooter: {
        padding: 16,
        borderTopWidth: 1,
    },
    label: {
        fontSize: 14,
        fontWeight: 'bold',
        fontFamily: 'Cairo_700Bold',
        marginBottom: 8,
        marginTop: 16,
        textAlign: 'right',
    },
    input: {
        borderWidth: 1,
        borderRadius: 8,
        padding: 12,
        fontSize: 16,
        fontFamily: 'Cairo_500Medium',
    },
    optionsInputs: {
        gap: 12,
    },
    optionInputRow: {
        flexDirection: 'row-reverse',
        gap: 8,
        alignItems: 'center',
    },
    optionBadge: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    optionBadgeText: {
        fontSize: 14,
        fontWeight: 'bold',
        fontFamily: 'Cairo_700Bold',
    },
    correctSelectRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12,
    },
    correctOptionBtn: {
        flex: 1,
        height: 48,
        borderRadius: 8,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    correctOptionText: {
        fontSize: 16,
        fontWeight: 'bold',
        fontFamily: 'Cairo_700Bold',
    },
    submitBtn: {
        height: 48,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    submitBtnText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: 'bold',
        fontFamily: 'Cairo_700Bold',
    },
});
