// src/ui/tabs/SalesTab.tsx
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../store/authStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { useCartStore } from '../../store/cartStore';
import { useDebtStore } from '../../store/debtStore';
import { useToastStore } from '../../store/toastStore';
import { usePromotionStore } from '../../store/promotionStore';
import { customerRepo, salesRepo } from '../../core/repositories/turso';
import type { Customer } from '../../core/repositories/interfaces';
import { strings } from '../../i18n';
import {
  ShoppingBag, Search, Plus, Minus, Trash2, Printer, CheckCircle2, AlertCircle,
  Percent, User, Bookmark, BookmarkCheck, X, Ban,
  Star
} from 'lucide-react';

const SalesTab: React.FC = () => {
  const { user, tenant, hasPermission } = useAuthStore();
  const { products, loadProducts } = useInventoryStore();
  const { addToast } = useToastStore();
  const {
    items: cartItems, sarToYerRate, error: cartError, isLoading: isCheckingOut,
    discount, discountType, customerName, customerId, notes, heldCarts,
    splitPayment, splitSar, splitYer,
    addToCart, addToCartByBarcode, updateQty, removeFromCart, clearCart,
    checkout, getTotals, setDiscount, clearDiscount, setCustomer, setNotes,
    holdCurrentCart, recallHeldCart, deleteHeldCart,
    setSplitPayment, setSplitSar, setSplitYer
  } = useCartStore();
  const { addDebt } = useDebtStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [lastPrintedInvoice, setLastPrintedInvoice] = useState<any | null>(null);

  // Discount modal
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [discountInput, setDiscountInput] = useState('');
  const [discountTypeInput, setDiscountTypeInput] = useState<'percentage' | 'fixed'>('percentage');

  // Customer search
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [showHeldCarts, setShowHeldCarts] = useState(false);

  // Invoice preview
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Void sale
  const [showVoidModal, setShowVoidModal] = useState(false);
  const [salesList, setSalesList] = useState<any[]>([]);
  const [voidSearch, setVoidSearch] = useState('');

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Mobile layout state
  const [mobileView, setMobileView] = useState<'catalog' | 'cart'>('catalog');

  // Search & Filter States
  const [statusFilter, setStatusFilter] = useState<'all' | 'favorites' | 'lowStock' | 'outOfStock' | 'onSale'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [pinnedProductIds, setPinnedProductIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`grocery_pinned_${tenant?.id || 'default'}`) || '[]');
    } catch {
      return [];
    }
  });

  const { isFlashSale, loadPromotions } = usePromotionStore();

  // Extract unique categories from products
  const categories = Array.from(new Set(products.filter(p => p.category).map(p => p.category!)));

  const normalizeArabic = (str: string): string => {
    return str
      .replace(/[\u064B-\u065F]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي");
  };

  const toggleFavorite = (productId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPinnedProductIds(prev => {
      const updated = prev.includes(productId)
        ? prev.filter(id => id !== productId)
        : [...prev, productId];
      localStorage.setItem(`grocery_pinned_${tenant?.id || 'default'}`, JSON.stringify(updated));
      return updated;
    });
  };

  const loadCustomers = useCallback(async () => {
    if (!tenant) return;
    const data = await customerRepo.getAll(tenant.id);
    setCustomers(data);
  }, [tenant]);

  useEffect(() => {
    barcodeInputRef.current?.focus();
    if (tenant) {
      loadCustomers();
      loadPromotions(tenant.id);
    }
  }, [tenant, loadCustomers, loadPromotions]);

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput) return;
    const added = addToCartByBarcode(barcodeInput, products);
    if (added) setBarcodeInput('');
    barcodeInputRef.current?.focus();
  };

  const handleCheckout = async () => {
    if (cartItems.length === 0) return;
    const { sarTotal, finalTotal, finalSar } = getTotals();
    const invoiceItems = [...cartItems];

    const success = await checkout(tenant!.id, user!.username);
    if (success) {
      setLastPrintedInvoice({
        id: 'INV_' + Math.floor(Math.random() * 1000000),
        items: invoiceItems,
        sarTotal, finalTotal, finalSar,
        rate: sarToYerRate,
        discount, discountType, discountAmount,
        date: new Date().toLocaleString('ar-YE'),
        cashier: user!.username,
        customer: customerName,
        splitPayment, splitSar, splitYer,
      });
      setShowReceiptModal(true);
      if (tenant) loadProducts(tenant.id);
    }
  };

  const handleCheckoutCredit = async () => {
    if (cartItems.length === 0 || !customerId || !customerName) return;
    const { yerTotal, finalTotal } = getTotals();
    const invoiceItems = [...cartItems];

    const success = await checkout(tenant!.id, user!.username);
    if (success) {
      await addDebt(tenant!.id, customerId, customerName, finalTotal, `بيع بالآجل`, user!.username);
      setLastPrintedInvoice({
        id: 'INV_' + Math.floor(Math.random() * 1000000),
        items: invoiceItems,
        yerTotal, finalTotal,
        rate: sarToYerRate,
        discount, discountType, discountAmount,
        date: new Date().toLocaleString('ar-YE'),
        cashier: user!.username,
        customer: customerName,
        isCredit: true,
      });
      setShowReceiptModal(true);
      if (tenant) loadProducts(tenant.id);
      addToast('info', `تم إضافة ${finalTotal.toLocaleString()} ر.ي لمديونية "${customerName}"`);
    }
  };

  const handleApplyDiscount = () => {
    const val = parseFloat(discountInput);
    if (isNaN(val) || val < 0) {
      addToast('error', 'الرجاء إدخال قيمة صحيحة');
      return;
    }
    if (discountTypeInput === 'percentage' && val > 100) {
      addToast('error', 'النسبة لا يمكن أن تتجاوز 100%');
      return;
    }
    setDiscount(val, discountTypeInput);
    setShowDiscountModal(false);
    addToast('success', `تم تطبيق خصم ${discountTypeInput === 'percentage' ? val + '%' : val + ' ر.س'}`);
  };

  const handleSelectCustomer = (c: Customer) => {
    setCustomer(c.id, c.name);
    setShowCustomerSearch(false);
    setCustomerSearchQuery('');
    addToast('success', `تم ربط العميل "${c.name}" بالفاتورة`);
  };

  const filteredProducts = products.filter(p => {
    // Status filter
    if (statusFilter === 'favorites') {
      if (!pinnedProductIds.includes(p.id)) return false;
    }
    if (statusFilter === 'lowStock') {
      if (!(p.quantity > 0 && p.quantity < 5)) return false;
    }
    if (statusFilter === 'outOfStock') {
      if (p.quantity > 0) return false;
    }
    if (statusFilter === 'onSale') {
      if (!isFlashSale(p.id)) return false;
    }
    // Category filter
    if (selectedCategory !== 'all') {
      if (p.category !== selectedCategory) return false;
    }
    // Search filter
    if (searchQuery.trim() !== '') {
      const normalizedQuery = normalizeArabic(searchQuery.toLowerCase());
      const normalizedName = normalizeArabic(p.name.toLowerCase());
      const normalizedBarcode = normalizeArabic(p.barcode.toLowerCase());
      if (!normalizedName.includes(normalizedQuery) && !normalizedBarcode.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });

  const filteredCustomers = customers.filter(c =>
    c.name.includes(customerSearchQuery) || c.phone.includes(customerSearchQuery)
  );

  const { yerTotal, sarTotal, discountAmount, finalTotal, finalSar } = getTotals();

  // Void sale handlers
  const openVoidModal = async () => {
    if (!tenant) return;
    const sales = await salesRepo.getAll(tenant.id);
    setSalesList(sales.slice(0, 50));
    setShowVoidModal(true);
  };

  const handleVoidSale = async (saleId: string) => {
    if (!tenant || !user) return;
    if (!window.confirm('هل أنت متأكد من إلغاء هذه الفاتورة؟ سيتم إعادة المخزون تلقائياً.')) return;

    try {
      await salesRepo.voidSale(saleId, tenant.id, user.username);
      addToast('success', 'تم إلغاء الفاتورة وإعادة المخزون');
      setSalesList(prev => prev.filter(s => s.id !== saleId));
      if (tenant) loadProducts(tenant.id);
    } catch (err) {
      addToast('error', 'فشل في إلغاء الفاتورة');
    }
  };

  const printReceipt = () => {
    window.print();
  };

  return (
    <div className="pos-layout-wrapper" style={{ height: '100%' }}>
      {/* Right Column: Catalog */}
      <div className={`card pos-catalog-column ${mobileView === 'catalog' ? 'active' : ''}`} style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '1.25rem 1rem', overflow: 'hidden' }}>
        {/* Search & Barcode */}
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '0.75rem', alignItems: 'stretch' }}>
          <div style={{ flex: 2, position: 'relative' }}>
            <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="input-field"
              placeholder="البحث عن منتج بالاسم أو الباركود"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: '100%', paddingLeft: '40px', paddingRight: '1rem' }}
            />
          </div>
          <form onSubmit={handleBarcodeSubmit} style={{ flex: 2 }}>
            <input
              ref={barcodeInputRef}
              type="text"
              className="input-field"
              placeholder="محرّك باركود (اكتب الباركود واضغط Enter)"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              style={{ width: '100%', borderColor: barcodeInput ? 'var(--primary)' : undefined }}
            />
          </form>
        </div>

        {/* Status Filter Chips */}
        <div style={{
          display: 'flex', gap: '0.4rem', overflowX: 'auto',
          paddingBottom: '0.25rem', scrollbarWidth: 'none', flexWrap: 'wrap', marginBottom: '0.5rem'
        }}>
          {[
            { key: 'all' as const, label: 'الكل', color: 'var(--primary)', count: products.length },
            { key: 'favorites' as const, label: 'المفضلة', color: 'var(--secondary)', count: pinnedProductIds.length },
            { key: 'lowStock' as const, label: 'منخفض', color: 'var(--warning)', count: products.filter(p => p.quantity > 0 && p.quantity < 5).length },
            { key: 'outOfStock' as const, label: 'نفذ', color: 'var(--danger)', count: products.filter(p => p.quantity <= 0).length },
            { key: 'onSale' as const, label: 'تخفيضات', color: 'var(--success)', count: products.filter(p => isFlashSale(p.id)).length },
          ].map(f => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              style={{
                padding: '0.35rem 0.7rem', borderRadius: '99px',
                border: `1px solid ${statusFilter === f.key ? f.color : 'var(--border)'}`,
                backgroundColor: statusFilter === f.key ? f.color : 'var(--surface)',
                color: statusFilter === f.key ? 'white' : 'var(--text)',
                fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: '0.3rem', transition: 'all 0.2s ease',
                whiteSpace: 'nowrap'
              }}
            >
              <span>{f.label}</span>
              <span style={{
                fontSize: '0.65rem', opacity: 0.8,
                backgroundColor: statusFilter === f.key ? 'rgba(255,255,255,0.25)' : 'var(--border)',
                color: statusFilter === f.key ? 'white' : 'var(--text-muted)',
                padding: '0.05rem 0.3rem', borderRadius: '99px', minWidth: '18px', textAlign: 'center'
              }}>{f.count}</span>
            </button>
          ))}
        </div>

        {/* Category Filter Chips */}
        {categories.length > 0 && (
          <div style={{
            display: 'flex', gap: '0.35rem', overflowX: 'auto',
            paddingBottom: '0.25rem', scrollbarWidth: 'none', marginBottom: '0.5rem'
          }}>
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              style={{
                padding: '0.3rem 0.6rem', borderRadius: '8px',
                border: `1px solid ${selectedCategory === 'all' ? 'var(--primary)' : 'var(--border)'}`,
                backgroundColor: selectedCategory === 'all' ? 'var(--primary-lighter)' : 'transparent',
                color: selectedCategory === 'all' ? 'var(--primary)' : 'var(--text-muted)',
                fontSize: '0.7rem', fontWeight: '600', cursor: 'pointer',
                transition: 'all 0.2s ease', whiteSpace: 'nowrap'
              }}
            >
              جميع الأصناف
            </button>
            {categories.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(selectedCategory === cat ? 'all' : cat)}
                style={{
                  padding: '0.3rem 0.6rem', borderRadius: '8px',
                  border: `1px solid ${selectedCategory === cat ? 'var(--primary)' : 'var(--border)'}`,
                  backgroundColor: selectedCategory === cat ? 'var(--primary)' : 'transparent',
                  color: selectedCategory === cat ? 'white' : 'var(--text-muted)',
                  fontSize: '0.7rem', fontWeight: '600', cursor: 'pointer',
                  transition: 'all 0.2s ease', whiteSpace: 'nowrap'
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* Products Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem', flex: 1, overflowY: 'auto', alignContent: 'start' }}>
          {filteredProducts.map(p => {
            const isOutOfStock = p.quantity <= 0;
            const inCart = cartItems.find(item => item.product.id === p.id);
            const cartQty = inCart ? inCart.qty : 0;
            const availableQty = p.quantity - cartQty;
            const isPinned = pinnedProductIds.includes(p.id);

            return (
              <div
                key={p.id}
                className="card"
                onClick={() => !isOutOfStock && availableQty > 0 && addToCart(p)}
                style={{
                  display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                  cursor: isOutOfStock || availableQty <= 0 ? 'not-allowed' : 'pointer',
                  opacity: isOutOfStock || availableQty <= 0 ? 0.6 : 1,
                  border: cartQty > 0 ? '2px solid var(--primary)' : '1px solid var(--border)',
                  position: 'relative', padding: '1rem', transition: 'all 0.2s ease',
                }}
              >
                <button
                  type="button"
                  onClick={(e) => toggleFavorite(p.id, e)}
                  style={{
                    position: 'absolute', top: '0.5rem', right: '0.5rem',
                    background: 'var(--surface)', border: '1px solid var(--border)',
                    borderRadius: '50%', width: '28px', height: '28px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer', boxShadow: 'var(--shadow-sm)', transition: 'all 0.2s ease', zIndex: 10
                  }}
                  title={isPinned ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                >
                  <Star size={14} fill={isPinned ? 'var(--secondary)' : 'none'} color={isPinned ? 'var(--secondary)' : 'var(--text-muted)'} />
                </button>

                {cartQty > 0 && (
                  <span className="badge badge-info" style={{
                    position: 'absolute', top: '0.5rem', left: '0.5rem', borderRadius: '50%',
                    width: '22px', height: '22px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold'
                  }}>{cartQty}</span>
                )}
                <div>
                  <h4 style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>{p.name}</h4>
                  <code style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.barcode}</code>
                  {p.category && (
                    <span className="badge badge-info" style={{ marginRight: '0.35rem', fontSize: '0.6rem' }}>{p.category}</span>
                  )}
                </div>
                <div style={{ marginTop: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span style={{ fontSize: '1.1rem', fontWeight: 'bold', color: 'var(--success)' }}>
                      {p.sale_price.toLocaleString()} <span style={{ fontSize: '0.75rem' }}>ر.ي</span>
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {(p.sale_price / sarToYerRate).toFixed(2)} ر.س
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.75rem' }}>
                    <span style={{ color: p.quantity < 5 ? 'var(--danger)' : 'var(--text-muted)' }}>
                      المخزون: {p.quantity} قطع
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredProducts.length === 0 && (
            <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
              لا توجد منتجات مطابقة للبحث.
            </div>
          )}
        </div>
      </div>

      {/* Left Column: Cart */}
      <div className={`card pos-cart-column ${mobileView === 'cart' ? 'active' : ''}`} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '1.25rem 1rem' }}>
        <button
          type="button"
          onClick={() => setMobileView('catalog')}
          className="btn btn-secondary mobile-only-btn"
          style={{ width: '100%', marginBottom: '1rem', fontSize: '0.85rem', padding: '0.5rem 1rem' }}
        >
          العودة لمعرض المنتجات
        </button>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.4rem', marginBottom: '0.6rem', fontSize: '0.95rem' }}>
          <ShoppingBag size={18} />
          <span>{strings.sales.cart} ({cartItems.length})</span>
        </h3>

        {cartError && (
          <div style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)', padding: '0.5rem 0.75rem', borderRadius: '6px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <AlertCircle size={14} />
            <span>{cartError}</span>
          </div>
        )}

        {/* Quick actions bar */}
        <div style={{ display: 'flex', gap: '0.3rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
          <button onClick={holdCurrentCart} className="btn btn-secondary" style={{ padding: '0.35rem 0.6rem', fontSize: '0.7rem', border: 'none' }} disabled={cartItems.length === 0}>
            <Bookmark size={12} /> حفظ
          </button>
          {heldCarts.length > 0 && (
            <button onClick={() => setShowHeldCarts(!showHeldCarts)} className="btn btn-secondary" style={{ padding: '0.35rem 0.6rem', fontSize: '0.7rem', border: 'none' }}>
              <BookmarkCheck size={12} /> محفوظات ({heldCarts.length})
            </button>
          )}
          <button onClick={() => setShowCustomerSearch(true)} className="btn btn-secondary" style={{ padding: '0.35rem 0.6rem', fontSize: '0.7rem', border: 'none' }}>
            <User size={12} /> عميل
          </button>
          <button onClick={() => setShowDiscountModal(true)} className="btn btn-secondary" style={{ padding: '0.35rem 0.6rem', fontSize: '0.7rem', border: 'none' }} disabled={cartItems.length === 0}>
            <Percent size={12} /> خصم
          </button>
          <button onClick={() => {
            if (cartItems.length === 0) return;
            if (window.confirm('هل تريد إلغاء الفاتورة الحالية وتفريغ السلة؟')) {
              clearCart();
              addToast('info', 'تم تفريغ السلة');
            }
          }} className="btn btn-secondary" style={{ padding: '0.35rem 0.6rem', fontSize: '0.7rem', border: 'none' }}>
            <Ban size={12} /> إلغاء
          </button>
        </div>

        {/* Customer badge */}
        {customerName && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.3rem 0.5rem', backgroundColor: 'var(--primary-lighter)', borderRadius: '8px', marginBottom: '0.5rem', fontSize: '0.75rem' }}>
            <User size={14} style={{ color: 'var(--primary)' }} />
            <span style={{ flex: 1, fontWeight: '600' }}>{customerName}</span>
            <button onClick={() => { setCustomer('', ''); addToast('info', 'تم ربط العميل بالفاتورة'); }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
              <X size={14} style={{ color: 'var(--text-muted)' }} />
            </button>
          </div>
        )}

        {/* Cart Items */}
        <div style={{ flex: 1, overflowY: 'auto', marginBottom: '0.5rem' }}>
          {cartItems.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)' }}>
              <ShoppingBag size={28} style={{ opacity: 0.3, marginBottom: '0.35rem' }} />
              <div style={{ fontSize: '0.85rem' }}>السلة فارغة</div>
              <div style={{ fontSize: '0.7rem' }}>اضغط على منتج لإضافته</div>
            </div>
          ) : cartItems.map(item => (
            <div key={item.product.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.45rem 0.3rem', borderBottom: '1px solid var(--border)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.85rem', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.product.name}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{item.product.sale_price.toLocaleString()} ر.ي</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <button onClick={() => updateQty(item.product.id, item.qty - 1)} style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Minus size={14} />
                </button>
                <span style={{ minWidth: '24px', textAlign: 'center', fontWeight: '700' }}>{item.qty}</span>
                <button onClick={() => updateQty(item.product.id, item.qty + 1)} style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Plus size={14} />
                </button>
              </div>
              <div style={{ minWidth: '60px', textAlign: 'left', fontWeight: '700' }}>{(item.product.sale_price * item.qty).toLocaleString()}</div>
              <button onClick={() => removeFromCart(item.product.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: 'var(--danger)' }}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        {/* Notes */}
        <div style={{ marginBottom: '0.5rem' }}>
          <textarea
            className="input-field"
            placeholder="ملاحظات..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={1}
            style={{ width: '100%', resize: 'none', fontSize: '0.8rem' }}
          />
        </div>

        {/* Totals & Checkout */}
        <div style={{ borderTop: '2px solid var(--border)', paddingTop: '0.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem', fontSize: '0.85rem' }}>
            <span>المجموع (ر.ي):</span>
            <span style={{ fontWeight: '700' }}>{yerTotal.toLocaleString()}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem', fontSize: '0.85rem' }}>
            <span>المجموع (ر.س):</span>
            <span style={{ fontWeight: '700' }}>{sarTotal.toFixed(2)}</span>
          </div>
          {discountAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem', fontSize: '0.85rem', color: 'var(--danger)' }}>
              <span>الخصم:</span>
              <span style={{ fontWeight: '700' }}>-{discountAmount.toLocaleString()} {discountType === 'percentage' ? `(${discount}%)` : 'ر.ي'}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', fontSize: '1.1rem', fontWeight: '800', color: 'var(--primary)' }}>
            <span>الإجمالي:</span>
            <span>{finalTotal.toLocaleString()} ر.ي</span>
          </div>

          <button
            onClick={handleCheckout}
            className="btn btn-primary"
            style={{ width: '100%', padding: '0.85rem', fontSize: '1rem', border: 'none' }}
            disabled={cartItems.length === 0 || isCheckingOut}
          >
            {isCheckingOut ? 'جاري المعالجة...' : `إتمام البيع — ${finalTotal.toLocaleString()} ر.ي`}
          </button>
          {customerId && customerName && (
            <button
              onClick={handleCheckoutCredit}
              className="btn btn-secondary"
              style={{ width: '100%', padding: '0.7rem', fontSize: '0.9rem', border: 'none', marginTop: '0.5rem' }}
              disabled={cartItems.length === 0 || isCheckingOut}
            >
              {isCheckingOut ? 'جاري المعالجة...' : `إتمام بالآجل — ${finalTotal.toLocaleString()} ر.ي`}
            </button>
          )}
        </div>
      </div>

      {/* Receipt Modal */}
      {showReceiptModal && lastPrintedInvoice && (
        <div className="modal-backdrop" onClick={() => setShowReceiptModal(false)}>
          <div className="card" style={{ width: '100%', maxWidth: '380px', maxHeight: '80vh', overflow: 'auto', padding: '1.5rem' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <CheckCircle2 size={20} style={{ color: 'var(--success)' }} />
                تم البيع بنجاح
              </h3>
              <button onClick={() => setShowReceiptModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <div className="receipt-container">
              <div className="receipt-header">
                <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{tenant?.store_name}</div>
                <div style={{ fontSize: '0.75rem' }}>فاتورة بيع</div>
                <div style={{ fontSize: '0.7rem' }}>{lastPrintedInvoice.date}</div>
              </div>
              {lastPrintedInvoice.items.map((item: any, idx: number) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', borderBottom: '1px dashed #ddd', fontSize: '0.8rem' }}>
                  <span>{item.product.name} x{item.qty}</span>
                  <span>{(item.product.sale_price * item.qty).toLocaleString()}</span>
                </div>
              ))}
              <div className="receipt-total">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>الإجمالي (ر.ي):</span>
                  <span>{lastPrintedInvoice.finalTotal.toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <span>الإجمالي (ر.س):</span>
                  <span>{(lastPrintedInvoice.finalTotal / lastPrintedInvoice.rate).toFixed(2)}</span>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
              <button onClick={printReceipt} className="btn btn-primary" style={{ flex: 1, border: 'none' }}>
                <Printer size={16} /> طباعة
              </button>
              <button onClick={() => setShowReceiptModal(false)} className="btn btn-secondary" style={{ flex: 1, border: 'none' }}>
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discount Modal */}
      {showDiscountModal && (
        <div className="modal-backdrop" onClick={() => setShowDiscountModal(false)}>
          <div className="card" style={{ width: '100%', maxWidth: '360px', padding: '1.5rem' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginBottom: '1rem' }}>تطبيق خصم</h3>
            <div className="input-group">
              <label className="input-label">نوع الخصم</label>
              <select className="input-field" value={discountTypeInput} onChange={e => setDiscountTypeInput(e.target.value as any)}>
                <option value="percentage">نسبة مئوية (%)</option>
                <option value="fixed">قيمة ثابتة (ر.ي)</option>
              </select>
            </div>
            <div className="input-group">
              <label className="input-label">قيمة الخصم</label>
              <input type="number" className="input-field" value={discountInput} onChange={e => setDiscountInput(e.target.value)} placeholder="أدخل قيمة الخصم" min="0" />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={handleApplyDiscount} className="btn btn-primary" style={{ flex: 1, border: 'none' }}>تطبيق</button>
              <button onClick={() => { setShowDiscountModal(false); clearDiscount(); }} className="btn" style={{ flex: 1, backgroundColor: 'var(--danger)', color: 'white', border: 'none' }}>إزالة الخصم</button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Search Modal */}
      {showCustomerSearch && (
        <div className="modal-backdrop" onClick={() => setShowCustomerSearch(false)}>
          <div className="card" style={{ width: '100%', maxWidth: '400px', maxHeight: '70vh', overflow: 'auto', padding: '1.5rem' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginBottom: '1rem' }}>اختيار عميل</h3>
            <input type="text" className="input-field" placeholder="بحث بالاسم أو رقم الهاتف..." value={customerSearchQuery} onChange={e => setCustomerSearchQuery(e.target.value)} style={{ width: '100%', marginBottom: '1rem' }} />
            {filteredCustomers.slice(0, 20).map(c => (
              <div key={c.id} onClick={() => handleSelectCustomer(c)} style={{ padding: '0.6rem', borderBottom: '1px solid var(--border)', cursor: 'pointer', borderRadius: '8px', transition: 'background 0.15s' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-hover)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                <div style={{ fontWeight: '600' }}>{c.name}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{c.phone}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Held Carts Modal */}
      {showHeldCarts && (
        <div className="modal-backdrop" onClick={() => setShowHeldCarts(false)}>
          <div className="card" style={{ width: '100%', maxWidth: '400px', maxHeight: '70vh', overflow: 'auto', padding: '1.5rem' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginBottom: '1rem' }}>السلات المحفوظة</h3>
            {heldCarts.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>لا توجد سلات محفوظة</div>
            ) : heldCarts.map((cart, idx) => (
              <div key={cart.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <div style={{ fontWeight: '600' }}>سلة {idx + 1}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{cart.items.length} منتج — {cart.items.reduce((s, i) => s + i.product.sale_price * i.qty, 0).toLocaleString()} ر.ي</div>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button onClick={() => { recallHeldCart(cart.id); setShowHeldCarts(false); }} className="btn btn-primary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', border: 'none' }}>استرجاع</button>
                  <button onClick={() => deleteHeldCart(cart.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)', padding: '0.3rem' }}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Void Sale Modal */}
      {showVoidModal && (
        <div className="modal-backdrop" onClick={() => setShowVoidModal(false)}>
          <div className="card" style={{ width: '100%', maxWidth: '500px', maxHeight: '80vh', overflow: 'auto', padding: '1.5rem' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3>إلغاء فاتورة</h3>
              <button onClick={() => setShowVoidModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <input type="text" className="input-field" placeholder="بحث عن فاتورة..." value={voidSearch} onChange={e => setVoidSearch(e.target.value)} style={{ width: '100%', marginBottom: '1rem' }} />
            <div style={{ overflowY: 'auto', maxHeight: '50vh' }}>
              {salesList.filter(s => !voidSearch || s.id.includes(voidSearch) || s.created_by?.includes(voidSearch)).map(s => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem', borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontWeight: '600', fontSize: '0.85rem' }}>{s.id}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{s.created_at} — {s.created_by} — {s.final_total?.toLocaleString()} ر.ي</div>
                  </div>
                  <button onClick={() => handleVoidSale(s.id)} className="btn" style={{ backgroundColor: 'var(--danger)', color: 'white', border: 'none', padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}>
                    <Ban size={12} /> إلغاء
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile floating cart button — always visible regardless of active view */}
      {cartItems.length > 0 && mobileView === 'catalog' && (
        <button
          type="button"
          onClick={() => setMobileView('cart')}
          className="mobile-floating-cart"
          style={{
            position: 'fixed', bottom: '1rem', left: '1rem', right: '1rem',
            padding: '0.85rem', borderRadius: '14px', background: 'var(--primary)',
            color: 'white', fontWeight: 'bold', fontSize: '1rem',
            justifyContent: 'center', alignItems: 'center', gap: '0.5rem',
            zIndex: 100, boxShadow: '0 4px 16px rgba(5,161,127,0.4)',
            border: 'none', cursor: 'pointer'
          }}
        >
          <ShoppingBag size={20} />
          سلة ({cartItems.length}) — {finalTotal.toLocaleString()} ر.ي
        </button>
      )}
    </div>
  );
};

export default SalesTab;
