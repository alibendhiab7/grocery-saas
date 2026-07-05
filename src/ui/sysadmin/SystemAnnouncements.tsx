// src/ui/sysadmin/SystemAnnouncements.tsx
import React, { useState } from 'react';
import { 
  Megaphone, 
  Send,
  Info,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  X
} from 'lucide-react';
import { api } from '../../core/api/client';
import { auditRepo } from '../../core/repositories/turso';

interface SystemAnnouncementsProps {
  setError: (err: string | null) => void;
  setSuccess: (msg: string | null) => void;
}

export const SystemAnnouncements: React.FC<SystemAnnouncementsProps> = ({
  setError,
  setSuccess
}) => {
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastType, setBroadcastType] = useState<'info' | 'warning' | 'danger' | 'success'>('info');
  const [loading, setLoading] = useState(false);

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle || !broadcastMessage) return;
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      // API call to broadcast push/in-app notification to all active web-push endpoints
      const res = await api.platform.broadcastNotification({
        title: broadcastTitle,
        message: broadcastMessage,
        type: broadcastType
      });

      await auditRepo.create({
        tenant_id: '0',
        action: `إرسال تعميم عام للمنصة بعنوان: "${broadcastTitle}" بنوع: ${broadcastType}`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم إرسال التعميم بنجاح إلى جميع الأجهزة والمستخدمين المتصلين بالمنصة (${(res as any)?.sentCount || 0} جهاز)`);
      setBroadcastTitle('');
      setBroadcastMessage('');
    } catch (err: any) {
      console.error(err);
      setError('فشل إرسال التعميم العام للمنصة: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      {/* Top Banner */}
      <div className="card" style={{
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        background: 'linear-gradient(135deg, var(--primary-lighter) 0%, rgba(219, 234, 254, 0.4) 100%)',
        border: '1px solid var(--primary-lighter)',
        color: 'var(--primary)'
      }}>
        <Megaphone size={32} style={{ flexShrink: 0 }} />
        <div>
          <h4 style={{ margin: 0, fontWeight: '800' }}>التعميمات والرسائل الإعلانية والإرشادية العامة</h4>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            من خلال هذه الواجهة، يمكنك إرسال إشعارات فورية تظهر على شاشات جميع المستخدمين والموظفين المتصلين بالنظام عبر المتصفحات والهواتف.
          </p>
        </div>
      </div>

      {/* Broadcast Form */}
      <div className="card" style={{ maxWidth: '600px' }}>
        <h4 style={{ margin: '0 0 1rem 0', fontWeight: '800' }}>إنشاء تعميم جديد</h4>
        
        <form onSubmit={handleSendBroadcast} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>عنوان التعميم (يظهر كعنوان رئيسي للإشعار) *</label>
            <input 
              type="text" 
              required 
              value={broadcastTitle} 
              onChange={(e) => setBroadcastTitle(e.target.value)} 
              placeholder="مثال: تحديث أمني هام أو إشعار صيانة المنصة"
              style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} 
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>نوع التعميم وأهميته</label>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="btype" 
                  checked={broadcastType === 'info'} 
                  onChange={() => setBroadcastType('info')} 
                />
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: 'var(--primary)', fontWeight: 'bold' }}>
                  <Info size={14} /> إرشادي / عادي
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="btype" 
                  checked={broadcastType === 'success'} 
                  onChange={() => setBroadcastType('success')} 
                />
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: 'var(--success)', fontWeight: 'bold' }}>
                  <CheckCircle2 size={14} /> ميزة جديدة / نجاح
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="btype" 
                  checked={broadcastType === 'warning'} 
                  onChange={() => setBroadcastType('warning')} 
                />
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: 'var(--warning)', fontWeight: 'bold' }}>
                  <AlertTriangle size={14} /> تنبيه / تحذير
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="btype" 
                  checked={broadcastType === 'danger'} 
                  onChange={() => setBroadcastType('danger')} 
                />
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: 'var(--secondary)', fontWeight: 'bold' }}>
                  <XCircle size={14} /> هام وعاجل
                </span>
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>نص ومحتوى التعميم بالتفصيل *</label>
            <textarea 
              required 
              value={broadcastMessage} 
              onChange={(e) => setBroadcastMessage(e.target.value)} 
              placeholder="اكتب تفاصيل الإرشاد أو محتوى التنبيه..."
              style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', minHeight: '100px', fontFamily: 'inherit', fontSize: '0.85rem' }} 
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontWeight: 'bold', marginTop: '0.5rem' }}
          >
            <Send size={16} />
            <span>{loading ? 'جاري بث التعميم...' : 'بث التعميم فوراً'}</span>
          </button>
        </form>
      </div>

    </div>
  );
};
