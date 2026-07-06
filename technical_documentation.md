# دكّان — الوثائق التقنية للمطورين (Technical Documentation)
**نظام إدارة المتاجر متعدد المستأجرين | Multi-Tenant SaaS POS Platform**
*الإصدار 1.1 — يوليو 2026*

---

## 1. المعمارية التقنية للمشروع (Architecture Overview)

يعتمد نظام **دكّان** على بنية سحابية هجينة تدعم العمل المتزامن أونلاين وأوفلاين (Cloud-Edge Hybrid Multi-Tenant SaaS). 

### المكدس البرمجي (Tech Stack)
* **واجهة المستخدم (Frontend)**: React 19 + TypeScript.
* **إدارة الحالة (State Management)**: Zustand 5 لإدارة الجلسات وسلة البيع والمخزون بشكل خفيف وسريع.
* **التنقل (Routing)**: React Router DOM 7.
* **قاعدة البيانات السحابية (Production Database)**: Turso (libSQL) لقواعد البيانات الموزعة سحابياً.
* **قاعدة البيانات المحلية (Offline Database)**: SQLite عبر IndexedDB/OPFS لتمكين العمل دون اتصال بالإنترنت.
* **الخلفية والـ API (Serverless Backend)**: Netlify/Vercel Serverless Functions.
* **التصميم والأسلوب (Styling)**: Vanilla CSS + CSS Variables لإنشاء نظام ألوان متسق وديناميكي يدعم الوضع الليلي والنهاري ومختلف الشاشات (Responsive Design).
* **الأيقونات**: Lucide React.
* **التصدير والطباعة**: html2pdf.js لإنشاء كشوف الحسابات.

---

## 2. بنية قاعدة البيانات وعلاقات الجداول (Database Schema & Relations)

تتألف قاعدة البيانات من 20+ جدولاً مبنية على مبدأ **عزل البيانات عبر المعرّف (Tenant ID Isolation)**. جميع الجداول (باستثناء الجداول العامة الخاصة بالمنصة) تحتوي على حقل `tenant_id` لضمان عزل كامل بين المستأجرين.

### الجداول الأساسية وعلاقاتها (Entity-Relationship Blueprint)

```mermaid
erDiagram
    tenants ||--o{ users : "has"
    tenants ||--o{ products : "owns"
    tenants ||--o{ customers : "manages"
    tenants ||--o{ sales : "registers"
    tenants ||--o{ debts : "tracks"
    tenants ||--o{ tenant_payments : "logs"
    tenants ||--o{ tenant_invoices : "billing"
    tenants ||--o{ support_tickets : "submits"
    
    users ||--o{ user_permissions : "granted"
    
    products ||--o{ inventory_movements : "records"
    products ||--o{ sale_items : "contained_in"
    products ||--o{ promotions : "applied_to"
    
    sales ||--o{ sale_items : "contains"
    sales ||--o{ product_returns : "refunds"
    
    customers ||--o{ debts : "owes"
    debts ||--o{ debt_logs : "tracks_payments"
    
    product_returns ||--o{ return_items : "contains"
```

### توصيف الجداول (Schema Dictionary)
1. **tenants**: بيانات المتجر، كود المستأجر (`client_code`)، الباقة، تاريخ الانتهاء، الحالة (`active` أو `suspended`)، وهاتف التواصل وصورة الشعار.
2. **users**: المستخدمون لكل متجر مع تشفير كلمات المرور باستخدام `bcrypt`.
3. **user_permissions**: مصفوفة صلاحيات تفصيلية (26 صلاحية) لكل مستخدم تنعكس مباشرة على التبويبات التي تظهر له في الواجهة.
4. **products**: المنتجات مع الباركود، أسعار الشراء والبيع، العملة (SAR / YER)، الكمية الحالية، وتاريخ الانتهاء.
5. **inventory_movements**: حركات الوارد والصادر للمنتجات لضمان تعقب دقيق للمخزون.
6. **sales**: الفواتير الإجمالية متضمنة قيم الخصم وتاريخ الإنشاء واسم البائع.
7. **sale_items**: تفاصيل كل فاتورة بيع والمنتجات المرتبطة بها وأسعارها وقت البيع.
8. **debts & debt_logs**: تعقب الديون لكل عميل والعمليات والدفعات الجزئية التي يسددها.
9. **financial_costs**: مصاريف المتجر التشغيلية لتمكين حساب صافي الأرباح.
10. **platform_settings**: إعدادات النظام العام للمنصة (مثل وضع الصيانة، إعدادات التسعير الافتراضية).

---

## 3. آلية عزل البيانات والأمان (Multi-Tenancy & Security)

### 1. عزل البيانات (Logical Data Isolation)
يتم تمرير رأس طلب (Header) أو عامل تصفية استعلام في مسارات الـ API يحتوي على `tenant_id`. عند تنفيذ أي استعلام SQL على السيرفر، يتم إرفاق الفلتر تلقائياً:
```sql
SELECT * FROM products WHERE tenant_id = ? AND barcode = ?
```
المستأجر ذو المعرّف `0` يمثل **إدارة المنصة (SysAdmin)** وهي الوحيدة المخولة برؤية البيانات مجمعة والتحكم في المتاجر والاشتراكات.

### 2. التحقق من التراخيص (Subscription Enforcement)
مع كل عملية تسجيل دخول أو طلب بيانات للـ Dashboard، يقوم الـ backend بفحص ترخيص المتجر:
* التحقق من أن حالة المتجر `status === 'active'`.
* التحقق من أن `subscription_expires_at` أكبر من الوقت الحالي.
* في حال تعليق المتجر أو انتهاء اشتراكه، يُرجع السيرفر كود `403 Forbidden` ويُعرض للمستخدم شاشة تجميد المتجر مع خيار التواصل مع الإدارة.

