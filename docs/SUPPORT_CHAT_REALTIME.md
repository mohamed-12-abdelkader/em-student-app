# Real-Time Support Chat - Documentation

## نظرة عامة

تم تطوير نظام Real-Time Chat للدعم الفني باستخدام Socket.io مع React Native و Expo. النظام يعمل بشكل مشابه لـ WhatsApp مع تحديثات فورية للرسائل.

## الملفات الرئيسية

### 1. `services/support-socket.ts`
Socket Service شامل يدير الاتصال بـ Socket.io:
- إدارة الاتصال والانفصال التلقائي
- معالجة الأحداث المختلفة (رسائل، حالة، typing)
- إعادة الاتصال التلقائي عند انقطاع الاتصال
- دعم متعدد لأسماء الأحداث (للتوافق مع Backend مختلف)

### 2. `hooks/useSupportChat.ts`
Custom React Hook لاستخدام Socket Service بسهولة:
- إدارة State تلقائية
- معالجة دورة حياة المكون (mount/unmount)
- معالجة تغييرات حالة التطبيق (foreground/background)
- منع الازدواجية في الرسائل

### 3. `app/support.tsx`
شاشة الدعم الفني المحدثة:
- استخدام الـ Hook الجديد
- Real-Time updates للرسائل
- Typing indicators
- Message status updates

## المميزات

### ✅ Real-Time Updates
- الرسائل تظهر فوراً عند الإرسال والاستقبال
- لا حاجة لـ Refresh أو إعادة فتح الشاشة
- تحديثات فورية للحالة (delivered/read)

### ✅ Typing Indicators
- إظهار مؤشر الكتابة عند كتابة المستخدم
- إخفاء تلقائي بعد 3 ثواني
- دعم متعدد المستخدمين

### ✅ Connection Management
- إعادة الاتصال التلقائي عند انقطاع الاتصال
- معالجة تغييرات حالة التطبيق (foreground/background)
- Cleanup تلقائي عند إغلاق الشاشة

### ✅ Message Status
- تحديث فوري لحالة الرسائل (sent → delivered → read)
- تتبع وقت التسليم والقراءة

## كيفية الاستخدام

### في المكونات

```typescript
import { useSupportChat } from '@/hooks/useSupportChat';

function MyChatScreen() {
  const chatId = 123; // من API أو state
  
  const {
    isConnected,
    messages,
    typingUser,
    sendMessage,
    sendTyping,
    markAsRead,
  } = useSupportChat({
    chatId,
    autoConnect: true,
    onMessageReceived: (message) => {
      console.log('New message:', message);
    },
  });

  return (
    // UI هنا
  );
}
```

### إرسال رسالة

```typescript
// إرسال عبر Socket (فوري)
socketSendMessage('Hello!');

// إرسال عبر API (للحفظ في DB)
const response = await baseUrl.post('/api/support/messages', {
  text: 'Hello!',
  chat_id: chatId,
});
```

### إرسال Typing Indicator

```typescript
// عند بدء الكتابة
sendTyping(true);

// عند التوقف (يتم تلقائياً بعد 3 ثواني)
sendTyping(false);
```

## الأحداث المدعومة

### من Backend إلى Frontend

- `support:new-message` - رسالة جديدة
- `message:receive` - رسالة مستلمة (اسم بديل)
- `support:message-status-updated` - تحديث حالة الرسالة
- `message:status` - تحديث حالة (اسم بديل)
- `support:user-typing` - مؤشر الكتابة
- `typing` - مؤشر الكتابة (اسم بديل)
- `conversation:update` - تحديث المحادثة
- `notification:new` - إشعار جديد

### من Frontend إلى Backend

- `support:join-chat` - الانضمام للشات
- `chat:join` - الانضمام (اسم بديل)
- `support:send-message` - إرسال رسالة
- `message:send` - إرسال رسالة (اسم بديل)
- `support:typing` - إرسال مؤشر الكتابة
- `typing` - مؤشر الكتابة (اسم بديل)
- `support:mark-read` - تحديد الرسالة كمقروءة
- `message:read` - تحديد كمقروءة (اسم بديل)

## ملاحظات مهمة

### Backend Requirements

يجب أن يدعم Backend الأحداث التالية:

1. **عند إرسال رسالة:**
   - يجب إرسال الحدث `support:new-message` أو `message:receive` لجميع المستخدمين في الـ room
   - يجب حفظ الرسالة في DB

2. **عند تحديث الحالة:**
   - يجب إرسال `support:message-status-updated` أو `message:status`

3. **عند الكتابة:**
   - يجب إرسال `support:user-typing` أو `typing` للمستخدمين الآخرين

### Room Management

يجب أن يستخدم Backend Rooms بناءً على `chat_id`:
- Room name: `support-chat-{chatId}` أو `chat-{chatId}`

### Authentication

يتم إرسال Token في `auth` object عند الاتصال:
```typescript
{
  auth: { token: 'your-jwt-token' }
}
```

## Troubleshooting

### الرسائل لا تظهر فوراً

1. تحقق من أن Socket متصل: `isConnected === true`
2. تحقق من console logs للأحداث
3. تأكد من أن Backend يرسل الأحداث بشكل صحيح

### إعادة الاتصال لا تعمل

1. تحقق من `reconnection` settings في Socket config
2. تأكد من أن Backend يدعم إعادة الاتصال
3. تحقق من network connectivity

### ازدواجية في الرسائل

- النظام يمنع الازدواجية تلقائياً
- إذا حدثت، تحقق من أن Backend لا يرسل نفس الرسالة مرتين

## Production Checklist

- [x] Real-Time updates للرسائل
- [x] Typing indicators
- [x] Message status updates
- [x] Auto-reconnection
- [x] App state handling
- [x] Error handling
- [x] Duplicate prevention
- [x] Cleanup on unmount

## التطوير المستقبلي

- [ ] Push notifications للرسائل الجديدة
- [ ] Read receipts تفصيلية
- [ ] Message reactions
- [ ] File upload progress
- [ ] Voice message playback controls




