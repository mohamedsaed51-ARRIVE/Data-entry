# ARRIVE Volume Dashboard — لوحة الحجم المجمعة

داشبورد مجمّع لشيتات `Volume tracking <Month> <Year>`. نفس بنية مشروع Operations Dashboard:
Backend بـ Google Apps Script + واجهة `index.html` + ARRIVE Design System.

## الملفات
- `Code.gs` — الـ Backend: قراءة الشهور المسجلة في `Registry`، تجميعها في أوراق بيانات، وخدمة الـ Web App.
- `index.html` — الواجهة (Vanilla JS + Chart.js) والـ tokens مدمجة فيها.
- `design-system/arrive-tokens.css` — الـ tokens المعتمدة (منسوخة حرفيًا من Opration-d). غيّر الألوان من هنا فقط ثم شغّل `python3 design-system/build.py`.
- `tests/test_parsers.js` — اختبار منطق القراءة على صفوف حقيقية من الشيتات (`node tests/test_parsers.js`).

## التركيب (مرة واحدة)
1. أنشئ Google Sheet جديد (مثلًا `ARRIVE – Consolidated Volume`) ← Extensions ← Apps Script.
2. الصق `Code.gs`، وأضف ملف HTML باسم `index` بالظبط والصق فيه `index.html`.
3. شغّل `setup` (وافق على الصلاحيات): تتكون ورقة `Registry` وفيها لينكات الشهور الخمسة (يونيو – أكتوبر 2026).
4. شغّل `refreshAll` أو من قائمة ARRIVE Dashboard ← تحديث الكل. تتكون: `Delivery_Data` و`Pickup_Data` و`Daily_Data` و`Checks`.
5. Deploy ← New deployment ← Web app (Execute as: Me).
6. اختياري: ARRIVE Dashboard ← تفعيل التحديث اليومي.

حسابك لازم يكون له صلاحية فتح الشيتات الشهرية.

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
- **حالة التحقق:** منطق القراءة اتجرب على بيانات حقيقية، والواجهة اتجربت ببيانات تجريبية. لم يُشغَّل الكود بعد داخل Apps Script على الشيتات الفعلية.
