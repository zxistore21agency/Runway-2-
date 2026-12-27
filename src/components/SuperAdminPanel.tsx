import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  BarChart3,
  Building2,
  CreditCard,
  Download,
  LogOut,
  MessageSquare,
  Plus,
  Power,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db, generateId, handleFirestoreError, OperationType } from '../firebase';
import {
  PlatformSettings,
  Restaurant,
  SubscriptionPayment,
  SubscriptionPlan,
  SupportInquiry,
} from '../types';
import {
  createRestaurantTenant,
  daysUntil,
  exportRowsToCsv,
  formatCurrency,
  formatDateShort,
  initializePlatformDefaults,
  recordSubscriptionPayment,
  seedStarterRestaurantMenuAndTables,
  toggleRestaurantGlobalAccess,
} from '../services/dataService';
import { RestaurantAvatar, RunwayLogo } from './BrandMark';
import { PWAInstallButton } from './PWAControls';

interface SuperAdminPanelProps {
  adminEmail: string;
  adminUid: string;
  onSignOut: () => void;
  onOpenRestaurantWorkspace?: (restaurantId: string) => void;
}

type AdminTab = 'overview' | 'restaurants' | 'plans' | 'payments' | 'inquiries' | 'settings';

export const SuperAdminPanel: React.FC<SuperAdminPanelProps> = ({
  adminEmail,
  adminUid,
  onSignOut,
  onOpenRestaurantWorkspace,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [inquiries, setInquiries] = useState<SupportInquiry[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>({
    autoApproveRestaurants: true,
    defaultPlanId: 'plan_monthly',
    reminderDays: [7, 3, 1],
    supportEmail: 'support@zxistore21.in',
    supportPhone: '+91 98000 21210',
    platformName: 'RUNWAY 2',
  });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended' | 'expired' | 'pending'>('all');
  const [notice, setNotice] = useState<string>('');
  const [showAddRest, setShowAddRest] = useState(false);
  const [showAddPlan, setShowAddPlan] = useState(false);
  const [renewTarget, setRenewTarget] = useState<Restaurant | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Restaurant | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const [newRest, setNewRest] = useState({
    name: '',
    ownerName: '',
    ownerEmail: '',
    mobile: '',
    address: '',
    category: 'Casual Dining',
    planId: 'plan_monthly',
    seedStarter: true,
  });

  const [newPlan, setNewPlan] = useState({
    name: '',
    code: '',
    durationDays: 30,
    price: 1999,
    maxTables: 40,
    maxStaff: 20,
    description: '',
    isDefault: false,
  });

  const [renewForm, setRenewForm] = useState({
    planId: 'plan_monthly',
    amount: 1499,
    paymentMode: 'upi',
    status: 'paid' as 'paid' | 'pending',
    reference: '',
    notes: '',
  });

  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, 'restaurants'), limit(100)),
      (snap) => setRestaurants(snap.docs.map((d) => ({ ...(d.data() as Restaurant), restaurantId: d.id }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'restaurants')
    );
    const u2 = onSnapshot(
      query(collection(db, 'subscription_plans'), limit(50)),
      (snap) =>
        setPlans(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPlan, 'id'>) }))
            .sort((a, b) => a.durationDays - b.durationDays)
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, 'subscription_plans')
    );
    const u3 = onSnapshot(
      query(collection(db, 'subscription_payments'), limit(150)),
      (snap) =>
        setPayments(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPayment, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, 'subscription_payments')
    );
    const u4 = onSnapshot(
      query(collection(db, 'support_inquiries'), limit(100)),
      (snap) =>
        setInquiries(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportInquiry, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, 'support_inquiries')
    );
    const u5 = onSnapshot(doc(db, 'platform_settings', 'global'), (snap) => {
      if (snap.exists()) setSettings(snap.data() as PlatformSettings);
    });
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3500);
  };

  const stats = useMemo(() => {
    const total = restaurants.length;
    const active = restaurants.filter((r) => r.accessEnabled && r.subscriptionStatus === 'active').length;
    const suspended = restaurants.filter((r) => !r.accessEnabled && r.subscriptionStatus === 'suspended').length;
    const expired = restaurants.filter(
      (r) => r.subscriptionStatus === 'expired' || (r.subscriptionExpiry && daysUntil(r.subscriptionExpiry) < 0)
    ).length;
    const pending = restaurants.filter((r) => r.subscriptionStatus === 'pending').length;
    const expiringSoon = restaurants.filter((r) => {
      const d = daysUntil(r.subscriptionExpiry);
      return r.subscriptionStatus === 'active' && d >= 0 && d <= 7;
    }).length;
    const totalRevenue = payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0);
    const pendingPayments = payments.filter((p) => p.status === 'pending').reduce((s, p) => s + p.amount, 0);
    return { total, active, suspended, expired, pending, expiringSoon, totalRevenue, pendingPayments };
  }, [restaurants, payments]);

  const revenueByPlan = useMemo(() => {
    const map = new Map<string, number>();
    payments
      .filter((p) => p.status === 'paid')
      .forEach((p) => {
        map.set(p.planName, (map.get(p.planName) || 0) + p.amount);
      });
    return Array.from(map.entries()).map(([plan, revenue]) => ({ plan, revenue }));
  }, [payments]);

  const filteredRestaurants = useMemo(() => {
    return restaurants.filter((r) => {
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.ownerName.toLowerCase().includes(q) ||
        r.ownerEmail.toLowerCase().includes(q) ||
        r.restaurantId.toLowerCase().includes(q);
      const isExp = r.subscriptionStatus === 'expired' || (r.subscriptionExpiry && daysUntil(r.subscriptionExpiry) < 0);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && r.accessEnabled && r.subscriptionStatus === 'active') ||
        (statusFilter === 'suspended' && !r.accessEnabled) ||
        (statusFilter === 'expired' && isExp) ||
        (statusFilter === 'pending' && r.subscriptionStatus === 'pending');
      return matchesQuery && matchesStatus;
    });
  }, [restaurants, search, statusFilter]);

  const handleToggleAccess = async (rest: Restaurant) => {
    const next = !rest.accessEnabled;
    await toggleRestaurantGlobalAccess(rest, next, next ? '' : 'Suspended by Super Admin');
    flash(`${rest.name} access switched ${next ? 'ON' : 'OFF'}. Data preserved safely.`);
  };

  const handleCreateRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    const plan = plans.find((p) => p.id === newRest.planId) || plans[0];
    const rest = await createRestaurantTenant({
      name: newRest.name,
      ownerName: newRest.ownerName,
      ownerEmail: newRest.ownerEmail,
      ownerUid: adminUid,
      mobile: newRest.mobile,
      address: newRest.address,
      category: newRest.category,
      planId: plan?.id || 'plan_monthly',
      planName: plan?.name || 'Monthly Plan',
      durationDays: plan?.durationDays || 30,
      autoApprove: true,
      isAdminCreated: true,
    });
    if (newRest.seedStarter) {
      await seedStarterRestaurantMenuAndTables(rest.restaurantId);
    }
    setShowAddRest(false);
    setNewRest({ name: '', ownerName: '', ownerEmail: '', mobile: '', address: '', category: 'Casual Dining', planId: 'plan_monthly', seedStarter: true });
    flash(`Created ${rest.name} (${rest.restaurantId}).`);
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = (newPlan.code || newPlan.name).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32);
    const id = `plan_${code || generateId('p')}`;
    await setDoc(doc(db, 'subscription_plans', id), {
      name: newPlan.name.trim(),
      code: code || id,
      durationDays: Number(newPlan.durationDays) || 30,
      price: Number(newPlan.price) || 0,
      currency: '₹',
      maxTables: Number(newPlan.maxTables) || 25,
      maxStaff: Number(newPlan.maxStaff) || 15,
      features: ['White-label branding', 'QR ordering & voice alerts', 'KDS & POS billing'],
      isDefault: newPlan.isDefault,
      active: true,
      description: newPlan.description.trim(),
      updatedAt: new Date().toISOString(),
    });
    setShowAddPlan(false);
    setNewPlan({ name: '', code: '', durationDays: 30, price: 1999, maxTables: 40, maxStaff: 20, description: '', isDefault: false });
    flash('Subscription plan saved.');
  };

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewTarget) return;
    const plan = plans.find((p) => p.id === renewForm.planId) || plans[0];
    const now = new Date();
    const end = new Date(now.getTime() + (plan?.durationDays || 30) * 86400000);
    await recordSubscriptionPayment(
      {
        restaurantId: renewTarget.restaurantId,
        restaurantName: renewTarget.name,
        planId: plan?.id || 'plan_monthly',
        planName: plan?.name || 'Monthly Plan',
        amount: Number(renewForm.amount) || 0,
        currency: '₹',
        status: renewForm.status,
        paymentMode: renewForm.paymentMode,
        reference: renewForm.reference,
        periodStart: now.toISOString(),
        periodEnd: end.toISOString(),
        notes: renewForm.notes,
      },
      renewForm.status === 'paid'
        ? {
            restaurant: renewTarget,
            newPlanId: plan?.id || 'plan_monthly',
            newPlanName: plan?.name || 'Monthly Plan',
            durationDays: plan?.durationDays || 30,
          }
        : undefined
    );
    setRenewTarget(null);
    flash(`Subscription ${renewForm.status === 'paid' ? 'renewed & activated' : 'logged as pending'} for ${renewTarget.name}.`);
  };

  const handleDeleteRestaurant = async () => {
    if (!deleteTarget || deleteConfirmText !== deleteTarget.name) return;
    await deleteDoc(doc(db, 'restaurants', deleteTarget.restaurantId));
    await deleteDoc(doc(db, 'restaurant_public', deleteTarget.restaurantId));
    setDeleteTarget(null);
    setDeleteConfirmText('');
    flash('Restaurant account permanently deleted.');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await setDoc(doc(db, 'platform_settings', 'global'), { ...settings, updatedAt: new Date().toISOString() }, { merge: true });
    flash('Platform settings updated.');
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'restaurants', label: 'Restaurants', icon: <Building2 className="w-4 h-4" /> },
    { id: 'plans', label: 'Plans', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'inquiries', label: 'Inquiries', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F6] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#EAE5E2] flex flex-col shrink-0">
        <div className="p-5 border-b border-[#EAE5E2] flex items-center justify-between lg:justify-start gap-2.5">
          <div className="flex items-center gap-2.5">
            <RunwayLogo size={30} />
            <div>
              <p className="font-display font-bold text-sm text-[#1C1917] leading-tight">RUNWAY 2</p>
              <p className="text-[11px] text-[#9E1B22] font-medium">Super Admin Console</p>
            </div>
          </div>
          <button
            onClick={onSignOut}
            className="lg:hidden p-2 text-[#57534E] hover:text-[#9E1B22] cursor-pointer"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex lg:flex-col overflow-x-auto lg:overflow-visible p-3 gap-1 flex-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-[#F9EFEF] text-[#9E1B22]'
                  : 'text-[#57534E] hover:bg-[#FAF8F6] hover:text-[#1C1917]'
              }`}
            >
              {item.icon}
              {item.label}
              {item.id === 'inquiries' && inquiries.filter((i) => i.status === 'open').length > 0 && (
                <span className="ml-auto text-[11px] font-mono text-[#9E1B22]">
                  {inquiries.filter((i) => i.status === 'open').length}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="hidden lg:block p-4 border-t border-[#EAE5E2] space-y-3">
          <div className="text-xs text-[#57534E] truncate">
            Owner · <span className="text-[#1C1917] font-medium">{adminEmail}</span>
          </div>
          <button
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 py-2 border border-[#EAE5E2] rounded-lg text-xs font-medium text-[#1C1917] hover:bg-[#FAF8F6] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[#EAE5E2] px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[#57534E]">ZXISTORE21.IN</span>
            <span className="text-[#EAE5E2]">/</span>
            <span className="font-semibold text-[#1C1917] capitalize">{tab}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            {plans.length === 0 && (
              <button
                onClick={async () => {
                  await initializePlatformDefaults();
                  flash('Default subscription plans & settings initialized.');
                }}
                className="px-3.5 py-2 text-xs font-medium bg-[#F9EFEF] text-[#9E1B22] rounded-lg hover:bg-[#F1DFDF] whitespace-nowrap cursor-pointer"
              >
                Initialize Plans
              </button>
            )}
            <button
              onClick={() => setShowAddRest(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#9E1B22] text-white rounded-lg hover:bg-[#7D151B] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Restaurant
            </button>
          </div>
        </header>

        {notice && (
          <div className="mx-6 mt-4 px-4 py-2.5 bg-[#1C1917] text-white text-xs rounded-lg flex items-center justify-between">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        <main className="p-6 max-w-7xl w-full mx-auto space-y-6">
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Restaurants', value: stats.total },
                  { label: 'Active Accounts', value: stats.active },
                  { label: 'Suspended (OFF)', value: stats.suspended },
                  { label: 'Expired / Pending', value: stats.expired + stats.pending },
                  { label: 'Expiring in 7 Days', value: stats.expiringSoon },
                  { label: 'Subscription Revenue', value: formatCurrency(stats.totalRevenue) },
                  { label: 'Pending Payments', value: formatCurrency(stats.pendingPayments) },
                  { label: 'Open Inquiries', value: inquiries.filter((i) => i.status === 'open').length },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-[#EAE5E2] rounded-xl p-5">
                    <p className="text-xs text-[#57534E] mb-1.5">{kpi.label}</p>
                    <p className="font-display text-2xl font-bold text-[#1C1917] tabular-nums">{kpi.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#EAE5E2] rounded-xl p-6">
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="font-display text-base font-bold text-[#1C1917]">Revenue by Plan</h2>
                    <span className="text-xs text-[#57534E]">Paid ledger entries</span>
                  </div>
                  {revenueByPlan.length === 0 ? (
                    <div className="h-56 flex items-center justify-center text-sm text-[#57534E]">
                      No paid subscription transactions recorded yet.
                    </div>
                  ) : (
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={revenueByPlan}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EAE5E2" />
                          <XAxis dataKey="plan" tick={{ fontSize: 12, fill: '#57534E' }} />
                          <YAxis tick={{ fontSize: 12, fill: '#57534E' }} />
                          <Tooltip />
                          <Bar dataKey="revenue" fill="#9E1B22" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-[#EAE5E2] rounded-xl p-6">
                  <h2 className="font-display text-base font-bold text-[#1C1917] mb-4">Quick Access Control</h2>
                  {restaurants.length === 0 ? (
                    <p className="text-sm text-[#57534E]">No restaurants registered yet. Click Add Restaurant to create one.</p>
                  ) : (
                    <div className="divide-y divide-[#EAE5E2]">
                      {restaurants.slice(0, 5).map((r) => (
                        <div key={r.restaurantId} className="py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <RestaurantAvatar name={r.name} logoUrl={r.logoUrl} brandColor={r.brandColor} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#1C1917] truncate">{r.name}</p>
                              <p className="text-[11px] text-[#57534E] truncate">
                                {r.subscriptionPlanName || 'Monthly'} · Exp {formatDateShort(r.subscriptionExpiry)}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => void handleToggleAccess(r)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                              r.accessEnabled
                                ? 'bg-[#166534] text-white hover:bg-[#14532D]'
                                : 'bg-[#9E1B22] text-white hover:bg-[#7D151B]'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            {r.accessEnabled ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'restaurants' && (
            <div className="bg-white border border-[#EAE5E2] rounded-xl overflow-hidden">
              <div className="p-5 border-b border-[#EAE5E2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#57534E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search restaurant, owner, email, ID..."
                    className="w-full pl-9 pr-3 py-2 border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                  />
                </div>
                <div className="flex items-center gap-1 bg-[#FAF8F6] p-1 rounded-lg overflow-x-auto">
                  {(['all', 'active', 'suspended', 'expired', 'pending'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatusFilter(s)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                        statusFilter === s ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EAE5E2] text-[11px] font-semibold text-[#57534E] bg-[#FAF8F6]">
                      <th className="py-3 px-4">Restaurant</th>
                      <th className="py-3 px-4">Owner</th>
                      <th className="py-3 px-4">Plan & Expiry</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Access Switch</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE5E2] text-sm">
                    {filteredRestaurants.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#57534E]">
                          No matching restaurants found.
                        </td>
                      </tr>
                    ) : (
                      filteredRestaurants.map((r) => {
                        const rem = daysUntil(r.subscriptionExpiry);
                        return (
                          <tr key={r.restaurantId} className="hover:bg-[#FAF8F6]/60">
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3">
                                <RestaurantAvatar name={r.name} logoUrl={r.logoUrl} brandColor={r.brandColor} size="sm" />
                                <div>
                                  <p className="font-semibold text-[#1C1917]">{r.name}</p>
                                  <p className="font-mono text-[11px] text-[#57534E]">{r.restaurantId}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs">
                              <p className="font-medium text-[#1C1917]">{r.ownerName}</p>
                              <p className="text-[#57534E]">{r.ownerEmail}</p>
                            </td>
                            <td className="py-3.5 px-4 text-xs tabular-nums">
                              <p className="font-medium text-[#1C1917]">{r.subscriptionPlanName || 'Monthly'}</p>
                              <p className={rem <= 7 ? 'text-[#9E1B22] font-medium' : 'text-[#57534E]'}>
                                {formatDateShort(r.subscriptionExpiry)} ({rem >= 0 ? `${rem}d left` : 'Expired'})
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-xs font-medium capitalize text-[#1C1917]">
                              {r.accessEnabled ? r.subscriptionStatus : 'Suspended'}
                            </td>
                            <td className="py-3.5 px-4">
                              <button
                                onClick={() => void handleToggleAccess(r)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                  r.accessEnabled
                                    ? 'bg-[#166534] text-white hover:bg-[#14532D]'
                                    : 'bg-[#9E1B22] text-white hover:bg-[#7D151B]'
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
                                {r.accessEnabled ? 'ON' : 'OFF'}
                              </button>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                {onOpenRestaurantWorkspace && r.accessEnabled && (
                                  <button
                                    onClick={() => onOpenRestaurantWorkspace(r.restaurantId)}
                                    className="px-2.5 py-1.5 text-xs font-medium border border-[#EAE5E2] rounded-lg hover:border-[#9E1B22]/40 cursor-pointer"
                                  >
                                    Manage
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    setRenewTarget(r);
                                    const plan = plans.find((p) => p.id === r.subscriptionPlanId) || plans[0];
                                    setRenewForm({
                                      planId: plan?.id || 'plan_monthly',
                                      amount: plan?.price || 1499,
                                      paymentMode: 'upi',
                                      status: 'paid',
                                      reference: '',
                                      notes: '',
                                    });
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-medium bg-[#F9EFEF] text-[#9E1B22] rounded-lg hover:bg-[#F1DFDF] cursor-pointer"
                                >
                                  Renew
                                </button>
                                <button
                                  onClick={() => {
                                    setDeleteTarget(r);
                                    setDeleteConfirmText('');
                                  }}
                                  className="p-1.5 text-[#57534E] hover:text-[#9E1B22] cursor-pointer"
                                  aria-label={`Delete ${r.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'plans' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#1C1917]">Subscription Plans</h2>
                <button
                  onClick={() => setShowAddPlan(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#9E1B22] text-white text-xs font-semibold rounded-lg hover:bg-[#7D151B] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Plan
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {plans.map((p) => (
                  <div key={p.id} className="bg-white border border-[#EAE5E2] rounded-xl p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="font-display font-bold text-[#1C1917]">{p.name}</h3>
                        {p.isDefault && <span className="text-[11px] font-semibold text-[#9E1B22]">Default</span>}
                      </div>
                      <p className="font-display text-2xl font-bold text-[#1C1917] tabular-nums mb-1">
                        {formatCurrency(p.price, p.currency)}
                      </p>
                      <p className="text-xs text-[#57534E] mb-3">
                        {p.durationDays} days · {p.maxTables ?? 50} tables · {p.maxStaff ?? 25} staff
                      </p>
                      <p className="text-xs text-[#57534E] leading-relaxed">{p.description}</p>
                    </div>
                    <div className="pt-4 mt-4 border-t border-[#EAE5E2] flex items-center justify-between text-xs">
                      <span className={p.active ? 'text-[#166534] font-medium' : 'text-[#57534E]'}>
                        {p.active ? 'Active' : 'Hidden'}
                      </span>
                      <button
                        onClick={async () => {
                          await updateDoc(doc(db, 'subscription_plans', p.id), { active: !p.active });
                          flash(`${p.name} ${!p.active ? 'enabled' : 'disabled'}.`);
                        }}
                        className="text-[#9E1B22] font-medium cursor-pointer"
                      >
                        {p.active ? 'Hide' : 'Enable'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="bg-white border border-[#EAE5E2] rounded-xl overflow-hidden">
              <div className="p-5 border-b border-[#EAE5E2] flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#1C1917]">Subscription Payment Ledger</h2>
                <button
                  onClick={() =>
                    exportRowsToCsv(
                      'runway2-subscription-payments.csv',
                      ['Date', 'Restaurant', 'Plan', 'Amount', 'Status', 'Mode', 'Reference'],
                      payments.map((p) => [
                        formatDateShort(p.createdAt),
                        p.restaurantName,
                        p.planName,
                        p.amount,
                        p.status,
                        p.paymentMode || '',
                        p.reference || '',
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#EAE5E2] rounded-lg text-xs font-medium hover:bg-[#FAF8F6] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EAE5E2] text-[11px] font-semibold text-[#57534E] bg-[#FAF8F6]">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Restaurant</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Mode / Ref</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE5E2] text-sm">
                    {payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#57534E]">
                          No subscription payments logged yet.
                        </td>
                      </tr>
                    ) : (
                      payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 text-xs tabular-nums">{formatDateShort(p.createdAt)}</td>
                          <td className="py-3 px-4 font-medium text-[#1C1917]">{p.restaurantName}</td>
                          <td className="py-3 px-4 text-xs text-[#57534E]">{p.planName}</td>
                          <td className="py-3 px-4 font-mono tabular-nums font-semibold">
                            {formatCurrency(p.amount, p.currency || '₹')}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#57534E]">
                            {(p.paymentMode || '—').toUpperCase()} {p.reference ? `· ${p.reference}` : ''}
                          </td>
                          <td className={`py-3 px-4 text-xs font-semibold capitalize ${p.status === 'paid' ? 'text-[#166534]' : 'text-[#9E1B22]'}`}>
                            {p.status}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'inquiries' && (
            <div className="bg-white border border-[#EAE5E2] rounded-xl divide-y divide-[#EAE5E2]">
              {inquiries.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#57534E]">No contact or demo inquiries yet.</p>
              ) : (
                inquiries.map((inq) => (
                  <div key={inq.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-sm text-[#1C1917]">
                        {inq.name} {inq.restaurantName ? `· ${inq.restaurantName}` : ''}
                      </p>
                      <p className="text-xs text-[#57534E] mt-0.5">
                        {inq.email} {inq.phone ? `· ${inq.phone}` : ''} · {formatDateShort(inq.createdAt)}
                      </p>
                      <p className="text-sm text-[#1C1917] mt-2">{inq.message}</p>
                    </div>
                    <button
                      onClick={async () => {
                        await updateDoc(doc(db, 'support_inquiries', inq.id), {
                          status: inq.status === 'open' ? 'resolved' : 'open',
                        });
                      }}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer shrink-0 ${
                        inq.status === 'open'
                          ? 'bg-[#9E1B22] text-white'
                          : 'bg-[#FAF8F6] text-[#57534E] border border-[#EAE5E2]'
                      }`}
                    >
                      {inq.status === 'open' ? 'Mark Resolved' : 'Resolved'}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="max-w-xl bg-white border border-[#EAE5E2] rounded-xl p-6 space-y-5">
              <h2 className="font-display text-base font-bold text-[#1C1917]">Platform Policy Settings</h2>
              <label className="flex items-center justify-between gap-4 py-2 border-b border-[#EAE5E2] cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-[#1C1917]">Auto-Approve New Registrations</p>
                  <p className="text-xs text-[#57534E]">When off, new restaurants start as Pending until you switch them ON.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoApproveRestaurants}
                  onChange={(e) => setSettings((p) => ({ ...p, autoApproveRestaurants: e.target.checked }))}
                  className="accent-[#9E1B22] w-4 h-4"
                />
              </label>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Default Registration Plan</label>
                <select
                  value={settings.defaultPlanId}
                  onChange={(e) => setSettings((p) => ({ ...p, defaultPlanId: e.target.value }))}
                  className="w-full px-3.5 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.durationDays} days)</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Support Email</label>
                <input
                  type="email"
                  value={settings.supportEmail}
                  onChange={(e) => setSettings((p) => ({ ...p, supportEmail: e.target.value }))}
                  className="w-full px-3.5 py-2 border border-[#EAE5E2] rounded-lg text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#9E1B22] text-white text-sm font-semibold rounded-lg hover:bg-[#7D151B] cursor-pointer"
              >
                Save Settings
              </button>
            </form>
          )}
        </main>
      </div>

      {/* Add Restaurant Modal */}
      {showAddRest && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateRestaurant} className="bg-white border border-[#EAE5E2] rounded-xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Add Restaurant Manually</h3>
              <button type="button" onClick={() => setShowAddRest(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="Restaurant Name" value={newRest.name} onChange={(e) => setNewRest((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input required placeholder="Owner Name" value={newRest.ownerName} onChange={(e) => setNewRest((p) => ({ ...p, ownerName: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input required type="email" placeholder="Owner Email" value={newRest.ownerEmail} onChange={(e) => setNewRest((p) => ({ ...p, ownerEmail: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input required placeholder="Mobile Number" value={newRest.mobile} onChange={(e) => setNewRest((p) => ({ ...p, mobile: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <select value={newRest.planId} onChange={(e) => setNewRest((p) => ({ ...p, planId: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white">
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name} — {formatCurrency(p.price)}</option>)}
            </select>
            <label className="flex items-center gap-2 text-xs text-[#1C1917]">
              <input type="checkbox" checked={newRest.seedStarter} onChange={(e) => setNewRest((p) => ({ ...p, seedStarter: e.target.checked }))} className="accent-[#9E1B22]" />
              Seed starter menu & 4 QR tables
            </label>
            <button type="submit" className="w-full py-2.5 bg-[#9E1B22] text-white text-sm font-semibold rounded-lg hover:bg-[#7D151B] cursor-pointer">
              Create Tenant Account
            </button>
          </form>
        </div>
      )}

      {/* Add Plan Modal */}
      {showAddPlan && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreatePlan} className="bg-white border border-[#EAE5E2] rounded-xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Create Subscription Plan</h3>
              <button type="button" onClick={() => setShowAddPlan(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="Plan Name (e.g. Custom Enterprise)" value={newPlan.name} onChange={(e) => setNewPlan((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <input required type="number" min={1} placeholder="Duration (days)" value={newPlan.durationDays} onChange={(e) => setNewPlan((p) => ({ ...p, durationDays: Number(e.target.value) }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
              <input required type="number" min={0} placeholder="Price (INR)" value={newPlan.price} onChange={(e) => setNewPlan((p) => ({ ...p, price: Number(e.target.value) }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            </div>
            <textarea rows={2} placeholder="Description" value={newPlan.description} onChange={(e) => setNewPlan((p) => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <button type="submit" className="w-full py-2.5 bg-[#9E1B22] text-white text-sm font-semibold rounded-lg hover:bg-[#7D151B] cursor-pointer">
              Save Plan
            </button>
          </form>
        </div>
      )}

      {/* Renew Subscription Modal */}
      {renewTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleRenewSubmit} className="bg-white border border-[#EAE5E2] rounded-xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Renew: {renewTarget.name}</h3>
              <button type="button" onClick={() => setRenewTarget(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <select
              value={renewForm.planId}
              onChange={(e) => {
                const pl = plans.find((x) => x.id === e.target.value);
                setRenewForm((p) => ({ ...p, planId: e.target.value, amount: pl?.price ?? p.amount }));
              }}
              className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white"
            >
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.durationDays} days)</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input required type="number" min={0} value={renewForm.amount} onChange={(e) => setRenewForm((p) => ({ ...p, amount: Number(e.target.value) }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
              <select value={renewForm.status} onChange={(e) => setRenewForm((p) => ({ ...p, status: e.target.value as 'paid' | 'pending' }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white">
                <option value="paid">Paid (Activate Now)</option>
                <option value="pending">Pending Payment</option>
              </select>
            </div>
            <input placeholder="Payment Reference / UTR" value={renewForm.reference} onChange={(e) => setRenewForm((p) => ({ ...p, reference: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <button type="submit" className="w-full py-2.5 bg-[#9E1B22] text-white text-sm font-semibold rounded-lg hover:bg-[#7D151B] cursor-pointer">
              Record Subscription Entry
            </button>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE5E2] rounded-xl p-6 max-w-md w-full space-y-4">
            <h3 className="font-display font-bold text-lg text-[#9E1B22]">Permanently Delete Account</h3>
            <p className="text-sm text-[#57534E]">
              To delete <strong>{deleteTarget.name}</strong>, type its exact name below. Prefer switching access OFF if you want to preserve business records.
            </p>
            <input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={deleteTarget.name}
              className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm"
            />
            <div className="flex items-center justify-end gap-3">
              <button onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-xs font-medium border border-[#EAE5E2] rounded-lg cursor-pointer">Cancel</button>
              <button
                disabled={deleteConfirmText !== deleteTarget.name}
                onClick={() => void handleDeleteRestaurant()}
                className="px-4 py-2 text-xs font-semibold bg-[#9E1B22] text-white rounded-lg disabled:opacity-40 cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
