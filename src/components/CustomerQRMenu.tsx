import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, limit, onSnapshot, query } from 'firebase/firestore';
import {
  BellRing,
  CheckCircle2,
  ExternalLink,
  Minus,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Star,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import {
  MenuCategory,
  MenuItem,
  OrderItemLine,
  OrderStatusMirror,
  QrTokenDoc,
  RestaurantPublic,
  WaiterCallType,
} from '../types';
import { createWaiterCall, formatCurrency, placeOrder, safeUrl } from '../services/dataService';
import { RestaurantAvatar } from './BrandMark';

interface CustomerQRMenuProps {
  restaurantId: string;
  tableId: string;
  qrToken: string;
  onExit?: () => void;
}

interface CartLine {
  key: string;
  item: MenuItem;
  variantName?: string;
  variantDelta: number;
  addons: { name: string; price: number }[];
  quantity: number;
  notes: string;
}

export const CustomerQRMenu: React.FC<CustomerQRMenuProps> = ({
  restaurantId,
  tableId,
  qrToken,
  onExit,
}) => {
  const [restaurant, setRestaurant] = useState<RestaurantPublic | null>(null);
  const [qrDoc, setQrDoc] = useState<QrTokenDoc | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);
  const [modalVariant, setModalVariant] = useState<number>(0);
  const [modalAddons, setModalAddons] = useState<string[]>([]);
  const [modalQty, setModalQty] = useState(1);
  const [modalNotes, setModalNotes] = useState('');

  const [cart, setCart] = useState<CartLine[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [placing, setPlacing] = useState(false);

  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<OrderStatusMirror | null>(null);
  const [callBanner, setCallBanner] = useState('');

  useEffect(() => {
    let active = true;
    const loadBase = async () => {
      try {
        const restSnap = await getDoc(doc(db, 'restaurant_public', restaurantId));
        if (!restSnap.exists()) {
          if (active) setErrorMsg('This restaurant menu could not be found.');
          setLoading(false);
          return;
        }
        const restData = restSnap.data() as RestaurantPublic;
        if (active) setRestaurant(restData);

        if (!restData.accessEnabled || restData.subscriptionStatus !== 'active') {
          if (active) setErrorMsg('Ordering is temporarily unavailable for this restaurant.');
          setLoading(false);
          return;
        }

        const tokenSnap = await getDoc(doc(db, 'restaurants', restaurantId, 'qr_tokens', qrToken));
        if (!tokenSnap.exists() || !(tokenSnap.data() as QrTokenDoc).active || (tokenSnap.data() as QrTokenDoc).tableId !== tableId) {
          if (active) setErrorMsg('This table QR code is invalid or expired. Please ask your waiter for assistance.');
          setLoading(false);
          return;
        }
        if (active) setQrDoc(tokenSnap.data() as QrTokenDoc);
      } catch {
        if (active) setErrorMsg('Unable to load menu right now. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadBase();
    return () => {
      active = false;
    };
  }, [restaurantId, tableId, qrToken]);

  useEffect(() => {
    if (!restaurant?.accessEnabled || restaurant.subscriptionStatus !== 'active' || !qrDoc) return;
    const u1 = onSnapshot(query(collection(db, 'restaurants', restaurantId, 'categories'), limit(50)), (snap) => {
      setCategories(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MenuCategory, 'id'>) }))
          .filter((c) => c.active)
          .sort((a, b) => a.sortOrder - b.sortOrder)
      );
    });
    const u2 = onSnapshot(query(collection(db, 'restaurants', restaurantId, 'menu_items'), limit(200)), (snap) => {
      setItems(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MenuItem, 'id'>) }))
          .filter((i) => i.available)
      );
    });
    return () => {
      u1();
      u2();
    };
  }, [restaurantId, restaurant?.accessEnabled, restaurant?.subscriptionStatus, qrDoc]);

  useEffect(() => {
    if (!trackingId) return;
    const unsub = onSnapshot(doc(db, 'restaurants', restaurantId, 'order_status', trackingId), (snap) => {
      if (snap.exists()) setLiveStatus(snap.data() as OrderStatusMirror);
    });
    return unsub;
  }, [restaurantId, trackingId]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const catOk = selectedCat === 'all' || item.categoryId === selectedCat;
      const qOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [items, selectedCat, search]);

  const cartTotals = useMemo(() => {
    const subtotal = cart.reduce((sum, l) => {
      const addonTotal = l.addons.reduce((a, b) => a + b.price, 0);
      return sum + (l.item.price + l.variantDelta + addonTotal) * l.quantity;
    }, 0);
    const taxRate = restaurant?.taxRate ?? 5;
    const tax = Number(((subtotal * taxRate) / 100).toFixed(2));
    return { subtotal, tax, total: Number((subtotal + tax).toFixed(2)), count: cart.reduce((c, l) => c + l.quantity, 0) };
  }, [cart, restaurant?.taxRate]);

  const brand = restaurant?.brandColor || '#9E1B22';
  const currency = restaurant?.currency || '₹';

  const openItemSheet = (item: MenuItem) => {
    if (item.soldOut) return;
    setActiveItem(item);
    setModalVariant(0);
    setModalAddons([]);
    setModalQty(1);
    setModalNotes('');
  };

  const addItemToCart = () => {
    if (!activeItem) return;
    const variant = activeItem.variants?.[modalVariant];
    const selectedAddons = (activeItem.addons || []).filter((a) => modalAddons.includes(a.name));
    const key = `${activeItem.id}|${variant?.name || ''}|${selectedAddons.map((a) => a.name).join(',')}|${modalNotes.trim()}`;

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + modalQty };
        return next;
      }
      return [
        ...prev,
        {
          key,
          item: activeItem,
          variantName: variant?.name,
          variantDelta: variant?.priceDelta || 0,
          addons: selectedAddons,
          quantity: modalQty,
          notes: modalNotes.trim(),
        },
      ];
    });
    setActiveItem(null);
  };

  const handleCallWaiter = async (callType: WaiterCallType) => {
    if (!qrDoc) return;
    try {
      await createWaiterCall({
        restaurantId,
        tableId: qrDoc.tableId,
        tableNumber: qrDoc.tableNumber,
        qrToken,
        callType,
        note: callType === 'bill' ? 'Guest requested bill via QR menu' : 'Guest called waiter via QR menu',
      });
      setCallBanner(
        callType === 'bill'
          ? `Bill request sent for Table ${qrDoc.tableNumber}. A waiter will bring your check shortly.`
          : `Waiter alert sent for Table ${qrDoc.tableNumber}. Staff has been notified.`
      );
      window.setTimeout(() => setCallBanner(''), 5000);
    } catch {
      setCallBanner('Could not send request. Please wave to a nearby staff member.');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrDoc || !cart.length) return;
    setPlacing(true);
    try {
      const orderItems: OrderItemLine[] = cart.map((l) => {
        const unit = l.item.price + l.variantDelta + l.addons.reduce((s, a) => s + a.price, 0);
        return {
          itemId: l.item.id,
          name: l.item.name,
          unitPrice: Number(unit.toFixed(2)),
          quantity: l.quantity,
          variantName: l.variantName,
          addons: l.addons,
          notes: l.notes,
          lineTotal: Number((unit * l.quantity).toFixed(2)),
        };
      });

      const res = await placeOrder({
        restaurantId,
        tableId: qrDoc.tableId,
        tableNumber: qrDoc.tableNumber,
        qrToken,
        orderType: 'qr_dine_in',
        items: orderItems,
        taxRate: restaurant?.taxRate ?? 5,
        customerName,
        customerPhone,
        notes: orderNotes,
        createdByRole: 'customer',
      });
      setTrackingId(res.trackingId);
      setCart([]);
      setShowCart(false);
    } catch {
      setCallBanner('Could not place order right now. Please try again.');
    } finally {
      setPlacing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F6] flex items-center justify-center p-6">
        <p className="text-sm text-[#57534E]">Loading menu...</p>
      </div>
    );
  }

  if (errorMsg || !restaurant || !qrDoc) {
    return (
      <div className="min-h-screen bg-[#FAF8F6] flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-[#EAE5E2] rounded-xl p-8 text-center">
          <UtensilsCrossed className="w-8 h-8 text-[#9E1B22] mx-auto mb-3" />
          <h1 className="font-display text-lg font-bold text-[#1C1917] mb-2">Menu Unavailable</h1>
          <p className="text-sm text-[#57534E] mb-5">{errorMsg || 'Invalid QR link.'}</p>
          {onExit && (
            <button onClick={onExit} className="px-4 py-2 bg-[#1C1917] text-white text-xs font-semibold rounded-lg cursor-pointer">
              Go Back
            </button>
          )}
        </div>
      </div>
    );
  }

  const reviewLink = safeUrl(restaurant.googleReviewUrl);

  return (
    <div className="min-h-screen bg-[#FAF8F6] pb-28">
      {/* Compact White-Label Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#EAE5E2]">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <RestaurantAvatar name={restaurant.name} logoUrl={restaurant.logoUrl} brandColor={brand} size="sm" />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#1C1917] truncate">{restaurant.name}</p>
              <p className="text-[11px] text-[#57534E] font-mono">Table {qrDoc.tableNumber}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => void handleCallWaiter('waiter')}
              style={{ backgroundColor: brand }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white rounded-lg min-h-[38px] cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              Call Waiter
            </button>
            <button
              onClick={() => void handleCallWaiter('bill')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-[#FAF8F6] border border-[#EAE5E2] rounded-lg min-h-[38px] cursor-pointer"
            >
              <ReceiptText className="w-3.5 h-3.5" />
              Bill
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-5">
        {callBanner && (
          <div className="p-3.5 rounded-xl bg-[#1C1917] text-white text-xs font-medium flex items-center justify-between gap-3">
            <span>{callBanner}</span>
            <button onClick={() => setCallBanner('')} className="cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Live Order Tracker */}
        {liveStatus && (
          <div className="bg-white border border-[#EAE5E2] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#166534]" />
                <div>
                  <p className="font-display text-sm font-bold text-[#1C1917]">
                    Order {liveStatus.orderNumber}
                  </p>
                  <p className="text-xs text-[#57534E] capitalize">
                    Status: <strong className="text-[#1C1917]">{liveStatus.status}</strong> · {formatCurrency(liveStatus.grandTotal, currency)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setTrackingId(null);
                  setLiveStatus(null);
                }}
                className="text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center text-[10px] font-medium">
              {(['new', 'accepted', 'preparing', 'ready', 'served'] as const).map((step, i) => {
                const orderRank = ['new', 'accepted', 'preparing', 'ready', 'served', 'completed'].indexOf(liveStatus.status);
                const reached = orderRank >= i;
                return (
                  <div key={step}>
                    <div
                      className="h-1.5 rounded-full mb-1"
                      style={{ backgroundColor: reached ? brand : '#EAE5E2' }}
                    />
                    <span className={reached ? 'text-[#1C1917] capitalize' : 'text-[#A8A29E] capitalize'}>
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
            {(liveStatus.status === 'served' || liveStatus.status === 'completed') && reviewLink && (
              <a
                href={reviewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#FAF8F6] border border-[#EAE5E2] text-[#1C1917] hover:border-[#B08D57]"
              >
                <Star className="w-3.5 h-3.5 text-[#B08D57]" />
                Enjoyed your meal? Rate us on Google
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {/* Search & Categories */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#57534E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes..."
              className="w-full pl-10 pr-4 py-3 bg-white border border-[#EAE5E2] rounded-xl text-sm focus:outline-none focus:border-[#1C1917]"
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setSelectedCat('all')}
              style={selectedCat === 'all' ? { backgroundColor: brand, color: '#fff' } : undefined}
              className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
                selectedCat === 'all' ? 'border-transparent' : 'bg-white border-[#EAE5E2] text-[#57534E]'
              }`}
            >
              All Items
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCat(cat.id)}
                style={selectedCat === cat.id ? { backgroundColor: brand, color: '#fff' } : undefined}
                className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
                  selectedCat === cat.id ? 'border-transparent' : 'bg-white border-[#EAE5E2] text-[#57534E]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Menu Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const img = safeUrl(item.imageUrl);
            return (
              <div
                key={item.id}
                onClick={() => openItemSheet(item)}
                className={`bg-white border border-[#EAE5E2] rounded-xl overflow-hidden flex transition-colors ${
                  item.soldOut ? 'opacity-60' : 'cursor-pointer hover:border-[#1C1917]/30'
                }`}
              >
                <div className="p-4 flex-1 flex flex-col justify-between min-w-0">
                  <div>
                    <p className="text-[11px] font-medium text-[#57534E] mb-1">
                      {item.vegType === 'veg' ? 'Veg' : item.vegType === 'vegan' ? 'Vegan' : item.vegType === 'egg' ? 'Egg' : 'Non-Veg'}
                      {item.popular ? ' · Popular' : ''}
                      {item.soldOut ? ' · Sold Out' : ''}
                    </p>
                    <h3 className="font-display text-sm font-bold text-[#1C1917] leading-snug">{item.name}</h3>
                    {item.description && (
                      <p className="text-xs text-[#57534E] mt-1 line-clamp-2">{item.description}</p>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#1C1917] tabular-nums">
                      {formatCurrency(item.price, currency)}
                    </span>
                    {!item.soldOut && (
                      <span
                        style={{ color: brand }}
                        className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#FAF8F6] border border-[#EAE5E2]"
                      >
                        Add +
                      </span>
                    )}
                  </div>
                </div>
                {img ? (
                  <img
                    src={img}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-28 h-full min-h-[120px] object-cover shrink-0 bg-[#FAF8F6]"
                  />
                ) : (
                  <div className="w-24 min-h-[120px] bg-[#FAF8F6] flex items-center justify-center shrink-0 text-[#A8A29E]">
                    <UtensilsCrossed className="w-6 h-6" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>

      {/* Bottom Sticky Cart Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-30 p-3 bg-gradient-to-t from-[#FAF8F6] via-[#FAF8F6] to-transparent">
          <button
            onClick={() => setShowCart(true)}
            style={{ backgroundColor: brand }}
            className="max-w-4xl mx-auto w-full h-12 rounded-xl text-white px-5 flex items-center justify-between text-sm font-semibold shadow-lg cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" />
              {cartTotals.count} item{cartTotals.count > 1 ? 's' : ''}
            </span>
            <span className="font-mono tabular-nums">
              View Cart · {formatCurrency(cartTotals.total, currency)}
            </span>
          </button>
        </div>
      )}

      {/* Item Variant / Addon Sheet */}
      {activeItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl p-6 max-h-[88vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#1C1917]">{activeItem.name}</h3>
                <p className="text-xs text-[#57534E] mt-1">{activeItem.description}</p>
              </div>
              <button onClick={() => setActiveItem(null)} className="p-1 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            {activeItem.variants && activeItem.variants.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-[#1C1917] mb-2">Choose Size / Variant</p>
                <div className="space-y-2">
                  {activeItem.variants.map((v, idx) => (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => setModalVariant(idx)}
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-sm flex items-center justify-between cursor-pointer ${
                        modalVariant === idx ? 'border-[#1C1917] bg-[#FAF8F6] font-medium' : 'border-[#EAE5E2]'
                      }`}
                    >
                      <span>{v.name}</span>
                      <span className="font-mono text-xs tabular-nums">
                        {v.priceDelta > 0 ? `+${formatCurrency(v.priceDelta, currency)}` : 'Base'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeItem.addons && activeItem.addons.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-[#1C1917] mb-2">Extra Add-ons</p>
                <div className="space-y-2">
                  {activeItem.addons.map((a) => {
                    const checked = modalAddons.includes(a.name);
                    return (
                      <label key={a.name} className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-[#EAE5E2] text-sm cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setModalAddons((prev) =>
                                checked ? prev.filter((x) => x !== a.name) : [...prev, a.name]
                              )
                            }
                            className="accent-[#9E1B22]"
                          />
                          {a.name}
                        </span>
                        <span className="font-mono text-xs tabular-nums">+{formatCurrency(a.price, currency)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <input
              placeholder="Special kitchen instructions (less spicy, no onion...)"
              value={modalNotes}
              onChange={(e) => setModalNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#EAE5E2] rounded-lg text-sm"
            />

            <div className="flex items-center justify-between pt-2">
              <div className="inline-flex items-center gap-3 border border-[#EAE5E2] rounded-lg px-2 py-1">
                <button type="button" onClick={() => setModalQty((q) => Math.max(1, q - 1))} className="p-1.5 cursor-pointer"><Minus className="w-4 h-4" /></button>
                <span className="font-mono text-sm font-semibold w-5 text-center tabular-nums">{modalQty}</span>
                <button type="button" onClick={() => setModalQty((q) => Math.min(20, q + 1))} className="p-1.5 cursor-pointer"><Plus className="w-4 h-4" /></button>
              </div>
              <button
                type="button"
                onClick={addItemToCart}
                style={{ backgroundColor: brand }}
                className="px-5 py-2.5 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Add to Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cart & Checkout Drawer */}
      {showCart && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center">
          <form onSubmit={handlePlaceOrder} className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#1C1917]">Your Order · Table {qrDoc.tableNumber}</h3>
              <button type="button" onClick={() => setShowCart(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="divide-y divide-[#EAE5E2]">
              {cart.map((line) => {
                const unit = line.item.price + line.variantDelta + line.addons.reduce((s, a) => s + a.price, 0);
                return (
                  <div key={line.key} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1C1917] truncate">{line.item.name}</p>
                      <p className="text-[11px] text-[#57534E]">
                        {line.variantName ? `${line.variantName} · ` : ''}
                        {line.addons.map((a) => a.name).join(', ')}
                        {line.notes ? ` · "${line.notes}"` : ''}
                      </p>
                      <p className="font-mono text-xs text-[#1C1917] tabular-nums mt-0.5">
                        {formatCurrency(unit * line.quantity, currency)}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-2 border border-[#EAE5E2] rounded-lg px-1.5 py-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((c) => (c.key === line.key ? { ...c, quantity: c.quantity - 1 } : c))
                              .filter((c) => c.quantity > 0)
                          )
                        }
                        className="p-1 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono text-xs w-4 text-center tabular-nums">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev.map((c) => (c.key === line.key ? { ...c, quantity: c.quantity + 1 } : c))
                          )
                        }
                        className="p-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input placeholder="Your Name (optional)" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
              <input placeholder="Mobile (optional)" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            </div>
            <input placeholder="Order notes for kitchen (optional)" value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />

            <div className="bg-[#FAF8F6] rounded-lg p-3.5 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-[#57534E]"><span>Subtotal</span><span>{formatCurrency(cartTotals.subtotal, currency)}</span></div>
              <div className="flex justify-between text-[#57534E]"><span>GST / Tax ({restaurant.taxRate ?? 5}%)</span><span>{formatCurrency(cartTotals.tax, currency)}</span></div>
              <div className="flex justify-between font-bold text-sm text-[#1C1917] pt-1.5 border-t border-[#EAE5E2]">
                <span>Total</span><span>{formatCurrency(cartTotals.total, currency)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={placing}
              style={{ backgroundColor: brand }}
              className="w-full py-3 text-white text-sm font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
            >
              {placing ? 'Sending to Kitchen...' : `Place Order · ${formatCurrency(cartTotals.total, currency)}`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
