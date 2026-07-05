// src/ui/layouts/SysAdminLayout.tsx
import React, { useEffect, useState } from 'react';
import { useAuthStore } from '../../store/authStore';
import { useSalesStore } from '../../store/salesStore';
import { tenantRepo, settingsRepo, auditRepo, userRepo, paymentRepo } from '../../core/repositories/turso';
import type { Tenant, TenantSettings, TenantPayment } from '../../core/repositories/interfaces';
import { strings } from '../../i18n';
import { 
  ShieldAlert, 
  Store, 
  LogOut, 
  X, 
  Users, 
  Database,
  LifeBuoy,
  CreditCard,
  Megaphone,
  Settings,
  KeyRound,
  FileText,
  Menu
} from 'lucide-react';
import { api } from '../../core/api/client';

// Import Modular Components
import { DashboardSummary } from '../sysadmin/DashboardSummary';
import { StoresManagement } from '../sysadmin/StoresManagement';
import { GlobalUsers } from '../sysadmin/GlobalUsers';
import { PlatformBilling } from '../sysadmin/PlatformBilling';
import { SupportTickets } from '../sysadmin/SupportTickets';
import { GlobalAuditLogs } from '../sysadmin/GlobalAuditLogs';
import { SystemAnnouncements } from '../sysadmin/SystemAnnouncements';
import { SystemSettings } from '../sysadmin/SystemSettings';

