// src/ui/sysadmin/DashboardSummary.tsx
import React from 'react';
import type { Tenant, TenantPayment } from '../../core/repositories/interfaces';
import { 
  Store, 
  Users, 
  DollarSign, 
  LifeBuoy, 
  Database,
  Activity,
  CheckCircle2
} from 'lucide-react';

interface DashboardSummaryProps {
  tenants: Tenant[];
  globalUsers: any[];
  payments: TenantPayment[];
  supportTickets: any[];
  onNavigateToTab: (tab: any) => void;
}

export const DashboardSummary: React.FC<DashboardSummaryProps> = ({
  tenants,
  globalUsers,
  payments,
  supportTickets,
  onNavigateToTab
}) => {
  const activeTenantsCount = tenants.filter(t => t.status === 'active').length;
  const suspendedTenantsCount = tenants.filter(t => t.status === 'suspended').length;
  
  // Total YER and SAR Revenue from payments
  const totalRevenueYer = payments.reduce((acc, p) => acc + p.amount, 0);
  const openTicketsCount = supportTickets.filter(t => t.status === 'open').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      {/* Overview stats grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '1.25rem'
      }}>
        
        {/* Total Stores */}
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', cursor: 'pointer' }} onClick={() => onNavigateToTab('stores')}>
          <div style={{ padding: '0.75rem', backgroundColor: 'var(--primary-lighter)', color: 'var(--primary)', borderRadius: '12px' }}>
            <Store size={26} />
          </div>
          <div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>المتاجر المسجلة</p>
            <h3 style={{ fontSize: '1.6rem', color: 'var(--text)', fontWeight: '800' }}>
              {tenants.length} <span style={{ fontSize: '0.85rem', fontWeight: '500', color: 'var(--success)' }}>({activeTenantsCount} نشط)</span>
            </h3>
          </div>
        </div>

        {/* Total Users */}
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', cursor: 'pointer' }} onClick={() => onNavigateToTab('users')}>
          <div style={{ padding: '0.75rem', backgroundColor: 'var(--primary-lighter)', color: 'var(--primary)', borderRadius: '12px' }}>
            <Users size={26} />
          </div>
          <div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>إجمالي حسابات المستخدمين</p>
            <h3 style={{ fontSize: '1.6rem', color: 'var(--text)', fontWeight: '800' }}>
              {globalUsers.length} <span style={{ fontSize: '0.85rem', fontWeight: 'normal' }}>مستخدم</span>
            </h3>
          </div>
        </div>

        {/* Total Platform Revenue */}
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', cursor: 'pointer' }} onClick={() => onNavigateToTab('invoices')}>
          <div style={{ padding: '0.75rem', backgroundColor: 'var(--warning-bg)', color: 'var(--secondary)', borderRadius: '12px' }}>
            <DollarSign size={26} />
          </div>
          <div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>إجمالي إيرادات الاشتراكات</p>
            <h3 style={{ fontSize: '1.6rem', color: 'var(--success)', fontWeight: '800' }}>
              {Math.round(totalRevenueYer).toLocaleString()} <span style={{ fontSize: '0.85rem', fontWeight: '500' }}>ر.ي</span>
            </h3>
          </div>
        </div>

        {/* Support Tickets Summary */}
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', cursor: 'pointer' }} onClick={() => onNavigateToTab('support')}>
          <div style={{ 
            padding: '0.75rem', 
            backgroundColor: openTicketsCount > 0 ? 'var(--warning-bg)' : 'var(--primary-lighter)', 
            color: openTicketsCount > 0 ? 'var(--secondary)' : 'var(--primary)', 
            borderRadius: '12px' 
          }}>
            <LifeBuoy size={26} />
          </div>
          <div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>تذاكر الدعم الفني</p>
            <h3 style={{ fontSize: '1.6rem', color: 'var(--text)', fontWeight: '800' }}>
              {supportTickets.length} <span style={{ fontSize: '0.85rem', fontWeight: '500', color: openTicketsCount > 0 ? 'var(--secondary-dark)' : 'var(--text-muted)' }}>({openTicketsCount} مفتوحة)</span>
            </h3>
          </div>
        </div>

      </div>

      {/* Advanced System Health & Stats Panel */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))',
        gap: '1.25rem'
      }}>
        
        {/* System & Database Health */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
            <span style={{ fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text)' }}>
              <Database size={18} style={{ color: 'var(--primary)' }} />
              <span>حالة الخادم وقاعدة البيانات</span>
            </span>
            <span style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem', backgroundColor: 'var(--success-bg)', color: 'var(--success)', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 'bold' }}>
              <CheckCircle2 size={12} />
              <span>متصل</span>
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>نوع خادم البيانات:</span>
              <span style={{ fontWeight: 'bold', color: 'var(--text)' }}>Turso LibSQL (Distributed SQLite)</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>سرعة الاستجابة المقدرة:</span>
              <span style={{ fontWeight: 'bold', color: 'var(--success)' }}>&lt; 35ms (ممتازة)</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>النسخ الاحتياطي التلقائي:</span>
              <span style={{ fontWeight: 'bold', color: 'var(--text)' }}>مفعل (يومي 3:00 ص)</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>وضع الصيانة للمنصة:</span>
              <span style={{ fontWeight: 'bold', color: 'var(--text-muted)' }}>غير مفعل (الخدمة عامة)</span>
            </div>
          </div>
        </div>

        {/* Subscription Distribution */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
            <span style={{ fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text)' }}>
              <Activity size={18} style={{ color: 'var(--secondary)' }} />
              <span>توزيع اشتراكات المتاجر</span>
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>الباقة الذهبية (Gold):</span>
              <span style={{ fontWeight: 'bold', color: 'var(--text)' }}>
                {tenants.filter(t => t.license_plan === '6_gold').length} متاجر
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>الباقة الاحترافية (Pro):</span>
              <span style={{ fontWeight: 'bold', color: 'var(--text)' }}>
                {tenants.filter(t => t.license_plan === '5_pro').length} متاجر
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>الباقة القياسية (Standard):</span>
              <span style={{ fontWeight: 'bold', color: 'var(--text)' }}>
                {tenants.filter(t => t.license_plan === '3_standard').length} متاجر
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>المتاجر الموقوفة / المعطلة:</span>
              <span style={{ fontWeight: 'bold', color: suspendedTenantsCount > 0 ? 'var(--secondary)' : 'var(--text-muted)' }}>
                {suspendedTenantsCount} متاجر
              </span>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
};
