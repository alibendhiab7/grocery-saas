import { create } from 'zustand';
import { api } from '../core/api/client';

export interface Promotion {
  id: string;
  tenant_id: string;
  name: string;
  type: 'bogo' | 'bundle' | 'flash_sale';
  product_id?: string;
  min_qty: number;
  free_qty: number;
  discount_percent?: number;
  valid_from: string;
  valid_to: string;
  is_active: boolean;
}

interface PromotionState {
  promotions: Promotion[];
  tenantId: string | null;
  isLoading: boolean;
  loadPromotions: (tenantId: string) => Promise<void>;
  addPromotion: (promo: Omit<Promotion, 'id' | 'tenant_id'>) => Promise<void>;
  removePromotion: (id: string) => Promise<void>;
  togglePromotion: (id: string) => Promise<void>;
  getActivePromotions: () => Promotion[];
  getPromotionForProduct: (productId: string) => Promotion | undefined;
  getDiscountedPrice: (originalPrice: number, productId: string) => number;
  isFlashSale: (productId: string) => boolean;
}

export const usePromotionStore = create<PromotionState>((set, get) => ({
  promotions: [],
  tenantId: null,
  isLoading: false,

  loadPromotions: async (tenantId) => {
    set({ isLoading: true, tenantId });
    try {
      const data = await api.promotions.getAll(tenantId);
      set({ promotions: data, isLoading: false });
    } catch (err) {
      console.error('Failed to load promotions', err);
      set({ promotions: [], isLoading: false });
    }
  },

  addPromotion: async (promo) => {
    const { tenantId, promotions } = get();
    if (!tenantId) return;
    const newPromo: Promotion = {
      ...promo,
      id: 'promo_' + crypto.randomUUID().replace(/-/g, '').slice(0, 8),
      tenant_id: tenantId,
    };
    await api.promotions.create(newPromo);
    set({ promotions: [...promotions, newPromo] });
  },

  removePromotion: async (id) => {
    const { tenantId, promotions } = get();
    if (!tenantId) return;
    await api.promotions.remove(id, tenantId);
    set({ promotions: promotions.filter(p => p.id !== id) });
  },

  togglePromotion: async (id) => {
    const { tenantId, promotions } = get();
    if (!tenantId) return;
    const promo = promotions.find(p => p.id === id);
    if (!promo) return;
    const updated = { ...promo, is_active: !promo.is_active };
    await api.promotions.update(updated);
    set({ promotions: promotions.map(p => p.id === id ? updated : p) });
  },

  getActivePromotions: () => {
    const now = new Date();
    return get().promotions.filter(p => {
      if (!p.is_active) return false;
      const from = new Date(p.valid_from);
      const to = new Date(p.valid_to);
      return now >= from && now <= to;
    });
  },

  getPromotionForProduct: (productId) => {
    return get().getActivePromotions().find(p => p.product_id === productId);
  },

  getDiscountedPrice: (originalPrice, productId) => {
    const promo = get().getPromotionForProduct(productId);
    if (!promo || promo.type !== 'flash_sale' || !promo.discount_percent) return originalPrice;
    return originalPrice * (1 - promo.discount_percent / 100);
  },

  isFlashSale: (productId) => {
    const promo = get().getPromotionForProduct(productId);
    return !!promo && promo.type === 'flash_sale';
  },
}));
