# حل مشكلة Expo Go - Failed to download remote update

## الإصلاحات المنفذة:

1. ✅ تعطيل EAS Updates في `app.json`
2. ✅ تغيير `appVersionSource` إلى `local` في `eas.json`
3. ✅ إزالة `projectId` من `app.json`
4. ✅ إضافة إعدادات `.expo/settings.json` لاستخدام LAN mode
5. ✅ إزالة `owner` من `app.json`

## خطوات التشغيل:

### 1. تنظيف الكاش:
```bash
npx expo start --clear
```

### 2. استخدام LAN mode:
عندما يظهر QR Code، اضغط `s` لفتح الإعدادات، ثم اختر:
- `Connection type: LAN`
- تأكد من أن عنوان IP هو `192.168.1.7`

### 3. في Expo Go:
- أغلق التطبيق تماماً (swipe away)
- افتح Expo Go مرة أخرى
- امسح QR Code الجديد

### 4. إذا استمرت المشكلة:
```bash
# أوقف السيرفر (Ctrl+C)
# ثم شغله بهذا الأمر:
npx expo start --lan --clear
```

## ملاحظات مهمة:

- ✅ تأكد من أن اللاب والموبايل على نفس شبكة Wi-Fi
- ✅ تأكد من أن عنوان IP الحالي هو `192.168.1.7` (تحقق بـ `ipconfig`)
- ✅ إذا تغير عنوان IP، قم بتحديثه في `services/api.ts` و `app/support.tsx`
- ✅ تأكد من أن Firewall لا يمنع الاتصال

## إذا لم يعمل:

جرب استخدام Tunnel mode:
```bash
npx expo start --tunnel
```

أو استخدم Development Build بدلاً من Expo Go:
```bash
npx expo run:android
```