---

## 4. مستودع البيانات المزدوج (Repository Pattern & Offline Sync)

يستخدم النظام معمارية **Repository Pattern** لعزل طريقة تخزين البيانات عن واجهة المستخدم.

```
                  ┌──────────────────────┐
                  │    UI Components     │
                  └──────────┬───────────┘
                             ▼
                  ┌──────────────────────┐
                  │    IRepository       │
                  └──────────┬───────────┘
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
┌──────────────────────┐           ┌──────────────────────┐
│   TursoRepository    │           │   SQLiteRepository   │
│ (Online - JSON API)  │           │  (Offline - Indexed) │
└──────────────────────┘           └──────────────────────┘
```

* **الوضع المتصل (Online)**: يرسل `TursoRepository` الطلبات لـ Netlify/Vercel Serverless Functions والتي تتخاطب بدورها مع قاعدة بيانات Turso السحابية.
* **الوضع المنفصل (Offline)**: يستخدم `SQLiteRepository` نسخة قاعدة بيانات محلية مبنية داخل المتصفح (WebAssembly SQLite + IndexedDB/OPFS). يتم تسجيل كافة حركات المبيعات محلياً ومزامنتها بمجرد استعادة الاتصال.

---

## 5. هيكلية الـ APIs والمسارات (Netlify Serverless Routing)

عند النشر على بيئة الإنتاج في Netlify، يتم دمج وتوجيه كافة نداءات الـ API إلى ملف مركزي واحد (`netlify/functions/api.ts`) عبر التوجيه التالي في ملف `netlify.toml`:

```toml
[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/api"
  status = 200
```

### بنية ملف التوجيه المركزي `api.ts`
يقوم هذا الملف بقراءة الـ HTTP Method ومسار الطلب (`event.path`) والبارامترات ومطابقتها يدوياً كـ Router:
* **التوثيق**: `POST /api/auth/login`
* **المتاجر**: `GET/POST/PUT/DELETE /api/tenants`
* **المبيعات والتقارير**: `GET/POST /api/sales` & `GET /api/reports?type=dashboard|audit|inventory`
* **إعدادات المنصة**: `GET/POST /api/system/settings`

أما في بيئة التطوير المحلية (Local Development)، يستعمل Vite نظام Middleware Proxy يقوم بتوجيه النداءات محلياً إلى ملفات الـ TypeScript الفردية في مجلد `api/` لتسهيل البرمجة واختبار الأجزاء بشكل منفصل قبل البناء والنشر.

---

## 6. النظام الجديد للـ SysAdmin (Modular SysAdmin Dashboard)

تمت إعادة هيكلة لوحة تحكم مدير النظام العام (SysAdmin) من ملف وحيد ضخم إلى نظام موديولار مستقل لسهولة الصيانة والتطوير مستقبلاً في مجلد `src/ui/sysadmin/`:

1. **DashboardSummary**: إحصائيات عامة للمنصة (عدد المشتركين، الإيرادات الكلية، الاشتراكات النشطة، أحدث العمليات).
2. **StoresManagement**: لوحة التحكم بالمستأجرين (إنشاء متجر، تجميد/تفعيل متجر، تمديد الاشتراك، تعديل بيانات المتجر والشعار).
3. **GlobalUsers**: إدارة حسابات مستخدمي المنصة وتعديل صلاحياتهم للوصول للميزات المختلفة.
4. **PlatformBilling**: متابعة فواتير المنصة للمشتركين وتأكيد تحصيل المدفوعات وتطبيق الكوبونات العامة.
5. **SupportTickets**: متابعة بطاقات الدعم الفني المرسلة من المتاجر وحلها والرد عليها مباشرة.
6. **GlobalAuditLogs**: سجل التدقيق العام لمراقبة كافة الحركات على النظام ومعرفة من قام بأي تعديل ومتى.
7. **SystemAnnouncements**: نشر التعميمات والإشعارات الهامة لتظهر لجميع المتاجر في أعلى الشاشة.
8. **SystemSettings**: إعدادات الخيارات العامة للمنصة، تفعيل وضع الصيانة، وتحديث كلمات مرور حسابات المشرفين.

---

## 7. إعداد بيئة التطوير والتشغيل المحلي (Setup & Installation)

### المتطلبات الأساسية
* Node.js v18+.
* مفتاح وصول وقاعدة بيانات على Turso (أو استخدام SQLite محلي بديل).

### خطوات التشغيل المحلي
1. قم بتهيئة ملف الإعدادات البيئية `.env` في المجلد الرئيسي:
   ```env
   TURSO_DATABASE_URL=libsql://your-db-name.turso.io
   TURSO_AUTH_TOKEN=your-auth-token
   ALLOWED_ORIGINS=http://localhost:5173
   ```
2. تثبيت الحزم والمكتبات:
   ```bash
   npm install
   ```
3. تهيئة وبناء قاعدة البيانات وتعبئتها بالبيانات التجريبية:
   ```bash
   npm run db:setup
   ```
4. تشغيل خادم التطوير المحلي:
   ```bash
   npm run dev
   ```
5. لإنشاء حزمة الإنتاج الجاهزة للنشر:
   ```bash
   npm run build
   ```
   *ملاحظة: ناتج البناء سيصدر في مجلد `dist/` جاهزاً للرفع على Netlify.*
