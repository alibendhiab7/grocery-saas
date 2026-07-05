import { create } from 'zustand';
import { debtRepo } from '../core/repositories';
import type { Debt, DebtLog } from '../core/repositories/interfaces';

export type { Debt as CustomerDebt, DebtLog as DebtAuditLog };

interface DebtState {
  debts: Debt[];
  logs: DebtLog[];
  isLoading: boolean;
  loadDebts: (tenantId: string) => Promise<void>;
  loadLogs: (tenantId: string) => Promise<void>;
  addDebt: (tenantId: string, customerId: string, customerName: string, amountYer: number, notes: string, username: string) => Promise<void>;
  reduceDebt: (tenantId: string, customerId: string, amountYer: number, notes: string, username: string) => Promise<void>;
  setDebt: (tenantId: string, customerId: string, amountYer: number, notes: string, username: string) => Promise<void>;
}

export const useDebtStore = create<DebtState>((set, get) => ({
  debts: [],
  logs: [],
  isLoading: false,

  loadDebts: async (tenantId) => {
    set({ isLoading: true });
    try {
      const debts = await debtRepo.getAll(tenantId);
      set({ debts, isLoading: false });
    } catch (err) {
      console.error('Failed to load debts', err);
      set({ debts: [], isLoading: false });
    }
  },

  loadLogs: async (tenantId) => {
    try {
      const logs = await debtRepo.getLogs(tenantId);
      set({ logs });
    } catch (err) {
      console.error('Failed to load debt logs', err);
      set({ logs: [] });
    }
  },

  addDebt: async (tenantId, customerId, customerName, amountYer, notes, username) => {
    const { debts } = get();
    const existing = debts.find(d => d.customer_id === customerId);

    if (existing) {
      const newAmount = existing.amount + amountYer;
      const updated: Debt = { ...existing, amount: newAmount, status: newAmount > 0 ? 'pending' : 'paid' };
      await debtRepo.update(updated);
      await debtRepo.addLog({
        tenant_id: tenantId,
        debt_id: existing.id,
        action: 'add',
        amount: amountYer,
        performed_by: username,
        created_at: new Date().toISOString(),
      });
      set({ debts: debts.map(d => d.id === existing.id ? updated : d) });
    } else {
      const newDebt: Debt = {
        id: 'debt_' + crypto.randomUUID().replace(/-/g, '').slice(0, 8),
        tenant_id: tenantId,
        customer_id: customerId,
        amount: amountYer,
        currency: 'YER',
        description: notes || 'مديونية جديدة',
        status: amountYer > 0 ? 'pending' : 'paid',
        created_by: username,
        created_at: new Date().toISOString(),
        customer_name: customerName,
      };
      await debtRepo.create(newDebt);
      await debtRepo.addLog({
        tenant_id: tenantId,
        debt_id: newDebt.id,
        action: 'add',
        amount: amountYer,
        performed_by: username,
        created_at: new Date().toISOString(),
      });
      set({ debts: [...debts, newDebt] });
    }
  },

  reduceDebt: async (tenantId, customerId, amountYer, notes, username) => {
    const { debts } = get();
    const existing = debts.find(d => d.customer_id === customerId);
    if (!existing) return;

    const newAmount = Math.max(existing.amount - amountYer, 0);
    const updated: Debt = { ...existing, amount: newAmount, status: newAmount === 0 ? 'paid' : 'partial' };
    await debtRepo.update(updated);
    await debtRepo.addLog({
      tenant_id: tenantId,
      debt_id: existing.id,
      action: 'reduce',
      amount: amountYer,
      performed_by: username,
      created_at: new Date().toISOString(),
    });
    set({ debts: debts.map(d => d.id === existing.id ? updated : d) });
  },

  setDebt: async (tenantId, customerId, amountYer, notes, username) => {
    const { debts } = get();
    const existing = debts.find(d => d.customer_id === customerId);

    if (existing) {
      const updated: Debt = { ...existing, amount: amountYer, status: amountYer === 0 ? 'paid' : 'pending' };
      await debtRepo.update(updated);
      await debtRepo.addLog({
        tenant_id: tenantId,
        debt_id: existing.id,
        action: 'set',
        amount: amountYer,
        performed_by: username,
        created_at: new Date().toISOString(),
      });
      set({ debts: debts.map(d => d.id === existing.id ? updated : d) });
    }
  },
}));
