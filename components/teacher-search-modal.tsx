import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';

interface AvailableTeacher {
  id: number;
  name: string;
  avatar?: string;
  subject: string;
  description?: string;
}

interface TeacherSearchModalProps {
  visible: boolean;
  onClose: () => void;
}

const normalizeText = (text: string) =>
  text
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[اأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ|ئ/g, 'ء');

const levenshtein = (a: string, b: string) => {
  const matrix = Array.from({ length: b.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
};

const fuzzyScore = (query: string, target: string) => {
  if (!query || !target) return 0;
  if (query === target) return 100;

  let score = 0;
  const queryChars = query.split('');

  queryChars.forEach((char, index) => {
    if (target[index] === char) score += 4;
    if (target.includes(char)) score += 2;
  });

  const distance = levenshtein(query, target.slice(0, query.length));
  score += Math.max(0, 20 - distance * 5);

  return Math.min(score, 100);
};

export function TeacherSearchModal({ visible, onClose }: TeacherSearchModalProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [allTeachers, setAllTeachers] = useState<AvailableTeacher[]>([]);
  const [filteredTeachers, setFilteredTeachers] = useState<AvailableTeacher[]>([]);
  const [initialLoading, setInitialLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenWidth(window.width);
    });
    return () => subscription?.remove();
  }, []);

  // Calculate number of columns based on screen width
  const getColumnsCount = () => {
    if (screenWidth >= 768) return 2; // Tablets and larger
    return 1; // Phones
  };

  const columnsCount = getColumnsCount();
  const cardWidth: number = columnsCount > 1 
    ? (screenWidth - 40 - 16) / 2 // Subtract padding (20*2) and gap (16)
    : screenWidth - 40; // Full width minus padding

  useEffect(() => {
    if (!visible) {
      setSearchQuery('');
      setFilteredTeachers([]);
      setSearched(false);
      setFetchError(null);
      setSearchError(null);
      return;
    }

    const fetchTeachers = async () => {
      try {
        setInitialLoading(true);
        setFetchError(null);
        const response = await baseUrl.get('api/student/available-teachers');
        const list = response.data?.teachers || response.data || [];
        setAllTeachers(Array.isArray(list) ? list : []);
      } catch (err: any) {
        console.error('Error fetching available teachers:', err);
        const apiMessage = err?.response?.data?.message;
        setFetchError(apiMessage || 'تعذر تحميل قائمة المحاضرين الآن');
        setAllTeachers([]);
      } finally {
        setInitialLoading(false);
      }
    };

    fetchTeachers();
  }, [visible]);

  const normalizedQuery = useMemo(() => normalizeText(searchQuery.trim()), [searchQuery]);

  const exactMatches = useMemo(() => {
    if (!normalizedQuery) return [];
    return allTeachers.filter((teacher) => {
      const normalizedName = normalizeText(teacher.name);
      return normalizedName.includes(normalizedQuery) || normalizedQuery.includes(normalizedName);
    });
  }, [allTeachers, normalizedQuery]);

  const fallbackMatches = useMemo(() => {
    if (!normalizedQuery || exactMatches.length > 0) return [];
    return allTeachers
      .map((teacher) => ({
        teacher,
        score: fuzzyScore(normalizedQuery, normalizeText(teacher.name)),
      }))
      .filter((item) => item.score > 20)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.teacher);
  }, [allTeachers, normalizedQuery, exactMatches]);

  const handleSearch = () => {
    if (!normalizedQuery) {
      setSearchError('اكتب اسم المحاضر أولاً');
      return;
    }

    setSearchError(null);
    setSearching(true);
    setTimeout(() => {
      const results = exactMatches.length ? exactMatches : fallbackMatches;
      setFilteredTeachers(results);
      setSearched(true);
      setSearching(false);
    }, 0);
  };

  const handleSearchPress = () => {
    Keyboard.dismiss();
    handleSearch();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>ابحث عن محاضرك</Text>
            <TouchableOpacity onPress={onClose}>
              <MaterialIcons name="close" size={24} color="#455A64" />
            </TouchableOpacity>
          </View>

          <Text style={styles.helperText}>
            ابحث باسم المحاضر فقط. مثال: <Text style={{ fontWeight: 'bold' }}>أحمد محمد</Text>
          </Text>

          <View style={styles.searchRow}>
            <View style={styles.searchInputWrapper}>
              <MaterialIcons name="search" size={20} color="#90A4AE" />
              <TextInput
                placeholder="اكتب اسم المحاضر..."
                placeholderTextColor="#B0BEC5"
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>
            <TouchableOpacity
              style={[styles.searchButton, !searchQuery.trim() && { opacity: 0.5 }]}
              disabled={!searchQuery.trim() || searching || initialLoading || !!fetchError}
              onPress={handleSearchPress}
            >
              {searching ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.searchButtonText}>بحث</Text>
              )}
            </TouchableOpacity>
          </View>

          {fetchError ? (
            <Text style={styles.errorLabel}>{fetchError}</Text>
          ) : searchError ? (
            <Text style={styles.errorLabel}>{searchError}</Text>
          ) : initialLoading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator size="large" color="#1E88E5" />
              <Text style={styles.emptySubtitle}>جاري تحميل قائمة المحاضرين...</Text>
            </View>
          ) : searched && filteredTeachers.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialIcons name="person-search" size={64} color="#B0BEC5" />
              <Text style={styles.emptyTitle}>لا يوجد محاضر بهذا الاسم</Text>
              <Text style={styles.emptySubtitle}>تأكد من كتابة الاسم بشكل صحيح</Text>
            </View>
          ) : (
            <ScrollView 
              contentContainerStyle={[
                styles.resultsList,
                columnsCount > 1 && {
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  justifyContent: 'flex-start',
                }
              ]}
            >
              {filteredTeachers.map((teacher) => (
                <TouchableOpacity
                  key={teacher.id}
                  style={[styles.teacherCard, { width: cardWidth }]}
                  activeOpacity={0.85}
                  onPress={() => {
                    onClose();
                    router.push(`/teacher/${teacher.id}` as never);
                  }}
                >
                  <View style={styles.teacherImageWrapper}>
                    <Image
                      source={{
                        uri:
                          teacher.avatar ||
                          'https://via.placeholder.com/320x200/4fd1c5/ffffff?text=Teacher',
                      }}
                      style={styles.teacherImage}
                      contentFit="cover"
                    />
                    <View style={styles.teacherBadge}>
                      <Text style={styles.teacherBadgeText}>{teacher.subject}</Text>
                    </View>
                  </View>
                  <View style={styles.teacherBody}>
                    <Text style={styles.teacherName}>{teacher.name}</Text>
                    <Text style={styles.teacherSubject}>{teacher.subject}</Text>
                    {teacher.description ? (
                      <Text style={styles.teacherDescription} numberOfLines={2}>
                        {teacher.description}
                      </Text>
                    ) : (
                      <Text style={styles.teacherDescription}>محاضر متخصص في المادة</Text>
                    )}
                    <TouchableOpacity style={styles.teacherPrimaryButton}>
                      <Text style={styles.teacherPrimaryText}>عرض التفاصيل</Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    maxHeight: '90%',
  },
  sheetHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1E1E1E',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  helperText: {
    marginTop: 8,
    color: '#607D8B',
    textAlign: 'right',
    fontSize: 13,
    fontFamily: Fonts?.arabic || undefined,
  },
  searchRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    marginBottom: 12,
  },
  searchInputWrapper: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#F0F4F8',
    borderRadius: 16,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  searchInput: {
    flex: 1,
    height: 46,
    textAlign: 'right',
    fontSize: 14,
    color: '#111',
  },
  searchButton: {
    backgroundColor: '#1E88E5',
    borderRadius: 16,
    paddingHorizontal: 18,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  errorLabel: {
    color: '#E53935',
    textAlign: 'center',
    marginVertical: 16,
    fontFamily: Fonts?.arabic || undefined,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 12,
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#607D8B',
    marginTop: 4,
  },
  resultsList: {
    gap: 16,
  },
  teacherCard: {
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
    marginBottom: 16,
  },
  teacherImageWrapper: {
    width: '100%',
    height: 180,
    position: 'relative',
  },
  teacherImage: {
    width: '100%',
    height: '100%',
  },
  teacherBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  teacherBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  teacherBody: {
    padding: 16,
    gap: 6,
  },
  teacherName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
    textAlign: 'right',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  teacherSubject: {
    fontSize: 14,
    color: '#1E88E5',
    textAlign: 'right',
  },
  teacherDescription: {
    fontSize: 13,
    color: '#607D8B',
    textAlign: 'right',
    lineHeight: 18,
  },
  teacherPrimaryButton: {
    marginTop: 12,
    backgroundColor: '#1E88E5',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  teacherPrimaryText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});

