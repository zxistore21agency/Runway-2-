import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, Check, ShieldCheck, Store } from 'lucide-react';
import { SubscriptionPlan } from '../types';
import { createRestaurantTenant, formatCurrency, seedStarterRestaurantMenuAndTables } from '../services/dataService';
import { RunwayLogo } from './BrandMark';

interface AuthPortalProps {
  user: User | null;
  plans: SubscriptionPlan[];
  preselectedPlanId?: string;
  autoApprove: boolean;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRegistered: (restaurantId: string) => void;
  onBack: () => void;
  authError?: string;
}

const BRAND_SWATCHES = ['#9E1B22', '#7C2D12', '#1C1917', '#881337', '#92400E', '#14532D'];
const CATEGORIES = [
  'Fine Dining',
  'Casual Dining',
  'Cafe & Bakery',
  'Quick Service (QSR)',
  'Family Restaurant',
  'Cloud Kitchen',
  'Pizzeria',
  'Bar & Lounge',
];

export const AuthPortal: React.FC<AuthPortalProps> = ({
  user,
  plans,
  preselectedPlanId,
  autoApprove,
  onGoogleSignIn,
  onSignOut,
  onRegistered,
  onBack,
  authError,
}) => {
  const defaultPlan = plans.find((p) => p.id === preselectedPlanId) || plans.find((p) => p.isDefault) || plans[0];

  const [form, setForm] = useState({
    name: '',
    ownerName: user?.displayName || '',
    mobile: '',
    address: '',
    category: 'Casual Dining',
    gstin: '',
    logoUrl: '',
    brandColor: '#9E1B22',
    planId: defaultPlan?.id || 'plan_monthly',
    seedStarter: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');
    if (!form.name.trim() || !form.ownerName.trim() || !form.mobile.trim()) {
      setError('Please complete Restaurant Name, Owner Name, and Mobile Number.');
      return;
    }

    const plan = plans.find((p) => p.id === form.planId) || defaultPlan;
    setSubmitting(true);
    try {
      const rest = await createRestaurantTenant({
        name: form.name,
        ownerName: form.ownerName,
        ownerEmail: user.email || '',
        ownerUid: user.uid,
        mobile: form.mobile,
        address: form.address,
        category: form.category,
        gstin: form.gstin,
        logoUrl: form.logoUrl,
        brandColor: form.brandColor,
        planId: plan?.id || 'plan_monthly',
        planName: plan?.name || 'Monthly Plan',
        durationDays: plan?.durationDays || 30,
        autoApprove,
      });

      if (form.seedStarter && rest.accessEnabled) {
        await seedStarterRestaurantMenuAndTables(rest.restaurantId);
      }
      onRegistered(rest.restaurantId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F6] flex flex-col">
      <header className="bg-white border-b border-[#EAE5E2]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to RUNWAY 2
          </button>
          <div className="flex items-center gap-2">
            <RunwayLogo size={24} />
            <span className="font-display font-bold text-sm text-[#1C1917]">RUNWAY 2</span>
          </div>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        {!user ? (
          <div className="max-w-md w-full bg-white border border-[#EAE5E2] rounded-xl p-8 md:p-10">
            <div className="flex items-center gap-3 mb-6">
              <RunwayLogo size={36} />
              <div>
                <h1 className="font-display text-xl font-bold text-[#1C1917]">Sign in to RUNWAY 2</h1>
                <p className="text-xs text-[#57534E]">Powered by ZXISTORE21.IN</p>
              </div>
            </div>
            <p className="text-sm text-[#57534E] leading-relaxed mb-6">
              Continue with Google to access your white-label restaurant dashboard, join as an invited
              staff member, register a new restaurant, or open the private Super Admin panel.
            </p>
            {(authError || error) && (
              <div className="mb-5 p-3 rounded-lg bg-[#F9EFEF] border border-[#9E1B22]/20 text-xs text-[#9E1B22]">
                {authError || error}
              </div>
            )}
            <button
              onClick={() => void onGoogleSignIn()}
              className="w-full py-3 px-4 bg-[#9E1B22] text-white text-sm font-semibold rounded-lg hover:bg-[#7D151B] transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Continue with Google
            </button>
            <div className="mt-6 pt-5 border-t border-[#EAE5E2] text-xs text-[#57534E] space-y-1.5">
              <p>Each restaurant receives a separate tenant account with its own branding.</p>
              <p>Super Admin access is restricted exclusively to authorized platform owner accounts.</p>
            </div>
          </div>
        ) : (
          <div className="max-w-2xl w-full bg-white border border-[#EAE5E2] rounded-xl p-8">
            <div className="flex items-start justify-between gap-4 pb-6 mb-6 border-b border-[#EAE5E2]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#F9EFEF] text-[#9E1B22] flex items-center justify-center">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-[#1C1917]">Register Your Restaurant</h1>
                  <p className="text-xs text-[#57534E]">Signed in as {user.email}</p>
                </div>
              </div>
              <button
                onClick={() => void onSignOut()}
                className="text-xs font-medium text-[#57534E] hover:text-[#9E1B22] cursor-pointer"
              >
                Switch Account
              </button>
            </div>

            <form onSubmit={handleRegister} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Restaurant Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Saffron Bistro"
                    className="w-full px-3.5 py-2.5 border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Owner Name *</label>
                  <input
                    type="text"
                    required
                    value={form.ownerName}
                    onChange={(e) => setForm((p) => ({ ...p, ownerName: e.target.value }))}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={form.mobile}
                    onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
                    placeholder="+91 98000 00000"
                    className="w-full px-3.5 py-2.5 border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full px-3.5 py-2.5 border border-[#EAE5E2] rounded-lg text-sm bg-white focus:outline-none focus:border-[#9E1B22]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Restaurant Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Street, area, city"
                  className="w-full px-3.5 py-2.5 border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1.5">GSTIN (Optional)</label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
                    placeholder="27AABCU9603R1ZM"
                    className="w-full px-3.5 py-2.5 border border-[#EAE5E2] rounded-lg text-sm font-mono focus:outline-none focus:border-[#9E1B22]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Logo Image URL (Optional)</label>
                  <input
                    type="url"
                    value={form.logoUrl}
                    onChange={(e) => setForm((p) => ({ ...p, logoUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2.5 border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-2">White-Label Brand Color</label>
                <div className="flex items-center gap-2.5">
                  {BRAND_SWATCHES.map((swatch) => (
                    <button
                      type="button"
                      key={swatch}
                      onClick={() => setForm((p) => ({ ...p, brandColor: swatch }))}
                      style={{ backgroundColor: swatch }}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-transform ${
                        form.brandColor === swatch ? 'ring-2 ring-offset-2 ring-[#1C1917] scale-105' : ''
                      }`}
                      aria-label={`Select color ${swatch}`}
                    >
                      {form.brandColor === swatch && <Check className="w-4 h-4 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-2">Subscription Plan</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {plans.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, planId: plan.id }))}
                      className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        form.planId === plan.id
                          ? 'border-[#9E1B22] bg-[#F9EFEF]/50'
                          : 'border-[#EAE5E2] bg-white hover:border-[#9E1B22]/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#1C1917]">{plan.name}</span>
                        <span className="font-mono text-sm font-semibold text-[#9E1B22] tabular-nums">
                          {formatCurrency(plan.price, plan.currency)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#57534E] mt-1">{plan.durationDays} days</p>
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#1C1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.seedStarter}
                  onChange={(e) => setForm((p) => ({ ...p, seedStarter: e.target.checked }))}
                  className="accent-[#9E1B22] w-4 h-4"
                />
                Include 4 starter tables (with QR codes) and sample menu items to start faster
              </label>

              {error && (
                <div className="p-3 rounded-lg bg-[#F9EFEF] text-xs text-[#9E1B22]">{error}</div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-[#9E1B22] text-white text-sm font-semibold rounded-lg hover:bg-[#7D151B] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Creating Workspace...' : 'Create Restaurant Workspace'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
