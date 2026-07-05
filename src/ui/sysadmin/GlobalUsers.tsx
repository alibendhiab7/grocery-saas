// src/ui/sysadmin/GlobalUsers.tsx
import React, { useState } from 'react';
import type { Tenant } from '../../core/repositories/interfaces';
import { 
  Users, 
  UserPlus, 
  Trash2, 
  Shield, 
  Lock,
  Search
} from 'lucide-react';
import { userRepo, auditRepo } from '../../core/repositories/turso';
import { hashPassword } from '../../core/utils/hash';

interface GlobalUsersProps {
  tenants: Tenant[];
  globalUsers: any[];
  onRefresh: () => Promise<void>;
  setError: (err: string | null) => void;
  setSuccess: (msg: string | null) => void;
  handleOpenPermissions: (user: any) => void;
}

export const GlobalUsers: React.FC<GlobalUsersProps> = ({
  tenants,
  globalUsers,
  onRefresh,
  setError,
  setSuccess,
  handleOpenPermissions
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');

  // Form states
  const [newUserTenantId, setNewUserTenantId] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'employee'>('employee');

  const [loading, setLoading] = useState(false);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!newUserTenantId || !newUsername || !newUserPassword) {
      setError('الرجاء تعبئة كافة الحقول المطلوبة');
      return;
    }

    setLoading(true);
    try {
      const tenant = tenants.find(t => t.id === newUserTenantId);
      const cleanUser = newUsername.toLowerCase().trim();
      const existing = await userRepo.getByUsername(newUserTenantId, cleanUser);
      if (existing) {
        setError('اسم المستخدم هذا مسجل بالفعل في هذا المتجر');
        setLoading(false);
        return;
      }

      const pHash = await hashPassword(newUserPassword);
      const userId = 'u_' + Math.random().toString(36).substring(2, 9);
      
      await userRepo.create({
        id: userId,
        tenant_id: newUserTenantId,
        username: cleanUser,
        password_hash: pHash,
        role: newUserRole
      });

      await auditRepo.create({
        tenant_id: '0',
        action: `إنشاء حساب جديد للموظف: ${cleanUser} بمتجر: ${tenant?.store_name || ''} بدور: ${newUserRole}`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم إنشاء الحساب "${cleanUser}" بنجاح وتعيينه لمتجر "${tenant?.store_name || ''}".`);
      setNewUsername('');
      setNewUserPassword('');
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('فشل إنشاء الحساب: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUserGlobal = async (u: any) => {
    if (!window.confirm(`هل أنت متأكد من حذف حساب المستخدم "${u.username}" نهائياً من النظام؟`)) return;
    setError(null);
    setSuccess(null);
    try {
      await userRepo.delete(u.id, u.tenant_id);

      await auditRepo.create({
        tenant_id: '0',
        action: `حذف حساب المستخدم: ${u.username} من متجر: ${u.store_name}`,
        performed_by: 'sysadmin'
      });

      setSuccess(`تم حذف حساب المستخدم "${u.username}" بنجاح.`);
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('فشل حذف حساب المستخدم: ' + err.message);
    }
  };

  const filteredUsers = globalUsers.filter(u => {
    const matchesSearch = u.username.includes(searchQuery) || u.store_name.includes(searchQuery);
    const matchesTenant = tenantFilter ? u.tenant_id === tenantFilter : true;
    return matchesSearch && matchesTenant;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      {/* Create User Form */}
      <div className="card">
        <h4 style={{ margin: '0 0 1rem 0', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <UserPlus size={18} style={{ color: 'var(--primary)' }} />
          <span>إضافة مستخدم جديد وتعيينه لمتجر</span>
        </h4>

        <form onSubmit={handleCreateUser} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', alignItems: 'end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>المتجر / الشركة</label>
            <select required value={newUserTenantId} onChange={(e) => setNewUserTenantId(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
              <option value="">اختر المتجر...</option>
              {tenants.map(t => (
                <option key={t.id} value={t.id}>{t.store_name}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>اسم المستخدم</label>
            <input type="text" required value={newUsername} onChange={(e) => setNewUsername(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} placeholder="مثال: ahmad_cashier" />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>كلمة المرور</label>
            <input type="password" required value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }} placeholder="اكتب كلمة مرور" />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>صلاحية المستخدم</label>
            <select value={newUserRole} onChange={(e: any) => setNewUserRole(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
              <option value="employee">موظف مبيعات (POS)</option>
              <option value="admin">مدير متجر (كامل الصلاحيات)</option>
            </select>
          </div>

          <button type="submit" disabled={loading} className="btn btn-primary" style={{ padding: '0.6rem', fontWeight: 'bold' }}>
            <span>{loading ? 'إضافة...' : 'إضافة الحساب'}</span>
          </button>
        </form>
      </div>

      {/* Users List & Search */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="card" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="البحث باسم المستخدم أو المتجر..."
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
            <option value="">كل المتاجر</option>
            {tenants.map(t => (
              <option key={t.id} value={t.id}>{t.store_name}</option>
            ))}
          </select>
        </div>

        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--surface-light)', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: '0.75rem 1rem' }}>اسم المستخدم</th>
                <th style={{ padding: '0.75rem 1rem' }}>المتجر التابع له</th>
                <th style={{ padding: '0.75rem 1rem' }}>الصلاحية</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map(u => (
                <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 'bold' }}>{u.username}</td>
                  <td style={{ padding: '0.75rem 1rem' }}>{u.store_name}</td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <span style={{
                      fontSize: '0.75rem',
                      padding: '0.2rem 0.5rem',
                      borderRadius: '20px',
                      fontWeight: 'bold',
                      backgroundColor: u.role === 'sysadmin' ? 'var(--secondary-bg)' : u.role === 'admin' ? 'var(--warning-bg)' : 'var(--primary-lighter)',
                      color: u.role === 'sysadmin' ? 'var(--secondary)' : u.role === 'admin' ? 'var(--secondary-dark)' : 'var(--primary)'
                    }}>
                      {u.role === 'sysadmin' ? 'مدير عام النظام' : u.role === 'admin' ? 'مدير المتجر' : 'موظف مبيعات'}
                    </span>
                  </td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>
                    {u.role !== 'sysadmin' && (
                      <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <button
                          onClick={() => handleOpenPermissions(u)}
                          className="btn btn-secondary"
                          style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                        >
                          <Shield size={12} />
                          <span>الصلاحيات</span>
                        </button>
                        <button
                          onClick={() => handleDeleteUserGlobal(u)}
                          className="btn"
                          style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem', backgroundColor: 'var(--secondary-bg)', color: 'var(--secondary)', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
                        >
                          حذف
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
