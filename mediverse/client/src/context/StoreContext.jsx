import { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, getEffectiveTierPrice } from '../lib/api';

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [homeData, setHomeData] = useState(null);
  const [cart, setCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mv_cart') || '[]'); } catch { return []; }
  });
  const [wishlist, setWishlist] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mv_wishlist') || '[]'); } catch { return []; }
  });
  const [staffUser, setStaffUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mv_staff_user') || 'null'); } catch { return null; }
  });
  const [customerUser, setCustomerUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mv_cust_user') || 'null'); } catch { return null; }
  });
  const [customerToken, setCustomerToken] = useState(() => localStorage.getItem('mv_cust_token') || '');
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const refreshHome = async () => {
    try {
      const data = await apiFetch('/storefront/home');
      setHomeData(data);
    } catch {
      // Handled gracefully
    }
  };

  useEffect(() => { refreshHome(); }, []);
  useEffect(() => { localStorage.setItem('mv_cart', JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem('mv_wishlist', JSON.stringify(wishlist)); }, [wishlist]);

  const addToCart = (product, qty = 1, silent = false, kitMeta = null) => {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.product_id === product.product_id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + qty, ...(kitMeta || {}) };
        return next;
      }
      const discountedSp = kitMeta?.kit_discount_pct
        ? +(Number(product.selling_price) * (1 - Number(kitMeta.kit_discount_pct) / 100)).toFixed(2)
        : Number(product.selling_price);
      return [
        ...prev,
        {
          product_id: product.product_id,
          sku: product.sku,
          slug: product.slug,
          name: product.name,
          brand_name: product.brand_name,
          selling_price: discountedSp,
          mrp: Number(product.mrp),
          gst_pct: Number(product.gst_pct || 5),
          tier_prices_json: product.tier_prices_json || '[]',
          image_url: product.image_url || '',
          ...(kitMeta || {}),
          qty,
        },
      ];
    });
    if (!silent) showToast(`Added ${qty} × ${String(product.name).slice(0, 34)} to cart`);
  };

  const addBundleToCart = (kit) => {
    const kitMeta = { kit_id: kit.id, kit_discount_pct: Number(kit.discount_pct || 0) };
    for (const item of kit.items || []) {
      addToCart(item, item.kit_qty || 1, true, kitMeta);
    }
    showToast(`Added "${kit.title}" (${(kit.items || []).length} items · Save ${Number(kit.discount_pct || 0)}%) to cart!`);
  };

  const updateCartQty = (productId, qty) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((x) => x.product_id !== productId));
      return;
    }
    setCart((prev) => prev.map((x) => (x.product_id === productId ? { ...x, qty } : x)));
  };

  const removeFromCart = (productId) => setCart((prev) => prev.filter((x) => x.product_id !== productId));
  const clearCart = () => setCart([]);

  const toggleWishlist = (product) => {
    setWishlist((prev) => {
      const exists = prev.some((x) => x.product_id === product.product_id);
      if (exists) {
        showToast('Removed from Clinic Requisition List');
        return prev.filter((x) => x.product_id !== product.product_id);
      }
      showToast('Saved to Clinic Requisition List');
      return [
        ...prev,
        {
          product_id: product.product_id,
          sku: product.sku,
          slug: product.slug,
          name: product.name,
          brand_name: product.brand_name,
          selling_price: Number(product.selling_price),
          mrp: Number(product.mrp),
          gst_pct: Number(product.gst_pct || 5),
          tier_prices_json: product.tier_prices_json || '[]',
          image_url: product.image_url || '',
          is_in_stock: product.is_in_stock ?? 1,
        },
      ];
    });
  };

  const isWishlisted = (productId) => wishlist.some((x) => x.product_id === productId);

  const cartSummary = cart.reduce(
    (acc, item) => {
      const unit = getEffectiveTierPrice(item.selling_price, item.tier_prices_json, item.qty);
      acc.count += item.qty;
      acc.subtotal += unit * item.qty;
      return acc;
    },
    { count: 0, subtotal: 0 }
  );

  const loginStaff = (token, user) => {
    localStorage.setItem('mv_staff_token', token);
    localStorage.setItem('mv_staff_user', JSON.stringify(user));
    setStaffUser(user);
  };

  const logoutStaff = () => {
    localStorage.removeItem('mv_staff_token');
    localStorage.removeItem('mv_staff_user');
    setStaffUser(null);
  };

  const loginCustomer = (token, customer) => {
    localStorage.setItem('mv_cust_token', token);
    localStorage.setItem('mv_cust_user', JSON.stringify(customer));
    setCustomerToken(token);
    setCustomerUser(customer);
  };

  const logoutCustomer = () => {
    localStorage.removeItem('mv_cust_token');
    localStorage.removeItem('mv_cust_user');
    setCustomerToken('');
    setCustomerUser(null);
  };

  return (
    <StoreContext.Provider
      value={{
        homeData, refreshHome, cart, cartSummary, addToCart, addBundleToCart,
        updateCartQty, removeFromCart, clearCart, wishlist, toggleWishlist, isWishlisted,
        staffUser, loginStaff, logoutStaff, customerUser, customerToken, loginCustomer, logoutCustomer, toast, showToast,
      }}
    >
      {children}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-5 py-2.5 rounded-full shadow-xl text-sm font-medium">
          {toast}
        </div>
      )}
    </StoreContext.Provider>
  );
}

export const useStore = () => useContext(StoreContext);
