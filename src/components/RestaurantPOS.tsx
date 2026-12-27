import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Minus, Plus, Printer, Trash2, X } from 'lucide-react';
import {
  Bill,
  MenuItem,
  Order,
  OrderItemLine,
  PaymentMode,
  PaymentStatus,
  Restaurant,
  RestaurantTable,
} from '../types';
import { createBillRecord, formatCurrency, formatDateShort, formatTimeShort } from '../services/dataService';

interface RestaurantPOSProps {
  restaurant: Restaurant;
  tables: RestaurantTable[];
  menuItems: MenuItem[];
  orders: Order[];
  bills: Bill[];
}

export const RestaurantPOS: React.FC<RestaurantPOSProps> = ({
  restaurant,
  tables,
  menuItems,
  orders,
  bills,
}) => {
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [tableId, setTableId] = useState<string>('');
  const [customerName, setCustomerName] = useState('Walk-in Guest');
  const [customerPhone, setCustomerPhone] = useState('');
  const [lines, setLines] = useState<OrderItemLine[]>([]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [splitCount, setSplitCount] = useState(1);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [upiRef, setUpiRef] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [receiptBill, setReceiptBill] = useState<Bill | null>(null);
  const [upiQrUrl, setUpiQrUrl] = useState('');

  const brand = restaurant.brandColor || '#9E1B22';
  const currency = restaurant.currency || '₹';
  const taxRate = restaurant.taxRate ?? 5;

  const billableOrders = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'completed');

  const totals = useMemo(() => {
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const disc = Math.max(0, Math.min(subtotal, Number(discountAmount) || 0));
    const taxable = Math.max(0, subtotal - disc);
    const taxAmount = Number(((taxable * taxRate) / 100).toFixed(2));
    const grandTotal = Number((taxable + taxAmount).toFixed(2));
    const perPerson = Number((grandTotal / Math.max(1, splitCount)).toFixed(2));
    return { subtotal, disc, taxAmount, grandTotal, perPerson };
  }, [lines, discountAmount, taxRate, splitCount]);

  useEffect(() => {
    if (paymentMode === 'upi' && restaurant.upiId && totals.grandTotal > 0) {
      const upiUri = `upi://pay?pa=${encodeURIComponent(restaurant.upiId)}&pn=${encodeURIComponent(restaurant.upiName || restaurant.name)}&am=${totals.grandTotal.toFixed(2)}&cu=INR`;
      void QRCode.toDataURL(upiUri, { width: 180, margin: 1 }).then(setUpiQrUrl).catch(() => setUpiQrUrl(''));
    } else {
      setUpiQrUrl('');
    }
  }, [paymentMode, restaurant.upiId, restaurant.upiName, restaurant.name, totals.grandTotal]);

  const loadOrderIntoBill = (orderId: string) => {
    setSelectedOrderId(orderId);
    const o = orders.find((x) => x.id === orderId);
    if (!o) return;
    setTableId(o.tableId || '');
    setCustomerName(o.customerName || 'Walk-in Guest');
    setCustomerPhone(o.customerPhone || '');
    setLines(o.items.map((i) => ({ ...i })));
    setDiscountAmount(o.discountAmount || 0);
  };

  const addMenuItem = (item: MenuItem) => {
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === item.id);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].quantity + 1;
        next[idx] = { ...next[idx], quantity: qty, lineTotal: Number((qty * next[idx].unitPrice).toFixed(2)) };
        return next;
      }
      return [
        ...prev,
        {
          itemId: item.id,
          name: item.name,
          unitPrice: item.price,
          quantity: 1,
          lineTotal: item.price,
        },
      ];
    });
  };

  const handleGenerateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lines.length) return;
    setSaving(true);
    try {
      const tbl = tables.find((t) => t.id === tableId);
      const created = await createBillRecord(restaurant.restaurantId, {
        orderId: selectedOrderId || undefined,
        tableId: tbl?.id,
        tableNumber: tbl?.tableNumber,
        customerName,
        customerPhone,
        items: lines,
        taxRate,
        discountAmount: totals.disc,
        splitCount,
        paymentMode,
        paymentStatus,
        paidAmount: paymentStatus === 'paid' ? totals.grandTotal : paymentStatus === 'partially_paid' ? totals.perPerson : 0,
        upiRef,
        notes,
      });
      setReceiptBill(created);
      setLines([]);
      setSelectedOrderId('');
      setTableId('');
      setDiscountAmount(0);
      setSplitCount(1);
      setUpiRef('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Item & Order Picker */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#EAE5E2] rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#1C1917]">Load Active Order or Select Items</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={selectedOrderId}
                onChange={(e) => loadOrderIntoBill(e.target.value)}
                className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white"
              >
                <option value="">Import from active order...</option>
                {billableOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} {o.tableNumber ? `(T${o.tableNumber})` : ''} — {formatCurrency(o.grandTotal, currency)}
                  </option>
                ))}
              </select>
              <select
                value={tableId}
                onChange={(e) => setTableId(e.target.value)}
                className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white"
              >
                <option value="">Counter / Walk-in</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>Table {t.tableNumber} ({t.label})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {menuItems.filter((i) => i.available && !i.soldOut).map((item) => (
              <button
                key={item.id}
                onClick={() => addMenuItem(item)}
                className="bg-white border border-[#EAE5E2] rounded-xl p-3.5 text-left hover:border-[#1C1917]/40 transition-colors cursor-pointer"
              >
                <p className="text-xs font-semibold text-[#1C1917] line-clamp-1">{item.name}</p>
                <p className="font-mono text-xs text-[#57534E] mt-1 tabular-nums">{formatCurrency(item.price, currency)}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Invoice Builder */}
        <form onSubmit={handleGenerateBill} className="lg:col-span-5 bg-white border border-[#EAE5E2] rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-[#1C1917]">New POS Bill</h2>

          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Customer Name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-xs" />
            <input placeholder="Mobile (optional)" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-xs" />
          </div>

          <div className="divide-y divide-[#EAE5E2] border-y border-[#EAE5E2] max-h-52 overflow-y-auto">
            {lines.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#57534E]">Click menu items or load an order to build the bill.</p>
            ) : (
              lines.map((line, idx) => (
                <div key={`${line.itemId}-${idx}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#1C1917] truncate">{line.name}</p>
                    <p className="font-mono text-[#57534E] tabular-nums">{formatCurrency(line.lineTotal, currency)}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) =>
                          prev
                            .map((l, i) =>
                              i === idx
                                ? { ...l, quantity: l.quantity - 1, lineTotal: Number(((l.quantity - 1) * l.unitPrice).toFixed(2)) }
                                : l
                            )
                            .filter((l) => l.quantity > 0)
                        )
                      }
                      className="p-1 border border-[#EAE5E2] rounded cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono w-5 text-center tabular-nums">{line.quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? { ...l, quantity: l.quantity + 1, lineTotal: Number(((l.quantity + 1) * l.unitPrice).toFixed(2)) }
                              : l
                          )
                        )
                      }
                      className="p-1 border border-[#EAE5E2] rounded cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-[#A8A29E] hover:text-[#9E1B22] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[#57534E] mb-1">Discount ({currency})</label>
              <input type="number" min={0} value={discountAmount} onChange={(e) => setDiscountAmount(Number(e.target.value))} className="w-full px-3 py-1.5 border border-[#EAE5E2] rounded-lg" />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Split Bill (Guests)</label>
              <input type="number" min={1} max={20} value={splitCount} onChange={(e) => setSplitCount(Number(e.target.value))} className="w-full px-3 py-1.5 border border-[#EAE5E2] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as PaymentMode)} className="px-3 py-2 border border-[#EAE5E2] rounded-lg bg-white">
              <option value="cash">Cash</option>
              <option value="upi">UPI QR</option>
              <option value="card">Card</option>
              <option value="other">Other</option>
            </select>
            <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)} className="px-3 py-2 border border-[#EAE5E2] rounded-lg bg-white">
              <option value="paid">Paid (Verified)</option>
              <option value="partially_paid">Partially Paid</option>
              <option value="unpaid">Unpaid</option>
            </select>
          </div>

          {paymentMode === 'upi' && (
            <div className="bg-[#FAF8F6] border border-[#EAE5E2] rounded-lg p-3 space-y-2 text-center">
              {upiQrUrl ? (
                <>
                  <img src={upiQrUrl} alt="UPI Payment QR" className="w-32 h-32 mx-auto rounded border border-[#EAE5E2] bg-white p-1" />
                  <p className="text-[11px] text-[#57534E]">Scan with any UPI app · Verify UTR before marking Paid</p>
                </>
              ) : (
                <p className="text-[11px] text-[#57534E]">Configure your UPI ID in Settings to generate payment QR codes.</p>
              )}
              <input
                placeholder="Verified UPI Ref / UTR Number"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-[#EAE5E2] rounded-lg text-xs"
              />
            </div>
          )}

          <div className="bg-[#FAF8F6] rounded-lg p-3.5 text-xs space-y-1 tabular-nums">
            <div className="flex justify-between text-[#57534E]"><span>Subtotal</span><span>{formatCurrency(totals.subtotal, currency)}</span></div>
            {totals.disc > 0 && <div className="flex justify-between text-[#9E1B22]"><span>Discount</span><span>-{formatCurrency(totals.disc, currency)}</span></div>}
            <div className="flex justify-between text-[#57534E]"><span>Tax ({taxRate}%)</span><span>{formatCurrency(totals.taxAmount, currency)}</span></div>
            <div className="flex justify-between text-sm font-bold text-[#1C1917] pt-1.5 border-t border-[#EAE5E2]">
              <span>Grand Total</span><span>{formatCurrency(totals.grandTotal, currency)}</span>
            </div>
            {splitCount > 1 && (
              <div className="flex justify-between text-[#57534E]">
                <span>Per guest ({splitCount} split)</span><span>{formatCurrency(totals.perPerson, currency)}</span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={!lines.length || saving}
            style={{ backgroundColor: brand }}
            className="w-full py-3 text-white text-sm font-semibold rounded-lg disabled:opacity-40 cursor-pointer"
          >
            {saving ? 'Generating Bill...' : 'Generate Bill & Receipt'}
          </button>
        </form>
      </div>

      {/* Recent Bills Table */}
      <div className="bg-white border border-[#EAE5E2] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAE5E2]">
          <h3 className="font-display text-base font-bold text-[#1C1917]">Recent Bills & Invoices</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#EAE5E2] bg-[#FAF8F6] text-[11px] font-semibold text-[#57534E]">
                <th className="py-2.5 px-4">Invoice</th>
                <th className="py-2.5 px-4">Table / Guest</th>
                <th className="py-2.5 px-4">Mode</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE5E2]">
              {bills.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-[#57534E] text-xs">No bills created yet.</td></tr>
              ) : (
                bills.slice(0, 20).map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4 font-mono text-xs font-semibold">{b.billNumber}</td>
                    <td className="py-3 px-4 text-xs">{b.tableNumber ? `T${b.tableNumber} · ` : ''}{b.customerName}</td>
                    <td className="py-3 px-4 text-xs uppercase">{b.paymentMode}</td>
                    <td className={`py-3 px-4 text-xs font-semibold capitalize ${b.paymentStatus === 'paid' ? 'text-[#166534]' : 'text-[#9E1B22]'}`}>
                      {b.paymentStatus.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-right tabular-nums font-semibold">
                      {formatCurrency(b.grandTotal, currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button onClick={() => setReceiptBill(b)} className="inline-flex items-center gap-1 text-xs font-medium text-[#1C1917] hover:underline cursor-pointer">
                        <Printer className="w-3.5 h-3.5" />
                        Print
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Thermal Receipt Modal */}
      {receiptBill && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE5E2] rounded-xl p-6 max-w-sm w-full print-receipt">
            <div className="text-center pb-4 border-b border-dashed border-[#EAE5E2]">
              <p className="font-display font-bold text-lg text-[#1C1917]">{restaurant.name}</p>
              {restaurant.address && <p className="text-[11px] text-[#57534E]">{restaurant.address}</p>}
              {restaurant.gstin && <p className="font-mono text-[10px] text-[#57534E]">GSTIN: {restaurant.gstin}</p>}
              <p className="font-mono text-xs text-[#1C1917] mt-2">
                {receiptBill.billNumber} · {formatDateShort(receiptBill.createdAt)} {formatTimeShort(receiptBill.createdAt)}
              </p>
              {receiptBill.tableNumber && <p className="text-xs font-medium text-[#1C1917]">Table {receiptBill.tableNumber}</p>}
            </div>

            <div className="py-3 space-y-1.5 text-xs border-b border-dashed border-[#EAE5E2]">
              {receiptBill.items.map((l, i) => (
                <div key={i} className="flex justify-between gap-2 tabular-nums">
                  <span className="truncate">{l.quantity}× {l.name}</span>
                  <span className="font-mono shrink-0">{formatCurrency(l.lineTotal, currency)}</span>
                </div>
              ))}
            </div>

            <div className="py-3 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(receiptBill.subtotal, currency)}</span></div>
              {(receiptBill.discountAmount || 0) > 0 && (
                <div className="flex justify-between"><span>Discount</span><span>-{formatCurrency(receiptBill.discountAmount || 0, currency)}</span></div>
              )}
              <div className="flex justify-between"><span>Tax ({receiptBill.taxRate ?? taxRate}%)</span><span>{formatCurrency(receiptBill.taxAmount, currency)}</span></div>
              <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-[#EAE5E2]">
                <span>Grand Total</span><span>{formatCurrency(receiptBill.grandTotal, currency)}</span>
              </div>
              <p className="text-[11px] text-[#57534E] pt-1">
                Payment: {receiptBill.paymentMode.toUpperCase()} ({receiptBill.paymentStatus.replace('_', ' ')})
                {receiptBill.upiRef ? ` · Ref: ${receiptBill.upiRef}` : ''}
              </p>
            </div>

            <p className="text-center text-[11px] text-[#57534E] pt-2 pb-4">
              {restaurant.receiptFooter || 'Thank you for dining with us!'}
            </p>

            <div className="no-print flex items-center gap-2">
              <button onClick={() => setReceiptBill(null)} className="flex-1 py-2 border border-[#EAE5E2] rounded-lg text-xs font-medium cursor-pointer flex items-center justify-center gap-1">
                <X className="w-3.5 h-3.5" /> Close
              </button>
              <button onClick={() => window.print()} style={{ backgroundColor: brand }} className="flex-1 py-2 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center justify-center gap-1">
                <Printer className="w-3.5 h-3.5" /> Print / PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
