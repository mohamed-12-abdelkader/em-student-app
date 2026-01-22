import { IconSymbol } from '@/components/ui/icon-symbol';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import {
    Dimensions,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSpring,
    withTiming,
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');

/* ================= SERVICES DATA ================= */
const baseServices = [
    {
        id: 1,
        title: 'خدمات تقنية\nللمدرسين',
        icon: 'wrench.and.screwdriver.fill',
    },
    {
        id: 2,
        title: 'كورسات\nعامة',
        icon: 'books.vertical.fill',
    },
    {
        id: 3,
        title: 'كورسات\nبرمجة',
        icon: 'chevron.left.slash.chevron.right',
    },
    {
        id: 4,
        title: 'ادوات\nذكاء اصطناعي',
        icon: 'sparkles',
    },
    {
        id: 5,
        title: 'بنك\nاسئلة',
        icon: 'doc.text.magnifyingglass',
    },
];

// Duplicate data to create seamless infinite scroll effect
const services = [...baseServices, ...baseServices, ...baseServices, ...baseServices];

/* ================= SERVICE CARD ================= */
const ServiceCard = ({
    item,
    index,
}: {
    item: typeof baseServices[0];
    index: number;
}) => {
    const scale = useSharedValue(1);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    return (
        <View style={styles.cardWrapper}>
            <TouchableOpacity
                activeOpacity={1}
                onPressIn={() => (scale.value = withSpring(0.92))}
                onPressOut={() => (scale.value = withSpring(1))}
                style={{ flex: 1 }}
            >
                <Animated.View style={[styles.cardContainer, animatedStyle]}>
                    <LinearGradient
                        colors={['#1D4ED8', '#2563EB', '#3B82F6']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.gradient}
                    >
                        {/* Watermark */}
                        <View style={styles.watermarkContainer}>
                            <IconSymbol
                                name={item.icon as any}
                                size={110}
                                color="rgba(255,255,255,0.07)"
                            />
                        </View>

                        {/* Content */}
                        <View style={styles.content}>
                            <View style={styles.iconCircle}>
                                <IconSymbol
                                    name={item.icon as any}
                                    size={26}
                                    color="#2563EB"
                                />
                            </View>
                            <Text style={styles.cardTitle}>{item.title}</Text>
                        </View>

                        {/* Arrow */}
                        <IconSymbol
                            name="arrow.backward.circle.fill"
                            size={22}
                            color="#fff"
                        />
                    </LinearGradient>

                    {/* Shadow */}
                    <View style={styles.shadowLayer} />
                </Animated.View>
            </TouchableOpacity>
        </View>
    );
};

/* ================= SECTION ================= */
export function EducationalServices() {
    const translateX = useSharedValue(0);
    const CARD_WIDTH = width * 0.45;
    const GAP = 16;
    const ITEM_SIZE = CARD_WIDTH + GAP;
    const ONE_SET_WIDTH = baseServices.length * ITEM_SIZE;

    // Infinite Scroll Logic
    useEffect(() => {
        translateX.value = withRepeat(
            withTiming(-ONE_SET_WIDTH, {
                duration: 15000, // Adjust for speed
                easing: Easing.linear,
            }),
            -1, // Infinite loop
            false // No reverse
        );
    }, []);

    const animatedListStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: translateX.value }],
    }));

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.title}>الخدمات التعليمية</Text>
                <Text style={styles.subtitle}>تصفح أحدث الخدمات التعليمية</Text>
            </View>

            {/* Infinite Carousel Container */}
            <View style={styles.carouselContainer}>
                <Animated.View style={[styles.track, animatedListStyle]}>
                    {services.map((service, index) => (
                        <ServiceCard
                            key={`${service.id}-${index}`}
                            item={service}
                            index={index}
                        />
                    ))}
                </Animated.View>
            </View>
        </View>
    );
}

/* ================= STYLES ================= */
const styles = StyleSheet.create({
    container: {
        marginVertical: 16,
        width: '100%',
    },
    header: {
        paddingHorizontal: 24,
        marginBottom: 18,
        alignItems: 'center', // Centered alignment
    },
    title: {
        fontSize: 22,
        fontWeight: '800',
        color: '#1F2937',
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 14,
        color: '#6B7280',
        fontWeight: '500',
        marginTop: 4,
        textAlign: 'center',
    },
    carouselContainer: {
        width: '100%',
        overflow: 'hidden',
        height: 230,
    },
    track: {
        flexDirection: 'row-reverse', // RTL Support
        paddingHorizontal: 0,
    },
    cardWrapper: {
        width: width * 0.45,
        height: 200,
        marginRight: 16,
    },
    cardContainer: {
        flex: 1,
        borderRadius: 28,
        position: 'relative',
    },
    gradient: {
        flex: 1,
        borderRadius: 28,
        padding: 18,
        justifyContent: 'space-between',
        overflow: 'hidden',
        zIndex: 2,
    },
    watermarkContainer: {
        position: 'absolute',
        right: -30,
        bottom: -30,
        transform: [{ rotate: '-20deg' }],
    },
    shadowLayer: {
        position: 'absolute',
        top: 14,
        left: 12,
        right: 12,
        bottom: 0,
        borderRadius: 28,
        backgroundColor: '#fff',
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.28,
        shadowRadius: 20,
        elevation: 10,
        zIndex: 1,
    },
    content: {
        alignItems: 'flex-end',
        zIndex: 3,
    },
    iconCircle: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(255,255,255,0.88)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#fff',
        textAlign: 'right',
        lineHeight: 24,
        textShadowColor: 'rgba(0,0,0,0.15)',
        textShadowOffset: { width: 0, height: 2 },
        textShadowRadius: 6,
    },
});
