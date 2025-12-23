import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import React from 'react';
import {
    Linking,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

import { Fonts } from '@/constants/theme';

interface TeacherInfoCardProps {
  teacher: {
    name?: string;
    subject?: string;
    description?: string;
    avatar?: string;
    whatsapp_number?: string | null;
    facebook_url?: string | null;
    youtube_url?: string | null;
    tiktok_url?: string | null;
  };
  courseCount?: number;
}

const socialLinks = [
  { key: 'facebook_url', label: 'فيسبوك', color: '#1877F2', icon: 'facebook' },
  { key: 'youtube_url', label: 'يوتيوب', color: '#FF0000', icon: 'youtube' },
  { key: 'tiktok_url', label: 'تيك توك', color: '#000000', icon: 'music' },
];

export function TeacherInfoCard({ teacher, courseCount = 0 }: TeacherInfoCardProps) {
  const openLink = (url?: string | null) => {
    if (!url) return;
    Linking.openURL(url).catch(() => {});
  };

  const openWhatsapp = () => {
    if (!teacher?.whatsapp_number) return;
    const phone = teacher.whatsapp_number.replace(/[^0-9]/g, '');
    Linking.openURL(`https://wa.me/${phone}`).catch(() => {});
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.banner}>
        <View style={styles.bannerBackdrop} />
        <View style={styles.bannerContent}>
         
          <View style={styles.avatarFrame}>
            <Image
              source={{
                uri:
                  teacher?.avatar ||
                  'https://via.placeholder.com/400x400/1e40af/ffffff?text=Teacher',
              }}
              style={styles.avatar}
              contentFit="cover"
            />
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.statsRow}>
         
          {teacher?.whatsapp_number ? (
            <TouchableOpacity style={[styles.stat, styles.whatsappStat]} onPress={openWhatsapp}>
              <View style={styles.statIcon}>
                <MaterialCommunityIcons name="whatsapp" size={18} color="#FFFFFF" />
              </View>
              <View>
                <Text style={[styles.statLabel, { color: '#C7F9CC' }]}>واتساب</Text>
                <Text style={[styles.statValue, { color: '#FFFFFF', fontSize: 16 }]}>
                  {teacher.whatsapp_number}
                </Text>
              </View>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.descriptionBox}>
          <Text style={styles.descriptionLabel}>نبذة عن المحاضر</Text>
          <Text style={styles.descriptionText}>
            {teacher?.description || 'لا توجد وصف متوفرة لهذا المحاضر حالياً.'}
          </Text>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity style={[styles.actionButton, styles.primaryAction]}>
            <MaterialCommunityIcons name="play-circle-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryActionText}>استعرض الكورسات</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionButton, styles.secondaryAction]}>
            <MaterialCommunityIcons name="message-text-outline" size={18} color="#0f172a" />
            <Text style={styles.secondaryActionText}>إرسال رسالة</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.socialWrapper}>
          <Text style={styles.socialTitle}>تابعني على</Text>
          <View style={styles.socialRow}>
            {socialLinks.map((link) =>
              teacher?.[link.key as keyof typeof teacher] ? (
                <TouchableOpacity
                  key={link.key}
                  style={[styles.socialChip, { backgroundColor: `${link.color}14` }]}
                  onPress={() => openLink(teacher?.[link.key as keyof typeof teacher] as string)}
                >
                  <MaterialCommunityIcons name={link.icon as any} size={18} color={link.color} />
                  <Text style={[styles.socialChipText, { color: link.color }]}>{link.label}</Text>
                </TouchableOpacity>
              ) : null
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 32,
    paddingHorizontal: 20,
    marginTop:32
  },
  banner: {
    height: 300,
    borderRadius: 32,
    overflow: 'hidden',
    marginBottom: -90,
  },
  bannerBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1E88E5',
  },
  bannerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 16,
  },
  bannerText: {
    gap: 8,
    alignItems: 'center',
  },
  badge: {
    color: '#90CAF9',
    fontSize: 13,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
    fontFamily: Fonts?.arabicBold,
  },
  subtitle: {
    color: '#E3F2FD',
    fontSize: 16,
  },
  avatarFrame: {
    width: 200,
    height: 200,
    marginBottom:85,
    borderRadius: 100,
    overflow: 'hidden',
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 32,
    padding: 24,
    gap: 18,
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  stat: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#90CAF9',
    paddingVertical: 16,
    paddingHorizontal: 18,
    backgroundColor: '#E3F2FD',
  },
  statLabel: {
    color: '#1565C0',
    fontSize: 13,
    marginBottom: 6,
  },
  statValue: {
    color: '#0f172a',
    fontSize: 22,
    fontWeight: '700',
  },
  whatsappStat: {
    backgroundColor: '#1565C0',
    borderColor: '#0D47A1',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  descriptionBox: {
    borderRadius: 24,
    backgroundColor: '#E8F1FF',
    padding: 20,
    gap: 10,
  },
  descriptionLabel: {
    color: '#0D47A1',
    fontWeight: '700',
    fontSize: 16,
  },
  descriptionText: {
    color: '#1E3A8A',
    lineHeight: 22,
    textAlign: 'right',
    fontFamily: Fonts?.arabic,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    flex: 1,
    borderRadius: 20,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryAction: {
    backgroundColor: '#1d4ed8',
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryAction: {
    backgroundColor: '#e2e8f0',
  },
  secondaryActionText: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '700',
  },
  socialWrapper: {
    gap: 8,
  },
  socialTitle: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '700',
  },
  socialRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  socialChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  socialChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
