import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, updateDoc } from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  BellRing,
  ChefHat,
  CreditCard,
  Download,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Plus,
  QrCode,
  Settings,
  ShoppingBag,
  Trash2,
  Users,
  UtensilsCrossed,
  Volume2,
  X,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AppNotification,
  Bill,
  Customer,
  MenuCategory,
  MenuItem,
  Order,
  Restaurant,
  RestaurantTable,
  StaffMember,
  StaffRole,
  UserRole,
  WaiterCall,
} from '../types';
import {
  addStaffMember,
  daysUntil,
  exportRowsToCsv,
  formatCurrency,
  formatDateShort,
  formatTimeShort,
  removeStaffMember,
  safeUrl,
  syncPublicBranding,
  updateOrderStatus,
  updateRestaurantSettings,
  updateStaffStatus,
} from '../services/dataService';
import { speakWaiterCall, unlockAudioEngine } from '../services/voiceAlert';
import { RestaurantAvatar, SuspendedScreen } from './BrandMark';
import { PWAInstallButton } from './PWAControls';
import { RestaurantMenuManager } from './RestaurantMenuManager';
import { RestaurantTablesQR } from './RestaurantTablesQR';
import { WaiterPanel } from './WaiterPanel';
import { KitchenDisplay } from './KitchenDisplay';
import { RestaurantPOS } from './RestaurantPOS';

type WorkspaceTab =
  | 'dashboard'
  | 'orders'
  | 'menu'
  | 'tables'
  | 'waiter'
  | 'kitchen'
  | 'pos'
  | 'customers'
  | 'staff'
  | 'reports'
  | 'settings';

interface RestaurantWorkspaceProps {
  restaurantId: string;
  userUid: string;
  userName: string;
  userRole: UserRole;
  isSuperAdminViewing?: boolean;
  onExitToAdmin?: () => void;
  onSignOut: () => void;
  onPreviewQRMenu: (restaurantId: string, tableId: string, qrToken: string) => void;
}

