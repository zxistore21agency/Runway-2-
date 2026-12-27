import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, ExternalLink, Plus, Printer, Trash2, X } from 'lucide-react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Order, Restaurant, RestaurantTable, StaffMember, WaiterCall } from '../types';
import { createTableWithToken, deleteTableAndToken } from '../services/dataService';

interface RestaurantTablesQRProps {
  restaurant: Restaurant;
  tables: RestaurantTable[];
  staff: StaffMember[];
  orders: Order[];
  waiterCalls: WaiterCall[];
  onPreviewMenu: (table: RestaurantTable) => void;
}

export const RestaurantTablesQR: React.FC<RestaurantTablesQRProps> = ({
  restaurant,
  tables,
  staff,
  orders,
  waiterCalls,
  onPreviewMenu,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [tableNumber, setTableNumber] = useState('');
  const [label, setLabel] = useState('');
  const [capacity, setCapacity] = useState(4);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [selectedQr, setSelectedQr] = useState<RestaurantTable | null>(null);

  const brand = restaurant.brandColor || '#9E1B22';
  const waiters = staff.filter((s) => s.active && (s.role === 'waiter' || s.role === 'manager'));

  const qrUrlFor = (table: RestaurantTable) =>
    `${window.location.origin}/?view=menu&r=${encodeURIComponent(restaurant.restaurantId)}&t=${encodeURIComponent(table.id)}&token=${encodeURIComponent(table.qrToken)}`;

  useEffect(() => {
    let active = true;
    const generate = async () => {
      const next: Record<string, string> = {};
      for (const tbl of tables) {
        try {
          next[tbl.id] = await QRCode.toDataURL(qrUrlFor(tbl), {
            width: 320,
            margin: 2,
            color: { dark: '#1C1917', light: '#FFFFFF' },
          });
        } catch {
          // ignore
        }
      }
      if (active) setQrMap(next);
    };
    void generate();
    return () => {
      active = false;
    };
  }, [tables, restaurant.restaurantId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableNumber.trim()) return;
    await createTableWithToken(restaurant.restaurantId, tableNumber, label, capacity);
    setTableNumber('');
    setLabel('');
    setCapacity(4);
    setShowAdd(false);
  };

  const handleDownloadQr = (tbl: RestaurantTable) => {
    const dataUrl = qrMap[tbl.id];
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${restaurant.name.replace(/\s+/g, '-').toLowerCase()}-table-${tbl.tableNumber}-qr.png`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#1C1917]">Tables & QR Codes</h2>
          <p className="text-xs text-[#57534E]">Each table links to a verified QR ordering token.</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          style={{ backgroundColor: brand }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Table
        </button>
      </div>

      {tables.length === 0 ? (
        <div className="bg-white border border-[#EAE5E2] rounded-xl p-10 text-center text-sm text-[#57534E]">
          No tables added yet. Click Add Table to generate dining table QR codes.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tables.map((tbl) => {
            const tblOrders = orders.filter((o) => o.tableId === tbl.id && ['new', 'accepted', 'preparing', 'ready', 'served'].includes(o.status));
            const tblCalls = waiterCalls.filter((c) => c.tableId === tbl.id && c.status === 'pending');
            return (
              <div key={tbl.id} className="bg-white border border-[#EAE5E2] rounded-xl p-5 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-xl font-bold text-[#1C1917] font-mono tabular-nums">
                      Table {tbl.tableNumber}
                    </p>
                    <p className="text-xs text-[#57534E]">
                      {tbl.label} · {tbl.capacity} seats · <span className="capitalize font-medium text-[#1C1917]">{tbl.status}</span>
                    </p>
                    {tblCalls.length > 0 && (
                      <p className="text-xs font-semibold text-[#9E1B22] mt-1">
                        {tblCalls.length} pending waiter call(s)
                      </p>
                    )}
                    {tblOrders.length > 0 && (
                      <p className="text-xs text-[#166534] mt-0.5">
                        {tblOrders.length} active order(s)
                      </p>
                    )}
                  </div>
                  {qrMap[tbl.id] && (
                    <button onClick={() => setSelectedQr(tbl)} className="cursor-pointer shrink-0">
                      <img src={qrMap[tbl.id]} alt={`QR Table ${tbl.tableNumber}`} className="w-16 h-16 rounded-lg border border-[#EAE5E2]" />
                    </button>
                  )}
                </div>

                <div className="space-y-2 pt-3 border-t border-[#EAE5E2]">
                  <select
                    value={tbl.assignedWaiterId || ''}
                    onChange={async (e) => {
                      const w = waiters.find((s) => s.id === e.target.value);
                      await updateDoc(doc(db, 'restaurants', restaurant.restaurantId, 'tables', tbl.id), {
                        assignedWaiterId: w?.id || '',
                        assignedWaiterName: w?.name || '',
                        updatedAt: new Date().toISOString(),
                      });
                    }}
                    className="w-full px-3 py-1.5 text-xs border border-[#EAE5E2] rounded-lg bg-[#FAF8F6]"
                  >
                    <option value="">Assign Waiter...</option>
                    {waiters.map((w) => (
                      <option key={w.id} value={w.id}>{w.name} ({w.role})</option>
                    ))}
                  </select>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => onPreviewMenu(tbl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#EAE5E2] rounded-lg hover:bg-[#FAF8F6] cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open Menu
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleDownloadQr(tbl)}
                        className="p-1.5 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                        title="Download QR"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setSelectedQr(tbl)}
                        className="p-1.5 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                        title="Print QR"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => void deleteTableAndToken(restaurant.restaurantId, tbl)}
                        className="p-1.5 text-[#57534E] hover:text-[#9E1B22] cursor-pointer"
                        title="Delete Table"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleAdd} className="bg-white border border-[#EAE5E2] rounded-xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Add Dining Table</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="Table Number (e.g. 05)" value={tableNumber} onChange={(e) => setTableNumber(e.target.value)} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input placeholder="Label (e.g. Window Booth)" value={label} onChange={(e) => setLabel(e.target.value)} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input type="number" min={1} max={100} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <button type="submit" style={{ backgroundColor: brand }} className="w-full py-2.5 text-white text-sm font-semibold rounded-lg cursor-pointer">
              Create Table & QR Code
            </button>
          </form>
        </div>
      )}

      {selectedQr && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE5E2] rounded-xl p-8 max-w-sm w-full text-center print-receipt">
            <button onClick={() => setSelectedQr(null)} className="no-print float-right cursor-pointer"><X className="w-4 h-4" /></button>
            <p className="font-display font-bold text-xl text-[#1C1917]">{restaurant.name}</p>
            <p className="font-mono text-sm text-[#57534E] mb-4">TABLE {selectedQr.tableNumber}</p>
            {qrMap[selectedQr.id] && (
              <img src={qrMap[selectedQr.id]} alt={`QR Table ${selectedQr.tableNumber}`} className="w-56 h-56 mx-auto border border-[#EAE5E2] rounded-xl p-2 mb-4" />
            )}
            <p className="text-xs text-[#57534E] mb-5">Scan to browse menu, place order & call waiter</p>
            <div className="no-print flex items-center justify-center gap-3">
              <button onClick={() => handleDownloadQr(selectedQr)} className="px-4 py-2 text-xs font-medium border border-[#EAE5E2] rounded-lg cursor-pointer">
                Download PNG
              </button>
              <button onClick={() => window.print()} style={{ backgroundColor: brand }} className="px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer">
                Print Card
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
