import { IconSymbol } from '@/components/ui/icon-symbol';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Dimensions, Image, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';

const { width } = Dimensions.get('window');

const features = [
    {
        id: 1,
        title: 'نخبة من المعلمين',
        description: 'تعلم على يد أفضل المعلمين والخبراء في مجالاتهم',
        icon: 'star.fill',
        color: '#3B82F6',
    },
    {
        id: 2,
        title: 'أدوات ذكاء اصطناعي',
        description: 'استخدم أحدث التقنيات لتحسين تجربتك التعليمية',
        icon: 'brain.head.profile',
        color: '#3B82F6',
    },
    {
        id: 3,
        title: 'محتوى شامل',
        description: 'مكتبة ضخمة من الدروس والتمارين والامتحانات',
        icon: 'book.fill',
        color: '#3B82F6',
    },
    {
        id: 4,
        title: 'دعم فني مستمر',
        description: 'فريق دعم فني جاهز للإجابة على استفساراتك 24/7',
        icon: 'phone',
        color: '#3B82F6',
    },
];

export function WhyChooseUs() {
    return (
        <View style={styles.container}>
            {/* Section Header */}
            <View style={styles.header}>
                <Text style={styles.title}>لماذا تختار منصتنا؟</Text>
                <Text style={styles.subtitle}>نقدم لك تجربة تعليمية لا مثيل لها</Text>
            </View>

            <View style={styles.contentContainer}>
                {/* Image Section */}
                <Animated.View
                    entering={FadeInRight.delay(200).springify()}
                    style={styles.imageContainer}
                >
                    <Image
                        source={require('@/assets/images/unnamed.jpg')}
                        style={styles.image}
                        resizeMode="cover"
                    />
                    <LinearGradient
                        colors={['transparent', 'rgba(0,0,0,0.6)']}
                        style={styles.imageOverlay}
                    />
                    <View style={styles.imageBadge}>
                        <Text style={styles.badgeText}>#1 في التعليم</Text>
                    </View>
                </Animated.View>

                {/* Features List */}
                <View style={styles.featuresList}>
                    {features.map((item, index) => (
                        <Animated.View
                            key={item.id}
                            entering={FadeInDown.delay(300 + index * 100).springify()}
                            style={styles.featureItem}
                        >
                            <View style={[styles.iconBox, { backgroundColor: item.color + '15' }]}>
                                <IconSymbol name={item.icon as any} size={24} color={item.color} />
                            </View>
                            <View style={styles.textContainer}>
                                <Text style={styles.featureTitle}>{item.title}</Text>
                                <Text style={styles.featureDescription}>{item.description}</Text>
                            </View>
                        </Animated.View>
                    ))}
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginVertical: 24,
        paddingHorizontal: 20,
    },
    header: {
        alignItems: 'center',
        marginBottom: 24,
    },
    title: {
        fontSize: 24,
        fontWeight: '800',
        color: '#1F2937',
        marginBottom: 8,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 14,
        color: '#6B7280',
        textAlign: 'center',
    },
    contentContainer: {
        gap: 24,
    },
    imageContainer: {
        width: '100%',
        height: 220,
        borderRadius: 24,
        overflow: 'hidden',
        position: 'relative',
        borderWidth: 1.5,
        borderColor: '#3B82F6', // Blue-500 Border
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 5,
    },
    image: {
        width: '100%',
        height: '100%',
    },
    imageOverlay: {
        ...StyleSheet.absoluteFillObject,
    },
    imageBadge: {
        position: 'absolute',
        bottom: 16,
        right: 16,
        backgroundColor: 'rgba(255,255,255,0.9)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1F2937',
    },
    featuresList: {
        gap: 16,
    },
    featureItem: {
        flexDirection: 'row-reverse',
        alignItems: 'center',
        backgroundColor: '#fff',
        padding: 16,
        borderRadius: 20,
        borderWidth: 1.5,
        borderColor: '#3B82F6', // Blue-500 Border
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    iconBox: {
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 16,
    },
    textContainer: {
        flex: 1,
        alignItems: 'flex-end',
    },
    featureTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1F2937',
        marginBottom: 4,
        textAlign: 'right',
    },
    featureDescription: {
        fontSize: 12,
        color: '#6B7280',
        textAlign: 'right',
        lineHeight: 18,
    },
});
