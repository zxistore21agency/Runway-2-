import React, { useEffect, useRef } from 'react';
import { Check, ChefHat, Clock, Volume2 } from 'lucide-react';
import { Order, OrderStatus, Restaurant } from '../types';
import { formatTimeShort, updateOrderStatus } from '../services/dataService';
import { playAttentionChime, unlockAudioEngine } from '../services/voiceAlert';

interface KitchenDisplayProps {
  restaurant: Restaurant;
  orders: Order[];
  actorName: string;
  soundUnlocked: boolean;
  onUnlockSound: () => void;
}

const COLUMNS: { status: OrderStatus; title: string; next?: OrderStatus; nextLabel?: string }[] = [
  { status: 'new', title: 'New Orders', next: 'preparing', nextLabel: 'Start Preparing' },
  { status: 'preparing', title: 'Preparing', next: 'ready', nextLabel: 'Mark Ready' },
  { status: 'ready', title: 'Ready for Pickup', next: 'completed', nextLabel: 'Mark Completed' },
  { status: 'completed', title: 'Completed' },
];

export const KitchenDisplay: React.FC<KitchenDisplayProps> = ({
  restaurant,
  orders,
  actorName,
  soundUnlocked,
  onUnlockSound,
}) => {
  const prevNewCountRef = useRef<number>(orders.filter((o) => o.status === 'new').length);
  const brand = restaurant.brandColor || '#9E1B22';

  useEffect(() => {
    const currentNew = orders.filter((o) => o.status === 'new').length;
    if (soundUnlocked && restaurant.kitchenSoundEnabled !== false && currentNew > prevNewCountRef.current) {
      playAttentionChime(0.85, 'kitchen');
    }
    prevNewCountRef.current = currentNew;
  }, [orders, soundUnlocked, restaurant.kitchenSoundEnabled]);

  const bucketFor = (colStatus: OrderStatus) => {
    if (colStatus === 'new') return orders.filter((o) => o.status === 'new' || o.status === 'accepted');
    if (colStatus === 'completed') return orders.filter((o) => o.status === 'served' || o.status === 'completed').slice(0, 10);
    return orders.filter((o) => o.status === colStatus);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ChefHat className="w-5 h-5 text-[#1C1917]" />
          <h2 className="font-display text-lg font-bold text-[#1C1917]">Live Kitchen Display System</h2>
        </div>
        {!soundUnlocked && (
          <button
            onClick={() => {
              unlockAudioEngine();
              onUnlockSound();
            }}
            style={{ backgroundColor: brand }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Enable Kitchen Chime
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {COLUMNS.map((col) => {
          const list = bucketFor(col.status);
          return (
            <div key={col.status} className="bg-white border border-[#EAE5E2] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#EAE5E2] bg-[#FAF8F6] flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#1C1917]">{col.title}</h3>
                <span className="font-mono text-xs font-semibold text-[#57534E] tabular-nums">{list.length}</span>
              </div>
              <div className="p-3 space-y-3 min-h-[260px]">
                {list.length === 0 ? (
                  <p className="text-xs text-[#A8A29E] text-center py-8">No orders</p>
                ) : (
                  list.map((order) => (
                    <div key={order.id} className="border border-[#EAE5E2] rounded-lg p-3.5 space-y-2.5 bg-[#FAF8F6]/50">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-sm font-bold text-[#1C1917]">{order.orderNumber}</p>
                          <p className="text-xs font-medium text-[#57534E]">
                            {order.tableNumber ? `Table ${order.tableNumber}` : order.orderType.replace('_', ' ')}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#57534E] tabular-nums">
                          <Clock className="w-3 h-3" />
                          {formatTimeShort(order.createdAt)}
                        </span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-[#1C1917] border-t border-[#EAE5E2] pt-2">
                        {order.items.map((line, i) => (
                          <li key={i}>
                            <span className="font-mono font-bold mr-1.5">{line.quantity}×</span>
                            <span className="font-medium">{line.name}</span>
                            {line.variantName && <span className="text-[#57534E]"> ({line.variantName})</span>}
                            {line.addons && line.addons.length > 0 && (
                              <p className="text-[11px] text-[#57534E] pl-5">+ {line.addons.map((a) => a.name).join(', ')}</p>
                            )}
                            {line.notes && (
                              <p className="text-[11px] text-[#9E1B22] pl-5 font-medium">Note: {line.notes}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                      {order.notes && (
                        <p className="text-[11px] text-[#9E1B22] font-medium border-t border-[#EAE5E2] pt-2">
                          Order note: {order.notes}
                        </p>
                      )}
                      {col.next && (
                        <button
                          onClick={() => void updateOrderStatus(restaurant.restaurantId, order, col.next!, actorName)}
                          style={{ backgroundColor: col.status === 'ready' ? '#166534' : brand }}
                          className="w-full py-2 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {col.nextLabel}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
