import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import baseUrl from '@/services/api';
import storage from '@/utils/storage';

export const options = {
  headerShown: false,
};

// API Interfaces
interface ApiVideo {
  id: number;
  name: string;
  url: string;
}

interface ApiLecture {
  id: number;
  title: string;
  videos: ApiVideo[];
}

interface ApiCode {
  id: number;
  code: string;
  is_used: boolean;
  created_at: string;
  used_at: string | null;
  used_by_name: string | null;
  used_by_phone: string | null;
}

interface ApiStudent {
  id: number;
  name: string;
  email: string;
  phone: string;
  enrolled_at: string;
  enrollment_type: string;
}

interface ApiSchedule {
  id: number;
  day_of_week: number;
  start_time: string;
  duration_minutes: number;
}

// Update ApiTeacher interface
interface ApiTeacher {
  id: number;
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  avatar?: string;
  description?: string;
}

interface ApiGroup {
  id: number;
  name: string;
  max_students: number;
  student_count: number;
  teacher_id?: number | null;
  teacher?: ApiTeacher;
  schedules?: ApiSchedule[];
}

interface ApiCourse {
  id: number;
  title: string;
  description: string;
  price: number;
  category: string;
  image?: string;
  created_by: number;
  lectures: ApiLecture[];
}

interface ApiResponse {
  success: boolean;
  course: ApiCourse;
}

// Mock Data
const mockLiveSessions = [
  { id: 1, title: 'مراجعة عامة على الوحدة الأولى', date: '2025-02-10', time: '10:00 PM', status: 'upcoming' },
  { id: 2, title: 'حل أسئلة الامتحانات السابقة', date: '2025-02-15', time: '08:00 PM', status: 'upcoming' },
  { id: 3, title: 'مناقشة مفتوحة مع الطلاب', date: '2025-02-20', time: '09:00 PM', status: 'upcoming' },
];

const mockAssignments = [
  { id: 1, title: 'واجب الوحدة الأولى', deadline: '2025-02-12', status: 'pending' },
  { id: 2, title: 'تدريبات على الجرامر', deadline: '2025-02-18', status: 'completed' },
  { id: 3, title: 'اختبار قصير لمستوى الطالب', deadline: '2025-02-25', status: 'pending' },
];