const SysAdminLayout: React.FC = () => {
  const { logout, user: sysUser } = useAuthStore();
  const { loadAuditLogs } = useSalesStore();

  const [activeTab, setActiveTab] = useState<'dashboard' | 'stores' | 'users' | 'billing' | 'support' | 'audit' | 'broadcast' | 'settings'>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  // Data States
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantSettingsMap, setTenantSettingsMap] = useState<{ [id: string]: TenantSettings }>({});
  const [globalUsers, setGlobalUsers] = useState<any[]>([]);
  const [payments, setPayments] = useState<TenantPayment[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [supportTickets, setSupportTickets] = useState<any[]>([]);

  // Feedback States
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Change Admin Password Modal
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');

  // Permissions Modal
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [permTargetUser, setPermTargetUser] = useState<any | null>(null);
  const [permissionsState, setPermissionsState] = useState<Record<string, boolean>>({});

  const fetchSysAdminData = async () => {
    try {
      const allTenants = await tenantRepo.getAll();
      const activeStores = allTenants.filter(t => t.id !== '0');
      
      const settingsMap: { [id: string]: TenantSettings } = {};
      for (const store of activeStores) {
        const settings = await settingsRepo.getByTenantId(store.id);
        if (settings) {
          settingsMap[store.id] = settings;
        }
      }

      setTenants(activeStores);
      setTenantSettingsMap(settingsMap);

      const usersRaw = await userRepo.getAll();
      const storeMap = new Map(allTenants.map(t => [t.id, t.store_name]));
      
      const enrichedUsers = usersRaw.map((u: any) => ({
        ...u,
        store_name: storeMap.get(u.tenant_id) || 'مدير النظام العام'
      }));

      setGlobalUsers(enrichedUsers);

      const pmts = await paymentRepo.getAll();
      setPayments(pmts);

      const invs = await api.invoices.getAll().catch(() => []);
      setInvoices(invs);

      const cps = await api.platform.coupons.getAll().catch(() => []);
      setCoupons(cps);

      const pms = await api.platform.paymentMethods.getAll().catch(() => []);
      setPaymentMethods(pms);

      const tks = await api.support.tickets.getAll().catch(() => []);
      setSupportTickets(tks);
    } catch (e) {
      console.error('Error fetching system administration data:', e);
    }
  };

  useEffect(() => {
    fetchSysAdminData();
    loadAuditLogs('0');

    const interval = setInterval(() => {
      fetchSysAdminData();
      loadAuditLogs('0');
    }, 30000);

    return () => clearInterval(interval);
  }, [loadAuditLogs]);

  // Handler for custom message alerts auto-clearing
  useEffect(() => {
    if (success || error) {
      const timer = setTimeout(() => {
        setSuccess(null);
        setError(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [success, error]);

  const handleOpenPermissions = async (user: any) => {
    setError(null);
    setSuccess(null);
    try {
      const perms = await userRepo.getPermissions(user.id);
      const defaults: Record<string, boolean> = {
        'dashboard.read': true,
        'sales.read': true,
        'sales.create': true,
        'sales.delete': false,
        'inventory.read': true,
        'inventory.add': false,
        'inventory.edit': false,
        'inventory.delete': false,
        'customers.read': true,
        'customers.add': true,
        'customers.edit': false,
        'customers.delete': false,
        'debts.read': true,
        'debts.add': true,
        'debts.edit': false,
        'debts.delete': false,
        'returns.read': true,
        'returns.add': true,
        'costs.read': false,
        'costs.add': false,
        'costs.edit': false,
        'costs.delete': false,
        'reports.read': false,
        'rates.read': true,
        'rates.edit': false,
        'printSettings.read': false,
        'backup.read': false,
        'promotions.read': true,
        'promotions.add': false,
        'promotions.delete': false,
      };

      setPermissionsState({ ...defaults, ...perms });
      setPermTargetUser(user);
      setShowPermissionsModal(true);
    } catch (e) {
      console.error(e);
      setError('فشل تحميل صلاحيات هذا المستخدم');
    }
  };

  const handleSavePermissions = async () => {
    if (!permTargetUser) return;
    setError(null);
    setSuccess(null);
    setIsLoading(true);
    try {
      await userRepo.savePermissions(permTargetUser.id, permTargetUser.tenant_id, permissionsState);
      
      await auditRepo.create({
        tenant_id: '0',
        action: `تعديل صلاحيات حساب الموظف: ${permTargetUser.username} بمتجر: ${permTargetUser.store_name}`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم تحديث صلاحيات الحساب "${permTargetUser.username}" بنجاح.`);
      setShowPermissionsModal(false);
      setPermTargetUser(null);
      await fetchSysAdminData();
    } catch (err) {
      console.error(err);
      setError('حدث خطأ أثناء حفظ الصلاحيات');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangeAdminPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPasswordInput !== confirmPasswordInput) {
      setError('كلمة المرور الجديدة وتأكيدها غير متطابقتين');
      return;
    }

    setIsLoading(true);
    try {
      await api.system.changePassword({
        currentPassword: currentPasswordInput,
        newPassword: newPasswordInput
      });

      await auditRepo.create({
        tenant_id: '0',
        action: 'تغيير كلمة مرور حساب مشرف النظام العام بنجاح',
        performed_by: 'sysadmin'
      });

      setSuccess('تم تغيير كلمة مرور مشرف النظام بنجاح.');
      setShowChangePasswordModal(false);
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
    } catch (err: any) {
      console.error(err);
      setError('فشل تغيير كلمة المرور: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const sidebarItems = [
    { id: 'dashboard', label: 'لوحة القيادة والسحابة', icon: <Database size={18} /> },
    { id: 'stores', label: 'إدارة المتاجر والشركاء', icon: <Store size={18} /> },
    { id: 'users', label: 'حسابات المستخدمين والموظفين', icon: <Users size={18} /> },
    { id: 'billing', label: 'الفوترة، المقبوضات والكوبونات', icon: <CreditCard size={18} /> },
    { id: 'support', label: 'تذاكر الدعم ومساندة العملاء', icon: <LifeBuoy size={18} /> },
    { id: 'audit', label: 'سجلات النشاطات والعمليات', icon: <FileText size={18} /> },
    { id: 'broadcast', label: 'بث التعميمات والإعلانات', icon: <Megaphone size={18} /> },
    { id: 'settings', label: 'إعدادات المنصة والصيانة', icon: <Settings size={18} /> },
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: 'var(--background)', direction: 'rtl' }}>
      
      {/* Mobile Sidebar Toggle */}
      <button 
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        className="sysadmin-mobile-toggle"
        style={{
          position: 'fixed',
          bottom: '20px',
          left: '20px',
          zIndex: 201,
          backgroundColor: 'var(--primary)',
          color: 'white',
          border: 'none',
          padding: '0.75rem',
          borderRadius: '50%',
          boxShadow: '0 4px 10px rgba(0,0,0,0.15)',
          cursor: 'pointer'
        }}
      >
        <Menu size={24} />
      </button>

      {/* Sidebar Backdrop (mobile) */}
      {isSidebarOpen && (
        <div 
          className="sysadmin-sidebar-backdrop"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar Layout */}
      <aside 
        style={{
          width: '260px',
          backgroundColor: 'var(--surface)',
          borderLeft: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 200,
          transition: 'all 0.3s',
          flexShrink: 0
        }}
        className={`sysadmin-sidebar ${isSidebarOpen ? 'open' : ''}`}
      >
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ padding: '0.5rem', backgroundColor: 'var(--secondary-bg)', color: 'var(--secondary)', borderRadius: '10px' }}>
            <ShieldAlert size={24} />
          </div>
          <div>
            <h4 style={{ margin: 0, fontWeight: '900', color: 'var(--text)' }}>لوحة التحكم للمشرف</h4>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>إدارة نظام دكّان POS</span>
          </div>
        </div>

        <nav style={{ padding: '1rem 0.5rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          {sidebarItems.map(item => (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id as any);
                setIsSidebarOpen(false);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.65rem 0.75rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: activeTab === item.id ? 'var(--primary-lighter)' : 'transparent',
                color: activeTab === item.id ? 'var(--primary)' : 'var(--text)',
                fontWeight: activeTab === item.id ? 'bold' : 'normal',
                cursor: 'pointer',
                textAlign: 'right',
                transition: 'all 0.2s'
              }}
            >
              {item.icon}
              <span style={{ fontSize: '0.85rem' }}>{item.label}</span>
            </button>
          ))}
        </nav>

        {/* Sidebar Footer */}
        <div style={{ padding: '1rem', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <button
            onClick={() => setShowChangePasswordModal(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.5rem',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: 'transparent',
              color: 'var(--text-muted)',
              fontSize: '0.8rem',
              cursor: 'pointer',
              textAlign: 'right'
            }}
          >
            <KeyRound size={16} />
            <span>تغيير كلمة المرور</span>
          </button>
          
          <button
            onClick={logout}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.5rem',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: 'var(--secondary-bg)',
              color: 'var(--secondary)',
              fontSize: '0.8rem',
              fontWeight: 'bold',
              cursor: 'pointer',
              textAlign: 'right'
            }}
          >
            <LogOut size={16} />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace content */}
      <main className="sysadmin-main" style={{ flex: 1, padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', overflowY: 'auto', minWidth: 0 }}>
        
        {/* Alerts & Messages */}
        {error && (
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', backgroundColor: 'var(--secondary-bg)', color: 'var(--secondary)', padding: '0.75rem 1rem', borderRight: '4px solid var(--secondary)' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>{error}</span>
          </div>
        )}

        {success && (
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', backgroundColor: 'var(--success-bg)', color: 'var(--success)', padding: '0.75rem 1rem', borderRight: '4px solid var(--success)' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>{success}</span>
          </div>
        )}

        {/* Active view switch */}
        {activeTab === 'dashboard' && (
          <DashboardSummary 
            tenants={tenants}
            globalUsers={globalUsers}
            payments={payments}
            supportTickets={supportTickets}
            onNavigateToTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'stores' && (
          <StoresManagement 
            tenants={tenants}
            tenantSettingsMap={tenantSettingsMap}
            onRefresh={fetchSysAdminData}
            setError={setError}
            setSuccess={setSuccess}
          />
        )}

        {activeTab === 'users' && (
          <GlobalUsers 
            tenants={tenants}
            globalUsers={globalUsers}
            onRefresh={fetchSysAdminData}
            setError={setError}
            setSuccess={setSuccess}
            handleOpenPermissions={handleOpenPermissions}
          />
        )}

        {activeTab === 'billing' && (
          <PlatformBilling 
            tenants={tenants}
            invoices={invoices}
            coupons={coupons}
            paymentMethods={paymentMethods}
            payments={payments}
            onRefresh={fetchSysAdminData}
            setError={setError}
            setSuccess={setSuccess}
          />
        )}

        {activeTab === 'support' && (
          <SupportTickets 
            tenants={tenants}
            supportTickets={supportTickets}
            onRefresh={fetchSysAdminData}
            setError={setError}
            setSuccess={setSuccess}
          />
        )}

        {activeTab === 'audit' && (
          <GlobalAuditLogs 
            tenants={tenants}
            setError={setError}
            setSuccess={setSuccess}
          />
        )}

        {activeTab === 'broadcast' && (
          <SystemAnnouncements 
            setError={setError}
            setSuccess={setSuccess}
          />
        )}

        {activeTab === 'settings' && (
          <SystemSettings 
            setError={setError}
            setSuccess={setSuccess}
          />
        )}

      </main>

      {/* MODAL: CHANGE ADMIN PASSWORD */}
      {showChangePasswordModal && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>تغيير كلمة مرور مشرف النظام</h3>
              <button onClick={() => setShowChangePasswordModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleChangeAdminPasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>كلمة المرور الحالية *</label>
                <input 
                  type="password" 
                  required 
                  value={currentPasswordInput} 
                  onChange={(e) => setCurrentPasswordInput(e.target.value)} 
                  style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} 
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>كلمة المرور الجديدة *</label>
                <input 
                  type="password" 
                  required 
                  value={newPasswordInput} 
                  onChange={(e) => setNewPasswordInput(e.target.value)} 
                  style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} 
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>تأكيد كلمة المرور الجديدة *</label>
                <input 
                  type="password" 
                  required 
                  value={confirmPasswordInput} 
                  onChange={(e) => setConfirmPasswordInput(e.target.value)} 
                  style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} 
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowChangePasswordModal(false)} className="btn btn-secondary">إلغاء</button>
                <button type="submit" disabled={isLoading} className="btn btn-primary">{isLoading ? 'جاري التعديل...' : 'تحديث كلمة المرور'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT USER PERMISSIONS */}
      {showPermissionsModal && permTargetUser && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>تخصيص صلاحيات المستخدم: {permTargetUser.username}</h3>
              <button onClick={() => { setShowPermissionsModal(false); setPermTargetUser(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                ضبط الصلاحيات المخصصة لحساب المستخدم في متجر <strong>{permTargetUser.store_name}</strong>. الصلاحيات المفعّلة تمكّنه من تفعيل العناصر المعنية في النظام.
              </p>

              {/* Permission Groups */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {[
                  {
                    title: 'نقطة البيع والمبيعات',
                    items: [
                      { key: 'sales.read', label: 'رؤية تبويب المبيعات وتاريخ الفواتير' },
                      { key: 'sales.create', label: 'إتمام المبيعات وطباعة الفاتورة' },
                      { key: 'sales.delete', label: 'إرجاع وإلغاء الفواتير (Void)' },
                    ]
                  },
                  {
                    title: 'المخزن والمنتجات',
                    items: [
                      { key: 'inventory.read', label: 'استعراض المنتجات وجدول المخزن' },
                      { key: 'inventory.add', label: 'إضافة منتجات جديدة للمخزن' },
                      { key: 'inventory.edit', label: 'تعديل المنتجات وتسوية كمياتها' },
                      { key: 'inventory.delete', label: 'حذف المنتجات من المخزن' },
                    ]
                  },
                  {
                    title: 'المديونية (الديون)',
                    items: [
                      { key: 'debts.read', label: 'رؤية تبويب المديونية وسجل التدقيق' },
                      { key: 'debts.add', label: 'تسجيل دين جديد (لعميل جديد أو قائم)' },
                      { key: 'debts.edit', label: 'تسديد دفعات ديون العملاء' },
                    ]
                  },
                  {
                    title: 'إدارة العملاء',
                    items: [
                      { key: 'customers.read', label: 'استعراض قائمة العملاء' },
                      { key: 'customers.add', label: 'إضافة عميل جديد للنظام' },
                      { key: 'customers.edit', label: 'تعديل وتحديث بيانات العملاء' },
                      { key: 'customers.delete', label: 'حذف العملاء من النظام' },
                    ]
                  },
                  {
                    title: 'المرتجعات والتكاليف والمصاريف',
                    items: [
                      { key: 'returns.read', label: 'استعراض تبويب المرتجعات وسجلها' },
                      { key: 'returns.add', label: 'تسجيل مرتجع سلع من الفواتير' },
                      { key: 'costs.read', label: 'رؤية المصاريف والتكاليف المالية للمتجر' },
                      { key: 'costs.add', label: 'إضافة مصاريف وتكاليف مالية جديدة' },
                      { key: 'costs.edit', label: 'تعديل المصاريف القائمة' },
                      { key: 'costs.delete', label: 'حذف المصاريف من النظام' },
                    ]
                  },
                  {
                    title: 'التقارير والإعدادات والخصومات',
                    items: [
                      { key: 'reports.read', label: 'استعراض التقارير الإحصائية والمالية' },
                      { key: 'rates.read', label: 'رؤية أسعار الصرف للريال اليمني/السعودي' },
                      { key: 'rates.edit', label: 'تعديل أسعار الصرف في المتجر' },
                      { key: 'printSettings.read', label: 'إدارة إعدادات الطباعة للحراري' },
                      { key: 'backup.read', label: 'النسخ الاحتياطي واستعادة البيانات' },
                      { key: 'promotions.read', label: 'رؤية قائمة العروض الترويجية النشطة' },
                      { key: 'promotions.add', label: 'إضافة عروض جديدة' },
                      { key: 'promotions.delete', label: 'حذف وإلغاء العروض' },
                    ]
                  }
                ].map((group, idx) => (
                  <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', border: '1px solid var(--border)', padding: '0.75rem', borderRadius: '8px' }}>
                    <span style={{ fontWeight: 'bold', fontSize: '0.85rem', color: 'var(--primary)', borderBottom: '1px solid var(--border)', paddingBottom: '0.25rem', marginBottom: '0.25rem' }}>{group.title}</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {group.items.map(item => (
                        <label key={item.key} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={!!permissionsState[item.key]}
                            onChange={(e) => setPermissionsState({ ...permissionsState, [item.key]: e.target.checked })}
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => { setShowPermissionsModal(false); setPermTargetUser(null); }} className="btn btn-secondary">إلغاء</button>
                <button type="button" onClick={handleSavePermissions} disabled={isLoading} className="btn btn-primary">{isLoading ? 'جاري الحفظ...' : 'حفظ الصلاحيات'}</button>
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default SysAdminLayout;
