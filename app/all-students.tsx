import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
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

type Student = {
  id: number;
  name: string;
  phone?: string;
  parent_phone?: string;
  grades?: { id: number; name: string }[];
  created_at?: string;
};

export default function AllStudentsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const [students, setStudents] = useState<Student[]>([]);
  const [filteredStudents, setFilteredStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [deviceLoading, setDeviceLoading] = useState(false);

  // Modal states
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [deviceModalVisible, setDeviceModalVisible] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [deviceResult, setDeviceResult] = useState<any>(null);

  const itemsPerPage = 12;

  const fetchStudents = useCallback(async () => {
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.get('/api/student/students-data', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.data?.success) {
        const studentsData = response.data.data.students || [];
        setStudents(studentsData);
        setFilteredStudents(studentsData);
      } else {
        throw new Error('فشل في جلب بيانات الطلاب');
      }
    } catch (error: any) {
      console.error('Error fetching students:', error);
      if (error.response?.status === 401) {
        router.replace('/login');
      } else {
        Alert.alert('خطأ', error.response?.data?.message || 'فشل في جلب بيانات الطلاب');
      }
    }
  }, [router]);

  const loadData = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (mode === 'initial') {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        await fetchStudents();
      } catch (error) {
        console.error('Error loading data:', error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fetchStudents]
  );

  useEffect(() => {
    loadData('initial');
  }, [loadData]);

  useEffect(() => {
    if (searchTerm.trim() === '') {
      setFilteredStudents(students);
    } else {
      const filtered = students.filter((student) => {
        const searchLower = searchTerm.toLowerCase();
        const name = (student.name || '').toLowerCase();
        const phone = (student.phone || '').toLowerCase();
        const parentPhone = (student.parent_phone || '').toLowerCase();
        const grades = student.grades || [];
        const gradeNames = grades.map((g) => g.name || '').join(' ').toLowerCase();

        return (
          name.includes(searchLower) ||
          phone.includes(searchLower) ||
          parentPhone.includes(searchLower) ||
          gradeNames.includes(searchLower)
        );
      });
      setFilteredStudents(filtered);
    }
    setCurrentPage(1);
  }, [searchTerm, students]);

  const onRefresh = useCallback(() => {
    loadData('refresh');
  }, [loadData]);

  const handlePasswordChange = async () => {
    if (!selectedStudent || !newPassword.trim()) {
      Alert.alert('خطأ', 'يرجى إدخال كلمة مرور جديدة');
      return;
    }

    try {
      setPasswordLoading(true);
      const token = await storage.getItem('token');
      await baseUrl.patch(
        `/api/users/students/${selectedStudent.id}/password`,
        { new_password: newPassword },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      Alert.alert('نجح', 'تم تغيير كلمة مرور الطالب بنجاح');
      setPasswordModalVisible(false);
      setNewPassword('');
      setSelectedStudent(null);
    } catch (error: any) {
      console.error('Error changing password:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'فشل في تغيير كلمة المرور');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleAllowDevice = async (student: Student) => {
    if (!student.phone) {
      Alert.alert('خطأ', 'رقم الهاتف غير متوفر للطالب');
      return;
    }

    try {
      setDeviceLoading(true);
      setDeviceResult(null);
      const token = await storage.getItem('token');
      const response = await baseUrl.patch(
        `/api/users/students/allow-device`,
        { phone: student.phone },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.data?.success) {
        setDeviceResult(response.data.data);
        setSelectedStudent(student);
        setDeviceModalVisible(true);
        Alert.alert('نجح', response.data.message || 'تم السماح للطالب باستخدام جهاز آخر');
      } else {
        throw new Error('فشل في السماح بجهاز آخر');
      }
    } catch (error: any) {
      console.error('Error allowing device:', error);
      Alert.alert('خطأ', error.response?.data?.message || 'فشل في السماح بجهاز آخر');
    } finally {
      setDeviceLoading(false);
    }
  };

  const openPasswordModal = (student: Student) => {
    setSelectedStudent(student);
    setNewPassword('');
    setShowPassword(false);
    setPasswordModalVisible(true);
  };

  // Pagination
  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentStudents = filteredStudents.slice(startIndex, endIndex);

  // Calculate grid columns
  const numColumns = SCREEN_WIDTH >= 768 ? 3 : SCREEN_WIDTH >= 480 ? 2 : 1;
  const cardWidth = (SCREEN_WIDTH - 32 - 12 * (numColumns - 1)) / numColumns;

  if (loading) {
    return (
      <LinearGradient
        colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
        style={styles.loadingScreen}
      >
        <SafeAreaView style={styles.loadingContainer} edges={['top']}>
          {/* Animated Background Blobs */}
          <View style={[styles.loadingBlob, styles.loadingBlob1, { backgroundColor: colorScheme === 'dark' ? colors.primary + '15' : 'rgba(59,130,246,0.1)' }]} />
          <View style={[styles.loadingBlob, styles.loadingBlob2, { backgroundColor: colorScheme === 'dark' ? '#8B5CF6' + '15' : 'rgba(139,92,246,0.1)' }]} />
          
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.loadingCard, { borderColor: colors.cardBorder }]}
          >
            <LinearGradient
              colors={[colors.primary + '20', colors.primary + '10']}
              style={styles.loadingIconWrapper}
            >
              <MaterialIcons name="school" size={64} color={colors.primary} />
            </LinearGradient>
            <Text style={[styles.loadingTitle, { color: colors.text }]}>جاري التحميل...</Text>
            <Text style={[styles.loadingSubtitle, { color: colors.secondary }]}>جاري تحميل بيانات الطلاب</Text>
            <View style={styles.loadingSpinnerContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
            <View style={styles.loadingDots}>
              <View style={[styles.loadingDot, { backgroundColor: colors.primary }]} />
              <View style={[styles.loadingDot, { backgroundColor: colors.primary }]} />
              <View style={[styles.loadingDot, { backgroundColor: colors.primary }]} />
            </View>
          </LinearGradient>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={colorScheme === 'dark' ? [colors.surface, colors.surfaceVariant, colors.background] : ['#E3F2FD', '#EDE7F6', '#FFFFFF']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.cardBackground, borderBottomColor: colors.cardBorder }]}>
          <View style={styles.headerContent}>
            <LinearGradient
              colors={[colors.primary + '20', colors.primary + '10']}
              style={styles.headerIconWrapper}
            >
              <MaterialIcons name="people" size={28} color={colors.primary} />
            </LinearGradient>
            <View style={styles.headerTextWrapper}>
              <Text style={[styles.headerTitle, { color: colors.text }]}>جميع الطلاب</Text>
              <Text style={[styles.headerSubtitle, { color: colors.secondary }]}>
                إدارة ومتابعة بيانات الطلاب
              </Text>
            </View>
          </View>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Decorative Blobs */}
          <View style={[styles.blob, styles.blobTop, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(59,130,246,0.08)' }]} />
          <View style={[styles.blob, styles.blobBottom, { backgroundColor: colorScheme === 'dark' ? colors.overlay : 'rgba(168,85,247,0.08)' }]} />

          {/* Search Bar */}
          <View style={[styles.searchContainer, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
            <MaterialIcons name="search" size={20} color={colors.secondary} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="البحث بالاسم أو رقم الهاتف..."
              placeholderTextColor={colors.secondary}
              value={searchTerm}
              onChangeText={setSearchTerm}
            />
            {searchTerm.length > 0 && (
              <TouchableOpacity onPress={() => setSearchTerm('')} style={styles.clearButton}>
                <MaterialIcons name="close" size={18} color={colors.secondary} />
              </TouchableOpacity>
            )}
          </View>

          {/* Statistics */}
          <View style={styles.statsContainer}>
            <LinearGradient
              colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
              style={[styles.statCard, { borderColor: colors.cardBorder }]}
            >
              <LinearGradient
                colors={[colors.primary + '30', colors.primary + '20']}
                style={styles.statIconWrapper}
              >
                <MaterialIcons name="people" size={32} color={colors.primary} />
              </LinearGradient>
              <Text style={[styles.statValue, { color: colors.text }]}>{filteredStudents.length}</Text>
              <Text style={[styles.statLabel, { color: colors.secondary }]}>إجمالي الطلاب</Text>
            </LinearGradient>
            
            <LinearGradient
              colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
              style={[styles.statCard, { borderColor: colors.cardBorder }]}
            >
              <LinearGradient
                colors={['#8B5CF6' + '30', '#8B5CF6' + '20']}
                style={styles.statIconWrapper}
              >
                <MaterialIcons name="school" size={32} color="#8B5CF6" />
              </LinearGradient>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {new Set(filteredStudents.flatMap(s => s.grades?.map(g => g.id) || [])).size}
              </Text>
              <Text style={[styles.statLabel, { color: colors.secondary }]}>الصفوف الدراسية</Text>
            </LinearGradient>
          </View>

          {/* Students Grid */}
          {currentStudents.length === 0 ? (
            <View style={styles.emptyContainer}>
              <LinearGradient
                colors={[colors.primary + '20', colors.primary + '10']}
                style={styles.emptyIconWrapper}
              >
                <MaterialIcons name="people-outline" size={64} color={colors.primary} />
              </LinearGradient>
              <Text style={[styles.emptyText, { color: colors.text }]}>
                {searchTerm ? 'لا توجد نتائج للبحث' : 'لا يوجد طلاب حالياً'}
              </Text>
              <Text style={[styles.emptySubtext, { color: colors.secondary }]}>
                {searchTerm ? 'جرب البحث بكلمات مختلفة' : 'لم يتم العثور على أي طلاب مسجلين'}
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.studentsGrid}>
                {currentStudents.map((student) => (
                  <View
                    key={student.id}
                    style={[
                      styles.studentCard,
                      {
                        width: cardWidth,
                        backgroundColor: colors.cardBackground,
                        borderColor: colors.cardBorder,
                      },
                    ]}
                  >
                    <LinearGradient
                      colors={colorScheme === 'dark' ? ['transparent', 'transparent'] : ['rgba(59,130,246,0.03)', 'rgba(139,92,246,0.03)']}
                      style={styles.studentCardGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    />
                    
                    {/* Student Avatar */}
                    <View style={styles.studentAvatarContainer}>
                      <LinearGradient
                        colors={[colors.primary + '30', colors.primary + '20']}
                        style={styles.studentAvatarPlaceholder}
                      >
                        <MaterialIcons name="person" size={40} color={colors.primary} />
                      </LinearGradient>
                    </View>

                    {/* Student Info */}
                    <View style={styles.studentInfo}>
                      <Text style={[styles.studentName, { color: colors.text }]} numberOfLines={1}>
                        {student.name || 'غير محدد'}
                      </Text>
                      <Text style={[styles.studentId, { color: colors.secondary }]}>ID: {student.id}</Text>
                    </View>

                    {/* Student Details */}
                    <View style={styles.studentDetails}>
                      {student.phone && (
                        <View style={[styles.detailRow, styles.detailRowContainer]}>
                          <View style={[styles.detailIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                            <MaterialIcons name="phone" size={14} color={colors.primary} />
                          </View>
                          <Text style={[styles.detailText, { color: colors.text }]} numberOfLines={1}>
                            {student.phone}
                          </Text>
                        </View>
                      )}
                      {student.parent_phone && (
                        <View style={[styles.detailRow, styles.detailRowContainer]}>
                          <View style={[styles.detailIconWrapper, { backgroundColor: colors.success + '15' }]}>
                            <MaterialIcons name="person" size={14} color={colors.success} />
                          </View>
                          <Text style={[styles.detailText, { color: colors.text }]} numberOfLines={1}>
                            {student.parent_phone}
                          </Text>
                        </View>
                      )}
                      {student.grades && student.grades.length > 0 && (
                        <View style={[styles.detailRow, styles.detailRowContainer]}>
                          <View style={[styles.detailIconWrapper, { backgroundColor: '#8B5CF6' + '15' }]}>
                            <MaterialIcons name="school" size={14} color="#8B5CF6" />
                          </View>
                          <Text style={[styles.detailText, { color: colors.text }]} numberOfLines={2}>
                            {student.grades.map((g) => g.name).join(', ')}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionButtons}>
                      <LinearGradient
                        colors={[colors.primary + '20', colors.primary + '10']}
                        style={[styles.actionButton, { borderColor: colors.primary }]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                      >
                        <TouchableOpacity
                          style={styles.actionButtonContent}
                          onPress={() => openPasswordModal(student)}
                        >
                          <MaterialIcons name="lock" size={16} color={colors.primary} />
                          <Text style={[styles.actionButtonText, { color: colors.primary }]}>كلمة المرور</Text>
                        </TouchableOpacity>
                      </LinearGradient>
                      <LinearGradient
                        colors={[colors.success + '20', colors.success + '10']}
                        style={[styles.actionButton, { borderColor: colors.success }]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                      >
                        <TouchableOpacity
                          style={styles.actionButtonContent}
                          onPress={() => handleAllowDevice(student)}
                          disabled={deviceLoading}
                        >
                          <MaterialIcons name="devices" size={16} color={colors.success} />
                          <Text style={[styles.actionButtonText, { color: colors.success }]}>جهاز آخر</Text>
                        </TouchableOpacity>
                      </LinearGradient>
                    </View>
                  </View>
                ))}
              </View>

              {/* Pagination */}
              {totalPages > 1 && (
                <View style={[styles.paginationContainer, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                  <Text style={[styles.paginationText, { color: colors.secondary }]}>
                    {startIndex + 1} - {Math.min(endIndex, filteredStudents.length)} من {filteredStudents.length}
                  </Text>
                  <View style={styles.paginationButtons}>
                    <TouchableOpacity
                      style={[styles.paginationButton, { backgroundColor: currentPage === 1 ? colors.surfaceVariant : colors.primary }]}
                      onPress={() => setCurrentPage(currentPage - 1)}
                      disabled={currentPage === 1}
                    >
                      <MaterialIcons
                        name="chevron-right"
                        size={20}
                        color={currentPage === 1 ? colors.secondary : '#FFFFFF'}
                      />
                    </TouchableOpacity>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum;
                      if (totalPages <= 5) {
                        pageNum = i + 1;
                      } else if (currentPage <= 3) {
                        pageNum = i + 1;
                      } else if (currentPage >= totalPages - 2) {
                        pageNum = totalPages - 4 + i;
                      } else {
                        pageNum = currentPage - 2 + i;
                      }
                      return (
                        <TouchableOpacity
                          key={pageNum}
                          style={[
                            styles.paginationButton,
                            {
                              backgroundColor: currentPage === pageNum ? colors.primary : colors.surfaceVariant,
                            },
                          ]}
                          onPress={() => setCurrentPage(pageNum)}
                        >
                          <Text
                            style={[
                              styles.paginationButtonText,
                              { color: currentPage === pageNum ? '#FFFFFF' : colors.text },
                            ]}
                          >
                            {pageNum}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    <TouchableOpacity
                      style={[styles.paginationButton, { backgroundColor: currentPage === totalPages ? colors.surfaceVariant : colors.primary }]}
                      onPress={() => setCurrentPage(currentPage + 1)}
                      disabled={currentPage === totalPages}
                    >
                      <MaterialIcons
                        name="chevron-left"
                        size={20}
                        color={currentPage === totalPages ? colors.secondary : '#FFFFFF'}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Password Change Modal */}
      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPasswordModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalIconWrapper, { backgroundColor: colors.primary + '20' }]}>
              <MaterialIcons name="lock" size={32} color={colors.primary} />
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>تعديل كلمة مرور الطالب</Text>
            {selectedStudent && (
              <View style={[styles.modalStudentInfo, { backgroundColor: colors.primary + '10' }]}>
                <Text style={[styles.modalStudentName, { color: colors.text }]}>{selectedStudent.name}</Text>
                <Text style={[styles.modalStudentId, { color: colors.secondary }]}>ID: {selectedStudent.id}</Text>
              </View>
            )}
            <View style={[styles.modalInputContainer, { borderColor: colors.cardBorder }]}>
              <MaterialIcons name="lock-outline" size={20} color={colors.secondary} style={styles.modalInputIcon} />
              <TextInput
                style={[styles.modalInput, { color: colors.text }]}
                placeholder="أدخل كلمة المرور الجديدة"
                placeholderTextColor={colors.secondary}
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <MaterialIcons
                  name={showPassword ? 'visibility-off' : 'visibility'}
                  size={20}
                  color={colors.secondary}
                />
              </TouchableOpacity>
            </View>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.surfaceVariant }]}
                onPress={() => {
                  setPasswordModalVisible(false);
                  setSelectedStudent(null);
                  setNewPassword('');
                }}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.primary }]}
                onPress={handlePasswordChange}
                disabled={passwordLoading}
              >
                {passwordLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalButtonTextPrimary}>تغيير</Text>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Device Allow Modal */}
      <Modal
        visible={deviceModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setDeviceModalVisible(false);
          setDeviceResult(null);
          setSelectedStudent(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={colorScheme === 'dark' ? [colors.cardBackground, colors.surface] : ['#FFFFFF', '#F8FAFC']}
            style={[styles.modalContent, { borderColor: colors.cardBorder }]}
          >
            <View style={[styles.modalIconWrapper, { backgroundColor: colors.success + '20' }]}>
              <MaterialIcons name="check-circle" size={32} color={colors.success} />
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>تم السماح بجهاز آخر</Text>
            {deviceResult && selectedStudent && (
              <View style={[styles.modalStudentInfo, { backgroundColor: colors.success + '10' }]}>
                <Text style={[styles.modalStudentName, { color: colors.text }]}>
                  {deviceResult.student_name || selectedStudent.name}
                </Text>
                <Text style={[styles.modalStudentId, { color: colors.secondary }]}>
                  ID: {deviceResult.student_id || selectedStudent.id}
                </Text>
                {deviceResult.student_phone && (
                  <Text style={[styles.modalStudentPhone, { color: colors.text }]}>
                    {deviceResult.student_phone}
                  </Text>
                )}
              </View>
            )}
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.success }]}
              onPress={() => {
                setDeviceModalVisible(false);
                setDeviceResult(null);
                setSelectedStudent(null);
              }}
            >
              <Text style={styles.modalButtonTextPrimary}>تم</Text>
            </TouchableOpacity>
          </LinearGradient>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingScreen: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingCard: {
    borderRadius: 28,
    borderWidth: 1.5,
    padding: 48,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 12,
    overflow: 'hidden',
  },
  loadingIconWrapper: {
    width: 112,
    height: 112,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  loadingTitle: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  loadingSubtitle: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 32,
    textAlign: 'center',
    opacity: 0.8,
  },
  loadingSpinnerContainer: {
    marginBottom: 20,
  },
  loadingDots: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  loadingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    opacity: 0.6,
  },
  loadingBlob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.4,
  },
  loadingBlob1: {
    width: 300,
    height: 300,
    top: -100,
    right: -100,
  },
  loadingBlob2: {
    width: 250,
    height: 250,
    bottom: -80,
    left: -80,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderBottomWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerIconWrapper: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  headerTextWrapper: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 32,
    position: 'relative',
  },
  blob: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    opacity: 0.6,
  },
  blobTop: {
    top: -50,
    right: -50,
  },
  blobBottom: {
    bottom: -50,
    left: -50,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1.5,
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
  },
  clearButton: {
    padding: 4,
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
    justifyContent: 'flex-start',
  },
  statCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
    minWidth: 140,
    flex: 1,
    maxWidth: '48%',
  },
  statIconWrapper: {
    width: 68,
    height: 68,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  statValue: {
    fontSize: 34,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  statLabel: {
    fontSize: 15.5,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 4,
    opacity: 0.85,
  },
  studentsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    justifyContent: 'flex-start',
    marginBottom: 24,
  },
  studentCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 4,
    minHeight: 280,
  },
  studentCardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 24,
  },
  studentAvatarContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  studentAvatarPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  studentInfo: {
    alignItems: 'center',
    marginBottom: 12,
  },
  studentName: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  studentId: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.7,
    fontWeight: '500',
  },
  studentDetails: {
    gap: 6,
    marginBottom: 14,
    width: '100%',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailRowContainer: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  detailIconWrapper: {
    width: 24,
    height: 24,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailText: {
    fontSize: 12.5,
    fontFamily: Fonts?.arabic || undefined,
    flex: 1,
    fontWeight: '500',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  actionButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
  },
  actionButtonText: {
    fontSize: 12.5,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    letterSpacing: 0.2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 100,
    gap: 20,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    opacity: 0.8,
    letterSpacing: 0.3,
  },
  emptySubtext: {
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
    opacity: 0.65,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  emptyIconWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  paginationContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderRadius: 18,
    borderWidth: 1.5,
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  paginationText: {
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  paginationButtons: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  paginationButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  paginationButtonText: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    borderRadius: 28,
    borderWidth: 1.5,
    padding: 32,
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 12,
  },
  modalIconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 20,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  modalStudentInfo: {
    width: '100%',
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    alignItems: 'center',
  },
  modalStudentName: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts?.arabicBold || undefined,
    marginBottom: 4,
  },
  modalStudentId: {
    fontSize: 12,
    fontFamily: Fonts?.arabic || undefined,
  },
  modalStudentPhone: {
    fontSize: 14,
    fontFamily: Fonts?.arabic || undefined,
    marginTop: 4,
  },
  modalInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 14,
    width: '100%',
    marginBottom: 20,
    gap: 12,
  },
  modalInputIcon: {
    marginRight: 4,
  },
  modalInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: Fonts?.arabic || undefined,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  modalButtonText: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  modalButtonTextPrimary: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    color: '#FFFFFF',
  },
});