export const RestaurantWorkspace: React.FC<RestaurantWorkspaceProps> = ({
  restaurantId,
  userUid,
  userName,
  userRole,
  isSuperAdminViewing,
  onExitToAdmin,
  onSignOut,
  onPreviewQRMenu,
}) => {
  const defaultTab: WorkspaceTab =
    userRole === 'kitchen' ? 'kitchen' : userRole === 'waiter' ? 'waiter' : userRole === 'cashier' ? 'pos' : 'dashboard';

  const [tab, setTab] = useState<WorkspaceTab>(defaultTab);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [waiterCalls, setWaiterCalls] = useState<WaiterCall[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [soundUnlocked, setSoundUnlocked] = useState(false);
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [notice, setNotice] = useState('');
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [newStaff, setNewStaff] = useState({ name: '', email: '', phone: '', role: 'waiter' as StaffRole });

  const [settingsDraft, setSettingsDraft] = useState<Partial<Restaurant>>({});

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'restaurants', restaurantId),
      (snap) => {
        if (!snap.exists()) {
          setAccessDenied(true);
          return;
        }
        const data = { ...(snap.data() as Restaurant), restaurantId: snap.id };
        setRestaurant(data);
        setSettingsDraft(data);
        if (!data.accessEnabled || data.subscriptionStatus !== 'active') {
          setAccessDenied(true);
        } else {
          setAccessDenied(false);
        }
      },
      () => {
        setAccessDenied(true);
      }
    );
    return unsub;
  }, [restaurantId]);

  useEffect(() => {
    if (!restaurant || accessDenied) return;
    const base = ['restaurants', restaurantId] as const;

    const u1 = onSnapshot(query(collection(db, ...base, 'categories'), limit(50)), (snap) =>
      setCategories(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuCategory, 'id'>) })).sort((a, b) => a.sortOrder - b.sortOrder))
    );
    const u2 = onSnapshot(query(collection(db, ...base, 'menu_items'), limit(200)), (snap) =>
      setMenuItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuItem, 'id'>) })))
    );
    const u3 = onSnapshot(query(collection(db, ...base, 'tables'), limit(100)), (snap) =>
      setTables(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RestaurantTable, 'id'>) })).sort((a, b) => a.tableNumber.localeCompare(b.tableNumber)))
    );
    const u4 = onSnapshot(query(collection(db, ...base, 'orders'), limit(150)), (snap) =>
      setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')))
    );
    const u5 = onSnapshot(query(collection(db, ...base, 'waiter_calls'), limit(80)), (snap) =>
      setWaiterCalls(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WaiterCall, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')))
    );
    const u6 = onSnapshot(query(collection(db, ...base, 'bills'), limit(150)), (snap) =>
      setBills(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Bill, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')))
    );
    const u7 = onSnapshot(query(collection(db, ...base, 'staff'), limit(80)), (snap) =>
      setStaff(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffMember, 'id'>) })))
    );
    const u8 = onSnapshot(query(collection(db, ...base, 'customers'), limit(100)), (snap) =>
      setCustomers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })))
    );
    const u9 = onSnapshot(query(collection(db, ...base, 'notifications'), limit(50)), (snap) =>
      setNotifications(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')))
    );

    return () => {
      u1(); u2(); u3(); u4(); u5(); u6(); u7(); u8(); u9();
    };
  }, [restaurantId, !!restaurant, accessDenied]);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3500);
  };

  const metrics = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const todaySales = bills
      .filter((b) => b.paymentStatus === 'paid' && (b.createdAt || '').startsWith(todayStr))
      .reduce((s, b) => s + b.grandTotal, 0);
    const totalSales = bills.filter((b) => b.paymentStatus === 'paid').reduce((s, b) => s + b.grandTotal, 0);
    const pendingOrders = orders.filter((o) => o.status === 'new' || o.status === 'accepted').length;
    const preparingOrders = orders.filter((o) => o.status === 'preparing').length;
    const readyOrders = orders.filter((o) => o.status === 'ready').length;
    const completedOrders = orders.filter((o) => o.status === 'completed').length;
    const activeTables = tables.filter((t) => t.status !== 'available').length;
    const availableTables = tables.filter((t) => t.status === 'available').length;
    const pendingWaiterCalls = waiterCalls.filter((c) => c.status === 'pending').length;

    const payMap = new Map<string, number>();
    bills.filter((b) => b.paymentStatus === 'paid').forEach((b) => {
      payMap.set(b.paymentMode.toUpperCase(), (payMap.get(b.paymentMode.toUpperCase()) || 0) + b.grandTotal);
    });
    const salesByPayment = Array.from(payMap.entries()).map(([mode, amount]) => ({ mode, amount }));

    const itemCountMap = new Map<string, number>();
    orders.forEach((o) => {
      o.items.forEach((l) => itemCountMap.set(l.name, (itemCountMap.get(l.name) || 0) + l.quantity));
    });
    const topItems = Array.from(itemCountMap.entries())
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    return {
      todaySales,
      totalSales,
      pendingOrders,
      preparingOrders,
      readyOrders,
      completedOrders,
      activeTables,
      availableTables,
      pendingWaiterCalls,
      salesByPayment,
      topItems,
    };
  }, [bills, orders, tables, waiterCalls]);

  if ((accessDenied || (restaurant && (!restaurant.accessEnabled || restaurant.subscriptionStatus !== 'active'))) && !isSuperAdminViewing) {
    return (
      <SuspendedScreen
        restaurantName={restaurant?.name || 'Restaurant Workspace'}
        status={restaurant?.subscriptionStatus || 'suspended'}
        reason={restaurant?.suspendedReason}
        onSignOut={onSignOut}
        onRefresh={() => window.location.reload()}
      />
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen bg-[#FAF8F6] flex items-center justify-center">
        <p className="text-sm text-[#57534E]">Loading restaurant workspace...</p>
      </div>
    );
  }

  const brand = restaurant.brandColor || '#9E1B22';
  const currency = restaurant.currency || '₹';
  const daysLeft = daysUntil(restaurant.subscriptionExpiry);
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const canManage = userRole === 'owner' || userRole === 'manager' || !!isSuperAdminViewing;

  const allNavItems: { id: WorkspaceTab; label: string; icon: React.ReactNode; show: boolean }[] = [
    { id: 'dashboard', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" />, show: canManage },
    { id: 'orders', label: 'Orders', icon: <ShoppingBag className="w-4 h-4" />, show: true },
    { id: 'menu', label: 'Menu', icon: <UtensilsCrossed className="w-4 h-4" />, show: canManage },
    { id: 'tables', label: 'Tables & QR', icon: <QrCode className="w-4 h-4" />, show: canManage },
    { id: 'waiter', label: 'Waiter Panel', icon: <BellRing className="w-4 h-4" />, show: true },
    { id: 'kitchen', label: 'Kitchen Display', icon: <ChefHat className="w-4 h-4" />, show: true },
    { id: 'pos', label: 'POS & Billing', icon: <CreditCard className="w-4 h-4" />, show: userRole !== 'kitchen' },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" />, show: canManage },
    { id: 'staff', label: 'Staff', icon: <Users className="w-4 h-4" />, show: canManage },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4" />, show: canManage },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" />, show: userRole === 'owner' || !!isSuperAdminViewing },
  ];
  const navItems = allNavItems.filter((i) => i.show);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const patch: Partial<Restaurant> = {
      name: (settingsDraft.name || restaurant.name).trim(),
      ownerName: (settingsDraft.ownerName || restaurant.ownerName).trim(),
      mobile: (settingsDraft.mobile || '').trim(),
      address: (settingsDraft.address || '').trim(),
      category: (settingsDraft.category || '').trim(),
      gstin: (settingsDraft.gstin || '').trim(),
      logoUrl: (settingsDraft.logoUrl || '').trim(),
      brandColor: settingsDraft.brandColor || '#9E1B22',
      businessHours: (settingsDraft.businessHours || '').trim(),
      currency: settingsDraft.currency || '₹',
      taxRate: Number(settingsDraft.taxRate ?? 5),
      receiptFooter: (settingsDraft.receiptFooter || '').trim(),
      googleReviewUrl: (settingsDraft.googleReviewUrl || '').trim(),
      upiId: (settingsDraft.upiId || '').trim(),
      upiName: (settingsDraft.upiName || restaurant.name).trim(),
      voiceEnabled: settingsDraft.voiceEnabled ?? true,
      voiceVolume: Number(settingsDraft.voiceVolume ?? 1),
      voiceGender: settingsDraft.voiceGender || 'female',
      voiceRepeatSeconds: Math.max(4, Number(settingsDraft.voiceRepeatSeconds ?? 6)),
      kitchenSoundEnabled: settingsDraft.kitchenSoundEnabled ?? true,
    };
    await updateRestaurantSettings(restaurant.restaurantId, patch);
    await syncPublicBranding({ ...restaurant, ...patch });
    flash('Restaurant branding & settings saved.');
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaff.name.trim() || !newStaff.email.includes('@')) return;
    try {
      await addStaffMember(restaurant.restaurantId, newStaff);
      setNewStaff({ name: '', email: '', phone: '', role: 'waiter' });
      setShowAddStaff(false);
      flash('Staff account added. They can sign in with their invited Google email.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `restaurants/${restaurant.restaurantId}/staff`);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F6] flex flex-col lg:flex-row">
      {/* STRICT WHITE-LABEL SIDEBAR: Only restaurant's own logo & name */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#EAE5E2] flex flex-col shrink-0 no-print">
        <div className="p-5 border-b border-[#EAE5E2] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <RestaurantAvatar name={restaurant.name} logoUrl={restaurant.logoUrl} brandColor={brand} size="md" />
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-[#1C1917] truncate">{restaurant.name}</p>
              <p className="text-[11px] text-[#57534E] capitalize truncate">{userRole}</p>
            </div>
          </div>
          <button onClick={onSignOut} className="lg:hidden p-2 text-[#57534E] cursor-pointer" aria-label="Sign out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex lg:flex-col overflow-x-auto lg:overflow-visible p-3 gap-1 flex-1">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                style={active ? { backgroundColor: `${brand}14`, color: brand } : undefined}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'font-semibold' : 'text-[#57534E] hover:bg-[#FAF8F6] hover:text-[#1C1917]'
                }`}
              >
                {item.icon}
                {item.label}
                {item.id === 'waiter' && metrics.pendingWaiterCalls > 0 && (
                  <span style={{ backgroundColor: brand }} className="ml-auto text-[10px] font-mono text-white px-1.5 py-0.5 rounded">
                    {metrics.pendingWaiterCalls}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block p-4 border-t border-[#EAE5E2] space-y-2.5">
          {isSuperAdminViewing && onExitToAdmin && (
            <button
              onClick={onExitToAdmin}
              className="w-full py-2 text-xs font-medium bg-[#1C1917] text-white rounded-lg cursor-pointer"
            >
              Return to Admin Console
            </button>
          )}
          <button
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 py-2 border border-[#EAE5E2] rounded-lg text-xs font-medium text-[#1C1917] hover:bg-[#FAF8F6] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main White-Label Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[#EAE5E2] px-6 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-display font-bold text-[#1C1917] truncate">{restaurant.name}</span>
            <span className="text-[#EAE5E2]">/</span>
            <span className="text-[#57534E] capitalize">{tab}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            {!soundUnlocked && (
              <button
                onClick={() => {
                  unlockAudioEngine();
                  setSoundUnlocked(true);
                  flash('Voice waiter alerts enabled for this device.');
                }}
                style={{ backgroundColor: brand }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Enable Sound
              </button>
            )}
            <button
              onClick={() => setShowNotifPanel((p) => !p)}
              className="relative p-2 border border-[#EAE5E2] rounded-lg hover:bg-[#FAF8F6] cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4 text-[#1C1917]" />
              {unreadNotifs > 0 && (
                <span className="ml-1 font-mono text-[10px] font-bold text-[#9E1B22]">{unreadNotifs}</span>
              )}
            </button>
          </div>
        </header>

        {/* Expiry reminder notice (only when <= 7 days left) */}
        {daysLeft >= 0 && daysLeft <= 7 && (
          <div className="mx-6 mt-4 px-4 py-2.5 bg-[#F9EFEF] border border-[#9E1B22]/25 text-[#9E1B22] text-xs rounded-lg">
            Subscription reminder: your active plan renews in <strong>{daysLeft} day(s)</strong> ({formatDateShort(restaurant.subscriptionExpiry)}).
          </div>
        )}

        {notice && (
          <div className="mx-6 mt-4 px-4 py-2.5 bg-[#1C1917] text-white text-xs rounded-lg flex items-center justify-between">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        <main className="p-6 max-w-7xl w-full mx-auto space-y-6">
          {tab === 'dashboard' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: "Today's Sales", value: formatCurrency(metrics.todaySales, currency) },
                  { label: 'Total Orders', value: orders.length },
                  { label: 'Pending / Preparing', value: `${metrics.pendingOrders} / ${metrics.preparingOrders}` },
                  { label: 'Ready / Completed', value: `${metrics.readyOrders} / ${metrics.completedOrders}` },
                  { label: 'Active / Available Tables', value: `${metrics.activeTables} / ${metrics.availableTables}` },
                  { label: 'Live Waiter Calls', value: metrics.pendingWaiterCalls },
                  { label: 'Menu Items', value: menuItems.length },
                  { label: 'Total Collected Sales', value: formatCurrency(metrics.totalSales, currency) },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-[#EAE5E2] rounded-xl p-5">
                    <p className="text-xs text-[#57534E] mb-1.5">{kpi.label}</p>
                    <p className="font-display text-2xl font-bold text-[#1C1917] tabular-nums">{kpi.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#EAE5E2] rounded-xl p-6">
                  <h2 className="font-display text-base font-bold text-[#1C1917] mb-4">Sales by Payment Mode</h2>
                  {metrics.salesByPayment.length === 0 ? (
                    <div className="h-52 flex items-center justify-center text-sm text-[#57534E]">
                      Paid bills will appear in this chart automatically.
                    </div>
                  ) : (
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={metrics.salesByPayment}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EAE5E2" />
                          <XAxis dataKey="mode" tick={{ fontSize: 12, fill: '#57534E' }} />
                          <YAxis tick={{ fontSize: 12, fill: '#57534E' }} />
                          <Tooltip />
                          <Bar dataKey="amount" fill={brand} radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-[#EAE5E2] rounded-xl p-6">
                  <h2 className="font-display text-base font-bold text-[#1C1917] mb-4">Popular Food Items</h2>
                  {metrics.topItems.length === 0 ? (
                    <p className="text-sm text-[#57534E]">No order history yet.</p>
                  ) : (
                    <div className="divide-y divide-[#EAE5E2]">
                      {metrics.topItems.map((it) => (
                        <div key={it.name} className="py-2.5 flex items-center justify-between text-sm">
                          <span className="text-[#1C1917] font-medium truncate">{it.name}</span>
                          <span className="font-mono text-xs text-[#57534E] tabular-nums">{it.qty} sold</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'orders' && (
            <div className="bg-white border border-[#EAE5E2] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#EAE5E2] flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#1C1917]">All Orders ({orders.length})</h2>
                <button
                  onClick={() =>
                    exportRowsToCsv(
                      `${restaurant.name.replace(/\s+/g, '-')}-orders.csv`,
                      ['Order #', 'Table', 'Type', 'Status', 'Total', 'Date'],
                      orders.map((o) => [o.orderNumber, o.tableNumber || '-', o.orderType, o.status, o.grandTotal, formatDateShort(o.createdAt)])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#EAE5E2] rounded-lg text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#EAE5E2] bg-[#FAF8F6] text-[11px] font-semibold text-[#57534E]">
                      <th className="py-2.5 px-4">Order</th>
                      <th className="py-2.5 px-4">Table / Source</th>
                      <th className="py-2.5 px-4">Items</th>
                      <th className="py-2.5 px-4">Total</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE5E2]">
                    {orders.length === 0 ? (
                      <tr><td colSpan={6} className="py-10 text-center text-[#57534E] text-xs">No orders received yet.</td></tr>
                    ) : (
                      orders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-3 px-4 font-mono text-xs font-semibold">{o.orderNumber}</td>
                          <td className="py-3 px-4 text-xs">
                            {o.tableNumber ? `Table ${o.tableNumber}` : o.orderType.replace('_', ' ')}
                            <p className="text-[11px] text-[#57534E]">{formatTimeShort(o.createdAt)}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#57534E] max-w-xs truncate">
                            {o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs font-semibold tabular-nums">
                            {formatCurrency(o.grandTotal, currency)}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold capitalize">{o.status}</td>
                          <td className="py-3 px-4 text-right">
                            <select
                              value={o.status}
                              onChange={(e) =>
                                void updateOrderStatus(
                                  restaurant.restaurantId,
                                  o,
                                  e.target.value as Order['status'],
                                  userName
                                )
                              }
                              className="text-xs border border-[#EAE5E2] rounded-md px-2 py-1 bg-white"
                            >
                              {(['new', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled'] as const).map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'menu' && (
            <RestaurantMenuManager restaurant={restaurant} categories={categories} items={menuItems} />
          )}

          {tab === 'tables' && (
            <RestaurantTablesQR
              restaurant={restaurant}
              tables={tables}
              staff={staff}
              orders={orders}
              waiterCalls={waiterCalls}
              onPreviewMenu={(tbl) => onPreviewQRMenu(restaurant.restaurantId, tbl.id, tbl.qrToken)}
            />
          )}

          {tab === 'waiter' && (
            <WaiterPanel
              restaurant={restaurant}
              tables={tables}
              orders={orders}
              waiterCalls={waiterCalls}
              menuItems={menuItems}
              actorUid={userUid}
              actorName={userName}
              soundUnlocked={soundUnlocked}
              onUnlockSound={() => setSoundUnlocked(true)}
            />
          )}

          {tab === 'kitchen' && (
            <KitchenDisplay
              restaurant={restaurant}
              orders={orders}
              actorName={userName}
              soundUnlocked={soundUnlocked}
              onUnlockSound={() => setSoundUnlocked(true)}
            />
          )}

          {tab === 'pos' && (
            <RestaurantPOS
              restaurant={restaurant}
              tables={tables}
              menuItems={menuItems}
              orders={orders}
              bills={bills}
            />
          )}

          {tab === 'customers' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#EAE5E2] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[#1C1917]">Customers & Google Reviews</h2>
                  <p className="text-xs text-[#57534E]">Voluntarily provided guest profiles and review invitation URL.</p>
                </div>
                {safeUrl(restaurant.googleReviewUrl) && (
                  <a
                    href={safeUrl(restaurant.googleReviewUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#EAE5E2] rounded-lg"
                  >
                    Open Google Review Link
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <div className="bg-white border border-[#EAE5E2] rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#EAE5E2] bg-[#FAF8F6] text-[11px] font-semibold text-[#57534E]">
                      <th className="py-2.5 px-4">Guest Name</th>
                      <th className="py-2.5 px-4">Phone</th>
                      <th className="py-2.5 px-4">Orders</th>
                      <th className="py-2.5 px-4 text-right">Spent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE5E2]">
                    {customers.length === 0 ? (
                      <tr><td colSpan={4} className="py-8 text-center text-xs text-[#57534E]">Customer profiles appear here after POS billing.</td></tr>
                    ) : (
                      customers.map((c) => (
                        <tr key={c.id}>
                          <td className="py-3 px-4 font-medium">{c.name}</td>
                          <td className="py-3 px-4 text-xs text-[#57534E]">{c.phone || '—'}</td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">{c.totalOrders}</td>
                          <td className="py-3 px-4 font-mono text-xs text-right tabular-nums">{formatCurrency(c.totalSpent, currency)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'staff' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1C1917]">Staff & Role Access</h2>
                  <p className="text-xs text-[#57534E]">Add Manager, Waiter, Cashier, or Kitchen accounts using their Google email.</p>
                </div>
                <button
                  onClick={() => setShowAddStaff(true)}
                  style={{ backgroundColor: brand }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Staff
                </button>
              </div>
              <div className="bg-white border border-[#EAE5E2] rounded-xl divide-y divide-[#EAE5E2]">
                {staff.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#57534E]">No staff members added yet.</p>
                ) : (
                  staff.map((m) => (
                    <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm text-[#1C1917]">{m.name}</p>
                        <p className="text-xs text-[#57534E]">{m.email} · <span className="capitalize font-medium text-[#1C1917]">{m.role}</span></p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => void updateStaffStatus(restaurant.restaurantId, m, !m.active)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                            m.active ? 'border-[#166534] text-[#166534]' : 'border-[#EAE5E2] text-[#57534E]'
                          }`}
                        >
                          {m.active ? 'Active' : 'Inactive'}
                        </button>
                        <button
                          onClick={() => void removeStaffMember(restaurant.restaurantId, m)}
                          className="p-1.5 text-[#57534E] hover:text-[#9E1B22] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-[#1C1917]">Sales & Operations Reports</h2>
                <button
                  onClick={() =>
                    exportRowsToCsv(
                      `${restaurant.name.replace(/\s+/g, '-')}-sales-report.csv`,
                      ['Invoice', 'Date', 'Table', 'Payment Mode', 'Status', 'Subtotal', 'Tax', 'Total'],
                      bills.map((b) => [b.billNumber, formatDateShort(b.createdAt), b.tableNumber || '-', b.paymentMode, b.paymentStatus, b.subtotal, b.taxAmount, b.grandTotal])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-[#EAE5E2] rounded-lg text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export Excel / CSV
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border border-[#EAE5E2] rounded-xl p-5">
                  <p className="text-xs text-[#57534E]">Total Paid Sales</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1">{formatCurrency(metrics.totalSales, currency)}</p>
                </div>
                <div className="bg-white border border-[#EAE5E2] rounded-xl p-5">
                  <p className="text-xs text-[#57534E]">Completed Bills</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1">{bills.filter((b) => b.paymentStatus === 'paid').length}</p>
                </div>
                <div className="bg-white border border-[#EAE5E2] rounded-xl p-5">
                  <p className="text-xs text-[#57534E]">Cancelled Orders</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1">{orders.filter((o) => o.status === 'cancelled').length}</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="max-w-2xl bg-white border border-[#EAE5E2] rounded-xl p-6 space-y-5">
              <h2 className="font-display text-lg font-bold text-[#1C1917]">Branding, Payments & Voice Alert Settings</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Restaurant Name</label>
                  <input value={settingsDraft.name || ''} onChange={(e) => setSettingsDraft((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Logo Image URL</label>
                  <input value={settingsDraft.logoUrl || ''} onChange={(e) => setSettingsDraft((p) => ({ ...p, logoUrl: e.target.value }))} placeholder="https://..." className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Brand Theme Color</label>
                  <input type="color" value={settingsDraft.brandColor || '#9E1B22'} onChange={(e) => setSettingsDraft((p) => ({ ...p, brandColor: e.target.value }))} className="w-full h-10 border border-[#EAE5E2] rounded-lg p-1 bg-white cursor-pointer" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tax Rate (%)</label>
                  <input type="number" step="0.1" min={0} max={40} value={settingsDraft.taxRate ?? 5} onChange={(e) => setSettingsDraft((p) => ({ ...p, taxRate: Number(e.target.value) }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">UPI ID (for POS QR payments)</label>
                  <input value={settingsDraft.upiId || ''} onChange={(e) => setSettingsDraft((p) => ({ ...p, upiId: e.target.value }))} placeholder="merchant@upi" className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">GSTIN</label>
                  <input value={settingsDraft.gstin || ''} onChange={(e) => setSettingsDraft((p) => ({ ...p, gstin: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Google Review URL</label>
                <input value={settingsDraft.googleReviewUrl || ''} onChange={(e) => setSettingsDraft((p) => ({ ...p, googleReviewUrl: e.target.value }))} placeholder="https://g.page/r/..." className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
              </div>

              <div className="pt-4 border-t border-[#EAE5E2] space-y-3">
                <h3 className="font-display text-sm font-bold text-[#1C1917]">Voice-Based Waiter Call Settings</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <select value={settingsDraft.voiceGender || 'female'} onChange={(e) => setSettingsDraft((p) => ({ ...p, voiceGender: e.target.value as 'female' | 'male' }))} className="px-3 py-2 border border-[#EAE5E2] rounded-lg bg-white">
                    <option value="female">Female Voice</option>
                    <option value="male">Male Voice</option>
                  </select>
                  <div>
                    <label className="block text-[#57534E] mb-1">Repeat Interval (sec)</label>
                    <input type="number" min={4} max={30} value={settingsDraft.voiceRepeatSeconds ?? 6} onChange={(e) => setSettingsDraft((p) => ({ ...p, voiceRepeatSeconds: Number(e.target.value) }))} className="w-full px-3 py-1.5 border border-[#EAE5E2] rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-[#57534E] mb-1">Volume ({Math.round((settingsDraft.voiceVolume ?? 1) * 100)}%)</label>
                    <input type="range" min={0.2} max={1} step={0.1} value={settingsDraft.voiceVolume ?? 1} onChange={(e) => setSettingsDraft((p) => ({ ...p, voiceVolume: Number(e.target.value) }))} className="w-full accent-[#9E1B22]" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioEngine();
                    setSoundUnlocked(true);
                    speakWaiterCall('02', 'waiter', {
                      enabled: true,
                      volume: Number(settingsDraft.voiceVolume ?? 1),
                      gender: settingsDraft.voiceGender || 'female',
                      repeatSeconds: Number(settingsDraft.voiceRepeatSeconds ?? 6),
                    });
                  }}
                  className="px-3.5 py-2 text-xs font-medium border border-[#EAE5E2] rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Test Voice Announcement
                </button>
              </div>

              <button type="submit" style={{ backgroundColor: brand }} className="px-6 py-2.5 text-white text-sm font-semibold rounded-lg cursor-pointer">
                Save Branding & Settings
              </button>
            </form>
          )}
        </main>
      </div>

      {/* Notifications Drawer */}
      {showNotifPanel && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-sm bg-white border-l border-[#EAE5E2] shadow-xl flex flex-col">
          <div className="p-4 border-b border-[#EAE5E2] flex items-center justify-between">
            <h3 className="font-display font-bold text-sm">Notifications</h3>
            <button onClick={() => setShowNotifPanel(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-[#EAE5E2]">
            {notifications.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#57534E]">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => void updateDoc(doc(db, 'restaurants', restaurant.restaurantId, 'notifications', n.id), { read: true })}
                  className={`w-full text-left p-4 cursor-pointer ${n.read ? 'bg-white' : 'bg-[#FAF8F6]'}`}
                >
                  <p className="text-xs font-semibold text-[#1C1917]">{n.title}</p>
                  <p className="text-xs text-[#57534E] mt-0.5">{n.message}</p>
                  <p className="text-[10px] text-[#A8A29E] mt-1">{formatTimeShort(n.createdAt)}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Add Staff Modal */}
      {showAddStaff && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddStaff} className="bg-white border border-[#EAE5E2] rounded-xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Add Staff Member</h3>
              <button type="button" onClick={() => setShowAddStaff(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="Full Name" value={newStaff.name} onChange={(e) => setNewStaff((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input required type="email" placeholder="Google Email Address" value={newStaff.email} onChange={(e) => setNewStaff((p) => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input placeholder="Phone (optional)" value={newStaff.phone} onChange={(e) => setNewStaff((p) => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <select value={newStaff.role} onChange={(e) => setNewStaff((p) => ({ ...p, role: e.target.value as StaffRole }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white">
              <option value="manager">Manager</option>
              <option value="waiter">Waiter</option>
              <option value="cashier">Cashier</option>
              <option value="kitchen">Kitchen Staff</option>
            </select>
            <button type="submit" style={{ backgroundColor: brand }} className="w-full py-2.5 text-white text-sm font-semibold rounded-lg cursor-pointer">
              Invite Staff Account
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
