import storage from '@/utils/storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface StoredUser {
  id?: number | string;
  name?: string;
  username?: string;
  code?: string | number;
  student_code?: string | number;
}

export function StudentPointsCard() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme as 'light' | 'dark'];
  const [studentName, setStudentName] = useState<string>('الطالب');
  const [studentCode, setStudentCode] = useState<string | number>('---');

  useEffect(() => {
    const loadUser = async () => {
      try {
        const storedUser = await storage.getItem('user');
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
  }, []);

  return (
    <View style={styles.wrapper}>
      <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <MaterialIcons name="stars" size={18} color={colors.primary} />
            <Text style={[styles.welcomeText, { color: colors.text }]}>مرحباً {studentName}!</Text>
          </View>
        </View>

        {/* Footer */}
        <View style={[styles.footer, { borderTopColor: colors.cardBorder }]}>
          <View style={styles.footerContent}>
            <MaterialIcons name="badge" size={16} color={colors.primary} />
             <View style={[styles.codeContainer, { backgroundColor: colorScheme === 'dark' ? colors.surfaceVariant : '#EFF6FF', borderColor: colorScheme === 'dark' ? colors.cardBorder : '#DBEAFE' }]}>
              <Text style={[styles.codeText, { color: colors.primary }]}>{studentCode}</Text>
            </View>
            <Text style={[styles.footerLabel, { color: colors.secondary }]}>كود الطالب:</Text>
           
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
    borderRadius: 12,
    padding: 12,
    shadowColor: '#3B82F6',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
    borderWidth: 1,
  },
  header: {
    marginBottom: 8,
  },
  headerContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,direction:'ltr'
  },
  welcomeText: {
    fontSize: 15,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
  footer: {
    paddingTop: 8,
    borderTopWidth: 1,
    marginTop: 8,
  },
  footerContent: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  footerLabel: {
    fontSize: 12,
    fontFamily: Fonts?.arabicSemiBold || undefined,
  },
  codeContainer: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  codeText: {
    fontSize: 13,
    fontWeight: 'bold',
    fontFamily: Fonts?.arabicBold || undefined,
  },
});


