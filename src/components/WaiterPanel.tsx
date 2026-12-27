import React, { useEffect, useRef, useState } from 'react';
import { doc, runTransaction } from 'firebase/firestore';
import { BellRing, Check, CheckCircle2, Plus, Volume2, VolumeX } from 'lucide-react';
import { db } from '../firebase';
import { MenuItem, Order, Restaurant, RestaurantTable, WaiterCall } from '../types';
import { createWaiterCall, formatCurrency, formatTimeShort, placeOrder, updateOrderStatus } from '../services/dataService';
import { speakWaiterCall, stopAllVoiceAnnouncements, unlockAudioEngine } from '../services/voiceAlert';

interface WaiterPanelProps {
  restaurant: Restaurant;
  tables: RestaurantTable[];
  orders: Order[];
  waiterCalls: WaiterCall[];
  menuItems: MenuItem[];
  actorUid: string;
  actorName: string;
  soundUnlocked: boolean;
  onUnlockSound: () => void;
}

export const WaiterPanel: React.FC<WaiterPanelProps> = ({
  restaurant,
  tables,
  orders,
  waiterCalls,
  menuItems,
  actorUid,
  actorName,
  soundUnlocked,
  onUnlockSound,
}) => {
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [quickCart, setQuickCart] = useState<{ item: MenuItem; qty: number }[]>([]);
  const [busyCallId, setBusyCallId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const cycleIndexRef = useRef(0);

  const pendingCalls = waiterCalls.filter((c) => c.status === 'pending');
  const activeCalls = waiterCalls.filter((c) => c.status === 'accepted' || c.status === 'arrived');
  const readyOrders = orders.filter((o) => o.status === 'ready');
  const activeOrders = orders.filter((o) => ['new', 'accepted', 'preparing', 'ready'].includes(o.status));
  const brand = restaurant.brandColor || '#9E1B22';
  const currency = restaurant.currency || '₹';

  // Real-time repeating loud Voice Announcement loop for pending waiter calls
  useEffect(() => {
    if (!soundUnlocked || restaurant.voiceEnabled === false || pendingCalls.length === 0) {
      if (pendingCalls.length === 0) stopAllVoiceAnnouncements();
      return;
    }

    const announceNext = () => {
      if (pendingCalls.length === 0) return;
      const target = pendingCalls[cycleIndexRef.current % pendingCalls.length];
      cycleIndexRef.current += 1;
      speakWaiterCall(target.tableNumber, target.callType, {
        enabled: true,
        volume: restaurant.voiceVolume ?? 1,
        gender: restaurant.voiceGender || 'female',
        repeatSeconds: restaurant.voiceRepeatSeconds || 6,
      });
    };

    announceNext();
    const intervalMs = Math.max(4, restaurant.voiceRepeatSeconds || 6) * 1000;
    const timer = window.setInterval(announceNext, intervalMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [
    soundUnlocked,
    pendingCalls.map((c) => `${c.id}:${c.status}`).join('|'),
    restaurant.voiceEnabled,
    restaurant.voiceVolume,
    restaurant.voiceGender,
    restaurant.voiceRepeatSeconds,
  ]);

  // Atomic call acceptance prevents duplicate/conflicting waiter acceptance
  const handleAcceptCall = async (call: WaiterCall) => {
    setBusyCallId(call.id);
    stopAllVoiceAnnouncements();
    try {
      const ref = doc(db, 'restaurants', restaurant.restaurantId, 'waiter_calls', call.id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Call no longer exists.');
        const current = snap.data() as WaiterCall;
        if (current.status !== 'pending') {
          throw new Error(`Already accepted by ${current.acceptedByName || 'another waiter'}.`);
        }
        tx.update(ref, {
          status: 'accepted',
          acceptedByUid: actorUid,
          acceptedByName: actorName,
          acceptedAt: new Date().toISOString(),
        });
      });
      setStatusMsg(`Accepted Table ${call.tableNumber} call.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Call already handled.');
    } finally {
      setBusyCallId(null);
      window.setTimeout(() => setStatusMsg(''), 3000);
    }
  };

  const handleAdvanceCall = async (call: WaiterCall, next: 'arrived' | 'completed') => {
    const ref = doc(db, 'restaurants', restaurant.restaurantId, 'waiter_calls', call.id);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      tx.update(ref, {
        status: next,
        ...(next === 'completed' ? { completedAt: new Date().toISOString() } : {}),
      });
    });
  };

  const handleTestVoiceCall = async () => {
    unlockAudioEngine();
    onUnlockSound();
    const tbl = tables[0];
    await createWaiterCall({
      restaurantId: restaurant.restaurantId,
      tableId: tbl?.id || 'tbl_01',
      tableNumber: tbl?.tableNumber || '01',
      callType: 'waiter',
      note: 'Test voice alert triggered by staff',
    });
  };

  const handleSubmitQuickOrder = async () => {
    const tbl = tables.find((t) => t.id === selectedTableId);
    if (!tbl || quickCart.length === 0) return;
    await placeOrder({
      restaurantId: restaurant.restaurantId,
      tableId: tbl.id,
      tableNumber: tbl.tableNumber,
      orderType: 'waiter_dine_in',
      items: quickCart.map((c) => ({
        itemId: c.item.id,
        name: c.item.name,
        unitPrice: c.item.price,
        quantity: c.qty,
        lineTotal: Number((c.item.price * c.qty).toFixed(2)),
      })),
      taxRate: restaurant.taxRate ?? 5,
      createdByRole: 'waiter',
    });
    setQuickCart([]);
    setSelectedTableId('');
    setStatusMsg(`Order placed for Table ${tbl.tableNumber}.`);
    window.setTimeout(() => setStatusMsg(''), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Sound Enable / Voice Status Bar */}
      <div className="bg-white border border-[#EAE5E2] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            style={{ backgroundColor: soundUnlocked ? '#166534' : brand }}
            className="w-10 h-10 rounded-lg text-white flex items-center justify-center shrink-0"
          >
            {soundUnlocked ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-[#1C1917]">
              {soundUnlocked ? 'Voice Call Alerts Active' : 'Sound Alerts Locked by Browser'}
            </h2>
            <p className="text-xs text-[#57534E]">
              {soundUnlocked
                ? `Repeating every ${restaurant.voiceRepeatSeconds || 6}s until accepted · Keep this tab open for foreground speech playback.`
                : 'Tap Enable Sound once at shift start to hear loud table number announcements.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!soundUnlocked && (
            <button
              onClick={() => {
                unlockAudioEngine();
                onUnlockSound();
              }}
              style={{ backgroundColor: brand }}
              className="px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer"
            >
              Enable Sound Alerts
            </button>
          )}
          <button
            onClick={() => void handleTestVoiceCall()}
            className="px-3.5 py-2 text-xs font-medium border border-[#EAE5E2] rounded-lg hover:bg-[#FAF8F6] cursor-pointer"
          >
            Trigger Test Call
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 bg-[#1C1917] text-white text-xs rounded-lg">{statusMsg}</div>
      )}

      {/* Pending Voice Calls Queue */}
      <div className="space-y-3">
        <h3 className="font-display text-base font-bold text-[#1C1917]">
          Live Waiter Calls ({pendingCalls.length} waiting)
        </h3>
        {pendingCalls.length === 0 ? (
          <div className="bg-white border border-[#EAE5E2] rounded-xl p-6 text-sm text-[#57534E]">
            No unanswered waiter calls right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingCalls.map((call) => (
              <div
                key={call.id}
                style={{ borderColor: brand }}
                className="bg-white border-2 rounded-xl p-5 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="text-xs font-semibold text-[#9E1B22] flex items-center gap-1.5 mb-1">
                    <BellRing className="w-3.5 h-3.5" />
                    {call.callType === 'bill' ? 'BILL REQUEST' : 'WAITER CALL'}
                  </p>
                  <p className="font-display text-2xl font-bold text-[#1C1917] font-mono tabular-nums">
                    TABLE {call.tableNumber}
                  </p>
                  <p className="text-xs text-[#57534E] mt-1">
                    {formatTimeShort(call.createdAt)} {call.note ? `· ${call.note}` : ''}
                  </p>
                </div>
                <button
                  disabled={busyCallId === call.id}
                  onClick={() => void handleAcceptCall(call)}
                  style={{ backgroundColor: brand }}
                  className="px-5 py-3 text-white text-sm font-semibold rounded-lg min-h-[48px] cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {busyCallId === call.id ? 'Accepting...' : 'Accept Call'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Accepted / In Progress Calls */}
      {activeCalls.length > 0 && (
        <div className="bg-white border border-[#EAE5E2] rounded-xl divide-y divide-[#EAE5E2]">
          {activeCalls.map((call) => (
            <div key={call.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm text-[#1C1917]">
                  Table {call.tableNumber} · {call.callType} ({call.status})
                </p>
                <p className="text-xs text-[#57534E]">Accepted by {call.acceptedByName || 'Staff'}</p>
              </div>
              <div className="flex items-center gap-2">
                {call.status === 'accepted' && (
                  <button
                    onClick={() => void handleAdvanceCall(call, 'arrived')}
                    className="px-3.5 py-2 text-xs font-medium border border-[#EAE5E2] rounded-lg cursor-pointer"
                  >
                    Mark Arrived
                  </button>
                )}
                <button
                  onClick={() => void handleAdvanceCall(call, 'completed')}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#166534] text-white rounded-lg cursor-pointer inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Complete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ready Orders to Serve + Table Quick Entry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#EAE5E2] rounded-xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-[#1C1917]">
            Ready & Active Orders ({activeOrders.length})
          </h3>
          {readyOrders.length === 0 && activeOrders.length === 0 ? (
            <p className="text-sm text-[#57534E]">No active dining orders.</p>
          ) : (
            <div className="divide-y divide-[#EAE5E2]">
              {activeOrders.map((o) => (
                <div key={o.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#1C1917]">
                      {o.orderNumber} {o.tableNumber ? `· Table ${o.tableNumber}` : `· ${o.orderType.replace('_', ' ')}`}
                    </p>
                    <p className="text-xs text-[#57534E]">
                      {o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold capitalize text-[#1C1917]">{o.status}</span>
                    {o.status === 'ready' && (
                      <button
                        onClick={() => void updateOrderStatus(restaurant.restaurantId, o, 'served', actorName)}
                        style={{ backgroundColor: brand }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white rounded-lg cursor-pointer inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark Served
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#EAE5E2] rounded-xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-[#1C1917]">Waiter Order Entry</h3>
          <select
            value={selectedTableId}
            onChange={(e) => setSelectedTableId(e.target.value)}
            className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white"
          >
            <option value="">Select Table...</option>
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                Table {t.tableNumber} ({t.status})
              </option>
            ))}
          </select>
          <div className="max-h-52 overflow-y-auto divide-y divide-[#EAE5E2] border border-[#EAE5E2] rounded-lg">
            {menuItems.filter((i) => i.available && !i.soldOut).map((item) => (
              <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-[#1C1917] truncate">{item.name}</p>
                  <p className="font-mono text-[#57534E] tabular-nums">{formatCurrency(item.price, currency)}</p>
                </div>
                <button
                  onClick={() =>
                    setQuickCart((prev) => {
                      const idx = prev.findIndex((x) => x.item.id === item.id);
                      if (idx >= 0) {
                        const next = [...prev];
                        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
                        return next;
                      }
                      return [...prev, { item, qty: 1 }];
                    })
                  }
                  className="p-1.5 rounded-md bg-[#FAF8F6] border border-[#EAE5E2] hover:border-[#1C1917] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          {quickCart.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#EAE5E2]">
              <p className="text-xs text-[#57534E]">
                Selected: {quickCart.map((c) => `${c.qty}x ${c.item.name}`).join(', ')}
              </p>
              <button
                disabled={!selectedTableId}
                onClick={() => void handleSubmitQuickOrder()}
                style={{ backgroundColor: brand }}
                className="w-full py-2.5 text-white text-xs font-semibold rounded-lg disabled:opacity-40 cursor-pointer"
              >
                Send Order to Kitchen
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
