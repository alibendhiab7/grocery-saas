// src/ui/sysadmin/StoresManagement.tsx
import React, { useState } from 'react';
import type { Tenant, TenantSettings } from '../../core/repositories/interfaces';
import { useAuthStore } from '../../store/authStore';
import { 
  Store, 
  Plus, 
  Search, 
  Settings, 
  Trash2, 
  Lock, 
  Unlock, 
  Clock, 
  RefreshCw, 
  LogIn, 
  X, 
  Check, 
  Phone,
  Image as ImageIcon
} from 'lucide-react';
import { tenantRepo, settingsRepo, auditRepo } from '../../core/repositories/turso';
import { hashPassword } from '../../core/utils/hash';

interface StoresManagementProps {
  tenants: Tenant[];
  tenantSettingsMap: { [id: string]: TenantSettings };
  onRefresh: () => Promise<void>;
  setError: (err: string | null) => void;
  setSuccess: (msg: string | null) => void;
}

export const StoresManagement: React.FC<StoresManagementProps> = ({
  tenants,
  tenantSettingsMap,
  onRefresh,
  setError,
  setSuccess
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Selected entities
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);

  // Form states
  const [newStoreName, setNewStoreName] = useState('');
  const [newClientCode, setNewClientCode] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('123456');
  const [newStorePhone, setNewStorePhone] = useState('');
  const [newStoreLogo, setNewStoreLogo] = useState('');
  const [newStorePlan, setNewStorePlan] = useState('6_gold');
  const [subscriptionTerm, setSubscriptionTerm] = useState<'30' | '90' | '180' | '365' | 'custom'>('365');
  const [customDays, setCustomDays] = useState(30);
  const [maxUsers, setMaxUsers] = useState(5);

  // Renew states
  const [renewPlan, setRenewPlan] = useState('6_gold');
  const [renewTerm, setRenewTerm] = useState<'30' | '90' | '180' | '365' | 'custom'>('365');
  const [renewCustomDays, setRenewCustomDays] = useState(30);
  const [renewMaxUsers, setRenewMaxUsers] = useState(5);

  // Settings states
  const [settingsInventory, setSettingsInventory] = useState(true);
  const [settingsSales, setSettingsSales] = useState(true);
  const [settingsReports, setSettingsReports] = useState(true);
  const [settingsEmployees, setSettingsEmployees] = useState(true);
  const [settingsMaxUsers, setSettingsMaxUsers] = useState(5);
  const [storePhone, setStorePhone] = useState('');
  const [storeLogo, setStoreLogo] = useState('');
  
  // Suspend states
  const [suspendReason, setSuspendReason] = useState('');
  const [showSuspendModal, setShowSuspendModal] = useState(false);

  // Delete confirm state
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const [loading, setLoading] = useState(false);

  const calculateSuggestedPrice = (plan: string, term: string, maxUsersCount: number, customDaysVal?: number) => {
    let days = 30;
    if (term === '30') days = 30;
    else if (term === '90') days = 90;
    else if (term === '180') days = 180;
    else if (term === '365') days = 365;
    else if (term === 'custom') days = customDaysVal || 30;

    let discount = 0;
    if (days >= 90 && days < 180) discount = 0.10;
    else if (days >= 180 && days < 365) discount = 0.20;
    else if (days >= 365) discount = 0.30;

    const monthlyRate = 10000 * (1 - discount);
    const months = days / 30;
    return Math.round(monthlyRate * months);
  };

  const handleAddStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanCode = newClientCode.toLowerCase().trim();
    if (!newStoreName || !cleanCode || !newAdminPassword) {
      setError('الرجاء تعبئة كافة الحقول المطلوبة');
      return;
    }

    setLoading(true);
    try {
      const existing = await tenantRepo.getByClientCode(cleanCode);
      if (existing) {
        setError('رمز المتجر هذا مستخدم بالفعل من قبل متجر آخر');
        setLoading(false);
        return;
      }

      const tenantId = 't_' + Math.random().toString(36).substring(2, 9);
      let days = 30;
      if (subscriptionTerm === '30') days = 30;
      else if (subscriptionTerm === '90') days = 90;
      else if (subscriptionTerm === '180') days = 180;
      else if (subscriptionTerm === '365') days = 365;
      else if (subscriptionTerm === 'custom') days = customDays;

      const expiry = new Date();
      expiry.setDate(expiry.getDate() + days);

      // Create tenant with phone & logo
      await tenantRepo.create({
        id: tenantId,
        client_code: cleanCode,
        store_name: newStoreName,
        status: 'active',
        subscription_expires_at: expiry.toISOString(),
        license_plan: newStorePlan,
        max_users: maxUsers,
        contact_phone: newStorePhone || null,
        logo_url: newStoreLogo || null
      } as any);

      // Create Admin User
      const passwordHash = await hashPassword(newAdminPassword);
      const userId = 'u_' + Math.random().toString(36).substring(2, 9);
      
      // Direct insertion to bypass user limitations during seed/creation
      await settingsRepo.upsert({
        tenant_id: tenantId,
        enable_inventory: true,
        enable_sales: true,
        enable_reports: true,
        enable_employees: true
      });

      // Insert admin user
      await tenantRepo.createAdminUser({
        id: userId,
        tenant_id: tenantId,
        username: 'admin',
        password_hash: passwordHash,
        role: 'admin'
      });

      // Log system audit
      await auditRepo.create({
        tenant_id: '0',
        action: `إنشاء متجر جديد: ${newStoreName} (رمز: ${cleanCode}) بخطة: ${newStorePlan}`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم إنشاء المتجر الجديد "${newStoreName}" بنجاح! اسم مستخدم المدير هو "admin"`);
      setShowAddModal(false);
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('حدث خطأ في النظام أثناء إنشاء المتجر: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRenewStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant) return;
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      let days = 30;
      if (renewTerm === '30') days = 30;
      else if (renewTerm === '90') days = 90;
      else if (renewTerm === '180') days = 180;
      else if (renewTerm === '365') days = 365;
      else if (renewTerm === 'custom') days = renewCustomDays;

      const currentExpiry = new Date(selectedTenant.subscription_expires_at);
      const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
      baseDate.setDate(baseDate.getDate() + days);

      await tenantRepo.updateSubscription(
        selectedTenant.id,
        baseDate.toISOString(),
        renewPlan,
        renewMaxUsers
      );

      // Log platform payment
      const suggested = calculateSuggestedPrice(renewPlan, renewTerm, renewMaxUsers, renewCustomDays);
      await tenantRepo.logPayment({
        id: 'p_' + Math.random().toString(36).substring(2, 9),
        tenant_id: selectedTenant.id,
        amount: suggested,
        payment_date: new Date().toISOString(),
        payment_type: 'renew',
        license_plan: renewPlan,
        duration_days: days,
        max_users: renewMaxUsers,
        notes: `تجديد اشتراك المتجر لـ ${days} يوم عبر المشرف العام`,
        performed_by: 'sysadmin',
        payment_method: 'نقدي',
        coupon_code: ''
      });

      await auditRepo.create({
        tenant_id: '0',
        action: `تجديد ترخيص متجر: ${selectedTenant.store_name} لمدة ${days} يوم بخطة: ${renewPlan}`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم تجديد الاشتراك لمتجر "${selectedTenant.store_name}" بنجاح.`);
      setShowRenewModal(false);
      setSelectedTenant(null);
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('فشل تجديد الاشتراك: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenSettings = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    const settings = tenantSettingsMap[tenant.id] || {
      enable_inventory: true,
      enable_sales: true,
      enable_reports: true,
      enable_employees: true
    };
    setSettingsInventory(settings.enable_inventory);
    setSettingsSales(settings.enable_sales);
    setSettingsReports(settings.enable_reports);
    setSettingsEmployees(settings.enable_employees);
    setSettingsMaxUsers(tenant.max_users || 5);
    setStorePhone(tenant.contact_phone || '');
    setStoreLogo(tenant.logo_url || '');
    setShowSettingsModal(true);
  };

  const handleSaveSettings = async () => {
    if (!selectedTenant) return;
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      await settingsRepo.upsert({
        tenant_id: selectedTenant.id,
        enable_inventory: settingsInventory,
        enable_sales: settingsSales,
        enable_reports: settingsReports,
        enable_employees: settingsEmployees
      });

      // Update max_users, phone, logo inside tenant table
      await tenantRepo.updateDetails(selectedTenant.id, {
        max_users: settingsMaxUsers,
        contact_phone: storePhone.trim() || null,
        logo_url: storeLogo.trim() || null
      });

      await auditRepo.create({
        tenant_id: '0',
        action: `تحديث صلاحيات وتفاصيل متجر: ${selectedTenant.store_name} (المستخدمين المسموحين: ${settingsMaxUsers})`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم تحديث إعدادات متجر "${selectedTenant.store_name}" بنجاح.`);
      setShowSettingsModal(false);
      setSelectedTenant(null);
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('فشل حفظ إعدادات المتجر: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatusClick = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    if (tenant.status === 'active') {
      setSuspendReason('');
      setShowSuspendModal(true);
    } else {
      handleToggleStoreStatus(tenant, 'active');
    }
  };

  const handleToggleStoreStatus = async (tenant: Tenant, newStatus: 'active' | 'suspended', reason?: string) => {
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      await tenantRepo.updateStatus(tenant.id, newStatus, reason || null);
      
      await auditRepo.create({
        tenant_id: '0',
        action: `${newStatus === 'active' ? 'تفعيل' : 'إيقاف'} متجر: ${tenant.store_name} ${reason ? `(السبب: ${reason})` : ''}`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم تغيير حالة المتجر "${tenant.store_name}" إلى: ${newStatus === 'active' ? 'نشط' : 'موقوف'}`);
      setShowSuspendModal(false);
      setSelectedTenant(null);
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('فشل تغيير حالة المتجر: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStoreClick = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    setDeleteConfirmText('');
    setShowDeleteModal(true);
  };

  const handleDeleteStoreConfirm = async () => {
    if (!selectedTenant) return;
    if (deleteConfirmText !== selectedTenant.client_code) {
      setError('يرجى كتابة رمز المتجر بشكل مطابق لتأكيد الحذف');
      return;
    }

    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      await tenantRepo.deleteCascade(selectedTenant.id);
      
      await auditRepo.create({
        tenant_id: '0',
        action: `حذف متتالي كامل لمتجر: ${selectedTenant.store_name} (رمز: ${selectedTenant.client_code})`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم حذف المتجر "${selectedTenant.store_name}" وجميع بياناته بنجاح.`);
      setShowDeleteModal(false);
      setSelectedTenant(null);
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('فشل حذف المتجر: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleImpersonate = async (tenantId: string) => {
    setError(null);
    setSuccess(null);
    const authStore = useAuthStore.getState();
    await authStore.impersonate(tenantId);
  };

  const filteredTenants = tenants.filter(t => {
    const matchesSearch = t.store_name.includes(searchQuery) || t.client_code.includes(searchQuery);
    const matchesPlan = planFilter ? t.license_plan === planFilter : true;
    const matchesStatus = statusFilter ? t.status === statusFilter : true;
    return matchesSearch && matchesPlan && matchesStatus;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      {/* Top Search & Actions */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flex: 1, minWidth: '300px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="البحث باسم المتجر أو الرمز..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: '100%', padding: '0.5rem 2.25rem 0.5rem 0.5rem', borderRadius: '8px', border: '1px solid var(--border)', outline: 'none' }}
            />
          </div>

          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text)' }}
          >
            <option value="">كل الباقات</option>
            <option value="6_gold">الباقة الذهبية (Gold)</option>
            <option value="5_pro">الباقة الاحترافية (Pro)</option>
            <option value="3_standard">الباقة القياسية (Standard)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text)' }}
          >
            <option value="">كل الحالات</option>
            <option value="active">نشط</option>
            <option value="suspended">موقوف</option>
          </select>
        </div>

        <button
          onClick={() => {
            setNewStoreName('');
            setNewClientCode('');
            setNewAdminPassword('123456');
            setNewStorePhone('');
            setNewStoreLogo('');
            setNewStorePlan('6_gold');
            setSubscriptionTerm('365');
            setMaxUsers(5);
            setShowAddModal(true);
          }}
          className="btn btn-primary"
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 'bold' }}
        >
          <Plus size={18} />
          <span>إضافة متجر جديد</span>
        </button>
      </div>

      {/* Stores Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: '1.25rem'
      }}>
        {filteredTenants.map(store => {
          const settings = tenantSettingsMap[store.id] || {};
          const isExpired = new Date(store.subscription_expires_at) < new Date();
          
          return (
            <div key={store.id} className="card" style={{ 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '1rem',
              border: store.status === 'suspended' ? '1px dashed var(--secondary)' : '1px solid var(--border)',
              opacity: store.status === 'suspended' ? 0.75 : 1,
              position: 'relative'
            }}>
              {/* Header: Logo, Name, Impersonate */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                  {store.logo_url ? (
                    <img src={store.logo_url} alt={store.store_name} style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ padding: '0.5rem', backgroundColor: 'var(--primary-lighter)', color: 'var(--primary)', borderRadius: '8px' }}>
                      <Store size={22} />
                    </div>
                  )}
                  <div>
                    <h4 style={{ margin: 0, fontWeight: '800', color: 'var(--text)' }}>{store.store_name}</h4>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>رمز المتجر: <strong>{store.client_code}</strong></span>
                  </div>
                </div>

                <button 
                  onClick={() => handleImpersonate(store.id)}
                  title="دخول كمسؤول متجر"
                  style={{
                    backgroundColor: 'var(--primary-lighter)',
                    color: 'var(--primary)',
                    border: 'none',
                    padding: '0.35rem 0.75rem',
                    borderRadius: '8px',
                    fontSize: '0.75rem',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    transition: 'all 0.2s'
                  }}
                >
                  <LogIn size={14} />
                  <span>دخول كمتجر</span>
                </button>
              </div>

              {/* Subscription details */}
              <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', padding: '0.5rem', backgroundColor: 'var(--surface-light)', borderRadius: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>الباقة الحالية:</span>
                  <span style={{ fontWeight: 'bold' }}>{store.license_plan === '6_gold' ? 'الذهبية' : store.license_plan === '5_pro' ? 'المحترفة' : 'القياسية'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>الحد الأقصى للمستخدمين:</span>
                  <span style={{ fontWeight: 'bold' }}>{store.max_users || 5} مستخدمين</span>
                </div>
                {store.contact_phone && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>هاتف التواصل:</span>
                    <span style={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Phone size={12} /> {store.contact_phone}
                    </span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-muted)' }}>تاريخ انتهاء الترخيص:</span>
                  <span style={{ 
                    fontWeight: 'bold', 
                    color: isExpired ? 'var(--secondary)' : 'var(--text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem'
                  }}>
                    <Clock size={12} />
                    <span>{new Date(store.subscription_expires_at).toLocaleDateString('ar-YE')}</span>
                    {isExpired && <span style={{ fontSize: '0.7rem', backgroundColor: 'var(--secondary-bg)', color: 'var(--secondary)', padding: '0.1rem 0.3rem', borderRadius: '4px' }}>منتهي</span>}
                  </span>
                </div>
                {store.status === 'suspended' && (
                  <div style={{ marginTop: '0.25rem', padding: '0.4rem', backgroundColor: 'var(--secondary-bg)', color: 'var(--secondary)', borderRadius: '4px', fontSize: '0.75rem' }}>
                    <strong>سبب التعليق:</strong> {store.suspended_reason || 'غير محدد'}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto', borderTop: '1px solid var(--border)', paddingTop: '0.75rem' }}>
                <button
                  onClick={() => handleOpenSettings(store)}
                  className="btn btn-secondary"
                  style={{ flex: 1, padding: '0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem', fontSize: '0.75rem' }}
                >
                  <Settings size={14} />
                  <span>تعديل الصلاحيات</span>
                </button>

                <button
                  onClick={() => {
                    setSelectedTenant(store);
                    setRenewPlan(store.license_plan);
                    setRenewMaxUsers(store.max_users || 5);
                    setRenewTerm('365');
                    setShowRenewModal(true);
                  }}
                  className="btn btn-secondary"
                  style={{ flex: 1, padding: '0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem', fontSize: '0.75rem' }}
                >
                  <RefreshCw size={14} />
                  <span>تجديد الاشتراك</span>
                </button>

                <button
                  onClick={() => handleToggleStatusClick(store)}
                  className="btn"
                  style={{ 
                    backgroundColor: store.status === 'active' ? 'var(--secondary-bg)' : 'var(--success-bg)',
                    color: store.status === 'active' ? 'var(--secondary)' : 'var(--success)',
                    border: 'none',
                    padding: '0.4rem',
                    borderRadius: '8px',
                    fontSize: '0.75rem',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.25rem',
                    width: '32px'
                  }}
                  title={store.status === 'active' ? 'تعليق المتجر' : 'تفعيل المتجر'}
                >
                  {store.status === 'active' ? <Lock size={14} /> : <Unlock size={14} />}
                </button>

                <button
                  onClick={() => handleDeleteStoreClick(store)}
                  className="btn"
                  style={{ 
                    backgroundColor: 'var(--secondary-bg)',
                    color: 'var(--secondary)',
                    border: 'none',
                    padding: '0.4rem',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px'
                  }}
                  title="حذف المتجر نهائياً"
                >
                  <Trash2 size={14} />
                </button>
              </div>

            </div>
          );
        })}
      </div>

      {/* MODAL: ADD STORE */}
      {showAddModal && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '500px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>إضافة متجر جديد وتأسيس العميل</h3>
              <button onClick={() => setShowAddModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleAddStore} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>اسم المتجر / الشركة التجاري *</label>
                <input type="text" required value={newStoreName} onChange={(e) => setNewStoreName(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} placeholder="مثال: سوبرماركت الهدى" />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>رمز المتجر في الرابط (Client Code) *</label>
                <input type="text" required value={newClientCode} onChange={(e) => setNewClientCode(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', textTransform: 'lowercase' }} placeholder="مثال: alhoda" />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>رقم هاتف التواصل</label>
                <input type="text" value={newStorePhone} onChange={(e) => setNewStorePhone(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} placeholder="مثال: 777123456" />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>رابط الشعار (Logo URL)</label>
                <input type="text" value={newStoreLogo} onChange={(e) => setNewStoreLogo(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} placeholder="https://example.com/logo.png" />
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>باقة الترخيص</label>
                  <select value={newStorePlan} onChange={(e) => setNewStorePlan(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                    <option value="6_gold">الذهبية (كامل المودولات)</option>
                    <option value="5_pro">الاحترافية (بدون موظفين)</option>
                    <option value="3_standard">القياسية (مخزن ومبيعات فقط)</option>
                  </select>
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>الحد الأقصى للمستخدمين</label>
                  <input type="number" required value={maxUsers} onChange={(e) => setMaxUsers(Number(e.target.value))} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} min={1} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>مدة الترخيص</label>
                  <select value={subscriptionTerm} onChange={(e: any) => setSubscriptionTerm(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                    <option value="30">شهر واحد (30 يوم)</option>
                    <option value="90">3 أشهر (90 يوم)</option>
                    <option value="180">6 أشهر (180 يوم)</option>
                    <option value="365">سنة كاملة (365 يوم)</option>
                    <option value="custom">فترة مخصصة بالخيار</option>
                  </select>
                </div>
                {subscriptionTerm === 'custom' && (
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>عدد الأيام</label>
                    <input type="number" value={customDays} onChange={(e) => setCustomDays(Number(e.target.value))} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} min={1} />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>كلمة مرور المدير الافتراضية (admin) *</label>
                <input type="password" required value={newAdminPassword} onChange={(e) => setNewAdminPassword(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowAddModal(false)} className="btn btn-secondary">إلغاء</button>
                <button type="submit" disabled={loading} className="btn btn-primary">{loading ? 'تأسيس المتجر...' : 'حفظ وتأسيس المتجر'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RENEW STORE */}
      {showRenewModal && selectedTenant && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '450px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>تجديد اشتراك: {selectedTenant.store_name}</h3>
              <button onClick={() => setShowRenewModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleRenewStore} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>باقة الترخيص الجديدة</label>
                <select value={renewPlan} onChange={(e) => setRenewPlan(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                  <option value="6_gold">الذهبية (كامل المودولات)</option>
                  <option value="5_pro">الاحترافية (بدون موظفين)</option>
                  <option value="3_standard">القياسية (مخزن ومبيعات فقط)</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>الحد الأقصى للمهلة (المستخدمين)</label>
                <input type="number" value={renewMaxUsers} onChange={(e) => setRenewMaxUsers(Number(e.target.value))} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} min={1} />
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>فترة التجديد</label>
                  <select value={renewTerm} onChange={(e: any) => setRenewTerm(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                    <option value="30">شهر واحد (30 يوم)</option>
                    <option value="90">3 أشهر (90 يوم)</option>
                    <option value="180">6 أشهر (180 يوم)</option>
                    <option value="365">سنة كاملة (365 يوم)</option>
                    <option value="custom">فترة مخصصة</option>
                  </select>
                </div>
                {renewTerm === 'custom' && (
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>عدد الأيام</label>
                    <input type="number" value={renewCustomDays} onChange={(e) => setRenewCustomDays(Number(e.target.value))} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} min={1} />
                  </div>
                )}
              </div>

              <div style={{ padding: '0.75rem', backgroundColor: 'var(--surface-light)', borderRadius: '8px', fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                  <span>السعر المقترح للتجديد:</span>
                  <span style={{ fontWeight: 'bold', color: 'var(--success)' }}>
                    {calculateSuggestedPrice(renewPlan, renewTerm, renewMaxUsers, renewCustomDays).toLocaleString()} ر.ي
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowRenewModal(false)} className="btn btn-secondary">إلغاء</button>
                <button type="submit" disabled={loading} className="btn btn-primary">{loading ? 'تجديد...' : 'تجديد الترخيص ومستند القبض'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT SETTINGS / DETAILS */}
      {showSettingsModal && selectedTenant && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '450px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>تعديل تفاصيل وصلاحيات: {selectedTenant.store_name}</h3>
              <button onClick={() => setShowSettingsModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>رقم هاتف التواصل</label>
                <input type="text" value={storePhone} onChange={(e) => setStorePhone(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>رابط الشعار (Logo URL)</label>
                <input type="text" value={storeLogo} onChange={(e) => setStoreLogo(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>الحد الأقصى للمستخدمين</label>
                <input type="number" value={settingsMaxUsers} onChange={(e) => setSettingsMaxUsers(Number(e.target.value))} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} min={1} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold', borderBottom: '1px solid var(--border)', paddingBottom: '0.25rem' }}>تعديل المودولات المفعلة للمتجر</label>
                
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={settingsInventory} onChange={(e) => setSettingsInventory(e.target.checked)} />
                  <span>تفعيل مودول إدارة المخزون والسلع</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={settingsSales} onChange={(e) => setSettingsSales(e.target.checked)} />
                  <span>تفعيل مودول المبيعات ونقاط البيع (POS)</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={settingsReports} onChange={(e) => setSettingsReports(e.target.checked)} />
                  <span>تفعيل مودول التقارير المالية والتحليلية</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={settingsEmployees} onChange={(e) => setSettingsEmployees(e.target.checked)} />
                  <span>تفعيل مودول الموظفين وإدارة الحسابات</span>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowSettingsModal(false)} className="btn btn-secondary">إلغاء</button>
                <button type="button" onClick={handleSaveSettings} disabled={loading} className="btn btn-primary">{loading ? 'حفظ...' : 'حفظ الإعدادات والتعديلات'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SUSPEND STORE REASON */}
      {showSuspendModal && selectedTenant && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800', color: 'var(--secondary)' }}>تعليق حساب المتجر</h3>
              <button onClick={() => setShowSuspendModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                سيؤدي تعليق حساب متجر <strong>{selectedTenant.store_name}</strong> إلى منع جميع مستخدمي وموظفي المتجر من تسجيل الدخول فوراً. يرجى ذكر سبب التعليق المخصص لعرضه لهم.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>سبب التعليق المخصص</label>
                <textarea 
                  value={suspendReason} 
                  onChange={(e) => setSuspendReason(e.target.value)} 
                  placeholder="مثال: انتهاء الترخيص السنوي ولم يتم السداد. يرجى التواصل مع الإدارة للتفعيل."
                  style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', minHeight: '80px', fontFamily: 'inherit', fontSize: '0.85rem' }} 
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowSuspendModal(false)} className="btn btn-secondary">إلغاء</button>
                <button 
                  type="button" 
                  onClick={() => handleToggleStoreStatus(selectedTenant, 'suspended', suspendReason)} 
                  disabled={loading} 
                  className="btn"
                  style={{ backgroundColor: 'var(--secondary)', color: 'white', border: 'none', padding: '0.5rem 1rem', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  {loading ? 'تعليق...' : 'تأكيد تعليق الحساب'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CASCADE DELETE CONFIRM */}
      {showDeleteModal && selectedTenant && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800', color: 'var(--secondary)' }}>تحذير: حذف المتجر نهائياً</h3>
              <button onClick={() => setShowDeleteModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--secondary-dark)', fontWeight: 'bold' }}>
                هذا الإجراء خطير للغاية ولا يمكن التراجع عنه أبداً!
              </p>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                سيتم حذف متجر <strong>{selectedTenant.store_name}</strong> وجميع المنتجات والمبيعات والفواتير والديون والحسابات المرتبطة به بشكل كامل ومتتالي (Cascade Delete) من جميع جداول قاعدة البيانات.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>لتأكيد الحذف، يرجى كتابة رمز المتجر: <strong>{selectedTenant.client_code}</strong></label>
                <input 
                  type="text" 
                  value={deleteConfirmText} 
                  onChange={(e) => setDeleteConfirmText(e.target.value)} 
                  style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', textAlign: 'center', fontWeight: 'bold' }} 
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowDeleteModal(false)} className="btn btn-secondary">إلغاء</button>
                <button 
                  type="button" 
                  onClick={handleDeleteStoreConfirm} 
                  disabled={loading || deleteConfirmText !== selectedTenant.client_code} 
                  className="btn"
                  style={{ 
                    backgroundColor: 'var(--secondary)', 
                    color: 'white', 
                    border: 'none', 
                    padding: '0.5rem 1rem', 
                    borderRadius: '8px', 
                    fontWeight: 'bold', 
                    cursor: 'pointer',
                    opacity: deleteConfirmText !== selectedTenant.client_code ? 0.5 : 1
                  }}
                >
                  {loading ? 'جاري الحذف التام...' : 'حذف المتجر نهائياً'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
