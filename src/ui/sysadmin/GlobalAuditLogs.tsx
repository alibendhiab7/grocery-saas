// src/ui/sysadmin/GlobalAuditLogs.tsx
import React, { useState, useEffect } from 'react';
import type { Tenant } from '../../core/repositories/interfaces';
import { 
  FileText, 
  Search, 
  Trash2, 
  Calendar,
  AlertCircle
} from 'lucide-react';
import { auditRepo } from '../../core/repositories/turso';

interface GlobalAuditLogsProps {
  tenants: Tenant[];
  setError: (err: string | null) => void;
  setSuccess: (msg: string | null) => void;
}

export const GlobalAuditLogs: React.FC<GlobalAuditLogsProps> = ({
  tenants,
  setError,
  setSuccess
}) => {
  const [logs, setLogs] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      // Get audit logs for the selected tenant or system-wide (tenantId = '')
      const allLogs = await auditRepo.getAllGlobal();
      setLogs(allLogs);
    } catch (e) {
      console.error(e);
      setError('فشل جلب سجل الأحداث');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const handleClearLogs = async () => {
    if (!window.confirm('⚠️ تحذير: هل أنت متأكد من تفريغ وحذف سجل الأحداث بالكامل؟ هذا الإجراء غير قابل للتراجع.')) return;
    setLoading(true);
    try {
      await auditRepo.clearAllGlobal();
      setSuccess('تم مسح سجل الأحداث بالكامل بنجاح');
      await fetchLogs();
    } catch (err: any) {
      setError('فشل مسح سجل الأحداث: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredLogs = logs.filter(log => {
    const store = tenants.find(t => t.id === log.tenant_id);
    const storeName = log.tenant_id === '0' ? 'نظام المنصة (SysAdmin)' : (store?.store_name || '');
    
    const matchesSearch = 
      log.action.includes(searchQuery) || 
      log.performed_by.includes(searchQuery) ||
      storeName.includes(searchQuery);
      
    const matchesTenant = tenantFilter ? log.tenant_id === tenantFilter : true;
    return matchesSearch && matchesTenant;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      {/* Search & Actions */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flex: 1, minWidth: '300px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="البحث باسم المنفذ، العملية، أو المتجر..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: '100%', padding: '0.5rem 2.25rem 0.5rem 0.5rem', borderRadius: '8px', border: '1px solid var(--border)', outline: 'none' }}
            />
          </div>

          <select
            value={tenantFilter}
            onChange={(e) => setTenantFilter(e.target.value)}
            style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text)' }}
          >
            <option value="">كل العمليات</option>
            <option value="0">نظام المنصة فقط (SysAdmin)</option>
            {tenants.filter(t => t.id !== '0').map(t => (
              <option key={t.id} value={t.id}>{t.store_name}</option>
            ))}
          </select>
        </div>

        <button
          onClick={handleClearLogs}
          className="btn"
          style={{ 
            backgroundColor: 'var(--secondary-bg)', 
            color: 'var(--secondary)', 
            border: 'none', 
            borderRadius: '8px', 
            padding: '0.5rem 1rem', 
            fontWeight: 'bold',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem'
          }}
        >
          <Trash2 size={16} />
          <span>تفريغ السجل</span>
        </button>
      </div>

      {/* Logs Table */}
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>جاري جلب سجل الأحداث...</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--surface-light)', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: '0.75rem 1rem' }}>الوقت والتاريخ</th>
                <th style={{ padding: '0.75rem 1rem' }}>المتجر / الجهة</th>
                <th style={{ padding: '0.75rem 1rem' }}>المستخدم</th>
                <th style={{ padding: '0.75rem 1rem' }}>العملية المنفذة</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map(log => {
                const store = tenants.find(t => t.id === log.tenant_id);
                const isSystem = log.tenant_id === '0';
                
                return (
                  <tr key={log.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)' }}>
                      {new Date(log.created_at).toLocaleString('ar-YE')}
                    </td>
                    <td style={{ padding: '0.75rem 1rem' }}>
                      <span style={{ 
                        fontSize: '0.75rem', 
                        padding: '0.15rem 0.4rem', 
                        borderRadius: '4px',
                        backgroundColor: isSystem ? 'var(--primary-lighter)' : 'var(--surface)',
                        color: isSystem ? 'var(--primary)' : 'var(--text)',
                        fontWeight: 'bold'
                      }}>
                        {isSystem ? 'نظام المنصة' : store?.store_name || `متجر مجهول (${log.tenant_id})`}
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 'bold' }}>{log.performed_by}</td>
                    <td style={{ padding: '0.75rem 1rem' }}>{log.action}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

    </div>
  );
};