export default function GeneralCourseDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];

  const courseId = useMemo(() => {
    if (!id) return null;
    return Array.isArray(id) ? parseInt(id[0]) : parseInt(id);
  }, [id]);

  const [course, setCourse] = useState<ApiCourse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedLectures, setExpandedLectures] = useState<Record<number, boolean>>({});

  // Tab State
  const [activeTab, setActiveTab] = useState<'live' | 'lectures' | 'assignments'>('lectures');

  // Admin Dashboard State
  const [adminDashboardVisible, setAdminDashboardVisible] = useState(false);
  const [adminDashboardTab, setAdminDashboardTab] = useState<'codes' | 'students' | 'groups'>('codes');
  const [students, setStudents] = useState<ApiStudent[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);

  // Groups State
  const [groups, setGroups] = useState<ApiGroup[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [waitlist, setWaitlist] = useState<ApiStudent[]>([]);
  const [createGroupModalVisible, setCreateGroupModalVisible] = useState(false);
  const [groupForm, setGroupForm] = useState({ name: '', max_students: '' });
  const [groupLoading, setGroupLoading] = useState(false);
  const [waitlistExpanded, setWaitlistExpanded] = useState(false);

  // Schedules & Teacher State
  const [teachers, setTeachers] = useState<ApiTeacher[]>([]);
  const [scheduleForm, setScheduleForm] = useState({
    day_of_week: 0,
    start_time: '',
    duration_minutes: 90
  });
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [assignTeacherLoading, setAssignTeacherLoading] = useState(false);
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [teacherSelectionModalVisible, setTeacherSelectionModalVisible] = useState(false);

  // Assign Students State
  const [selectedWaitlistIds, setSelectedWaitlistIds] = useState<number[]>([]);
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  // Duplicate state was here, removing it.
  const [assignLoading, setAssignLoading] = useState(false);

  // Group Details State
  const [activeGroup, setActiveGroup] = useState<ApiGroup | null>(null);
  const [groupStudents, setGroupStudents] = useState<ApiStudent[]>([]);
  const [groupDetailsVisible, setGroupDetailsVisible] = useState(false);
  const [groupDetailsLoading, setGroupDetailsLoading] = useState(false);
  const [removingStudentId, setRemovingStudentId] = useState<number | null>(null);





  // Codes State
  const [codes, setCodes] = useState<ApiCode[]>([]);
  const [codesLoading, setCodesLoading] = useState(false);
  const [creatingCodes, setCreatingCodes] = useState(false);
  const [createCodesModalVisible, setCreateCodesModalVisible] = useState(false);
  const [codesCount, setCodesCount] = useState('50');

  // Add Lecture State
  const [isAdmin, setIsAdmin] = useState(false);
  const [addLectureModalVisible, setAddLectureModalVisible] = useState(false);
  const [lectureForm, setLectureForm] = useState({ title: '', description: '' });
  const [lectureLoading, setLectureLoading] = useState(false);
  // Add Video State
  const [addVideoModalVisible, setAddVideoModalVisible] = useState(false);
  const [selectedLectureId, setSelectedLectureId] = useState<number | null>(null);
  const [videoForm, setVideoForm] = useState({ name: '', url: '' });
  const [videoLoading, setVideoLoading] = useState(false);

  // Edit Lecture State
  const [editLectureModalVisible, setEditLectureModalVisible] = useState(false);
  const [editingLectureId, setEditingLectureId] = useState<number | null>(null);
  const [editLectureForm, setEditLectureForm] = useState({ title: '', description: '' });
  const [editLectureLoading, setEditLectureLoading] = useState(false);

  // Custom Alert State
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertConfig, setAlertConfig] = useState({
    title: '',
    message: '',
    type: 'success' as 'success' | 'error' | 'confirm',
    onConfirm: () => { },
    onCancel: () => { },
  });

  const showAlert = (title: string, message: string, type: 'success' | 'error' | 'confirm' = 'success', onConfirm = () => { }, onCancel = () => { }) => {
    setAlertConfig({ title, message, type, onConfirm, onCancel });
    setAlertVisible(true);
  };

  // Codes Functions
  const fetchCodes = async () => {
    if (!courseId) return;
    try {
      setCodesLoading(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.get(`/api/general-courses/${courseId}/codes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.data.success) {
        setCodes(response.data.codes);
      }
    } catch (err) {
      console.log('Fetch codes error:', err);
      showAlert('خطأ', 'فشل في تحميل الأكواد', 'error');
    } finally {
      setCodesLoading(false);
    }
  };

  const fetchStudents = async () => {
    if (!courseId) return;
    try {
      setStudentsLoading(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.get(`/api/general-courses/${courseId}/waitlist`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.data.success) {
        setStudents(response.data.students);
      }
    } catch (err) {
      console.log('Fetch students error:', err);
      showAlert('خطأ', 'فشل في تحميل الطلاب', 'error');
    } finally {
      setStudentsLoading(false);
    }
  };

  const fetchGroups = async () => {
    if (!courseId) return;
    try {
      setGroupsLoading(true);
      const token = await storage.getItem('token');
      const response = await baseUrl.get(`/api/general-courses/${courseId}/groups`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const waitlistResponse = await baseUrl.get(`/api/general-courses/${courseId}/waitlist`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.data.success) {
        setGroups(response.data.groups || []);
      }
      if (waitlistResponse.data.success) {
        setWaitlist(waitlistResponse.data.students || []);
      }
    } catch (err) {
      console.log('Fetch groups error:', err);
      showAlert('خطأ', 'فشل في تحميل المجموعات', 'error');
    } finally {
      setGroupsLoading(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupForm.name) {
      showAlert('خطأ', 'يرجى إدخال اسم المجموعة', 'error');
      return;
    }
    setGroupLoading(true);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.post(`/api/general-courses/${courseId}/groups`, {
        name: groupForm.name,
        max_students: parseInt(groupForm.max_students) || 0
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        showAlert('نجاح', 'تم إنشاء المجموعة بنجاح', 'success');
        setCreateGroupModalVisible(false);
        setGroupForm({ name: '', max_students: '' });
        fetchGroups();
      } else {
        showAlert('خطأ', 'فشل في إنشاء المجموعة', 'error');
      }
    } catch (err: any) {
      showAlert('خطأ', err?.response?.data?.message || 'فشل في إنشاء المجموعة', 'error');
    } finally {
      setGroupLoading(false);
    }
  };

  const handleDeleteGroup = (groupId: number) => {
    showAlert(
      'حذف المجموعة',
      'هل أنت متأكد من حذف هذه المجموعة؟ سيتم إعادة الطلاب لقائمة الانتظار.',
      'confirm',
      async () => {
        try {
          const token = await storage.getItem('token');
          const response = await baseUrl.delete(`/api/general-courses/groups/${groupId}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (response.data.success) {
            showAlert('نجاح', 'تم حذف المجموعة بنجاح', 'success');
            fetchGroups();
          }
        } catch (err) {
          showAlert('خطأ', 'فشل في حذف المجموعات', 'error');
        }
      }
    );
  };

  const handleAssignStudentsSubmit = async (groupId: number) => {
    if (selectedWaitlistIds.length === 0) return;
    setAssignLoading(true);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.post(`/api/general-courses/groups/${groupId}/assign`, {
        studentIds: selectedWaitlistIds
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        showAlert('نجاح', 'تم إضافة الطلاب للمجموعة بنجاح', 'success');
        setAssignModalVisible(false);
        setSelectedWaitlistIds([]);
        fetchGroups(); // Refresh groups and waitlist
      } else {
        showAlert('خطأ', 'فشل في إضافة الطلاب', 'error');
      }
    } catch (err: any) {
      showAlert('خطأ', err?.response?.data?.message || 'فشل في إضافة الطلاب', 'error');
    } finally {
      setAssignLoading(false);
    }
  };

  const toggleWaitlistSelection = (studentId: number) => {
    setSelectedWaitlistIds(prev =>
      prev.includes(studentId)
        ? prev.filter(id => id !== studentId)
        : [...prev, studentId]
    );
  };

  const fetchTeachers = async () => {
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.get('/api/users/teachers', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.data.teachers) {
        setTeachers(response.data.teachers);
      }
    } catch (err) {
      console.log('Fetch teachers error:', err);
    }
  };

  const fetchGroupDetails = async (groupId: number) => {
    setGroupDetailsLoading(true);
    try {
      const token = await storage.getItem('token');
      // Fetch Students
      const studentsDetails = await baseUrl.get(`/api/general-courses/groups/${groupId}/students`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      // Fetch Group Info (re-fetch to get schedules/teacher)
      const groupInfo = await baseUrl.get(`/api/general-courses/groups/${groupId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (studentsDetails.data.success) {
        setGroupStudents(studentsDetails.data.students);
      }
      if (groupInfo.data.success) {
        setActiveGroup({ ...groupInfo.data.group });
      }

    } catch (err) {
      console.log('Fetch group details error:', err);
      showAlert('خطأ', 'فشل في تحميل تفاصيل المجموعة', 'error');
    } finally {
      setGroupDetailsLoading(false);
    }
  };

  const openGroupDetails = (group: ApiGroup) => {
    setActiveGroup(group);
    setGroupDetailsVisible(true);
    fetchGroupDetails(group.id);
    fetchTeachers();
  };

  const handleAssignTeacher = async (teacherId: number) => {
    if (!activeGroup) return;
    setAssignTeacherLoading(true);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.put(`/api/general-courses/groups/${activeGroup.id}`, {
        teacher_id: teacherId
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setActiveGroup(prev => prev ? ({ ...prev, teacher_id: teacherId, teacher: teachers.find(t => t.id === teacherId) }) : null);
        showAlert('نجاح', 'تم تعيين المدرس بنجاح', 'success');
      }
    } catch (err) {
      showAlert('خطأ', 'فشل في تعيين المدرس', 'error');
    } finally {
      setAssignTeacherLoading(false);
    }
  };

  const handleAddSchedule = async () => {
    if (!activeGroup) return;
    if (!scheduleForm.start_time) {
      showAlert('خطأ', 'يرجى إدخال وقت البدء', 'error');
      return;
    }
    setScheduleLoading(true);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.post(`/api/general-courses/groups/${activeGroup.id}/schedules`, {
        schedules: [scheduleForm]
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        showAlert('نجاح', 'تم إضافة المواعيد بنجاح', 'success');
        setShowScheduleForm(false);
        fetchGroupDetails(activeGroup.id);
      }
    } catch (err: any) {
      showAlert('خطأ', err?.response?.data?.message || 'فشل في إضافة المواعيد', 'error');
    } finally {
      setScheduleLoading(false);
    }
  };

  const handleDeleteSchedule = async (scheduleId: number) => {
    if (!activeGroup) return;
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.delete(`/api/general-courses/schedules/${scheduleId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.data.success) {
        setActiveGroup(prev => {
          if (!prev) return null;
          return {
            ...prev,
            schedules: prev.schedules?.filter(s => s.id !== scheduleId)
          }
        })
      }
    } catch (err) {
      showAlert('خطأ', 'فشل في حذف الموعد', 'error');
    }
  };

  const handleRemoveStudentFromGroup = async (studentId: number) => {
    if (!activeGroup) return;
    setRemovingStudentId(studentId);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.post(`/api/general-courses/groups/${activeGroup.id}/remove`, {
        studentIds: [studentId]
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setGroupStudents(prev => prev.filter(s => s.id !== studentId));
        // Update group count locally
        setGroups(prev => prev.map(g => g.id === activeGroup.id ? { ...g, student_count: g.student_count - 1 } : g));
        // Also refresh waitlist as student goes back there
        fetchGroups();
      } else {
        showAlert('خطأ', 'فشل في إزالة الطالب', 'error');
      }
    } catch (err: any) {
      showAlert('خطأ', err?.response?.data?.message || 'فشل في إزالة الطالب', 'error');
    } finally {
      setRemovingStudentId(null);
    }
  };

  const handleCreateCodesSubmit = async () => {
    const count = parseInt(codesCount);
    if (isNaN(count) || count <= 0) {
      showAlert('خطأ', 'يرجى إدخال عدد صحيح أكبر من 0', 'error');
      return;
    }

    setCreatingCodes(true);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.post(`/api/general-courses/${courseId}/codes`, {
        count: count
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        showAlert('نجاح', `تم إنشاء ${count} كود بنجاح`, 'success');
        setCreateCodesModalVisible(false);
        fetchCodes();
      } else {
        showAlert('خطأ', 'فشل في إنشاء الأكواد', 'error');
      }
    } catch (err: any) {
      showAlert('خطأ', err?.response?.data?.message || 'فشل في إنشاء الأكواد', 'error');
    } finally {
      setCreatingCodes(false);
    }
  };

  const openCreateCodesModal = () => {
    setCodesCount('50');
    setCreateCodesModalVisible(true);
  };

  // Delete Lecture
  const handleDeleteLecture = (lectureId: number) => {
    showAlert(
      'حذف المحاضرة',
      'هل أنت متأكد من حذف هذه المحاضرة؟ سيتم حذف جميع الفيديوهات المرتبطة بها.',
      'confirm',
      async () => {
        try {
          setLoading(true);
          const token = await storage.getItem('token');
          const response = await baseUrl.delete(`/api/general-course-lectures/${lectureId}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (response.data.success) {
            showAlert('نجاح', 'تم حذف المحاضرة بنجاح', 'success');
            fetchCourseDetails();
          } else {
            showAlert('خطأ', 'فشل في حذف المحاضرة', 'error');
          }
        } catch (err: any) {
          showAlert('خطأ', err?.response?.data?.message || 'حدث خطأ أثناء الحذف', 'error');
        } finally {
          setLoading(false);
        }
      }
    );
  };

  // Edit Lecture Functions
  const openEditLectureModal = (lecture: ApiLecture) => {
    setEditingLectureId(lecture.id);
    setEditLectureForm({ title: lecture.title, description: '' });
    setEditLectureModalVisible(true);
  };

  const handleEditLectureSubmit = async () => {
    if (!editingLectureId || !editLectureForm.title) return;
    setEditLectureLoading(true);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.put(`/api/general-course-lectures/${editingLectureId}`, {
        title: editLectureForm.title,
        description: editLectureForm.description,
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        Alert.alert('نجاح', 'تم تعديل المحاضرة بنجاح');
        setEditLectureModalVisible(false);
        fetchCourseDetails();
      } else {
        Alert.alert('خطأ', 'فشل في تعديل المحاضرة');
      }
    } catch (err: any) {
      Alert.alert('خطأ', err?.response?.data?.message || 'فشل في تعديل المحاضرة');
    } finally {
      setEditLectureLoading(false);
    }
  };

  // ... existing useEffect ...

  // ... existing handleAddLectureSubmit ...

  // Fetch course details
  const fetchCourseDetails = async () => {
    if (!courseId) return;
    try {
      setLoading(true);
      const token = await storage.getItem('token');
      // Using the endpoint provided by the user: GET /api/general-courses/:id
      const response = await baseUrl.get<ApiResponse>(`/api/general-courses/${courseId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.data.success && response.data.course) {
        setCourse(response.data.course);

        // Auto-expand the first lecture if it exists
        if (response.data.course.lectures && response.data.course.lectures.length > 0) {
          setExpandedLectures({ [response.data.course.lectures[0].id]: true });
        }
      } else {
        showAlert('خطأ', 'فشل في تحميل تفاصيل الكورس', 'error');
      }
    } catch (err: any) {
      console.error('Fetch course details error:', err);
      showAlert('خطأ', err?.response?.data?.message || 'حدث خطأ أثناء تحميل الكورس', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    // ... no changes needed
    const checkUserRole = async () => {
      const userStr = await storage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        setIsAdmin(user?.role === 'admin');
      }
    };
    checkUserRole();
  }, []);

  useEffect(() => {
    if (adminDashboardVisible) {
      if (adminDashboardTab === 'codes') {
        fetchCodes();
      } else if (adminDashboardTab === 'students') {
        fetchStudents();
      } else if (adminDashboardTab === 'groups') {
        fetchGroups();
      }
    }
  }, [adminDashboardVisible, adminDashboardTab]);



  const handleAddLectureSubmit = async () => {
    if (!lectureForm.title) {
      showAlert('خطأ', 'يرجى إدخال عنوان المحاضرة', 'error');
      return;
    }
    setLectureLoading(true);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.post('/api/general-course-lectures', {
        general_course_id: courseId,
        title: lectureForm.title,
        description: lectureForm.description,
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        showAlert('نجاح', 'تم إضافة المحاضرة بنجاح', 'success');
        setAddLectureModalVisible(false);
        setLectureForm({ title: '', description: '' });
        fetchCourseDetails(); // Refresh list
      } else {
        showAlert('خطأ', response.data.message || 'فشل في إضافة المحاضرة', 'error');
      }
    } catch (err: any) {
      showAlert('خطأ', err?.response?.data?.message || 'فشل في إضافة المحاضرة', 'error');
    } finally {
      setLectureLoading(false);
    }
  };

  const renderAddLectureModal = () => (
    <Modal
      visible={addLectureModalVisible}
      animationType="slide"
      transparent
      onRequestClose={() => setAddLectureModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>إضافة محاضرة جديدة</Text>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>عنوان المحاضرة</Text>
            <TextInput
              style={styles.input}
              placeholder="اكتب عنوان المحاضرة"
              value={lectureForm.title}
              onChangeText={(text) => setLectureForm({ ...lectureForm, title: text })}
              placeholderTextColor={colors.secondary}
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>وصف المحاضرة (اختياري)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="اكتب وصفاً للمحاضرة"
              value={lectureForm.description}
              onChangeText={(text) => setLectureForm({ ...lectureForm, description: text })}
              multiline
              placeholderTextColor={colors.secondary}
            />
          </View>
          <View style={styles.modalButtons}>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary }]}
              onPress={handleAddLectureSubmit}
              disabled={lectureLoading}
            >
              {lectureLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.modalButtonText}>إضافة</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.error }]}
              onPress={() => setAddLectureModalVisible(false)}
              disabled={lectureLoading}
            >
              <Text style={styles.modalButtonText}>إلغاء</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const handleAddVideoSubmit = async () => {
    if (!videoForm.name || !videoForm.url || !selectedLectureId) {
      showAlert('خطأ', 'يرجى إدخال جميع البيانات المطلوبة', 'error');
      return;
    }
    setVideoLoading(true);
    try {
      const token = await storage.getItem('token');
      const response = await baseUrl.post('/api/general-course-lectures/video', {
        lecture_id: selectedLectureId,
        name: videoForm.name,
        url: videoForm.url,
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        showAlert('نجاح', 'تم إضافة الفيديو بنجاح', 'success');
        setAddVideoModalVisible(false);
        setVideoForm({ name: '', url: '' });
        setSelectedLectureId(null);
        fetchCourseDetails(); // Refresh list
      } else {
        showAlert('خطأ', response.data.message || 'فشل في إضافة الفيديو', 'error');
      }
    } catch (err: any) {
      showAlert('خطأ', err?.response?.data?.message || 'فشل في إضافة الفيديو', 'error');
    } finally {
      setVideoLoading(false);
    }
  };

  const openAddVideoModal = (lectureId: number) => {
    setSelectedLectureId(lectureId);
    setVideoForm({ name: '', url: '' });
    setAddVideoModalVisible(true);
  };

  const renderAddVideoModal = () => (
    <Modal
      visible={addVideoModalVisible}
      animationType="slide"
      transparent
      onRequestClose={() => setAddVideoModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>إضافة فيديو جديد</Text>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>اسم الفيديو</Text>
            <TextInput
              style={styles.input}
              placeholder="اكتب اسم الفيديو"
              value={videoForm.name}
              onChangeText={(text) => setVideoForm({ ...videoForm, name: text })}
              placeholderTextColor={colors.secondary}
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>رابط الفيديو</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: https://vimeo.com/..."
              value={videoForm.url}
              onChangeText={(text) => setVideoForm({ ...videoForm, url: text })}
              placeholderTextColor={colors.secondary}
              autoCapitalize="none"
              keyboardType="url"
            />
          </View>
          <View style={styles.modalButtons}>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary }]}
              onPress={handleAddVideoSubmit}
              disabled={videoLoading}
            >
              {videoLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.modalButtonText}>إضافة</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.error }]}
              onPress={() => setAddVideoModalVisible(false)}
              disabled={videoLoading}
            >
              <Text style={styles.modalButtonText}>إلغاء</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );



  useEffect(() => {
    fetchCourseDetails();
  }, [courseId]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchCourseDetails();
  };

  const toggleLecture = (lectureId: number) => {
    setExpandedLectures((prev) => ({
      ...prev,
      [lectureId]: !prev[lectureId],
    }));
  };

  const handleVideoPress = (video: ApiVideo) => {
    console.log('Play video:', video);
    showAlert('تشغيل الفيديو', `Video URL: ${video.url}`, 'success');
  };

  const getCategoryColor = (category: string): string => {
    const categoryColors: Record<string, string> = {
      'برمجة': colors.primary,
      'لغات': colors.success,
      'إدارة وتسويق': colors.warning,
      'بيزنس': '#10B981',
      'مهارات متنوعة': '#EC4899',
    };
    return categoryColors[category] || colors.secondary;
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.secondary }]}>جاري تحميل تفاصيل الكورس...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!course) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.errorContainer}>
          <MaterialIcons name="error-outline" size={64} color={colors.error} />
          <Text style={[styles.errorText, { color: colors.error }]}>الكورس غير موجود</Text>
          <TouchableOpacity style={[styles.backButton, { backgroundColor: colors.primary }]} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>رجوع</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const categoryColor = getCategoryColor(course.category);

  const renderEditLectureModal = () => (
    <Modal
      visible={editLectureModalVisible}
      animationType="slide"
      transparent
      onRequestClose={() => setEditLectureModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>تعديل المحاضرة</Text>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>عنوان المحاضرة</Text>
            <TextInput
              style={styles.input}
              placeholder="اكتب عنوان المحاضرة"
              value={editLectureForm.title}
              onChangeText={(text) => setEditLectureForm({ ...editLectureForm, title: text })}
              placeholderTextColor={colors.secondary}
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>وصف المحاضرة</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="اكتب وصفاً للمحاضرة"
              value={editLectureForm.description}
              onChangeText={(text) => setEditLectureForm({ ...editLectureForm, description: text })}
              multiline
              placeholderTextColor={colors.secondary}
            />
          </View>
          <View style={styles.modalButtons}>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary }]}
              onPress={handleEditLectureSubmit}
              disabled={editLectureLoading}
            >
              {editLectureLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.modalButtonText}>حفظ التعديلات</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.error }]}
              onPress={() => setEditLectureModalVisible(false)}
              disabled={editLectureLoading}
            >
              <Text style={styles.modalButtonText}>إلغاء</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderCustomAlert = () => (
    <Modal
      visible={alertVisible}
      animationType="fade"
      transparent
      onRequestClose={() => setAlertVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContainer, { width: '85%', padding: 24, alignItems: 'center' }]}>
          <View style={{
            width: 72, height: 72, borderRadius: 36,
            backgroundColor: alertConfig.type === 'success' ? '#DEF7EC' : alertConfig.type === 'error' ? '#FDE8E8' : '#E1EFFE',
            marginBottom: 16, justifyContent: 'center', alignItems: 'center'
          }}>
            <MaterialIcons
              name={alertConfig.type === 'success' ? 'check-circle' : alertConfig.type === 'error' ? 'error' : 'help'}
              size={40}
              color={alertConfig.type === 'success' ? '#0E9F6E' : alertConfig.type === 'error' ? '#F05252' : '#1A56DB'}
            />
          </View>

          <Text style={{ fontSize: 20, fontWeight: 'bold', fontFamily: Fonts?.arabicBold, textAlign: 'center', marginBottom: 8, color: colors.text }}>
            {alertConfig.title}
          </Text>
          <Text style={{ fontSize: 16, fontFamily: Fonts?.arabic, textAlign: 'center', marginBottom: 24, color: '#666', lineHeight: 24 }}>
            {alertConfig.message}
          </Text>

          <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
            <TouchableOpacity
              style={{ flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: alertConfig.type === 'error' ? colors.error : colors.primary, alignItems: 'center' }}
              onPress={() => {
                setAlertVisible(false);
                alertConfig.onConfirm();
              }}
            >
              <Text style={{ color: '#FFF', fontSize: 16, fontWeight: 'bold', fontFamily: Fonts?.arabicBold }}>
                {alertConfig.type === 'confirm' ? 'نعم' : 'حسناً'}
              </Text>
            </TouchableOpacity>

            {alertConfig.type === 'confirm' && (
              <TouchableOpacity
                style={{ flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: '#F3F4F6', alignItems: 'center' }}
                onPress={() => {
                  setAlertVisible(false);
                  alertConfig.onCancel();
                }}
              >
                <Text style={{ color: '#4B5563', fontSize: 16, fontWeight: 'bold', fontFamily: Fonts?.arabicBold }}>
                  إلغاء
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderHeader = () => (
    <View style={styles.courseHeader}>
      <View style={styles.headerImageContainer}>
        <Image source={{ uri: course?.image || 'https://placehold.co/600x400' }} style={styles.headerImage} contentFit="cover" />
        <View style={styles.headerOverlay} />
        <TouchableOpacity style={styles.backButtonAbsolute} onPress={() => router.back()}>
          <MaterialIcons name="arrow-forward" size={24} color="#FFF" />
        </TouchableOpacity>
      </View>
      <View style={styles.headerContent}>
        <Text style={[styles.courseTitleMain, { color: colors.text }]}>{course?.title}</Text>
        <View style={styles.categoryTag}>
          <Text style={[styles.categoryText, { color: colors.primary }]}>{course?.category}</Text>
        </View>
      </View>
    </View>
  );

  const renderTabs = () => (
    <View style={styles.tabsContainer}>
      <TouchableOpacity
        style={[styles.tabItem, activeTab === 'live' && styles.activeTabItem]}
        onPress={() => setActiveTab('live')}
      >
        <Text style={[styles.tabText, activeTab === 'live' && styles.activeTabText]}>حصص مباشرة</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.tabItem, activeTab === 'lectures' && styles.activeTabItem]}
        onPress={() => setActiveTab('lectures')}
      >
        <Text style={[styles.tabText, activeTab === 'lectures' && styles.activeTabText]}>المحاضرات</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.tabItem, activeTab === 'assignments' && styles.activeTabItem]}
        onPress={() => setActiveTab('assignments')}
      >
        <Text style={[styles.tabText, activeTab === 'assignments' && styles.activeTabText]}>الواجبات</Text>
      </TouchableOpacity>
    </View>
  );

  const renderLiveSessions = () => (
    <View style={styles.tabContent}>
      {mockLiveSessions.map((session) => (
        <View key={session.id} style={[styles.sessionCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
          <View style={[styles.sessionIcon, { backgroundColor: colors.primary + '20' }]}>
            <MaterialIcons name="live-tv" size={24} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.sessionTitle, { color: colors.text }]}>{session.title}</Text>
            <Text style={[styles.sessionMeta, { color: colors.secondary }]}>{session.date} | {session.time}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: '#10B98120' }]}>
            <Text style={{ color: '#10B981', fontSize: 12, fontFamily: Fonts?.arabicBold }}>قريباً</Text>
          </View>
        </View>
      ))}
    </View>
  );

  const renderCreateCodesModal = () => (
    <Modal
      visible={createCodesModalVisible}
      animationType="slide"
      transparent
      onRequestClose={() => setCreateCodesModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>إنشاء أكواد جديدة</Text>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>عدد الأكواد</Text>
            <TextInput
              style={styles.input}
              placeholder="أدخل عدد الأكواد"
              value={codesCount}
              onChangeText={setCodesCount}
              placeholderTextColor={colors.secondary}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.modalButtons}>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary }]}
              onPress={handleCreateCodesSubmit}
              disabled={creatingCodes}
            >
              {creatingCodes ? <ActivityIndicator color="#FFF" /> : <Text style={styles.modalButtonText}>إنشاء</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.error }]}
              onPress={() => setCreateCodesModalVisible(false)}
              disabled={creatingCodes}
            >
              <Text style={styles.modalButtonText}>إلغاء</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderTeacherSelectionModal = () => (
    <Modal
      visible={teacherSelectionModalVisible}
      animationType="slide"
      transparent
      onRequestClose={() => setTeacherSelectionModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContainer, { maxHeight: '80%' }]}>
          <Text style={styles.modalTitle}>اختر المدرس</Text>
          {teachers.length === 0 ? (
            <Text style={{ textAlign: 'center', color: colors.secondary, marginBottom: 20 }}>لا يوجد مدرسين متاحين</Text>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              {teachers.map(teacher => (
                <TouchableOpacity
                  key={teacher.id}
                  style={{
                    padding: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: '#eee',
                    flexDirection: 'row-reverse',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                  onPress={() => {
                    handleAssignTeacher(teacher.id);
                    setTeacherSelectionModalVisible(false);
                  }}
                >
                  <Text style={{ fontSize: 16, fontFamily: Fonts?.arabic, color: colors.text }}>{teacher.name} {teacher.subject ? `(${teacher.subject})` : ''}</Text>
                  {activeGroup?.teacher_id === teacher.id && <MaterialIcons name="check" size={20} color={colors.primary} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
          <TouchableOpacity
            style={{ marginTop: 16, padding: 12, backgroundColor: '#f5f5f5', borderRadius: 8, alignItems: 'center' }}
            onPress={() => {
              if (activeGroup?.teacher_id) handleAssignTeacher(0); // 0 acts as unassign if backend handles it, or send null if backend logic updated. Assuming 0 clears it or handleAssignTeacher modified to accept null.
              // The backend likely expects an ID or null. Let's assume sending 0 or a special clear endpoint might be needed.
              // For now, based on previous code, passing 0/null toggles.
              handleAssignTeacher(0);
              setTeacherSelectionModalVisible(false);
            }}
          >
            <Text style={{ color: colors.error, fontFamily: Fonts?.arabic }}>إزالة المدرس الحالي</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modalButton, { backgroundColor: colors.error, marginTop: 8 }]}
            onPress={() => setTeacherSelectionModalVisible(false)}
          >
            <Text style={styles.modalButtonText}>إلغاء</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  const renderCreateGroupModal = () => (
    <Modal
      visible={createGroupModalVisible}
      animationType="slide"
      transparent
      onRequestClose={() => setCreateGroupModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>إنشاء مجموعة جديدة</Text>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>اسم المجموعة</Text>
            <TextInput
              style={styles.input}
              placeholder="مثال: المجموعة A"
              value={groupForm.name}
              onChangeText={(text) => setGroupForm({ ...groupForm, name: text })}
              placeholderTextColor={colors.secondary}
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>الحد الأقصى للطلاب (0 = غير محدود)</Text>
            <TextInput
              style={styles.input}
              placeholder="0"
              value={groupForm.max_students}
              onChangeText={(text) => setGroupForm({ ...groupForm, max_students: text })}
              placeholderTextColor={colors.secondary}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.modalButtons}>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary }]}
              onPress={handleCreateGroup}
              disabled={groupLoading}
            >
              {groupLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.modalButtonText}>إنشاء</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.error }]}
              onPress={() => setCreateGroupModalVisible(false)}
              disabled={groupLoading}
            >
              <Text style={styles.modalButtonText}>إلغاء</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderAssignments = () => (
    <View style={styles.tabContent}>
      {mockAssignments.map((assignment) => (
        <View key={assignment.id} style={[styles.assignmentCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
          <View style={[styles.assignmentIcon, { backgroundColor: '#F59E0B20' }]}>
            <MaterialIcons name="assignment" size={24} color="#F59E0B" />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.assignmentTitle, { color: colors.text }]}>{assignment.title}</Text>
            <Text style={[styles.assignmentMeta, { color: colors.secondary }]}>آخر موعد: {assignment.deadline}</Text>
          </View>
          <TouchableOpacity style={[styles.actionButton, { backgroundColor: colors.primary }]}>
            <Text style={{ color: '#FFF', fontSize: 12, fontFamily: Fonts?.arabicBold }}>بدء الحل</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );

  const renderAdminDashboard = () => (
    <Modal
      visible={adminDashboardVisible}
      animationType="slide"
      onRequestClose={() => setAdminDashboardVisible(false)}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setAdminDashboardVisible(false)} style={{ padding: 8 }}>
            <MaterialIcons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>لوحة تحكم الدورة</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.tabsContainer}>
          <TouchableOpacity
            style={[styles.tabItem, adminDashboardTab === 'codes' && styles.activeTabItem]}
            onPress={() => setAdminDashboardTab('codes')}
          >
            <Text style={[styles.tabText, adminDashboardTab === 'codes' && styles.activeTabText]}>الأكواد</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabItem, adminDashboardTab === 'students' && styles.activeTabItem]}
            onPress={() => setAdminDashboardTab('students')}
          >
            <Text style={[styles.tabText, adminDashboardTab === 'students' && styles.activeTabText]}>الطلاب</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabItem, adminDashboardTab === 'groups' && styles.activeTabItem]}
            onPress={() => setAdminDashboardTab('groups')}
          >
            <Text style={[styles.tabText, adminDashboardTab === 'groups' && styles.activeTabText]}>المجموعات</Text>
          </TouchableOpacity>
        </View>

        <View style={{ flex: 1, padding: 16 }}>
          {adminDashboardTab === 'codes' && renderCodes()}
          {adminDashboardTab === 'students' && renderStudents()}
          {adminDashboardTab === 'groups' && renderGroups()}
        </View>
      </SafeAreaView>
    </Modal>
  );

  const renderAssignGroupModal = () => (
    <Modal
      visible={assignModalVisible}
      animationType="slide"
      transparent
      onRequestClose={() => setAssignModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>اختر المجموعة</Text>
          <Text style={{ textAlign: 'center', marginBottom: 16, color: colors.secondary, fontFamily: Fonts?.arabic }}>
            سيتم إضافة {selectedWaitlistIds.length} طالب للمجموعة المختارة
          </Text>
          <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
            {groups.map(group => (
              <TouchableOpacity
                key={group.id}
                style={{
                  padding: 16,
                  backgroundColor: colors.cardBackground,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  borderRadius: 12,
                  marginBottom: 8,
                  flexDirection: 'row-reverse',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
                onPress={() => handleAssignStudentsSubmit(group.id)}
                disabled={assignLoading}
              >
                <Text style={{ fontSize: 16, fontFamily: Fonts?.arabicBold, color: colors.text }}>{group.name}</Text>
                <Text style={{ fontSize: 12, fontFamily: Fonts?.arabic, color: colors.secondary }}>
                  {group.student_count} / {group.max_students || '∞'}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {groups.length === 0 && (
            <Text style={{ textAlign: 'center', marginVertical: 20, color: colors.secondary, fontFamily: Fonts?.arabic }}>لا توجد مجموعات متاحة</Text>
          )}
          {assignLoading && <ActivityIndicator color={colors.primary} style={{ marginVertical: 10 }} />}
          <TouchableOpacity
            style={[styles.modalButton, { backgroundColor: colors.error, marginTop: 8 }]}
            onPress={() => setAssignModalVisible(false)}
            disabled={assignLoading}
          >
            <Text style={styles.modalButtonText}>إلغاء</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  const renderGroupDetailsModal = () => (
    <Modal
      visible={groupDetailsVisible}
      animationType="slide"
      onRequestClose={() => setGroupDetailsVisible(false)}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setGroupDetailsVisible(false)} style={{ padding: 8 }}>
            <MaterialIcons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            {activeGroup?.name}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: '#eee' }}>
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontFamily: Fonts?.arabic, color: colors.secondary }}>
              عدد الطلاب: {groupStudents.length} / {activeGroup?.max_students || 'غير محدود'}
            </Text>
          </View>

          {/* Teacher Section */}
          <View style={{ marginBottom: 16, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F8FAFC', padding: 12, borderRadius: 12 }}>
            <Text style={{ fontFamily: Fonts?.arabicBold, color: colors.text }}>المدرس:</Text>
            <TouchableOpacity
              style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, flex: 1, justifyContent: 'flex-end' }}
              onPress={() => setTeacherSelectionModalVisible(true)}
            >
              {activeGroup?.teacher ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: Fonts?.arabic, color: colors.primary, fontSize: 16 }}>{activeGroup.teacher.name}</Text>
                  {activeGroup.teacher.subject && <Text style={{ fontFamily: Fonts?.arabic, color: colors.secondary, fontSize: 12 }}>{activeGroup.teacher.subject}</Text>}
                </View>
              ) : (
                <Text style={{ fontFamily: Fonts?.arabic, color: colors.secondary }}>لم يتم التعيين (اضغط للتعيين)</Text>
              )}
              <MaterialIcons name="arrow-drop-down" size={24} color={colors.secondary} />
            </TouchableOpacity>
          </View>

          {/* Schedule Section */}
          <View style={{ backgroundColor: '#F0F9FF', padding: 12, borderRadius: 12 }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ fontFamily: Fonts?.arabicBold, color: colors.primary }}>جدول المواعيد</Text>
              <TouchableOpacity onPress={() => setShowScheduleForm(!showScheduleForm)}>
                <MaterialIcons name={showScheduleForm ? "remove-circle" : "add-circle"} size={22} color={colors.primary} />
              </TouchableOpacity>
            </View>

            {showScheduleForm && (
              <View style={{ marginBottom: 16, backgroundColor: '#FFF', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' }}>
                <View style={{ marginBottom: 8 }}>
                  <Text style={{ fontFamily: Fonts?.arabic, textAlign: 'right', fontSize: 12, marginBottom: 4, color: colors.secondary }}>اليوم</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row-reverse', gap: 8 }}>
                    {['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'].map((day, index) => (
                      <TouchableOpacity
                        key={index}
                        style={{
                          paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
                          backgroundColor: scheduleForm.day_of_week === index ? colors.primary : '#f0f0f0'
                        }}
                        onPress={() => setScheduleForm({ ...scheduleForm, day_of_week: index })}
                      >
                        <Text style={{ color: scheduleForm.day_of_week === index ? '#fff' : colors.text, fontSize: 12, fontFamily: Fonts?.arabic }}>{day}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>

                <View style={{ marginBottom: 12 }}>
                  <Text style={{ fontFamily: Fonts?.arabic, textAlign: 'right', fontSize: 12, marginBottom: 4, color: colors.secondary }}>الساعة (مثال: 14:30)</Text>
                  <TextInput
                    style={{ borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 8, textAlign: 'right', fontFamily: Fonts?.arabic }}
                    placeholder="HH:MM"
                    value={scheduleForm.start_time}
                    onChangeText={t => setScheduleForm({ ...scheduleForm, start_time: t })}
                  />
                </View>

                <TouchableOpacity
                  style={{ backgroundColor: colors.primary, padding: 10, borderRadius: 8, alignItems: 'center' }}
                  onPress={handleAddSchedule}
                >
                  <Text style={{ color: '#FFF', fontFamily: Fonts?.arabicBold }}>إضافة الموعد</Text>
                </TouchableOpacity>
              </View>
            )}

            {activeGroup?.schedules && activeGroup.schedules.length > 0 ? (
              activeGroup.schedules.map(schedule => {
                const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
                return (
                  <View key={schedule.id} style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', marginBottom: 8, backgroundColor: '#FFF', padding: 8, borderRadius: 8, alignItems: 'center' }}>
                    <View style={{ flexDirection: 'row-reverse', gap: 8, alignItems: 'center' }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
                      <Text style={{ fontFamily: Fonts?.arabic, color: colors.text }}>
                        {days[schedule.day_of_week]}
                      </Text>
                      <Text style={{ fontFamily: Fonts?.arabic, color: colors.secondary }}>|</Text>
                      <Text style={{ fontFamily: Fonts?.arabicBold, color: colors.text }}>
                        {schedule.start_time}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => handleDeleteSchedule(schedule.id)} style={{ padding: 4 }}>
                      <MaterialIcons name="close" size={18} color={colors.error} />
                    </TouchableOpacity>
                  </View>
                )
              })
            ) : (
              <Text style={{ fontFamily: Fonts?.arabic, color: colors.secondary, textAlign: 'center', fontSize: 12, fontStyle: 'italic', padding: 8 }}>لا توجد مواعيد مضافة</Text>
            )}
          </View>
        </View>

        <ScrollView contentContainerStyle={{ p: 16 }} showsVerticalScrollIndicator={false}>
          {groupDetailsLoading ? (
            <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
          ) : groupStudents.length > 0 ? (
            groupStudents.map((student) => (
              <View key={student.id} style={{
                backgroundColor: colors.cardBackground,
                padding: 16,
                borderRadius: 16,
                marginHorizontal: 16,
                marginTop: 12,
                flexDirection: 'row-reverse',
                alignItems: 'center',
                gap: 16,
                borderWidth: 1,
                borderColor: colors.cardBorder,
                elevation: 2
              }}>
                <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: colors.primary + '20', justifyContent: 'center', alignItems: 'center' }}>
                  <Text style={{ fontSize: 20, color: colors.primary, fontFamily: Fonts?.arabicBold }}>{student.name.charAt(0)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontFamily: Fonts?.arabicBold, color: colors.text, textAlign: 'right' }}>{student.name}</Text>
                  <Text style={{ fontSize: 14, fontFamily: Fonts?.arabic, color: colors.secondary, textAlign: 'right' }}>{student.phone}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => handleRemoveStudentFromGroup(student.id)}
                  disabled={removingStudentId === student.id}
                  style={{ padding: 8, backgroundColor: '#FDE8E8', borderRadius: 8 }}
                >
                  {removingStudentId === student.id ? (
                    <ActivityIndicator size="small" color={colors.error} />
                  ) : (
                    <MaterialIcons name="person-remove" size={24} color={colors.error} />
                  )}
                </TouchableOpacity>
              </View>
            ))
          ) : (
            <View style={styles.emptyContainer}>
              <MaterialIcons name="people-outline" size={48} color={colors.secondary} />
              <Text style={[styles.emptyText, { color: colors.secondary }]}>المجموعة فارغة</Text>
            </View>
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );

  const renderGroups = () => (
    <ScrollView showsVerticalScrollIndicator={false}>
      <TouchableOpacity
        style={[styles.modalButton, { backgroundColor: colors.primary, marginBottom: 16 }]}
        onPress={() => setCreateGroupModalVisible(true)}
        disabled={groupLoading}
      >
        <Text style={styles.modalButtonText}>إنشاء مجموعة جديدة</Text>
      </TouchableOpacity>

      {/* Waitlist Card */}
      <TouchableOpacity
        style={{
          backgroundColor: '#F59E0B20',
          padding: 16,
          borderRadius: 16,
          marginBottom: 16,
          borderWidth: 1,
          borderColor: '#F59E0B',
          flexDirection: 'row-reverse',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
        onPress={() => setWaitlistExpanded(!waitlistExpanded)}
        activeOpacity={0.7}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontFamily: Fonts?.arabicBold, color: '#D97706', textAlign: 'right' }}>قائمة الانتظار</Text>
          <Text style={{ fontSize: 14, fontFamily: Fonts?.arabic, color: '#D97706', textAlign: 'right' }}>الطلاب غير المنضمين لمجموعات</Text>
        </View>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
          <View style={{ backgroundColor: '#D97706', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Text style={{ color: '#fff', fontWeight: 'bold' }}>{waitlist.length}</Text>
          </View>
          <MaterialIcons name={waitlistExpanded ? "expand-less" : "expand-more"} size={24} color="#D97706" />
        </View>
      </TouchableOpacity>

      {waitlistExpanded && (
        <View style={{ marginBottom: 16 }}>
          {selectedWaitlistIds.length > 0 && (
            <TouchableOpacity
              style={{
                backgroundColor: colors.primary,
                padding: 12,
                borderRadius: 12,
                marginBottom: 12,
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'center',
                gap: 8
              }}
              onPress={() => setAssignModalVisible(true)}
            >
              <MaterialIcons name="group-add" size={20} color="#FFF" />
              <Text style={{ color: '#FFF', fontFamily: Fonts?.arabicBold }}>
                إضافة {selectedWaitlistIds.length} طالب لمجموعة
              </Text>
            </TouchableOpacity>
          )}

          {waitlist.length > 0 ? (
            waitlist.map((student) => {
              const isSelected = selectedWaitlistIds.includes(student.id);
              return (
                <TouchableOpacity
                  key={student.id}
                  onPress={() => toggleWaitlistSelection(student.id)}
                  activeOpacity={0.7}
                  style={{
                    backgroundColor: isSelected ? colors.primary + '10' : colors.cardBackground,
                    padding: 12,
                    borderRadius: 12,
                    marginBottom: 8,
                    flexDirection: 'row-reverse',
                    alignItems: 'center',
                    gap: 12,
                    borderWidth: 1,
                    borderColor: isSelected ? colors.primary : colors.cardBorder,
                    elevation: 1,
                    marginHorizontal: 4
                  }}
                >
                  <View style={{
                    width: 24, height: 24, borderRadius: 6, borderWidth: 2,
                    borderColor: isSelected ? colors.primary : colors.secondary,
                    backgroundColor: isSelected ? colors.primary : 'transparent',
                    justifyContent: 'center', alignItems: 'center'
                  }}>
                    {isSelected && <MaterialIcons name="check" size={16} color="#FFF" />}
                  </View>

                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary + '20', justifyContent: 'center', alignItems: 'center' }}>
                    <Text style={{ fontSize: 16, color: colors.primary, fontFamily: Fonts?.arabicBold }}>{student.name.charAt(0)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontFamily: Fonts?.arabicBold, color: colors.text, textAlign: 'right' }}>{student.name}</Text>
                    <Text style={{ fontSize: 12, fontFamily: Fonts?.arabic, color: colors.secondary, textAlign: 'right' }}>{student.phone}</Text>
                  </View>
                  <View style={{ backgroundColor: student.enrollment_type === 'code' ? '#10B98120' : '#3B82F620', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                    <Text style={{ fontSize: 10, fontFamily: Fonts?.arabicBold, color: student.enrollment_type === 'code' ? '#10B981' : '#3B82F6' }}>
                      {student.enrollment_type === 'code' ? 'كود' : 'شراء'}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            })
          ) : (
            <View style={{ alignItems: 'center', padding: 16 }}>
              <Text style={{ color: colors.secondary, fontFamily: Fonts?.arabic }}>لا يوجد طلاب في قائمة الانتظار</Text>
            </View>
          )}
        </View>
      )}

      {groupsLoading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : groups.length > 0 ? (
        groups.map(group => (
          <TouchableOpacity
            key={group.id}
            style={{
              padding: 16,
              backgroundColor: colors.cardBackground,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              borderRadius: 12,
              marginBottom: 8,
              flexDirection: 'row-reverse',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
            onPress={() => openGroupDetails(group)}
            activeOpacity={0.7}
          >
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', flex: 1, gap: 12 }}>
              <View>
                <Text style={{ fontSize: 16, fontFamily: Fonts?.arabicBold, color: colors.text }}>{group.name}</Text>
                <Text style={{ fontSize: 12, fontFamily: Fonts?.arabic, color: colors.secondary }}>
                  {group.student_count} / {group.max_students || '∞'}
                </Text>
              </View>
            </View>

            <TouchableOpacity onPress={(e) => {
              e.stopPropagation();
              handleDeleteGroup(group.id);
            }}>
              <MaterialIcons name="delete" size={24} color={colors.error} />
            </TouchableOpacity>
          </TouchableOpacity>
        ))
      ) : (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="groups" size={48} color={colors.secondary} />
          <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد مجموعات</Text>
        </View>
      )}
    </ScrollView>
  );

  const renderStudents = () => (
    <ScrollView showsVerticalScrollIndicator={false}>
      <View style={{ marginBottom: 16 }}>
        <Text style={{ fontSize: 16, fontFamily: Fonts?.arabicBold, color: colors.text, textAlign: 'right', marginBottom: 4 }}>
          الطلاب غير المنضمين لمجموعات (قائمة الانتظار)
        </Text>
        <Text style={{ fontSize: 14, fontFamily: Fonts?.arabic, color: colors.secondary, textAlign: 'right' }}>
          إجمالي: {students.length}
        </Text>
      </View>

      {studentsLoading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : students.length > 0 ? (
        students.map((student) => (
          <View key={student.id} style={{
            backgroundColor: colors.cardBackground,
            padding: 16,
            borderRadius: 16,
            marginBottom: 12,
            flexDirection: 'row-reverse',
            alignItems: 'center',
            gap: 16,
            borderWidth: 1,
            borderColor: colors.cardBorder,
            elevation: 2
          }}>
            <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: colors.primary + '20', justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ fontSize: 20, color: colors.primary, fontFamily: Fonts?.arabicBold }}>
                {student.name.charAt(0)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontFamily: Fonts?.arabicBold, color: colors.text, textAlign: 'right' }}>{student.name}</Text>
              <Text style={{ fontSize: 14, fontFamily: Fonts?.arabic, color: colors.secondary, textAlign: 'right' }}>{student.phone}</Text>
              {student.email && <Text style={{ fontSize: 14, fontFamily: Fonts?.arabic, color: colors.secondary, textAlign: 'right' }}>{student.email}</Text>}
              <Text style={{ fontSize: 12, fontFamily: Fonts?.arabic, color: colors.secondary, textAlign: 'right', marginTop: 4 }}>
                تاريخ الاشتراك: {new Date(student.enrolled_at).toLocaleDateString('ar-EG')}
              </Text>
            </View>
            <View style={{ backgroundColor: student.enrollment_type === 'code' ? '#10B98120' : '#3B82F620', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}>
              <Text style={{ fontSize: 12, fontFamily: Fonts?.arabicBold, color: student.enrollment_type === 'code' ? '#10B981' : '#3B82F6' }}>
                {student.enrollment_type === 'code' ? 'كود' : 'شراء'}
              </Text>
            </View>
          </View>
        ))
      ) : (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="people-outline" size={48} color={colors.secondary} />
          <Text style={[styles.emptyText, { color: colors.secondary }]}>لا يوجد طلاب في قائمة الانتظار</Text>
        </View>
      )}
    </ScrollView>
  );

  const renderCodes = () => (
    <ScrollView showsVerticalScrollIndicator={false}>
      <TouchableOpacity
        style={[styles.modalButton, { backgroundColor: colors.primary, marginBottom: 16 }]}
        onPress={openCreateCodesModal}
        disabled={creatingCodes}
      >
        <Text style={styles.modalButtonText}>إنشاء أكواد جديدة</Text>
      </TouchableOpacity>

      {codesLoading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : (
        codes.map((code) => (
          <View key={code.id} style={[styles.codeCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.codeText, { color: colors.text }]}>{code.code}</Text>
              <Text style={{ color: colors.secondary, fontSize: 12, fontFamily: Fonts?.arabic }}>{new Date(code.created_at).toLocaleDateString('ar-EG')}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <View style={[styles.statusBadge, { backgroundColor: code.is_used ? '#10B98120' : '#F59E0B20' }]}>
                <Text style={{ color: code.is_used ? '#10B981' : '#F59E0B', fontSize: 12, fontFamily: Fonts?.arabicBold }}>
                  {code.is_used ? 'مستخدم' : 'غير مستخدم'}
                </Text>
              </View>
              {code.is_used && (
                <View style={{ marginTop: 4 }}>
                  <Text style={{ fontSize: 12, color: colors.text, textAlign: 'right', fontFamily: Fonts?.arabic }}>{code.used_by_name}</Text>
                  <Text style={{ fontSize: 12, color: colors.secondary, textAlign: 'right' }}>{code.used_by_phone}</Text>
                </View>
              )}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
  // ... existing renderLectures ...




  const renderLectures = () => (
    <View style={styles.sectionContainer}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>المحتوى التعليمي</Text>
        {isAdmin && (
          <TouchableOpacity
            style={{ backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}
            onPress={() => setAddLectureModalVisible(true)}
          >
            <MaterialIcons name="add" size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: 'bold', fontFamily: Fonts?.arabic }}>إضافة محاضرة</Text>
          </TouchableOpacity>
        )}
      </View>

      {course.lectures && course.lectures.length > 0 ? (
        course.lectures.map((lecture) => {
          const isExpanded = expandedLectures[lecture.id] || false;
          return (
            <View key={lecture.id} style={[styles.lectureCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
              <TouchableOpacity
                style={[styles.lectureHeader, isExpanded && { borderBottomWidth: 1, borderBottomColor: colors.cardBorder }]}
                onPress={() => toggleLecture(lecture.id)}
                activeOpacity={0.7}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View style={[styles.lectureIcon, { backgroundColor: categoryColor + '15' }]}>
                    <MaterialIcons name="class" size={20} color={categoryColor} />
                  </View>
                  <Text style={[styles.lectureTitleText, { color: colors.text }]}>{lecture.title}</Text>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {isAdmin && (
                    <>
                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation();
                          openEditLectureModal(lecture);
                        }}
                        style={{ padding: 4 }}
                      >
                        <MaterialIcons name="edit" size={20} color={colors.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation();
                          handleDeleteLecture(lecture.id);
                        }}
                        style={{ padding: 4 }}
                      >
                        <MaterialIcons name="delete" size={20} color={colors.error} />
                      </TouchableOpacity>
                    </>
                  )}
                  <MaterialIcons name={isExpanded ? 'expand-less' : 'expand-more'} size={24} color={colors.secondary} />
                </View>
              </TouchableOpacity>

              {isExpanded && (
                <View style={styles.videosList}>
                  {lecture.videos && lecture.videos.length > 0 ? (
                    lecture.videos.map((video) => (
                      <TouchableOpacity
                        key={video.id}
                        style={[styles.videoItem, { backgroundColor: colors.inputBackground }]}
                        onPress={() => handleVideoPress(video)}
                      >
                        <View style={[styles.playIcon, { backgroundColor: colors.primary }]}>
                          <MaterialIcons name="play-arrow" size={20} color="#FFF" />
                        </View>
                        <Text style={[styles.videoName, { color: colors.text }]}>{video.name}</Text>
                      </TouchableOpacity>
                    ))
                  ) : (
                    <Text style={[styles.emptyText, { color: colors.secondary }]}>لا توجد فيديوهات في هذه المحاضرة</Text>
                  )}

                  {isAdmin && (
                    <TouchableOpacity
                      style={{
                        marginTop: 10,
                        padding: 10,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: colors.primary,
                        borderStyle: 'dashed',
                        flexDirection: 'row',
                        justifyContent: 'center',
                        alignItems: 'center',
                        gap: 8,
                        backgroundColor: colors.primary + '10'
                      }}
                      onPress={() => openAddVideoModal(lecture.id)}
                    >
                      <MaterialIcons name="add-circle-outline" size={20} color={colors.primary} />
                      <Text style={{ color: colors.primary, fontFamily: Fonts?.arabicSemiBold, fontSize: 14 }}>إضافة فيديو جديد</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          );
        })
      ) : (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="videocam-off" size={48} color={colors.secondary} />
          <Text style={[styles.emptyText, { color: colors.secondary }]}>لا يوجد محتوى لهذا الكورس بعد</Text>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {renderAddLectureModal()}
      {renderAddVideoModal()}
      {renderEditLectureModal()}
      {renderCustomAlert()}
      {renderCreateCodesModal()}
      {renderCreateGroupModal()}
      {renderAssignGroupModal()}
      {renderCreateGroupModal()}
      {renderAssignGroupModal()}
      {renderGroupDetailsModal()}
      {renderTeacherSelectionModal()}
      {renderAdminDashboard()}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {renderHeader()}
        {renderTabs()}

        <View style={{ marginTop: 16 }}>
          {activeTab === 'lectures' && renderLectures()}
          {activeTab === 'live' && renderLiveSessions()}
          {activeTab === 'assignments' && renderAssignments()}
        </View>
      </ScrollView>

      {isAdmin && (
        <TouchableOpacity
          style={{
            position: 'absolute',
            bottom: 24,
            left: 24,
            backgroundColor: colors.primary,
            borderRadius: 30,
            paddingVertical: 12,
            paddingHorizontal: 20,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            elevation: 5,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 3.84,
          }}
          onPress={() => setAdminDashboardVisible(true)}
        >
          <MaterialIcons name="dashboard" size={24} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: 'bold', fontFamily: Fonts?.arabicBold }}>لوحة التحكم</Text>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#fff',
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: Fonts?.arabicBold,
  },
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  loadingText: {
    fontSize: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    gap: 16,
  },
  errorText: {
    fontSize: 18,
    fontFamily: Fonts?.arabicBold || undefined,
  },
  backButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  backButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  courseHeader: {
    marginBottom: 0,
    backgroundColor: '#fff',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  headerImageContainer: {
    height: 280,
    width: '100%',
    position: 'relative',
  },
  headerImage: {
    width: '100%',
    height: '100%',
  },
  headerOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  backButtonAbsolute: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
    backdropFilter: 'blur(10px)',
  },
  headerContent: {
    padding: 24,
    paddingTop: 0,
    marginTop: -40,
    alignItems: 'flex-end',
  },
  courseTitleMain: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold,
    marginBottom: 12,
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
    color: '#fff',
  },
  categoryTag: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  categoryText: {
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold,
  },

  tabsContainer: {
    flexDirection: 'row-reverse',
    marginTop: 24,
    marginHorizontal: 20,
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    padding: 6,
    gap: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  activeTabItem: {
    backgroundColor: '#0a7ea4',
    shadowColor: "#0a7ea4",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 8,
  },
  tabText: {
    fontSize: 14,
    color: '#64748B',
    fontFamily: Fonts?.arabicSemiBold,
  },
  activeTabText: {
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold,
  },
  sectionContainer: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold,
  },
  lectureCard: {
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  lectureHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 20,
    justifyContent: 'space-between',
  },
  lectureIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lectureTitleText: {
    fontSize: 17,
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold,
    marginRight: 10,
  },
  videosList: {
    padding: 16,
    paddingTop: 0,
    gap: 12,
  },
  videoItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  playIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  videoName: {
    fontSize: 15,
    flex: 1,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold,
    lineHeight: 22,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    gap: 16,
    opacity: 0.7,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
    fontFamily: Fonts?.arabicSemiBold,
    padding: 8,
  },
  tabContent: {
    padding: 16,
    gap: 16,
  },
  sessionCard: {
    flexDirection: 'row-reverse',
    padding: 20,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#fff',
    elevation: 2,
  },
  sessionIcon: {
    width: 56,
    height: 56,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sessionTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold,
    marginBottom: 4,
  },
  sessionMeta: {
    fontSize: 13,
    textAlign: 'right',
    fontFamily: Fonts?.arabic,
    opacity: 0.8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  assignmentCard: {
    flexDirection: 'row-reverse',
    padding: 20,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#fff',
    elevation: 2,
  },
  assignmentIcon: {
    width: 56,
    height: 56,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  assignmentTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold,
    marginBottom: 4,
  },
  assignmentMeta: {
    fontSize: 13,
    textAlign: 'right',
    fontFamily: Fonts?.arabic,
    opacity: 0.8,
  },
  actionButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 4,
    elevation: 2,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    backdropFilter: 'blur(5px)',
  },
  modalContainer: {
    width: '90%',
    backgroundColor: '#FFF',
    borderRadius: 28,
    padding: 24,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 24,
    textAlign: 'center',
    fontFamily: Fonts?.arabicBold,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    marginBottom: 10,
    textAlign: 'right',
    fontFamily: Fonts?.arabicSemiBold,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 16,
    fontSize: 16,
    textAlign: 'right',
    fontFamily: Fonts?.arabic,
    backgroundColor: '#F8FAFC',
  },
  textArea: {
    height: 120,
    textAlignVertical: 'top',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    marginTop: 12,
  },
  modalButton: {
    flex: 1,
    padding: 16,
    borderRadius: 14,
    alignItems: 'center',
    elevation: 2,
  },
  modalButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold,
  },
  codeCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  codeText: {
    fontSize: 18,
    fontFamily: Fonts?.arabicBold,
    marginBottom: 4,
    textAlign: 'right',
  },
});

