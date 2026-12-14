# ARRIVE Volume Dashboard — لوحة الحجم المجمعة

داشبورد مجمّع لشيتات `Volume tracking <Month> <Year>`. نفس بنية مشروع Operations Dashboard:
Backend بـ Google Apps Script + واجهة `index.html` + ARRIVE Design System.

## الملفات
- `Code.gs` — الـ Backend: قراءة الشهور المسجلة في `Registry`، تجميعها في أوراق بيانات، وخدمة الـ Web App.
- `index.html` — الواجهة (Vanilla JS + Chart.js) والـ tokens مدمجة فيها.
- `design-system/arrive-tokens.css` — الـ tokens المعتمدة (منسوخة حرفيًا من Opration-d). غيّر الألوان من هنا فقط ثم شغّل `python3 design-system/build.py`.
- `appsscript.json` — إعدادات المشروع (تفعيل Sheets API).
- `tests/test_parsers.js` — اختبار منطق القراءة على صفوف حقيقية (`node tests/test_parsers.js`).
- `tests/test_refresh.js` — اختبار التحديث بمحاكاة Apps Script: التحديث التدريجي، حد الوقت، الأخطاء، المسار البديل (`node tests/test_refresh.js`).
- `tests/test_issues.js` — اختبار قواعد مشاكل الداتا (`node tests/test_issues.js`).
- `tests/test_ui.js` — اختبار منطق الواجهة بمحاكاة DOM (`node tests/test_ui.js`).

## التركيب (مرة واحدة)
1. أنشئ Google Sheet جديد (مثلًا `ARRIVE – Consolidated Volume`) ← Extensions ← Apps Script.
2. الصق `Code.gs`، وأضف ملف HTML باسم `index` بالظبط والصق فيه `index.html`.
3. **فعّل خدمة Google Sheets API** (مهم للسرعة): في محرر Apps Script اضغط **+** جنب Services ← اختر **Google Sheets API** ← Add. (أو Project Settings ← Show appsscript.json ← استبدله بمحتوى `appsscript.json` من الريبو.) بدونها الكود يشتغل لكن أبطأ بكثير لأنه يفتح الملف كله.
4. شغّل `setup` (وافق على الصلاحيات): تتكون ورقة `Registry` وفيها لينكات الشهور الخمسة (يونيو – أكتوبر 2026).
5. شغّل `refreshAll` أو من قائمة ARRIVE Dashboard ← تحديث الكل. تتكون: `Delivery_Data` و`Pickup_Data` و`Daily_Data` و`Checks`.
6. Deploy ← New deployment ← Web app (Execute as: Me). **عند تحديث الكود لاحقًا:** Deploy ← Manage deployments ← ✏️ ← Version: New version ← Deploy (بنفس اللينك، بدل New deployment).
7. اختياري: ARRIVE Dashboard ← تفعيل التحديث اليومي.

حسابك لازم يكون له صلاحية فتح الشيتات الشهرية.

## لو ظهر Exceeded maximum execution time
- أول سبب محتمل: خدمة Sheets API غير مفعّلة (الخطوة 3)، فالكود يفتح الملفات الشهرية كاملة وفيها `Source` بـ120 ألف صف.
- شغّل ARRIVE Dashboard ← **تشخيص البطء** وابعت لي النتيجة: بتوضح وقت القراءة والتحليل وهل الـ API مفعّل.
- الكود بيوقف نفسه قبل حد الـ 6 دقايق (4.5 دقيقة) ويكمل في التشغيل التالي: الشهور المؤجلة تظهر في `Registry` بحالة «مؤجل» — شغّل التحديث تاني.
- بعد أول قراءة، التحديث العادي يعيد قراءة **آخر شهرين فقط**. «تحديث كامل» يعيد قراءة كل الشهور.

## كل شهر جديد
1. حط لينك الشيت الجديد في أول صف فاضي في `Registry` (العمود A، والعمود B = `Y`).
2. ARRIVE Dashboard ← تحديث الكل.
3. الشهر بيتعرف من عنوان ورقة `delivery performance`؛ لو فشل اكتب `YYYY-MM` في العمود C.
4. راجع عمود "الحالة" في `Registry` وورقة `Checks`.

## قواعد القراءة
- المصدر من كل شهر: ورقة `delivery performance` (delivered / inprogress / return / returned / compensated) وورقة `daily pick up` (إجمالي والحجم اليومي).
- الأعمدة تُقرأ **بأسماء العناوين** لأن ترتيب أعمدة `daily pick up` يتغير بين الشهور (days since last pickup ← Customer Status ← Data entery).
- صف Grand Total لا يُستخدم (مكسور في أكتوبر: 0 و#DIV/0!)؛ الإجماليات تُحسب من صفوف الراسلين.
- أسماء مديري الحسابات تُوحَّد (`Fatma omar` = `Fatma Omar`)، و`#N/A` تظهر «غير محدد».
- الحسابات التي عليها «برجاء الرجوع للحسابات / غير قابل للفتح» تُعلَّم بشارة «مراجعة حسابات».
- النسب = الحالة ÷ إجمالي الشحنات في نفس الشهر.

## حدود معروفة
- المرحلة 1 تعتمد على الأوراق المجمعة فقط. ورقة `Source` (~120 ألف صف) وتحليل المحافظات/الفروع/التحصيل/عمر الشحنة غير مشمولة (مرحلة 2).
- `Checks` تقارن إجمالي التسليم بإجمالي البيك أب وبالصف العلوي في الشيت الأصلي؛ الفروق الكبيرة تظهر كتنبيه ويجب مراجعتها.
- **حالة التحقق:** منطق القراءة اتجرب على صفوف حقيقية، والتحديث اتجرب بمحاكاة Apps Script، والواجهة ببيانات تجريبية. أول تشغيل فعلي على الشيتات كشف تجاوز وقت التنفيذ (إصدار 0.1.0)، والإصدار 0.2.0 يعالجه لكن **لم يُجرَّب بعد على شيتاتك الفعلية**.

## النشر على Vercel (اختياري)
1. في Apps Script: شغّل ARRIVE Dashboard ← **مفتاح الوصول لـ Vercel** واحفظ المفتاح.
2. Deploy ← Manage deployments ← ✏️ ← New version، وتأكد أن **Who has access = Anyone** (المفتاح هو الحماية).
3. ضع رابط الـ Web App (المنتهي بـ `/exec`) في `config.js` في `apiUrl`، ثم اعمل commit.
4. في Vercel: Add New ← Project ← استورد الريبو ← Deploy (Framework: Other، بدون Build Command).
5. افتح الموقع؛ سيطلب المفتاح مرة واحدة ويحفظه في المتصفح.
- لتغيير المفتاح: شغّل «مفتاح الوصول لـ Vercel» تاني (المفتاح القديم يتوقف).
- **لم يُجرَّب على Vercel/Apps Script فعليًا**؛ تأكد من أن fetch للـ `/exec` يعمل من متصفحك (CORS).
