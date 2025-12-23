import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import baseUrl from '@/services/api';

interface StudentPointsResponse {
  success: boolean;
  points?: {
    total_points: number;
    last_reset_at?: string | null;
    created_at?: string;
    updated_at?: string;
  };
}

interface StoredUser {
  id?: number | string;
  name?: string;
  username?: string;
  code?: string | number;
  student_code?: string | number;
}

export function StudentPointsCard() {
  const [points, setPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [studentName, setStudentName] = useState<string>('الطالب');
  const [studentCode, setStudentCode] = useState<string | number>('---');

  useEffect(() => {
    const loadUser = async () => {
      try {
        const storedUser = await AsyncStorage.getItem('user');
        if (storedUser) {
          const parsedUser: StoredUser = JSON.parse(storedUser);
          setStudentName(parsedUser.name || parsedUser.username || 'الطالب');
          setStudentCode(
            parsedUser.student_code || parsedUser.code || parsedUser.id || '---'
          );
        }
      } catch (err) {
        console.warn('Error reading user info:', err);
      }
    };

    loadUser();
    fetchPoints();
  }, []);

  const fetchPoints = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await baseUrl.get<StudentPointsResponse>('api/student/my-points');
      if (response.data?.points) {
        setPoints(response.data.points.total_points ?? 0);
      } else {
        setPoints(0);
      }
    } catch (err) {
      console.error('Error fetching points:', err);
      setError('تعذر تحميل النقاط حالياً');
      setPoints(0);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <MaterialIcons name="stars" size={18} color="#3B82F6" />
            <Text style={styles.welcomeText}>مرحباً {studentName}!</Text>
          </View>
        </View>

        {/* Points Display */}
        <View style={styles.pointsCard}>
          <View style={styles.pointsLeft}>
            <MaterialIcons name="emoji-events" size={24} color="#FFFFFF" />
            <View style={styles.pointsInfo}>
              <Text style={styles.pointsLabel}>نقاطك</Text>
              {loading ? (
                <ActivityIndicator color="#3B82F6" size="small" />
              ) : (
                <Text style={styles.pointsNumber}>{points.toLocaleString('ar-EG')}</Text>
              )}
            </View>
          </View>
        </View>

        {/* How to Earn Points */}
        <View style={styles.earnSection}>
          <Text style={styles.earnTitle}>كيف تحصل على النقاط؟</Text>
          <View style={styles.earnList}>
            <View style={styles.earnItem}>
              <MaterialIcons name="play-circle" size={16} color="#3B82F6" />
              <Text style={styles.earnText}>مشاهدة فيديو: 10 نقاط</Text>
            </View>
            <View style={styles.earnItem}>
              <MaterialIcons name="assignment" size={16} color="#3B82F6" />
              <Text style={styles.earnText}>حل امتحان: نقاط حسب الدرجة</Text>
            </View>
          </View>
          {error && (
            <View style={styles.errorContainer}>
              <MaterialIcons name="error-outline" size={14} color="#EF4444" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <View style={styles.footerContent}>
            <MaterialIcons name="badge" size={16} color="#3B82F6" />
             <View style={styles.codeContainer}>
              <Text style={styles.codeText}>{studentCode}</Text>
            </View>
            <Text style={styles.footerLabel}>كود الطالب:</Text>
           
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    paddingHorizontal: 20,
    marginTop: -8,
    marginBottom: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    shadowColor: '#3B82F6',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E0F2FE',
  },
  header: {
    marginBottom: 8,
  },
  headerContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
  },
  welcomeText: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  pointsCard: {
    backgroundColor: '#3B82F6',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  pointsLeft: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  pointsInfo: {
    flex: 1,
  },
  pointsLabel: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 11,
    fontFamily: Fonts?.arabic || undefined,
    marginBottom: 2,
  },
  pointsNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  earnSection: {
    marginBottom: 8,
  },
  earnTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    fontFamily: Fonts?.arabicSemiBold || undefined,
    marginBottom: 6,
  },
  earnList: {
    gap: 6,
  },
  earnItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  earnText: {
    fontSize: 11,
    color: '#475569',
    fontFamily: Fonts?.arabic || undefined,
  },
  errorContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    padding: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: 6,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 10,
    fontFamily: Fonts?.arabic || undefined,
    flex: 1,
  },
  footer: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  footerContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  footerLabel: {
    color: '#64748B',
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  codeContainer: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  codeText: {
    color: '#3B82F6',
    fontSize: 13,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
});


