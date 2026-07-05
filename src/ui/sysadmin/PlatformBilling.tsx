// src/ui/sysadmin/PlatformBilling.tsx
import React, { useState } from 'react';
import type { Tenant, TenantPayment } from '../../core/repositories/interfaces';
import { 
  Receipt, 
  Plus, 
  Search, 
  Trash2, 
  Check, 
  X, 
  DollarSign, 
  Tag, 
  CreditCard, 
  FileText, 
  Printer,
  Calendar,
  AlertCircle
} from 'lucide-react';
import { api } from '../../core/api/client';
import { paymentRepo, auditRepo } from '../../core/repositories/turso';

interface PlatformBillingProps {
  tenants: Tenant[];
  invoices: any[];
  coupons: any[];
  paymentMethods: any[];
  payments: TenantPayment[];
  onRefresh: () => Promise<void>;
  setError: (err: string | null) => void;
  setSuccess: (msg: string | null) => void;
}

export const PlatformBilling: React.FC<PlatformBillingProps> = ({
  tenants,
  invoices,
  coupons,
  paymentMethods,
  payments,
  onRefresh,
  setError,
  setSuccess
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'invoices' | 'payments' | 'coupons' | 'payment_methods'>('invoices');

  // Search queries
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [paymentSearch, setPaymentSearch] = useState('');
  
  // Modals state
  const [showCreateInvoiceModal, setShowCreateInvoiceModal] = useState(false);
  const [showPayInvoiceModal, setShowPayInvoiceModal] = useState(false);
  const [showCreateCouponModal, setShowCreateCouponModal] = useState(false);
  const [showCreatePMethodModal, setShowCreatePMethodModal] = useState(false);
  
  // Selected billing details
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<TenantPayment | null>(null);

  // New Invoice Form
  const [newInvoiceStoreId, setNewInvoiceStoreId] = useState('');
  const [newInvoicePlan, setNewInvoicePlan] = useState('6_gold');
  const [newInvoiceTerm, setNewInvoiceTerm] = useState<'30' | '90' | '180' | '365' | 'custom'>('365');
  const [newInvoiceCustomDays, setNewInvoiceCustomDays] = useState(30);
  const [newInvoiceMaxUsers, setNewInvoiceMaxUsers] = useState(5);
  const [newInvoiceAmount, setNewInvoiceAmount] = useState('');
  const [newInvoiceNotes, setNewInvoiceNotes] = useState('');
  const [newInvoiceCoupon, setNewInvoiceCoupon] = useState('');
  const [discountCalculated, setDiscountCalculated] = useState(0);

  // Pay Invoice Form
  const [payInvoiceMethod, setPayInvoiceMethod] = useState('');
  const [payInvoiceNotes, setPayInvoiceNotes] = useState('');

  // New Coupon Form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<'percent' | 'fixed'>('percent');
  const [newCouponValue, setNewCouponValue] = useState(0);
  const [newCouponExpires, setNewCouponExpires] = useState(new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]);
  const [newCouponMaxUses, setNewCouponMaxUses] = useState(100);

  // New Payment Method Form
  const [newPMethodName, setNewPMethodName] = useState('');
  const [newPMethodDetails, setNewPMethodDetails] = useState('');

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

  const handleApplyCoupon = async (code: string) => {
    if (!code) {
      setDiscountCalculated(0);
      return;
    }
    try {
      const cps = await api.platform.coupons.getAll();
      const cp = cps.find(c => c.code.toUpperCase() === code.toUpperCase() && c.is_active === 1);
      if (!cp) {
        setError('كوبون الخصم غير موجود أو منتهي الصلاحية');
        setDiscountCalculated(0);
        return;
      }
      const basePrice = calculateSuggestedPrice(newInvoicePlan, newInvoiceTerm, newInvoiceMaxUsers, newInvoiceCustomDays);
      let disc = 0;
      if (cp.discount_type === 'percent') {
        disc = (basePrice * cp.discount_value) / 100;
      } else {
        disc = cp.discount_value;
      }
      setDiscountCalculated(disc);
      setError(null);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!newInvoiceStoreId) {
      setError('يرجى اختيار المتجر');
      return;
    }

    setLoading(true);
    try {
      const basePrice = calculateSuggestedPrice(newInvoicePlan, newInvoiceTerm, newInvoiceMaxUsers, newInvoiceCustomDays);
      const finalAmount = Math.max(0, basePrice - discountCalculated);
      let days = 30;
      if (newInvoiceTerm === '30') days = 30;
      else if (newInvoiceTerm === '90') days = 90;
      else if (newInvoiceTerm === '180') days = 180;
      else if (newInvoiceTerm === '365') days = 365;
      else if (newInvoiceTerm === 'custom') days = newInvoiceCustomDays;

      const store = tenants.find(t => t.id === newInvoiceStoreId);
      await api.invoices.create({
        tenant_id: newInvoiceStoreId,
        amount: basePrice,
        discount: discountCalculated,
        final_total: finalAmount,
        license_plan: newInvoicePlan,
        duration_days: days,
        max_users: newInvoiceMaxUsers,
        notes: newInvoiceNotes || `فاتورة ترخيص متجر ${store?.store_name || ''}`
      });

      await auditRepo.create({
        tenant_id: '0',
        action: `إصدار فاتورة جديدة للمتجر: ${store?.store_name || ''} بمبلغ: ${finalAmount} ر.ي`,
        performed_by: 'sysadmin'
      });

      setSuccess('تم إصدار الفاتورة للمتجر بنجاح بنجاح');
      setShowCreateInvoiceModal(false);
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('فشل إصدار الفاتورة: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePayInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      await api.invoices.pay(selectedInvoice.id, payInvoiceMethod, payInvoiceNotes);

      await auditRepo.create({
        tenant_id: '0',
        action: `تسديد الفاتورة رقم: ${selectedInvoice.invoice_number} لمتجر بقيمة: ${selectedInvoice.final_total} ر.ي`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم تسديد الفاتورة بنجاح وتفعيل الاشتراك تلقائياً.`);
      setShowPayInvoiceModal(false);
      setSelectedInvoice(null);
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('فشل تسديد الفاتورة: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteInvoice = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من إلغاء/حذف هذه الفاتورة؟')) return;
    setError(null);
    setSuccess(null);
    try {
      await api.invoices.delete(id);
      setSuccess('تم إلغاء الفاتورة بنجاح');
      await onRefresh();
    } catch (err: any) {
      setError('فشل إلغاء الفاتورة: ' + err.message);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!newCouponCode) return;
    setLoading(true);
    try {
      await api.platform.coupons.create({
        code: newCouponCode.toUpperCase().trim(),
        discount_type: newCouponType,
        discount_value: newCouponValue,
        expires_at: new Date(newCouponExpires).toISOString(),
        max_uses: newCouponMaxUses
      });
      setSuccess(`تم إنشاء كوبون الخصم "${newCouponCode}" بنجاح.`);
      setShowCreateCouponModal(false);
      await onRefresh();
    } catch (err: any) {
      setError('فشل إنشاء الكوبون: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا الكوبون نهائياً؟')) return;
    setError(null);
    setSuccess(null);
    try {
      await api.platform.coupons.delete(id);
      setSuccess('تم حذف الكوبون بنجاح');
      await onRefresh();
    } catch (err: any) {
      setError('فشل حذف الكوبون: ' + err.message);
    }
  };

  const handleCreatePMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!newPMethodName) return;
    setLoading(true);
    try {
      await api.platform.paymentMethods.create({
        name: newPMethodName,
        details: newPMethodDetails
      });
      setSuccess(`تمت إضافة طريقة الدفع "${newPMethodName}" بنجاح.`);
      setShowCreatePMethodModal(false);
      await onRefresh();
    } catch (err: any) {
      setError('فشل إضافة طريقة الدفع: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePMethod = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف طريقة الدفع؟')) return;
    setError(null);
    setSuccess(null);
    try {
      await api.platform.paymentMethods.delete(id);
      setSuccess('تم حذف طريقة الدفع بنجاح');
      await onRefresh();
    } catch (err: any) {
      setError('فشل الحذف: ' + err.message);
    }
  };

  const handleTogglePMethodStatus = async (pm: any) => {
    setError(null);
    setSuccess(null);
    try {
      await api.platform.paymentMethods.update({ ...pm, is_active: pm.is_active === 1 ? 0 : 1 });
      setSuccess('تم تحديث حالة طريقة الدفع بنجاح');
      await onRefresh();
    } catch (err: any) {
      setError('فشل التحديث: ' + err.message);
    }
  };

  const filteredInvoices = invoices.filter(inv => {
    const storeName = tenants.find(t => t.id === inv.tenant_id)?.store_name || '';
    return storeName.includes(invoiceSearch) || inv.invoice_number.includes(invoiceSearch);
  });

  const filteredPayments = payments.filter(p => {
    const storeName = tenants.find(t => t.id === p.tenant_id)?.store_name || '';
    return storeName.includes(paymentSearch);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      {/* Sub-tab navigation */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem', flexWrap: 'wrap' }}>
        <button
          onClick={() => setActiveSubTab('invoices')}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: '8px',
            border: 'none',
            fontWeight: 'bold',
            backgroundColor: activeSubTab === 'invoices' ? 'var(--primary)' : 'transparent',
            color: activeSubTab === 'invoices' ? 'white' : 'var(--text)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem'
          }}
        >
          <Receipt size={16} />
          <span>مطالبات الفواتير</span>
        </button>

        <button
          onClick={() => setActiveSubTab('payments')}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: '8px',
            border: 'none',
            fontWeight: 'bold',
            backgroundColor: activeSubTab === 'payments' ? 'var(--primary)' : 'transparent',
            color: activeSubTab === 'payments' ? 'white' : 'var(--text)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem'
          }}
        >
          <DollarSign size={16} />
          <span>سندات القبض والمقبوضات</span>
        </button>

        <button
          onClick={() => setActiveSubTab('coupons')}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: '8px',
            border: 'none',
            fontWeight: 'bold',
            backgroundColor: activeSubTab === 'coupons' ? 'var(--primary)' : 'transparent',
            color: activeSubTab === 'coupons' ? 'white' : 'var(--text)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem'
          }}
        >
          <Tag size={16} />
          <span>كوبونات خصم الباقات</span>
        </button>

        <button
          onClick={() => setActiveSubTab('payment_methods')}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: '8px',
            border: 'none',
            fontWeight: 'bold',
            backgroundColor: activeSubTab === 'payment_methods' ? 'var(--primary)' : 'transparent',
            color: activeSubTab === 'payment_methods' ? 'white' : 'var(--text)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem'
          }}
        >
          <CreditCard size={16} />
          <span>طرق الدفع للمنصة</span>
        </button>
      </div>

      {/* 1. INVOICES SUB-TAB */}
      {activeSubTab === 'invoices' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ position: 'relative', width: '300px' }}>
              <Search size={16} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder="البحث باسم المتجر أو الفاتورة..."
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                style={{ width: '100%', padding: '0.5rem 2.25rem 0.5rem 0.5rem', borderRadius: '8px', border: '1px solid var(--border)', outline: 'none' }}
              />
            </div>

            <button
              onClick={() => {
                setNewInvoiceStoreId('');
                setNewInvoicePlan('6_gold');
                setNewInvoiceTerm('365');
                setNewInvoiceMaxUsers(5);
                setNewInvoiceNotes('');
                setNewInvoiceCoupon('');
                setDiscountCalculated(0);
                setShowCreateInvoiceModal(true);
              }}
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 'bold' }}
            >
              <Plus size={18} />
              <span>إصدار فاتورة جديدة</span>
            </button>
          </div>

          {/* Invoices List */}
          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--surface-light)', borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '0.75rem 1rem' }}>رقم الفاتورة</th>
                  <th style={{ padding: '0.75rem 1rem' }}>المتجر</th>
                  <th style={{ padding: '0.75rem 1rem' }}>تاريخ الإصدار</th>
                  <th style={{ padding: '0.75rem 1rem' }}>الباقة والمدة</th>
                  <th style={{ padding: '0.75rem 1rem' }}>المبلغ الإجمالي</th>
                  <th style={{ padding: '0.75rem 1rem' }}>حالة الفاتورة</th>
                  <th style={{ padding: '0.75rem 1rem' }}>العمليات</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map(inv => {
                  const store = tenants.find(t => t.id === inv.tenant_id);
                  return (
                    <tr key={inv.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 'bold' }}>{inv.invoice_number}</td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <div>{store?.store_name}</div>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>رمز: {store?.client_code}</span>
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>{new Date(inv.issue_date).toLocaleDateString('ar-YE')}</td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <div>{inv.license_plan === '6_gold' ? 'الذهبية' : 'القياسية'}</div>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{inv.duration_days} يوم ({inv.max_users} مستخدم)</span>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 'bold', color: 'var(--success)' }}>
                        {Math.round(inv.final_total).toLocaleString()} ر.ي
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <span style={{
                          fontSize: '0.75rem',
                          padding: '0.2rem 0.5rem',
                          borderRadius: '20px',
                          fontWeight: 'bold',
                          backgroundColor: inv.status === 'paid' ? 'var(--success-bg)' : 'var(--secondary-bg)',
                          color: inv.status === 'paid' ? 'var(--success)' : 'var(--secondary)'
                        }}>
                          {inv.status === 'paid' ? 'مسددة' : 'غير مسددة'}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', display: 'flex', gap: '0.35rem' }}>
                        {inv.status !== 'paid' && (
                          <button
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setPayInvoiceMethod('');
                              setPayInvoiceNotes('');
                              setShowPayInvoiceModal(true);
                            }}
                            className="btn btn-primary"
                            style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', fontWeight: 'bold' }}
                          >
                            تسديد
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteInvoice(inv.id)}
                          className="btn"
                          style={{ padding: '0.3rem 0.5rem', backgroundColor: 'var(--secondary-bg)', color: 'var(--secondary)', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
                          title="حذف/إلغاء الفاتورة"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. PAYMENTS SUB-TAB */}
      {activeSubTab === 'payments' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="card">
            <div style={{ position: 'relative', width: '300px' }}>
              <Search size={16} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder="البحث باسم المتجر..."
                value={paymentSearch}
                onChange={(e) => setPaymentSearch(e.target.value)}
                style={{ width: '100%', padding: '0.5rem 2.25rem 0.5rem 0.5rem', borderRadius: '8px', border: '1px solid var(--border)', outline: 'none' }}
              />
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--surface-light)', borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '0.75rem 1rem' }}>سند القبض</th>
                  <th style={{ padding: '0.75rem 1rem' }}>المتجر</th>
                  <th style={{ padding: '0.75rem 1rem' }}>تاريخ الدفع</th>
                  <th style={{ padding: '0.75rem 1rem' }}>طريقة الدفع</th>
                  <th style={{ padding: '0.75rem 1rem' }}>المبلغ المقبوض</th>
                  <th style={{ padding: '0.75rem 1rem' }}>التفاصيل والملاحظات</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.map(p => {
                  const store = tenants.find(t => t.id === p.tenant_id);
                  return (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 'bold' }}>{p.id}</td>
                      <td style={{ padding: '0.75rem 1rem' }}>{store?.store_name}</td>
                      <td style={{ padding: '0.75rem 1rem' }}>{new Date(p.payment_date).toLocaleDateString('ar-YE')}</td>
                      <td style={{ padding: '0.75rem 1rem' }}>{p.payment_method || 'نقدي'}</td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 'bold', color: 'var(--success)' }}>
                        {Math.round(p.amount).toLocaleString()} ر.ي
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)' }}>{p.notes}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. COUPONS SUB-TAB */}
      {activeSubTab === 'coupons' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h4 style={{ margin: 0, fontWeight: '800' }}>أكواد وكوبونات الخصم للمنصة</h4>
            <button
              onClick={() => {
                setNewCouponCode('');
                setNewCouponType('percent');
                setNewCouponValue(10);
                setNewCouponMaxUses(100);
                setShowCreateCouponModal(true);
              }}
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 'bold' }}
            >
              <Plus size={18} />
              <span>إنشاء كود خصم</span>
            </button>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '1.25rem'
          }}>
            {coupons.map(cp => {
              const isExpired = new Date(cp.expires_at) < new Date();
              return (
                <div key={cp.id} className="card" style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  gap: '0.75rem',
                  border: cp.is_active === 0 || isExpired ? '1px dashed var(--border)' : '1px solid var(--primary)',
                  position: 'relative'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ 
                      fontSize: '1rem', 
                      fontWeight: '800', 
                      backgroundColor: 'var(--primary-lighter)', 
                      color: 'var(--primary)', 
                      padding: '0.25rem 0.75rem', 
                      borderRadius: '6px',
                      letterSpacing: '1px'
                    }}>
                      {cp.code}
                    </span>
                    <button
                      onClick={() => handleDeleteCoupon(cp.id)}
                      style={{ background: 'none', border: 'none', color: 'var(--secondary)', cursor: 'pointer' }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <div style={{ fontSize: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-muted)' }}>معدل الخصم:</span>
                      <span style={{ fontWeight: 'bold', color: 'var(--success)' }}>
                        {cp.discount_type === 'percent' ? `${cp.discount_value}%` : `${cp.discount_value} ر.ي`}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-muted)' }}>الاستخدام:</span>
                      <span style={{ fontWeight: 'bold' }}>{cp.used_count} / {cp.max_uses} مرة</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-muted)' }}>تاريخ الصلاحية:</span>
                      <span style={{ fontWeight: 'bold', color: isExpired ? 'var(--secondary)' : 'var(--text)' }}>
                        {new Date(cp.expires_at).toLocaleDateString('ar-YE')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. PAYMENT METHODS SUB-TAB */}
      {activeSubTab === 'payment_methods' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h4 style={{ margin: 0, fontWeight: '800' }}>طرق الدفع والتحويل المصرفي للمنصة</h4>
            <button
              onClick={() => {
                setNewPMethodName('');
                setNewPMethodDetails('');
                setShowCreatePMethodModal(true);
              }}
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 'bold' }}
            >
              <Plus size={18} />
              <span>إضافة حساب دفع</span>
            </button>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '1.25rem'
          }}>
            {paymentMethods.map(pm => (
              <div key={pm.id} className="card" style={{ 
                display: 'flex', 
                flexDirection: 'column', 
                gap: '0.75rem',
                border: pm.is_active === 0 ? '1px dashed var(--border)' : '1px solid var(--border)',
                opacity: pm.is_active === 0 ? 0.75 : 1
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ margin: 0, fontWeight: '800', color: 'var(--text)' }}>{pm.name}</h4>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      onClick={() => handleTogglePMethodStatus(pm)}
                      className="btn"
                      style={{ 
                        padding: '0.2rem 0.5rem', 
                        fontSize: '0.7rem',
                        fontWeight: 'bold',
                        backgroundColor: pm.is_active === 1 ? 'var(--success-bg)' : 'var(--secondary-bg)',
                        color: pm.is_active === 1 ? 'var(--success)' : 'var(--secondary)',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer'
                      }}
                    >
                      {pm.is_active === 1 ? 'نشط' : 'معطل'}
                    </button>
                    <button
                      onClick={() => handleDeletePMethod(pm.id)}
                      style={{ background: 'none', border: 'none', color: 'var(--secondary)', cursor: 'pointer' }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', whiteSpace: 'pre-line', margin: 0 }}>
                  {pm.details}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: CREATE INVOICE */}
      {showCreateInvoiceModal && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '450px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>إصدار فاتورة تجديد اشتراك جديدة</h3>
              <button onClick={() => setShowCreateInvoiceModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleCreateInvoice} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>المتجر المستهدف *</label>
                <select required value={newInvoiceStoreId} onChange={(e) => setNewInvoiceStoreId(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                  <option value="">اختر المتجر...</option>
                  {tenants.filter(t => t.id !== '0').map(t => (
                    <option key={t.id} value={t.id}>{t.store_name} ({t.client_code})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>الباقة المطلوبة</label>
                  <select value={newInvoicePlan} onChange={(e) => setNewInvoicePlan(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                    <option value="6_gold">الذهبية (كامل المودولات)</option>
                    <option value="5_pro">الاحترافية</option>
                    <option value="3_standard">القياسية</option>
                  </select>
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>حد المستخدمين</label>
                  <input type="number" required value={newInvoiceMaxUsers} onChange={(e) => setNewInvoiceMaxUsers(Number(e.target.value))} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>فترة الترخيص</label>
                  <select value={newInvoiceTerm} onChange={(e: any) => setNewInvoiceTerm(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                    <option value="30">شهر واحد (30 يوم)</option>
                    <option value="90">3 أشهر (90 يوم)</option>
                    <option value="180">6 أشهر (180 يوم)</option>
                    <option value="365">سنة كاملة (365 يوم)</option>
                    <option value="custom">فترة مخصصة</option>
                  </select>
                </div>
                {newInvoiceTerm === 'custom' && (
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>عدد الأيام</label>
                    <input type="number" value={newInvoiceCustomDays} onChange={(e) => setNewInvoiceCustomDays(Number(e.target.value))} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} min={1} />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>كود خصم الكوبون</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input 
                    type="text" 
                    value={newInvoiceCoupon} 
                    onChange={(e) => setNewInvoiceCoupon(e.target.value)} 
                    style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', flex: 1, textTransform: 'uppercase' }} 
                    placeholder="كود الكوبون"
                  />
                  <button type="button" onClick={() => handleApplyCoupon(newInvoiceCoupon)} className="btn btn-secondary" style={{ padding: '0.5rem 1rem' }}>تطبيق</button>
                </div>
              </div>

              <div style={{ padding: '0.75rem', backgroundColor: 'var(--surface-light)', borderRadius: '8px', fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                  <span>قيمة الاشتراك:</span>
                  <span>{calculateSuggestedPrice(newInvoicePlan, newInvoiceTerm, newInvoiceMaxUsers, newInvoiceCustomDays).toLocaleString()} ر.ي</span>
                </div>
                {discountCalculated > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem', color: 'var(--secondary)' }}>
                    <span>الخصم المطبق:</span>
                    <span>-{discountCalculated.toLocaleString()} ر.ي</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: '0.25rem', fontWeight: 'bold' }}>
                  <span>الإجمالي النهائي:</span>
                  <span style={{ color: 'var(--success)' }}>
                    {Math.max(0, calculateSuggestedPrice(newInvoicePlan, newInvoiceTerm, newInvoiceMaxUsers, newInvoiceCustomDays) - discountCalculated).toLocaleString()} ر.ي
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>ملاحظات الفاتورة</label>
                <input type="text" value={newInvoiceNotes} onChange={(e) => setNewInvoiceNotes(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} placeholder="فاتورة مستحقة للترخيص السنوي" />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowCreateInvoiceModal(false)} className="btn btn-secondary">إلغاء</button>
                <button type="submit" disabled={loading} className="btn btn-primary">{loading ? 'إصدار...' : 'إصدار الفاتورة وحفظها'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PAY INVOICE */}
      {showPayInvoiceModal && selectedInvoice && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>تسديد الفاتورة: {selectedInvoice.invoice_number}</h3>
              <button onClick={() => setShowPayInvoiceModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handlePayInvoice} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                تأكيد قبض مبلغ الفاتورة وقدره <strong>{Math.round(selectedInvoice.final_total).toLocaleString()} ر.ي</strong> وتمديد ترخيص المتجر المعني.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>طريقة تسليم الدفعة *</label>
                <select required value={payInvoiceMethod} onChange={(e) => setPayInvoiceMethod(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                  <option value="">اختر طريقة الدفع...</option>
                  {paymentMethods.filter(pm => pm.is_active === 1).map(pm => (
                    <option key={pm.id} value={pm.name}>{pm.name}</option>
                  ))}
                  <option value="نقدي">تسليم كاش مباشر</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>ملاحظات سند القبض</label>
                <textarea 
                  value={payInvoiceNotes} 
                  onChange={(e) => setPayInvoiceNotes(e.target.value)} 
                  placeholder="رقم التحويل البنكي أو تفاصيل سند الاستلام..."
                  style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', minHeight: '60px', fontFamily: 'inherit', fontSize: '0.85rem' }} 
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowPayInvoiceModal(false)} className="btn btn-secondary">إلغاء</button>
                <button type="submit" disabled={loading} className="btn btn-primary">{loading ? 'تأكيد التسديد...' : 'تأكيد المقبوضات وتفعيل المتجر'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE COUPON */}
      {showCreateCouponModal && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>إنشاء كود خصم جديد للمنصة</h3>
              <button onClick={() => setShowCreateCouponModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleCreateCoupon} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>كود الخصم (أحرف إنجليزية فقط) *</label>
                <input type="text" required value={newCouponCode} onChange={(e) => setNewCouponCode(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', textTransform: 'uppercase', textAlign: 'center', fontWeight: 'bold', fontSize: '1.1rem', letterSpacing: '1px' }} placeholder="مثال: GOLD20" />
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>نوع الخصم</label>
                  <select value={newCouponType} onChange={(e: any) => setNewCouponType(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                    <option value="percent">نسبة مئوية (%)</option>
                    <option value="fixed">مبلغ ثابت (ر.ي)</option>
                  </select>
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>قيمة الخصم *</label>
                  <input type="number" required value={newCouponValue} onChange={(e) => setNewCouponValue(Number(e.target.value))} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} min={1} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>الحد الأقصى للاستخدام</label>
                  <input type="number" required value={newCouponMaxUses} onChange={(e) => setNewCouponMaxUses(Number(e.target.value))} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} min={1} />
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>تاريخ انتهاء الصلاحية</label>
                  <input type="date" required value={newCouponExpires} onChange={(e) => setNewCouponExpires(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowCreateCouponModal(false)} className="btn btn-secondary">إلغاء</button>
                <button type="submit" disabled={loading} className="btn btn-primary">{loading ? 'جاري الحفظ...' : 'حفظ الكود ونشره'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE PAYMENT METHOD */}
      {showCreatePMethodModal && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>إضافة حساب دفع/تحويل للمنصة</h3>
              <button onClick={() => setShowCreatePMethodModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleCreatePMethod} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>اسم وسيلة الدفع / البنك *</label>
                <input type="text" required value={newPMethodName} onChange={(e) => setNewPMethodName(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} placeholder="مثال: تحويل عبر كريمي إكسبرس" />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>تفاصيل الحساب والمستفيد *</label>
                <textarea 
                  required 
                  value={newPMethodDetails} 
                  onChange={(e) => setNewPMethodDetails(e.target.value)} 
                  placeholder="الحساب: 123456789&#10;المستفيد: شركة دكّان للحلول التقنية&#10;يرجى إرسال إشعار التحويل بعد التمام."
                  style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', minHeight: '100px', fontFamily: 'inherit', fontSize: '0.85rem' }} 
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowCreatePMethodModal(false)} className="btn btn-secondary">إلغاء</button>
                <button type="submit" disabled={loading} className="btn btn-primary">{loading ? 'إضافة...' : 'إضافة وتفعيل الحساب'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
