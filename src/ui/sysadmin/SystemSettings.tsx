// src/ui/sysadmin/SystemSettings.tsx
import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Save, 
  AlertOctagon, 
  DollarSign, 
  Phone, 
  Mail,
  ShieldAlert
} from 'lucide-react';
import { api } from '../../core/api/client';
import { auditRepo } from '../../core/repositories/turso';

interface SystemSettingsProps {
  setError: (err: string | null) => void;
  setSuccess: (msg: string | null) => void;
}

export const SystemSettings: React.FC<SystemSettingsProps> = ({
  setError,
  setSuccess
}) => {
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [priceGold, setPriceGold] = useState('10000');
  const [pricePro, setPricePro] = useState('7000');
  const [priceStandard, setPriceStandard] = useState('4000');
  const [supportPhone, setSupportPhone] = useState('777123456');
  const [supportEmail, setSupportEmail] = useState('support@dukkan.ye');
  
  const [loading, setLoading] = useState(false);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await api.system.getSettings().catch(() => ({}));
      const settingsMap: Record<string, string> = data as Record<string, string>;

      if (settingsMap['maintenance_mode'] !== undefined) {
        setMaintenanceMode(settingsMap['maintenance_mode'] === 'true');
      }
      if (settingsMap['price_gold'] !== undefined) setPriceGold(settingsMap['price_gold']);
      if (settingsMap['price_pro'] !== undefined) setPricePro(settingsMap['price_pro']);
      if (settingsMap['price_standard'] !== undefined) setPriceStandard(settingsMap['price_standard']);
      if (settingsMap['support_phone'] !== undefined) setSupportPhone(settingsMap['support_phone']);
      if (settingsMap['support_email'] !== undefined) setSupportEmail(settingsMap['support_email']);
    } catch (e) {
      console.error('Failed to load platform settings:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      await api.system.saveSettings({
        maintenance_mode: maintenanceMode ? 'true' : 'false',
        price_gold: priceGold,
        price_pro: pricePro,
        price_standard: priceStandard,
        support_phone: supportPhone,
        support_email: supportEmail
      });

      await auditRepo.create({
        tenant_id: '0',
        action: 'تحديث إعدادات المنصة العامة (الصيانة، الباقات، وسائل التواصل)',
        performed_by: 'sysadmin'
      });

      setSuccess('تم حفظ إعدادات المنصة العامة بنجاح.');
      await loadSettings();
    } catch (err: any) {
      console.error(err);
      setError('حدث خطأ أثناء حفظ الإعدادات: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      {/* Settings Form */}
      <form onSubmit={handleSaveAll} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '700px' }}>
        
        {/* 1. Maintenance Mode Card */}
        <div className="card" style={{ 
          border: maintenanceMode ? '1.5px solid var(--secondary)' : '1px solid var(--border)',
          backgroundColor: maintenanceMode ? 'var(--secondary-bg)' : 'var(--surface)'
        }}>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
            <ShieldAlert size={28} style={{ color: 'var(--secondary)', flexShrink: 0, marginTop: '2px' }} />
            <div style={{ flex: 1 }}>
              <h4 style={{ margin: 0, fontWeight: '800', color: 'var(--text)' }}>وضع الصيانة العام للمنصة (Maintenance Mode)</h4>
              <p style={{ margin: '0.25rem 0 1rem 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                تفعيل هذا الخيار سيحجب المنصة بالكامل ويعرض صفحة "تحت الصيانة والتحديث" لجميع المتاجر والزبائن، باستثناء المشرف العام.
              </p>
              
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.9rem' }}>
                <input 
                  type="checkbox" 
                  checked={maintenanceMode} 
                  onChange={(e) => setMaintenanceMode(e.target.checked)} 
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <span style={{ color: maintenanceMode ? 'var(--secondary-dark)' : 'var(--text)' }}>
                  {maintenanceMode ? 'وضع الصيانة مفعل حالياً (المنصة محجوبة)' : 'وضع الصيانة غير نشط (المنصة عامة ومتاحة للجميع)'}
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* 2. Platform Pricing Configuration */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <h4 style={{ margin: 0, fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
            <DollarSign size={18} style={{ color: 'var(--primary)' }} />
            <span>أسعار الباقات الشهرية الافتراضية (ر.ي)</span>
          </h4>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>الباقة الذهبية (Gold)</label>
              <input 
                type="number" 
                value={priceGold} 
                onChange={(e) => setPriceGold(e.target.value)} 
                style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} 
              />
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>الباقة الاحترافية (Pro)</label>
              <input 
                type="number" 
                value={pricePro} 
                onChange={(e) => setPricePro(e.target.value)} 
                style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} 
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>الباقة القياسية (Standard)</label>
              <input 
                type="number" 
                value={priceStandard} 
                onChange={(e) => setPriceStandard(e.target.value)} 
                style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} 
              />
            </div>
          </div>
        </div>

        {/* 3. Platform Contact Information */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <h4 style={{ margin: 0, fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
            <Phone size={18} style={{ color: 'var(--primary)' }} />
            <span>بيانات التواصل والدعم الفني للمنصة</span>
          </h4>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>رقم هاتف الدعم (واتساب)</label>
              <input 
                type="text" 
                value={supportPhone} 
                onChange={(e) => setSupportPhone(e.target.value)} 
                style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} 
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>بريد الدعم الفني الإلكتروني</label>
              <input 
                type="email" 
                value={supportEmail} 
                onChange={(e) => setSupportEmail(e.target.value)} 
                style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} 
              />
            </div>
          </div>
        </div>

        {/* Save Button */}
        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontWeight: 'bold', width: '200px', alignSelf: 'flex-end' }}
        >
          <Save size={16} />
          <span>{loading ? 'جاري الحفظ...' : 'حفظ الإعدادات بالكامل'}</span>
        </button>

      </form>

    </div>
  );
};
