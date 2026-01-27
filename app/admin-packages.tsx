import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    Modal,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// --- Types ---
interface Subject {
    id: number;
    name: string;
}

interface Package {
    id: number;
    name: string;
    image?: string;
    price: string;
    grade_id: number;
    grade_name: string;
    subjects?: Subject[];
    created_at?: string;
}

interface Grade {
    id: number;
    name: string;
}

interface PackagesResponse {
    packages: Package[];
    pagination: {
        total: number;
        limit: number;
        offset: number;
        has_more: boolean;
    };
}

export default function AdminPackagesScreen() {
    const router = useRouter();
    const colorScheme = useColorScheme() ?? 'light';
    const colors = Colors[colorScheme as 'light' | 'dark'];

    // --- State ---
    const [packages, setPackages] = useState<Package[]>([]);
    const [grades, setGrades] = useState<Grade[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    // Modals
    const [createModalVisible, setCreateModalVisible] = useState(false);
    const [editModalVisible, setEditModalVisible] = useState(false);
    const [deleteModalVisible, setDeleteModalVisible] = useState(false);
    const [selectedPackage, setSelectedPackage] = useState<Package | null>(null);

    // Forms
    const [formData, setFormData] = useState({
        name: '',
        price: '',
        grade_id: null as number | null,
        image: null as ImagePicker.ImagePickerAsset | null,
        imagePreview: '',
    });

    const [filterGradeId, setFilterGradeId] = useState<number | null>(null);

    // --- Fetch Data ---
    const fetchPackages = useCallback(async () => {
        try {
            const token = await storage.getItem('token');
            let url = '/api/packages?limit=100'; // Get more for admin
            if (filterGradeId) {
                url += `&grade_id=${filterGradeId}`;
            }

            const response = await baseUrl.get<PackagesResponse>(url, {
                headers: { Authorization: `Bearer ${token}` },
            });
            setPackages(response.data.packages || []);
        } catch (error: any) {
            console.error('Error fetching packages:', error);
            Alert.alert('خطأ', error.response?.data?.message || 'فشل في جلب الباقات');
        }
    }, [filterGradeId]);

    const fetchGrades = useCallback(async () => {
        try {
            const response = await baseUrl.get('/api/users/grades');
            setGrades(response.data.grades || []);
        } catch (error) {
            console.error('Error fetching grades:', error);
        }
    }, []);

    const loadData = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        await Promise.all([fetchPackages(), fetchGrades()]);

        if (isRefresh) setRefreshing(false);
        else setLoading(false);
    }, [fetchPackages, fetchGrades]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // --- Actions ---
    const handleImagePick = async () => {
        try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('تنبيه', 'يجب السماح بالوصول للصور');
                return;
            }

            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                allowsEditing: true,
                quality: 0.8,
            });

            if (!result.canceled && result.assets[0]) {
                setFormData({
                    ...formData,
                    image: result.assets[0],
                    imagePreview: result.assets[0].uri,
                });
            }
        } catch (error) {
            console.error('Error picking image:', error);
        }
    };

    const resetForm = () => {
        setFormData({
            name: '',
            price: '',
            grade_id: null,
            image: null,
            imagePreview: '',
        });
        setSelectedPackage(null);
    };

    const handleCreate = async () => {
        if (!formData.name || !formData.price || !formData.grade_id) {
            Alert.alert('تنبيه', 'يرجى ملء جميع الحقول المطلوبة (الاسم، السعر، الصف)');
            return;
        }

        try {
            setActionLoading(true);
            const token = await storage.getItem('token');
            const data = new FormData();
            data.append('name', formData.name);
            data.append('price', formData.price);
            data.append('grade_id', String(formData.grade_id));

            if (formData.image) {
                // @ts-ignore
                data.append('image', {
                    uri: formData.image.uri,
                    type: formData.image.mimeType || 'image/jpeg',
                    name: formData.image.fileName || 'package-image.jpg',
                });
            }

            await baseUrl.post('/api/packages', data, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data',
                },
            });

            Alert.alert('نجاح', 'تم إنشاء الباقة بنجاح');
            setCreateModalVisible(false);
            resetForm();
            fetchPackages();
        } catch (error: any) {
            console.error('Error creating package:', error);
            Alert.alert('خطأ', error.response?.data?.message || 'فشل في إنشاء الباقة');
        } finally {
            setActionLoading(false);
        }
    };

    const handleUpdate = async () => {
        if (!selectedPackage) return;

        try {
            setActionLoading(true);
            const token = await storage.getItem('token');
            const data = new FormData();

            if (formData.name) data.append('name', formData.name);
            if (formData.price) data.append('price', formData.price);
            if (formData.grade_id) data.append('grade_id', String(formData.grade_id));

            if (formData.image) {
                // @ts-ignore
                data.append('image', {
                    uri: formData.image.uri,
                    type: formData.image.mimeType || 'image/jpeg',
                    name: formData.image.fileName || 'updated-image.jpg',
                });
            }

            await baseUrl.put(`/api/packages/${selectedPackage.id}`, data, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data',
                },
            });

            Alert.alert('نجاح', 'تم تحديث الباقة بنجاح');
            setEditModalVisible(false);
            resetForm();
            fetchPackages();
        } catch (error: any) {
            console.error('Error updating package:', error);
            Alert.alert('خطأ', error.response?.data?.message || 'فشل في تحديث الباقة');
        } finally {
            setActionLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!selectedPackage) return;

        try {
            setActionLoading(true);
            const token = await storage.getItem('token');
            await baseUrl.delete(`/api/packages/${selectedPackage.id}`, {
                headers: { Authorization: `Bearer ${token}` },
            });

            Alert.alert('نجاح', 'تم حذف الباقة بنجاح');
            setDeleteModalVisible(false);
            setSelectedPackage(null);
            fetchPackages();
        } catch (error: any) {
            console.error('Error deleting package:', error);
            Alert.alert('خطأ', error.response?.data?.message || 'فشل في حذف الباقة');
        } finally {
            setActionLoading(false);
        }
    };

    const openEditModal = (pkg: Package) => {
        setSelectedPackage(pkg);
        setFormData({
            name: pkg.name,
            price: pkg.price,
            grade_id: pkg.grade_id,
            image: null,
            imagePreview: pkg.image ? (pkg.image.startsWith('http') ? pkg.image : `http://localhost:8000${pkg.image}`) : '',
        });
        setEditModalVisible(true);
    };

    const openDeleteModal = (pkg: Package) => {
        setSelectedPackage(pkg);
        setDeleteModalVisible(true);
    };

    const getImageUrl = (url?: string) => {
        if (!url) return undefined;
        if (url.startsWith('http')) return url;
        return `http://localhost:8000${url}`; // Adjust if your baseUrl handles this differently
    };

    const numColumns = SCREEN_WIDTH >= 768 ? 3 : SCREEN_WIDTH >= 480 ? 2 : 1;
    const cardWidth = (SCREEN_WIDTH - 32 - 12 * (numColumns - 1)) / numColumns;


    // --- Rendering ---

    if (loading) {
        return (
            <LinearGradient
                colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant] : ['#E3F2FD', '#F8FAFC']}
                style={styles.loadingScreen}
            >
                <SafeAreaView style={styles.loadingContainer} edges={['top']}>
                    <View style={[styles.loadingBlob, styles.loadingBlob1, { backgroundColor: colorScheme === 'dark' ? colors.primary + '15' : 'rgba(59,130,246,0.1)' }]} />
                    <View style={[styles.loadingBlob, styles.loadingBlob2, { backgroundColor: colorScheme === 'dark' ? '#8B5CF6' + '15' : 'rgba(139,92,246,0.1)' }]} />

                    <View style={[styles.loadingCard, { backgroundColor: colors.cardBackground }]}>
                        <MaterialIcons name="inventory-2" size={64} color={colors.primary} />
                        <Text style={[styles.loadingText, { color: colors.text }]}>جاري تحميل الباقات...</Text>
                        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
                    </View>
                </SafeAreaView>
            </LinearGradient>
        )
    }

    const renderPackageCard = (pkg: Package) => (
        <View key={pkg.id} style={[styles.card, { width: cardWidth, backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
            <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => openEditModal(pkg)}
                style={styles.cardTouchable}
            >
                <View style={styles.imageContainer}>
                    {pkg.image ? (
                        <Image source={{ uri: getImageUrl(pkg.image) }} style={styles.cardImage} contentFit="cover" />
                    ) : (
                        <LinearGradient colors={[colors.primary + '40', colors.primary + '10']} style={styles.placeholderImage}>
                            <MaterialIcons name="inventory-2" size={48} color={colors.primary} />
                        </LinearGradient>
                    )}
                    <LinearGradient
                        colors={['transparent', 'rgba(0,0,0,0.7)']}
                        style={styles.imageGradient}
                    />
                    <View style={styles.priceBadge}>
                        <Text style={styles.priceText}>{parseFloat(pkg.price).toFixed(0)} <Text style={{ fontSize: 10 }}>ج.م</Text></Text>
                    </View>
                    <View style={styles.gradeBadge}>
                        <Text style={styles.gradeBadgeText}>{pkg.grade_name}</Text>
                    </View>
                </View>

                <View style={styles.cardContent}>
                    <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>{pkg.name}</Text>

                    <View style={styles.separator} />

                    {pkg.subjects && pkg.subjects.length > 0 ? (
                        <View style={styles.subjectsContainer}>
                            {pkg.subjects.slice(0, 2).map(sub => (
                                <View key={sub.id} style={[styles.subjectTag, { backgroundColor: colors.surfaceVariant }]}>
                                    <Text style={[styles.subjectText, { color: colors.secondary }]} numberOfLines={1}>{sub.name}</Text>
                                </View>
                            ))}
                            {pkg.subjects.length > 2 && (
                                <Text style={[styles.moreSubjects, { color: colors.secondary }]}>+{pkg.subjects.length - 2}</Text>
                            )}
                        </View>
                    ) : (
                        <Text style={[styles.noSubjectsText, { color: colors.secondary }]}>لا توجد مواد مرتبطة</Text>
                    )}

                    <View style={styles.cardActionsContainer}>
                        <TouchableOpacity
                            style={[styles.enterBtn, { backgroundColor: colors.primary }]}
                            onPress={() => router.push(`/package/${pkg.id}` as never)}
                        >
                            <Text style={styles.enterBtnText}>دخول</Text>
                            <MaterialIcons name="arrow-back" size={16} color="white" />
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.iconBtn, { backgroundColor: colors.primary + '15' }]}
                            onPress={(e) => {
                                e.stopPropagation();
                                openEditModal(pkg);
                            }}
                        >
                            <MaterialIcons name="edit" size={18} color={colors.primary} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.iconBtn, { backgroundColor: colors.error + '15' }]}
                            onPress={(e) => {
                                e.stopPropagation();
                                openDeleteModal(pkg);
                            }}
                        >
                            <MaterialIcons name="delete" size={18} color={colors.error} />
                        </TouchableOpacity>
                    </View>
                </View>
            </TouchableOpacity>
        </View>
    );

    return (
        <LinearGradient
            colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#F0F9FF', '#F8FAFC', '#FFFFFF']}
            style={styles.container}
        >
            <SafeAreaView style={styles.safeArea} edges={['top']}>
                {/* Header */}
                <View style={[styles.header, { borderBottomColor: colors.cardBorder }]}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                        <MaterialIcons name="arrow-back" size={24} color={colors.text} />
                    </TouchableOpacity>
                    <View style={styles.headerTitleContainer}>
                        <Text style={[styles.headerTitle, { color: colors.text }]}>إدارة الباقات</Text>
                        <Text style={[styles.headerSubtitle, { color: colors.secondary }]}>التحكم في الباقات الدراسية</Text>
                    </View>
                    <View style={styles.headerRight}>
                        <View style={[styles.countBadge, { backgroundColor: colors.primary + '20' }]}>
                            <Text style={[styles.countText, { color: colors.primary }]}>{packages.length}</Text>
                        </View>
                    </View>
                </View>

                {/* Content */}
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={colors.primary} />}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Filter section could go here if needed */}

                    {packages.length === 0 ? (
                        <View style={[styles.emptyState, { backgroundColor: colors.cardBackground, shadowColor: colors.shadow }]}>
                            <LinearGradient
                                colors={[colors.primary + '10', colors.primary + '05']}
                                style={styles.emptyIconContainer}
                            >
                                <MaterialIcons name="inventory" size={80} color={colors.primary} />
                            </LinearGradient>
                            <Text style={[styles.emptyTitle, { color: colors.text }]}>لا توجد باقات</Text>
                            <Text style={[styles.emptyText, { color: colors.secondary }]}>لم يتم إضافة أي باقات دراسية بعد. اضغط على زر الإضافة للبدء.</Text>
                        </View>
                    ) : (
                        <View style={styles.grid}>
                            {packages.map(renderPackageCard)}
                        </View>
                    )}
                </ScrollView>

                {/* FAB */}
                <TouchableOpacity
                    style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
                    onPress={() => {
                        resetForm();
                        setCreateModalVisible(true);
                    }}
                    activeOpacity={0.8}
                >
                    <LinearGradient
                        colors={[colors.primary, '#2563EB']} // Example gradient
                        style={styles.fabGradient}
                    >
                        <MaterialIcons name="add" size={32} color="white" />
                    </LinearGradient>
                </TouchableOpacity>
            </SafeAreaView>

            {/* Create Modal */}
            <Modal visible={createModalVisible} animationType="slide" transparent={true} onRequestClose={() => setCreateModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                        <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>إضافة باقة جديدة</Text>
                            <TouchableOpacity onPress={() => setCreateModalVisible(false)}>
                                <MaterialIcons name="close" size={24} color={colors.secondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBody}>
                            {/* Image Picker */}
                            <TouchableOpacity onPress={handleImagePick} style={[styles.imagePicker, { backgroundColor: colors.surfaceVariant, borderColor: colors.cardBorder }]}>
                                {formData.imagePreview ? (
                                    <Image source={{ uri: formData.imagePreview }} style={styles.pickedImage} contentFit="cover" />
                                ) : (
                                    <View style={styles.imagePlaceholder}>
                                        <View style={[styles.iconCircle, { backgroundColor: colors.primary + '15' }]}>
                                            <MaterialIcons name="add-photo-alternate" size={32} color={colors.primary} />
                                        </View>
                                        <Text style={[styles.imagePlaceholderText, { color: colors.secondary }]}>اضغط لإضافة صورة للباقة</Text>
                                    </View>
                                )}
                                <View style={[styles.editIconBadge, { backgroundColor: colors.primary }]}>
                                    <MaterialIcons name="edit" size={14} color="white" />
                                </View>
                            </TouchableOpacity>

                            <View style={styles.formGroup}>
                                <Text style={[styles.label, { color: colors.text }]}>اسم الباقة <Text style={{ color: colors.error }}>*</Text></Text>
                                <TextInput
                                    style={[styles.input, { color: colors.text, borderColor: colors.cardBorder, backgroundColor: colors.surface }]}
                                    placeholder="مثال: باقة المراجعة النهائية - تيرم أول"
                                    placeholderTextColor={colors.secondary + '80'}
                                    value={formData.name}
                                    onChangeText={t => setFormData({ ...formData, name: t })}
                                />
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={[styles.label, { color: colors.text }]}>السعر <Text style={{ color: colors.error }}>*</Text></Text>
                                <View style={[styles.priceInputContainer, { borderColor: colors.cardBorder, backgroundColor: colors.surface }]}>
                                    <TextInput
                                        style={[styles.priceInput, { color: colors.text }]}
                                        placeholder="00"
                                        placeholderTextColor={colors.secondary + '80'}
                                        keyboardType="numeric"
                                        value={formData.price}
                                        onChangeText={t => setFormData({ ...formData, price: t })}
                                    />
                                    <Text style={[styles.currencyText, { color: colors.secondary }]}>ج.م</Text>
                                </View>
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={[styles.label, { color: colors.text }]}>الصف الدراسي <Text style={{ color: colors.error }}>*</Text></Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gradesScroll}>
                                    {grades.map(grade => (
                                        <TouchableOpacity
                                            key={grade.id}
                                            style={[
                                                styles.gradeChip,
                                                formData.grade_id === grade.id
                                                    ? { backgroundColor: colors.primary, borderColor: colors.primary }
                                                    : { backgroundColor: colors.surface, borderColor: colors.cardBorder }
                                            ]}
                                            onPress={() => setFormData({ ...formData, grade_id: grade.id })}
                                        >
                                            <Text style={[
                                                styles.gradeChipText,
                                                formData.grade_id === grade.id ? { color: 'white' } : { color: colors.secondary }
                                            ]}>{grade.name}</Text>
                                            {formData.grade_id === grade.id && (
                                                <MaterialIcons name="check" size={16} color="white" style={{ marginLeft: 4 }} />
                                            )}
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>

                            <View style={styles.modalActions}>
                                <TouchableOpacity
                                    style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                                    onPress={handleCreate}
                                    disabled={actionLoading}
                                >
                                    {actionLoading ? <ActivityIndicator color="white" /> : <Text style={styles.modalBtnText}>إنشاء الباقة</Text>}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Edit Modal */}
            <Modal visible={editModalVisible} animationType="slide" transparent={true} onRequestClose={() => setEditModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                        <View style={[styles.modalHeader, { borderBottomColor: colors.cardBorder }]}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>تعديل الباقة</Text>
                            <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                                <MaterialIcons name="close" size={24} color={colors.secondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBody}>
                            <TouchableOpacity onPress={handleImagePick} style={[styles.imagePicker, { backgroundColor: colors.surfaceVariant, borderColor: colors.cardBorder }]}>
                                {formData.imagePreview ? (
                                    <Image source={{ uri: formData.imagePreview }} style={styles.pickedImage} contentFit="cover" />
                                ) : (
                                    <View style={styles.imagePlaceholder}>
                                        <View style={[styles.iconCircle, { backgroundColor: colors.primary + '15' }]}>
                                            <MaterialIcons name="add-photo-alternate" size={32} color={colors.primary} />
                                        </View>
                                        <Text style={[styles.imagePlaceholderText, { color: colors.secondary }]}>تغيير الصورة</Text>
                                    </View>
                                )}
                                <View style={[styles.editIconBadge, { backgroundColor: colors.primary }]}>
                                    <MaterialIcons name="edit" size={14} color="white" />
                                </View>
                            </TouchableOpacity>

                            <View style={styles.formGroup}>
                                <Text style={[styles.label, { color: colors.text }]}>اسم الباقة</Text>
                                <TextInput
                                    style={[styles.input, { color: colors.text, borderColor: colors.cardBorder, backgroundColor: colors.surface }]}
                                    value={formData.name}
                                    onChangeText={t => setFormData({ ...formData, name: t })}
                                />
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={[styles.label, { color: colors.text }]}>السعر</Text>
                                <View style={[styles.priceInputContainer, { borderColor: colors.cardBorder, backgroundColor: colors.surface }]}>
                                    <TextInput
                                        style={[styles.priceInput, { color: colors.text }]}
                                        value={String(formData.price)}
                                        keyboardType="numeric"
                                        onChangeText={t => setFormData({ ...formData, price: t })}
                                    />
                                    <Text style={[styles.currencyText, { color: colors.secondary }]}>ج.م</Text>
                                </View>
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={[styles.label, { color: colors.text }]}>الصف الدراسي</Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gradesScroll}>
                                    {grades.map(grade => (
                                        <TouchableOpacity
                                            key={grade.id}
                                            style={[
                                                styles.gradeChip,
                                                formData.grade_id === grade.id
                                                    ? { backgroundColor: colors.primary, borderColor: colors.primary }
                                                    : { backgroundColor: colors.surface, borderColor: colors.cardBorder }
                                            ]}
                                            onPress={() => setFormData({ ...formData, grade_id: grade.id })}
                                        >
                                            <Text style={[
                                                styles.gradeChipText,
                                                formData.grade_id === grade.id ? { color: 'white' } : { color: colors.secondary }
                                            ]}>{grade.name}</Text>
                                            {formData.grade_id === grade.id && (
                                                <MaterialIcons name="check" size={16} color="white" style={{ marginLeft: 4 }} />
                                            )}
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>

                            <View style={styles.modalActions}>
                                <TouchableOpacity
                                    style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                                    onPress={handleUpdate}
                                    disabled={actionLoading}
                                >
                                    {actionLoading ? <ActivityIndicator color="white" /> : <Text style={styles.modalBtnText}>حفظ التعديلات</Text>}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal visible={deleteModalVisible} transparent={true} animationType="fade" onRequestClose={() => setDeleteModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.alertBox, { backgroundColor: colors.cardBackground }]}>
                        <View style={[styles.alertIconCircle, { backgroundColor: colors.error + '15' }]}>
                            <MaterialIcons name="warning" size={32} color={colors.error} />
                        </View>
                        <Text style={[styles.alertTitle, { color: colors.text }]}>حذف الباقة</Text>
                        <Text style={[styles.alertMsg, { color: colors.secondary }]}>
                            هل أنت متأكد من حذف "{selectedPackage?.name}"؟
                            {'\n'}لا يمكن التراجع عن هذا الإجراء وسيتم حذف جميع البيانات المرتبطة بها.
                        </Text>

                        <View style={styles.alertActions}>
                            <TouchableOpacity
                                style={[styles.alertBtn, styles.deleteActionBtn, { backgroundColor: colors.error }]}
                                onPress={handleDelete}
                                disabled={actionLoading}
                            >
                                {actionLoading ? <ActivityIndicator color="white" size="small" /> : <Text style={styles.alertBtnText}>حذف نهائي</Text>}
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.alertBtn, { backgroundColor: colors.surfaceVariant }]}
                                onPress={() => setDeleteModalVisible(false)}
                            >
                                <Text style={[styles.alertBtnText, { color: colors.text }]}>إلغاء</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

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
    // Loading
    loadingScreen: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingContainer: {
        flex: 1,
        width: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
    },
    loadingBlob: {
        position: 'absolute',
        borderRadius: 999,
    },
    loadingBlob1: {
        width: 200, height: 200, top: '20%', left: -50,
    },
    loadingBlob2: {
        width: 180, height: 180, bottom: '20%', right: -40,
    },
    loadingCard: {
        padding: 40,
        borderRadius: 24,
        alignItems: 'center',
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 5,
    },
    loadingText: {
        marginTop: 16,
        fontFamily: Fonts?.arabicBold,
        fontSize: 16,
    },

    // Header
    header: {
        height: 70,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        borderBottomWidth: 1,
    },
    headerTitleContainer: {
        flex: 1,
        marginHorizontal: 12,
    },
    headerTitle: {
        fontSize: 20,
        fontFamily: Fonts?.arabicBold,
        fontWeight: 'bold',
        textAlign: 'left',
    },
    headerSubtitle: {
        fontSize: 12,
        fontFamily: Fonts?.arabic,
        textAlign: 'left',
    },
    backButton: {
        padding: 8,
        borderRadius: 12,
    },
    headerRight: {
        padding: 4,
    },
    countBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    countText: {
        fontFamily: Fonts?.arabicBold,
        fontSize: 14,
    },

    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 100,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        justifyContent: 'flex-start',
    },

    // Empty State
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 60,
        padding: 40,
        borderRadius: 24,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 2,
    },
    emptyIconContainer: {
        width: 120, height: 120,
        borderRadius: 60,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 24,
    },
    emptyTitle: {
        fontSize: 22,
        fontFamily: Fonts?.arabicBold,
        marginBottom: 8,
    },
    emptyText: {
        fontFamily: Fonts?.arabic,
        fontSize: 16,
        textAlign: 'center',
        lineHeight: 24,
    },

    // Card
    card: {
        borderRadius: 20,
        marginVertical: 6,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
        elevation: 3,
    },
    cardTouchable: {
        flex: 1,
        borderRadius: 20,
        overflow: 'hidden',
    },
    imageContainer: {
        height: 140,
        width: '100%',
        position: 'relative',
    },
    cardImage: {
        width: '100%',
        height: '100%',
    },
    placeholderImage: {
        width: '100%',
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
    },
    imageGradient: {
        ...StyleSheet.absoluteFillObject,
    },
    priceBadge: {
        position: 'absolute',
        bottom: 12,
        right: 12,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        elevation: 2,
    },
    priceText: {
        color: '#10B981',
        fontFamily: Fonts?.arabicBold,
        fontSize: 14,
    },
    gradeBadge: {
        position: 'absolute',
        top: 12,
        left: 12,
        backgroundColor: 'rgba(0,0,0,0.6)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    gradeBadgeText: {
        color: 'white',
        fontSize: 10,
        fontFamily: Fonts?.arabic,
    },

    cardContent: {
        padding: 14,
    },
    cardTitle: {
        fontSize: 16,
        fontFamily: Fonts?.arabicBold,
        marginBottom: 8,
        textAlign: 'right',
        height: 44, // Fixed height for 2 lines
    },
    separator: {
        height: 1,
        backgroundColor: 'rgba(0,0,0,0.05)',
        marginVertical: 8,
    },
    subjectsContainer: {
        flexDirection: 'row-reverse',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 12,
        minHeight: 28,
    },
    subjectTag: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
    },
    noSubjectsText: {
        fontSize: 12,
        fontFamily: Fonts?.arabic,
        fontStyle: 'italic',
        marginBottom: 12,
        minHeight: 28,
    },
    subjectText: {
        fontSize: 11,
        fontFamily: Fonts?.arabic,
    },
    moreSubjects: {
        fontSize: 11,
        alignSelf: 'center',
    },
    cardActionsContainer: {
        marginTop: 12,
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 8,
    },
    enterBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
        borderRadius: 10,
        gap: 6,
        height: 38,
    },
    enterBtnText: {
        color: 'white',
        fontFamily: Fonts?.arabicBold,
        fontSize: 13,
    },
    iconBtn: {
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 10,
    },

    // FAB
    fab: {
        position: 'absolute',
        bottom: 30,
        right: 24,
        width: 60,
        height: 60,
        borderRadius: 30,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 8,
        overflow: 'hidden',
    },
    fabGradient: {
        width: '100%',
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Modal
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'flex-end', // Bottom sheet style
    },
    modalContent: {
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        height: '85%',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -5 },
        shadowOpacity: 0.1,
        shadowRadius: 15,
        elevation: 20,
    },
    modalHeader: {
        flexDirection: 'row-reverse', // RTL title
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
    },
    modalTitle: {
        fontSize: 18,
        fontFamily: Fonts?.arabicBold,
    },
    modalBody: {
        padding: 24,
        paddingBottom: 40,
    },

    imagePicker: {
        height: 180,
        borderRadius: 20,
        overflow: 'hidden',
        marginBottom: 24,
        borderWidth: 1,
        borderStyle: 'dashed',
        position: 'relative',
    },
    pickedImage: {
        width: '100%',
        height: '100%',
    },
    imagePlaceholder: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconCircle: {
        width: 60, height: 60, borderRadius: 30,
        alignItems: 'center', justifyContent: 'center',
        marginBottom: 12,
    },
    imagePlaceholderText: {
        fontFamily: Fonts?.arabicSemiBold,
        fontSize: 14,
    },
    editIconBadge: {
        position: 'absolute',
        bottom: 12, left: 12,
        padding: 8, borderRadius: 20,
        shadowColor: '#000', shadowOpacity: 0.2, elevation: 3,
    },

    formGroup: {
        marginBottom: 20,
    },
    label: {
        marginBottom: 8,
        fontFamily: Fonts?.arabicBold,
        fontSize: 14,
        textAlign: 'right',
    },
    input: {
        borderWidth: 1,
        borderRadius: 14,
        padding: 16,
        textAlign: 'right',
        fontFamily: Fonts?.arabic,
        fontSize: 16,
    },
    priceInputContainer: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 16,
    },
    priceInput: {
        flex: 1,
        paddingVertical: 16,
        textAlign: 'right',
        fontFamily: Fonts?.arabic,
        fontSize: 16,
    },
    currencyText: {
        fontFamily: Fonts?.arabicBold,
        fontSize: 14,
        marginLeft: 8,
    },

    gradesScroll: {
        flexDirection: 'row-reverse',
        paddingVertical: 4,
    },
    gradeChip: {
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 20,
        marginLeft: 10,
        borderWidth: 1,
    },
    gradeChipText: {
        fontFamily: Fonts?.arabicBold,
        fontSize: 14,
    },

    modalActions: {
        marginTop: 20,
    },
    modalBtn: {
        borderRadius: 16,
        paddingVertical: 18,
        alignItems: 'center',
        shadowOpacity: 0.2,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
    },
    modalBtnText: {
        color: 'white',
        fontFamily: Fonts?.arabicBold,
        fontSize: 16,
    },
    closeBtn: {
        padding: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    closeBtnText: {
        fontFamily: Fonts?.arabic,
        fontSize: 15,
    },

    // Alert
    alertBox: {
        width: '85%',
        alignSelf: 'center',
        borderRadius: 24,
        padding: 24,
        alignItems: 'center',
        marginBottom: 'auto',
        marginTop: 'auto', // Centered vertically
        shadowOpacity: 0.15,
        shadowRadius: 20,
        elevation: 8,
    },
    alertIconCircle: {
        width: 70, height: 70, borderRadius: 35,
        alignItems: 'center', justifyContent: 'center',
        marginBottom: 16,
    },
    alertTitle: {
        fontSize: 20,
        fontFamily: Fonts?.arabicBold,
        marginBottom: 10,
    },
    alertMsg: {
        textAlign: 'center',
        marginBottom: 24,
        fontFamily: Fonts?.arabic,
        lineHeight: 24,
        fontSize: 15,
    },
    alertActions: {
        flexDirection: 'row', // Reverse not needed if we place Confirm on left
        gap: 12,
        width: '100%',
    },
    alertBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
    },
    deleteActionBtn: {
        shadowColor: '#EF4444',
        shadowOpacity: 0.2,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    alertBtnText: {
        color: 'white',
        fontFamily: Fonts?.arabicBold,
        fontSize: 14,
    },
});
