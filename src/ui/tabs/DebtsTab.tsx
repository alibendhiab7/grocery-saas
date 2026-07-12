// src/ui/tabs/DebtsTab.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../store/authStore';
import { useDebtStore } from '../../store/debtStore';
import type { Debt as CustomerDebt } from '../../core/repositories/interfaces';
import { customerRepo } from '../../core/repositories';
import type { Customer } from '../../core/repositories/interfaces';
import { useToastStore } from '../../store/toastStore';
import { 
  Search, Plus, History, User, DollarSign, FileText, ArrowUpRight, ArrowDownLeft, X, CheckCircle2, MessageSquare
} from 'lucide-react';


const DebtsTab: React.FC = () => {
  const { tenant, user, hasPermission } = useAuthStore();
  const { debts, logs, loadDebts, loadLogs, addDebt, reduceDebt } = useDebtStore();
  const { addToast } = useToastStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'list' | 'audit'>('list');

  // Customers list from SQL database
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');

  // New debtor state
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [newCustAmount, setNewCustAmount] = useState('');
  const [newCustNotes, setNewCustNotes] = useState('');

  // Transaction Modal (Add/Reduce/Set)
  const [showTxModal, setShowTxModal] = useState(false);
  const [txTargetCustomer, setTxTargetCustomer] = useState<CustomerDebt | null>(null);
  const [txType, setTxType] = useState<'add' | 'reduce' | 'set'>('reduce');
  const [txAmount, setTxAmount] = useState('');
  const [txNotes, setTxNotes] = useState('');

  // Single customer log modal
  const [showSingleLogModal, setShowSingleLogModal] = useState(false);
  const [logTargetCustomer, setLogTargetCustomer] = useState<CustomerDebt | null>(null);

  const loadCustomers = useCallback(async () => {
    if (!tenant) return;
    const data = await customerRepo.getAll(tenant.id);
    setCustomers(data);
  }, [tenant]);

  useEffect(() => {
    if (tenant) {
      loadDebts(tenant.id);
      loadLogs(tenant.id);
      loadCustomers();
    }
  }, [tenant, loadDebts, loadLogs, loadCustomers]);

  const normalizeArabic = (str: string): string => {
    return str
      .replace(/[\u064B-\u065F]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي");
  };

  // Filter customers that don't have debts yet (for new debt creation)
  const availableCustomers = customers.filter(c => {
    const hasDebt = debts.some(d => d.customer_id === c.id);
    if (selectedCustomerId) return true; // Show all when editing
    return !hasDebt;
  });

  const filteredAvailableCustomers = availableCustomers.filter(c =>
    c.name.includes(customerSearchQuery) || c.phone.includes(customerSearchQuery)
  );

  const filteredDebts = debts.filter(d => {
    if (!searchQuery.trim()) return true;
    const q = normalizeArabic(searchQuery.toLowerCase());
    const name = normalizeArabic((d.customer_name || '').toLowerCase());
    return name.includes(q);
  });

  const selectedCustomer = customers.find(c => c.id === selectedCustomerId);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !user) return;
    if (!selectedCustomerId) {
      addToast('error', 'الرجاء اختيار عميل من القائمة');
      return;
    }
    const amount = parseFloat(newCustAmount) || 0;
    if (amount < 0) {
      addToast('error', 'المبلغ لا يمكن أن يكون سالباً');
      return;
    }

    const customer = customers.find(c => c.id === selectedCustomerId);
    if (!customer) return;

    await addDebt(tenant.id, customer.id, customer.name, amount, newCustNotes || 'رصيد مديونية افتتاحي', user.username);
    addToast('success', `تم تسجيل مديونية للعميل "${customer.name}" بنجاح`);
    setShowAddCustomerModal(false);
    setSelectedCustomerId('');
    setNewCustAmount('');
    setNewCustNotes('');
    setCustomerSearchQuery('');
  };

  const handleRecordTransaction = async () => {
    if (!tenant || !user || !txTargetCustomer) return;
    const amount = parseFloat(txAmount) || 0;
    if (amount <= 0) {
      addToast('error', 'الرجاء إدخال مبلغ صحيح أكبر من صفر');
      return;
    }

    if (txType === 'add') {
      await addDebt(tenant.id, txTargetCustomer.customer_id, txTargetCustomer.customer_name || '', amount, txNotes || 'إضافة مديونية', user.username);
      addToast('success', `تم إضافة ${amount.toLocaleString()} ر.ي لمديونية "${txTargetCustomer.customer_name}"`);
    } else if (txType === 'reduce') {
      await reduceDebt(tenant.id, txTargetCustomer.customer_id, amount, txNotes || 'سداد جزئي', user.username);
      addToast('success', `تم خصم ${amount.toLocaleString()} ر.ي من مديونية "${txTargetCustomer.customer_name}"`);
    }

    setShowTxModal(false);
    setTxTargetCustomer(null);
    setTxAmount('');
    setTxNotes('');
  };

  const handleShareWhatsApp = (debt: CustomerDebt) => {
    const phone = customers.find(c => c.id === debt.customer_id)?.phone;
    if (!phone) {
      addToast('error', 'لا يوجد رقم هاتف مسجل لهذا العميل');
      return;
    }
    const message = `مرحباً ${debt.customer_name}،\nلديك مديونية بقيمة ${debt.amount.toLocaleString()} ريال يمني في متجرنا.\nنرجى المراجعة والسداد في أقرب وقت.\nشكراً لتعاونكم.`;
    const url = `https://wa.me/${phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  // Summary calculations
  const totalDebt = debts.reduce((sum, d) => sum + d.amount, 0);
  const activeDebtors = debts.filter(d => d.amount > 0).length;
  const lastLog = logs.length > 0 ? logs[0] : null;

  return (
    <div className="animate-fade-in" style={{ padding: '0.25rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <DollarSign size={22} /> المديونيات
          </h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>إدارة ديون العملاء والمطالبات</p>
        </div>
        <button
          onClick={() => { setShowAddCustomerModal(true); setSelectedCustomerId(''); setNewCustAmount(''); setNewCustNotes(''); setCustomerSearchQuery(''); }}
          className="btn btn-primary"
          style={{ border: 'none' }}
        >
          <Plus size={16} /> تسجيل دين جديد
        </button>
      </div>

      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem 1.25rem' }}>
          <div style={{ padding: '0.65rem', backgroundColor: 'var(--primary-lighter)', color: 'var(--primary)', borderRadius: '10px' }}>
            <DollarSign size={20} />
          </div>
          <div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>إجمالي المديونيات</p>
            <h3 style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--danger)' }}>{totalDebt.toLocaleString()} ر.ي</h3>
          </div>
        </div>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem 1.25rem' }}>
          <div style={{ padding: '0.65rem', backgroundColor: 'var(--warning-bg)', color: 'var(--secondary)', borderRadius: '10px' }}>
            <User size={20} />
          </div>
          <div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>عدد المدينين النشطين</p>
            <h3 style={{ fontSize: '1.25rem', fontWeight: '800' }}>{activeDebtors} عميل</h3>
          </div>
        </div>
        {lastLog && (
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem 1.25rem' }}>
            <div style={{ padding: '0.65rem', backgroundColor: 'var(--primary-lighter)', color: 'var(--primary)', borderRadius: '10px' }}>
              <History size={20} />
            </div>
            <div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>آخر عملية</p>
              <h3 style={{ fontSize: '0.85rem', fontWeight: '600' }}>{lastLog.action === 'add' ? 'إضافة' : lastLog.action === 'reduce' ? 'سداد' : 'تعديل'}</h3>
              <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{lastLog.amount.toLocaleString()} ر.ي</p>
            </div>
          </div>
        )}
      </div>

      {/* Sub-tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        <button
          onClick={() => setActiveSubTab('list')}
          className={`btn ${activeSubTab === 'list' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ border: 'none', fontSize: '0.8rem' }}
        >
          <FileText size={14} /> قائمة المديونيات
        </button>
        <button
          onClick={() => setActiveSubTab('audit')}
          className={`btn ${activeSubTab === 'audit' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ border: 'none', fontSize: '0.8rem' }}
        >
          <History size={14} /> سجل العمليات
        </button>
      </div>

      {/* Search */}
      {activeSubTab === 'list' && (
        <div style={{ position: 'relative', marginBottom: '1rem' }}>
          <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="input-field"
            placeholder="بحث بالاسم..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: '100%', paddingLeft: '40px' }}
          />
        </div>
      )}

      {/* Debt List */}
      {activeSubTab === 'list' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {filteredDebts.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
              <DollarSign size={32} style={{ opacity: 0.3, marginBottom: '0.5rem' }} />
              <p>لا توجد مديونيات مسجلة</p>
            </div>
          )}
          {filteredDebts.map(debt => (
            <div key={debt.id} className="card" style={{ padding: '1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '50%', backgroundColor: debt.amount > 0 ? 'var(--danger)' : 'var(--success)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '0.85rem' }}>
                    {(debt.customer_name || '?').charAt(0)}
                  </div>
                  <div>
                    <h4 style={{ fontWeight: '700', fontSize: '0.95rem' }}>{debt.customer_name || 'عميل'}</h4>
                    <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {debt.status === 'paid' ? 'تم السداد' : debt.status === 'partial' ? 'سداد جزئي' : 'معلق'} — {new Date(debt.created_at).toLocaleDateString('ar-YE')}
                    </p>
                  </div>
                </div>
                <div style={{ textAlign: 'left' }}>
                  <p style={{ fontWeight: '800', fontSize: '1.1rem', color: debt.amount > 0 ? 'var(--danger)' : 'var(--success)' }}>
                    {debt.amount.toLocaleString()} <span style={{ fontSize: '0.75rem' }}>ر.ي</span>
                  </p>
                </div>
              </div>
              {debt.description && (
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>{debt.description}</p>
              )}
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                <button
                  onClick={() => { setTxTargetCustomer(debt); setTxType('reduce'); setTxAmount(''); setTxNotes(''); setShowTxModal(true); }}
                  className="btn btn-secondary"
                  style={{ padding: '0.3rem 0.6rem', fontSize: '0.7rem', border: 'none' }}
                  disabled={debt.amount === 0}
                >
                  <ArrowDownLeft size={12} /> سداد
                </button>
                <button
                  onClick={() => { setTxTargetCustomer(debt); setTxType('add'); setTxAmount(''); setTxNotes(''); setShowTxModal(true); }}
                  className="btn btn-secondary"
                  style={{ padding: '0.3rem 0.6rem', fontSize: '0.7rem', border: 'none' }}
                >
                  <ArrowUpRight size={12} /> إضافة
                </button>
                <button
                  onClick={() => { setLogTargetCustomer(debt); setShowSingleLogModal(true); }}
                  className="btn btn-secondary"
                  style={{ padding: '0.3rem 0.6rem', fontSize: '0.7rem', border: 'none' }}
                >
                  <History size={12} /> سجل
                </button>
                <button
                  onClick={() => handleShareWhatsApp(debt)}
                  className="btn btn-secondary"
                  style={{ padding: '0.3rem 0.6rem', fontSize: '0.7rem', border: 'none', backgroundColor: '#25D366', color: 'white' }}
                >
                  <MessageSquare size={12} /> واتساب
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Audit Log */}
      {activeSubTab === 'audit' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {logs.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
              <History size={32} style={{ opacity: 0.3, marginBottom: '0.5rem' }} />
              <p>لا يوجد سجل عمليات بعد</p>
            </div>
          )}
          {logs.map(log => (
            <div key={log.id} className="card" style={{ padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {log.action === 'add' ? <ArrowUpRight size={14} style={{ color: 'var(--danger)' }} /> : <ArrowDownLeft size={14} style={{ color: 'var(--success)' }} />}
                <div>
                  <p style={{ fontWeight: '600', fontSize: '0.85rem' }}>{log.performed_by}</p>
                  <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{new Date(log.created_at).toLocaleString('ar-YE')}</p>
                </div>
              </div>
              <span style={{ fontWeight: '700', color: log.action === 'add' ? 'var(--danger)' : 'var(--success)', fontSize: '0.9rem' }}>
                {log.action === 'add' ? '+' : '-'}{log.amount.toLocaleString()} ر.ي
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Modal 1: Add New Debtor - Customer Selector */}
      {showAddCustomerModal && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div className="card animate-scale-up" style={{ width: '100%', maxWidth: '460px', padding: '1.5rem', position: 'relative', maxHeight: '80vh', overflowY: 'auto' }}>
            <button
              onClick={() => setShowAddCustomerModal(false)}
              style={{ position: 'absolute', left: '1rem', top: '1.25rem', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
            >
              <X size={18} />
            </button>
            <h3 style={{ marginBottom: '1.25rem', fontWeight: '800' }}>تسجيل دين لعميل</h3>
            <form onSubmit={handleCreateCustomer}>
              <div className="input-group">
                <label className="input-label">اختر العميل *</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="بحث بالاسم أو رقم الهاتف..."
                  value={customerSearchQuery}
                  onChange={(e) => { setCustomerSearchQuery(e.target.value); setSelectedCustomerId(''); }}
                  style={{ marginBottom: '0.5rem' }}
                />
                {customerSearchQuery && !selectedCustomerId && (
                  <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px' }}>
                    {filteredAvailableCustomers.length === 0 && (
                      <div style={{ padding: '0.75rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        لا يوجد عملاء مطابقين
                      </div>
                    )}
                    {filteredAvailableCustomers.slice(0, 10).map(c => (
                      <div
                        key={c.id}
                        onClick={() => { setSelectedCustomerId(c.id); setCustomerSearchQuery(c.name); }}
                        style={{ padding: '0.6rem 0.75rem', borderBottom: '1px solid var(--border)', cursor: 'pointer', fontSize: '0.85rem' }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-hover)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                      >
                        <div style={{ fontWeight: '600' }}>{c.name}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{c.phone}</div>
                      </div>
                    ))}
                  </div>
                )}
                {selectedCustomerId && selectedCustomer && (
                  <div style={{ padding: '0.6rem', backgroundColor: 'var(--primary-lighter)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: '700', fontSize: '0.85rem' }}>{selectedCustomer.name}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{selectedCustomer.phone}</div>
                    </div>
                    <button type="button" onClick={() => { setSelectedCustomerId(''); setCustomerSearchQuery(''); }} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>
              <div className="input-group">
                <label className="input-label">رصيد المديونية بالريال اليمني (YER)</label>
                <input
                  type="number"
                  className="input-field"
                  placeholder="0.00"
                  value={newCustAmount}
                  onChange={(e) => setNewCustAmount(e.target.value)}
                />
              </div>
              <div className="input-group">
                <label className="input-label">ملاحظات إضافية</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="مثال: فاتورة بقالة مواد غذائية..."
                  value={newCustNotes}
                  onChange={(e) => setNewCustNotes(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setShowAddCustomerModal(false)} className="btn btn-secondary">إلغاء</button>
                <button type="submit" className="btn btn-primary" style={{ border: 'none' }}>تأكيد وحفظ</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Record transaction (Add/Reduce) */}
      {showTxModal && txTargetCustomer && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div className="card animate-scale-up" style={{ width: '100%', maxWidth: '420px', padding: '1.5rem', position: 'relative' }}>
            <button
              onClick={() => { setShowTxModal(false); setTxTargetCustomer(null); }}
              style={{ position: 'absolute', left: '1rem', top: '1.25rem', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
            >
              <X size={18} />
            </button>
            <h3 style={{ marginBottom: '0.5rem', fontWeight: '800' }}>
              {txType === 'add' ? 'إضافة دين' : 'سداد دين'}
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
              العميل: <strong>{txTargetCustomer.customer_name}</strong> — الرصيد الحالي: <strong style={{ color: 'var(--danger)' }}>{txTargetCustomer.amount.toLocaleString()} ر.ي</strong>
            </p>

            {txType === 'add' && (
              <div className="input-group">
                <label className="input-label">المبلغ المضاف</label>
                <input
                  type="number"
                  className="input-field"
                  placeholder="0.00"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  min="0"
                  autoFocus
                />
              </div>
            )}

            {txType === 'reduce' && (
              <div className="input-group">
                <label className="input-label">المبلغ المدفوع</label>
                <input
                  type="number"
                  className="input-field"
                  placeholder="0.00"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  min="0"
                  max={txTargetCustomer.amount}
                  autoFocus
                />
                <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.35rem' }}>
                  {[100, 500, 1000, txTargetCustomer.amount].map(quick => (
                    <button
                      key={quick}
                      type="button"
                      onClick={() => setTxAmount(quick.toString())}
                      style={{ padding: '0.2rem 0.5rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer', fontSize: '0.7rem' }}
                    >
                      {quick === txTargetCustomer.amount ? 'الكل' : quick.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="input-group">
              <label className="input-label">ملاحظات</label>
              <input
                type="text"
                className="input-field"
                placeholder="اختياري"
                value={txNotes}
                onChange={(e) => setTxNotes(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.25rem', justifyContent: 'flex-end' }}>
              <button onClick={() => { setShowTxModal(false); setTxTargetCustomer(null); }} className="btn btn-secondary">إلغاء</button>
              <button onClick={handleRecordTransaction} className="btn btn-primary" style={{ border: 'none' }}>
                <CheckCircle2 size={14} /> تأكيد
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Single customer log */}
      {showSingleLogModal && logTargetCustomer && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div className="card animate-scale-up" style={{ width: '100%', maxWidth: '480px', padding: '1.5rem', position: 'relative', maxHeight: '80vh', overflow: 'auto' }}>
            <button
              onClick={() => { setShowSingleLogModal(false); setLogTargetCustomer(null); }}
              style={{ position: 'absolute', left: '1rem', top: '1.25rem', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
            >
              <X size={18} />
            </button>
            <h3 style={{ marginBottom: '1rem', fontWeight: '800' }}>كشف حساب — {logTargetCustomer.customer_name}</h3>
            <div style={{ marginBottom: '1rem', padding: '0.75rem', backgroundColor: 'var(--danger-bg)', borderRadius: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.85rem' }}>الرصيد الحالي:</span>
                <span style={{ fontWeight: '800', color: 'var(--danger)', fontSize: '1rem' }}>{logTargetCustomer.amount.toLocaleString()} ر.ي</span>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {logs.filter(l => l.debt_id === logTargetCustomer.id).length === 0 && (
                <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  لا يوجد حركات مسجلة
                </div>
              )}
              {logs.filter(l => l.debt_id === logTargetCustomer.id).map(log => (
                <div key={log.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <p style={{ fontWeight: '600', fontSize: '0.85rem' }}>
                      {log.action === 'add' ? 'إضافة' : log.action === 'reduce' ? 'سداد' : 'تعديل'}
                    </p>
                    <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{log.performed_by} — {new Date(log.created_at).toLocaleString('ar-YE')}</p>
                  </div>
                  <span style={{ fontWeight: '700', color: log.action === 'add' ? 'var(--danger)' : 'var(--success)' }}>
                    {log.action === 'add' ? '+' : '-'}{log.amount.toLocaleString()} ر.ي
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DebtsTab;
