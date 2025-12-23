import baseUrl from "@/services/api";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRoute } from "@react-navigation/native";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import YoutubeIframe from "react-native-youtube-iframe";
// إذا كنت تستخدم Axios أو Fetch، يمكنك الاحتفاظ بـ baseUrl


// الحصول على عرض الشاشة لضبط حجم الفيديو
const { width } = Dimensions.get("window");
const VIDEO_HEIGHT = width * (9 / 16); // نسبة 16:9

// =========================================================================

const VideoScreen = () => {
  // استبدال useParams بـ useRoute من React Navigation
  const route = useRoute();
  const { videoId } = route.params || {}; 

  const [videoUrl, setVideoUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  // تبقى حالة الحظر لكن لا يمكن تطبيقها على مشغل يوتيوب بنفس طريقة الويب
  const [blockReason, setBlockReason] = useState(
    "تم تعطيل العرض لأسباب أمنية"
  ); 
  const [playing, setPlaying] = useState(false);

  // -----------------------------------------------------------------------
  // 1. استرجاع رابط الفيديو من API
  // -----------------------------------------------------------------------
  useEffect(() => {
    const fetchVideoUrl = async () => {
      try {
        setLoading(true);
        // استبدال localStorage.getItem بـ AsyncStorage.getItem
        const token = await AsyncStorage.getItem("token"); 
        
        // تأكد أن baseUrl يعمل مع React Native (مثل Axios أو Fetch)
        const response = await baseUrl.get(`/api/course/video/${videoId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        
        setVideoUrl(response.data.video_url);
        setError("");
      } catch (err) {
        console.error("خطأ في جلب رابط الفيديو:", err);
        setError("حدث خطأ في جلب رابط الفيديو");
      } finally {
        setLoading(false);
      }
    };

    if (videoId) {
      fetchVideoUrl();
    }
  }, [videoId]);

  // -----------------------------------------------------------------------
  // 2. استخراج YouTube ID
  // -----------------------------------------------------------------------
  const getYoutubeId = (url) => {
    if (!url) return null;
    let match;
    // الشكل الكامل
    match = url.match(/[?&]v=([^&]+)/);
    if (match) return match[1];
    // الشكل المختصر youtu.be
    match = url.match(/youtu\.be\/([^?]+)/);
    if (match) return match[1];
    return null;
  };
  
  const youtubeId = getYoutubeId(videoUrl);

  // -----------------------------------------------------------------------
  // 3. حالة مشغل الفيديو (لمعالجة نهاية الفيديو مثلاً)
  // -----------------------------------------------------------------------
  const onStateChange = useCallback((state) => {
    if (state === 'ended') {
      setPlaying(false);
      Alert.alert('انتهى العرض', 'شاهد الفيديو مرة أخرى أو انتقل للدرس التالي.');
    }
  }, []);

  // -----------------------------------------------------------------------
  // 4. عرض الحالات (تحميل/خطأ/محتوى)
  // -----------------------------------------------------------------------
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          {/* استبدال Skeleton/Stack بـ ActivityIndicator و View */}
          <ActivityIndicator size="large" color="#4F46E5" /> 
          <Text style={styles.loadingText}>جاري تحميل محتوى الفيديو...</Text>
          <View style={[styles.skeleton, { height: VIDEO_HEIGHT }]} />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        // استبدال ScrollToTop
      >
        <View style={styles.card}>
          {/* عنوان الفيديو */}
          <View style={styles.header}>
            <Text style={styles.headerText}>مشاهدة الفيديو</Text>
            <Text style={styles.headerText}> {videoUrl} </Text>
          </View>

          {/* مشغل الفيديو: استبدال Plyr بـ YoutubeIframe */}
          {youtubeId ? (
            <View style={styles.playerWrapper}>
              {/*
                YoutubeIframe يوفر أفضل تحكم ممكن في بيئة React Native
                مع محاولة إخفاء بعض عناصر اليوتيوب.
              */}
              <YoutubeIframe
                height={VIDEO_HEIGHT}
                videoId={youtubeId}
                play={playing}
                onChangeState={onStateChange}
                //playerParams لتقليل علامات اليوتيوب قدر الإمكان
                playerParams={{
                  modestbranding: 1, // إخفاء شعار اليوتيوب من شريط التحكم
                  rel: 0, // عدم عرض فيديوهات ذات صلة لقنوات أخرى
                  showinfo: 0, // إخفاء معلومات العنوان قبل البدء (أصبح قليل التأثير)
                  fs: 1, // السماح بوضع ملء الشاشة
                }}
              />
            </View>
          ) : (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>لم يتم العثور على معرّف يوتيوب صالح.</Text>
            </View>
          )}

          {/* طبقة حجب/تحذير (تظهر إذا تم تفعيل حالة blocked) */}
          {blocked && (
            <View style={styles.blockOverlay}>
              <Text style={styles.blockText}>{blockReason}</Text>
            </View>
          )}

        </View>
        <View style={{ height: 50 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

// =========================================================================

// 5. أنماط React Native (استبدال Tailwind/Chakra)
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F9FAFB", // bg-gray-50
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    paddingTop: 40, // mt-[100px] بعد الشريط العلوي
    paddingHorizontal: 16,
    minHeight: Dimensions.get("window").height,
  },
  card: {
    backgroundColor: "white",
    borderRadius: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
    overflow: "hidden",
    marginBottom: 20,
  },
  header: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    // محاكاة gradient-to-r from-blue-600 to-purple-600
    backgroundColor: "#4F46E5", 
  },
  headerText: {
    color: "white",
    fontSize: 20,
    fontWeight: "bold",
    textAlign: "center",
  },
  playerWrapper: {
    marginTop: 8,
    alignSelf: "center",
    width: "100%",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 100,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: "#6B7280",
  },
  skeleton: {
    width: "90%",
    backgroundColor: "#E5E7EB",
    borderRadius: 8,
    marginTop: 20,
  },
  errorContainer: {
    padding: 24,
    backgroundColor: "#FEE2E2",
    borderRadius: 8,
    margin: 16,
    alignItems: "center",
  },
  errorText: {
    color: "#EF4444", // text-red-500
    fontSize: 18,
    fontWeight: "600",
  },
  blockOverlay: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  blockText: {
    color: "white",
    fontSize: 22,
    fontWeight: "bold",
    textAlign: "center",
    padding: 20,
  },
});

export default VideoScreen;