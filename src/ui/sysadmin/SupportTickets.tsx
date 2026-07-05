// src/ui/sysadmin/SupportTickets.tsx
import React, { useState } from 'react';
import type { Tenant } from '../../core/repositories/interfaces';
import { 
  LifeBuoy, 
  Search, 
  Check, 
  X, 
  MessageSquare,
  Clock,
  AlertCircle
} from 'lucide-react';
import { api } from '../../core/api/client';
import { auditRepo } from '../../core/repositories/turso';

interface SupportTicketsProps {
  tenants: Tenant[];
  supportTickets: any[];
  onRefresh: () => Promise<void>;
  setError: (err: string | null) => void;
  setSuccess: (msg: string | null) => void;
}

export const SupportTickets: React.FC<SupportTicketsProps> = ({
  tenants,
  supportTickets,
  onRefresh,
  setError,
  setSuccess
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  
  // Modals state
  const [showReplyModal, setShowReplyModal] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<any | null>(null);
  
  // Form states
  const [responseText, setResponseText] = useState('');
  const [ticketStatus, setTicketStatus] = useState('resolved');
  
  const [loading, setLoading] = useState(false);

  const handleReplyTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !responseText) return;
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      await api.support.tickets.reply(
        selectedTicket.id,
        selectedTicket.tenant_id,
        ticketStatus,
        responseText
      );

      const store = tenants.find(t => t.id === selectedTicket.tenant_id);
      await auditRepo.create({
        tenant_id: '0',
        action: `الرد على تذكرة الدعم الفني: "${selectedTicket.title}" لمتجر: ${store?.store_name || ''} وتعديل الحالة إلى: ${ticketStatus}`,
        performed_by: 'sysadmin'
      });

      setSuccess('تم تسجيل الرد وتحديث حالة تذكرة الدعم الفني بنجاح.');
      setShowReplyModal(false);
      setSelectedTicket(null);
      setResponseText('');
      await onRefresh();
    } catch (err: any) {
      console.error(err);
      setError('فشل حفظ الرد: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredTickets = supportTickets.filter(ticket => {
    const store = tenants.find(t => t.id === ticket.tenant_id);
    const storeName = store?.store_name || '';
    const matchesSearch = ticket.title.includes(searchQuery) || storeName.includes(searchQuery);
    const matchesStatus = statusFilter ? ticket.status === statusFilter : true;
    return matchesSearch && matchesStatus;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      {/* Top Search & Filter */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flex: 1, minWidth: '300px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="البحث بنص التذكرة أو اسم المتجر..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: '100%', padding: '0.5rem 2.25rem 0.5rem 0.5rem', borderRadius: '8px', border: '1px solid var(--border)', outline: 'none' }}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text)' }}
          >
            <option value="">كل التذاكر</option>
            <option value="open">مفتوحة (قيد المراجعة)</option>
            <option value="in_progress">قيد المعالجة</option>
            <option value="resolved">محلولة / مغلقة</option>
          </select>
        </div>
      </div>

      {/* Tickets List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {filteredTickets.map(ticket => {
          const store = tenants.find(t => t.id === ticket.tenant_id);
          return (
            <div key={ticket.id} className="card" style={{ 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '1rem',
              border: ticket.status === 'open' ? '1.5px solid var(--secondary)' : '1px solid var(--border)'
            }}>
              
              {/* Header: Store name, Title, Status */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                    <span style={{ fontSize: '0.75rem', backgroundColor: 'var(--primary-lighter)', color: 'var(--primary)', padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 'bold' }}>
                      {store?.store_name}
                    </span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      منذ: {new Date(ticket.created_at).toLocaleDateString('ar-YE')}
                    </span>
                  </div>
                  <h4 style={{ margin: 0, fontWeight: '800', color: 'var(--text)' }}>{ticket.title}</h4>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{
                    fontSize: '0.75rem',
                    padding: '0.2rem 0.6rem',
                    borderRadius: '20px',
                    fontWeight: 'bold',
                    backgroundColor: 
                      ticket.status === 'resolved' ? 'var(--success-bg)' : 
                      ticket.status === 'in_progress' ? 'var(--primary-lighter)' : 'var(--secondary-bg)',
                    color: 
                      ticket.status === 'resolved' ? 'var(--success)' : 
                      ticket.status === 'in_progress' ? 'var(--primary)' : 'var(--secondary)'
                  }}>
                    {ticket.status === 'resolved' ? 'محلولة' : ticket.status === 'in_progress' ? 'قيد المعالجة' : 'مفتوحة'}
                  </span>

                  <button
                    onClick={() => {
                      setSelectedTicket(ticket);
                      setResponseText(ticket.response || '');
                      setTicketStatus(ticket.status || 'resolved');
                      setShowReplyModal(true);
                    }}
                    className="btn btn-secondary"
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <MessageSquare size={14} />
                    <span>الرد والمعالجة</span>
                  </button>
                </div>
              </div>

              {/* Description */}
              <div style={{ padding: '0.75rem', backgroundColor: 'var(--surface-light)', borderRadius: '8px', fontSize: '0.85rem', color: 'var(--text)' }}>
                {ticket.description}
              </div>

              {/* Existing Response */}
              {ticket.response && (
                <div style={{ padding: '0.75rem', borderRight: '3px solid var(--success)', backgroundColor: 'var(--success-bg)', borderRadius: '0 8px 8px 0', fontSize: '0.85rem', color: 'var(--text-dark)' }}>
                  <strong>رد الدعم الفني ({new Date(ticket.resolved_at || '').toLocaleDateString('ar-YE')}):</strong>
                  <p style={{ margin: '0.25rem 0 0 0', whiteSpace: 'pre-line' }}>{ticket.response}</p>
                </div>
              )}

            </div>
          );
        })}
      </div>

      {/* MODAL: REPLY SUPPORT TICKET */}
      {showReplyModal && selectedTicket && (
        <div className="modal-backdrop" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000 }}>
          <div className="card modal-content" style={{ width: '100%', maxWidth: '500px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '800' }}>معالجة تذكرة الدعم الفني</h3>
              <button onClick={() => { setShowReplyModal(false); setSelectedTicket(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleReplyTicket} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              
              <div style={{ fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>العنوان:</span>
                <div style={{ fontWeight: 'bold', margin: '0.25rem 0 0.5rem 0' }}>{selectedTicket.title}</div>
                
                <span style={{ color: 'var(--text-muted)' }}>المشكلة المشروحة:</span>
                <div style={{ padding: '0.5rem', backgroundColor: 'var(--surface-light)', borderRadius: '6px', marginTop: '0.25rem' }}>{selectedTicket.description}</div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>حالة التذكرة الجديدة</label>
                <select value={ticketStatus} onChange={(e) => setTicketStatus(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                  <option value="resolved">محلولة / مغلقة (Resolved)</option>
                  <option value="in_progress">قيد المعالجة والمتابعة (In Progress)</option>
                  <option value="open">مفتوحة (مستمرة المراجعة)</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>نص الرد والإجابة الفنية *</label>
                <textarea 
                  required
                  value={responseText} 
                  onChange={(e) => setResponseText(e.target.value)} 
                  placeholder="اكتب توجيهاتك للمتجر أو حل المشكلة الفنية هنا بالتفصيل..."
                  style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', minHeight: '120px', fontFamily: 'inherit', fontSize: '0.85rem' }} 
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => { setShowReplyModal(false); setSelectedTicket(null); }} className="btn btn-secondary">إلغاء</button>
                <button type="submit" disabled={loading} className="btn btn-primary">{loading ? 'جاري الإرسال...' : 'إرسال الرد وحفظ الحالة'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
