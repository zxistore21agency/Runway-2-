import React from 'react';
import { ShieldOff, LogOut, RefreshCw } from 'lucide-react';
import { safeUrl } from '../services/dataService';

export const RunwayLogo: React.FC<{ size?: number; inverted?: boolean }> = ({ size = 28, inverted = false }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true" className="shrink-0">
    <rect width="100" height="100" rx="22" fill={inverted ? '#FFFFFF' : '#9E1B22'} />
    <path
      d="M24 26h26c8.8 0 16 6.7 16 15s-7.2 15-16 15H36v18H24V26zm12 11v8h13c2.8 0 5-1.8 5-4s-2.2-4-5-4H36z"
      fill={inverted ? '#9E1B22' : '#FFFFFF'}
    />
    <path d="M46 54l16 20H48L35 56h11z" fill={inverted ? '#9E1B22' : '#FFFFFF'} />
    <rect x="68" y="26" width="12" height="10" rx="2" fill="#B08D57" />
    <rect x="68" y="46" width="12" height="10" rx="2" fill="#B08D57" />
    <rect x="68" y="64" width="12" height="10" rx="2" fill="#B08D57" />
  </svg>
);

export const RestaurantAvatar: React.FC<{
  name: string;
  logoUrl?: string;
  brandColor?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ name, logoUrl, brandColor = '#9E1B22', size = 'md' }) => {
  const validLogo = safeUrl(logoUrl);
  const dim = size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-14 h-14 text-xl' : 'w-10 h-10 text-sm';
  const initials = (name || 'R')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  if (validLogo) {
    return (
      <img
        src={validLogo}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${dim} rounded-lg object-cover border border-[#EAE5E2] bg-white shrink-0`}
      />
    );
  }
  return (
    <div
      style={{ backgroundColor: brandColor }}
      className={`${dim} rounded-lg text-white font-display font-bold flex items-center justify-center shrink-0`}
    >
      {initials || 'R'}
    </div>
  );
};

export const SuspendedScreen: React.FC<{
  restaurantName: string;
  status: string;
  reason?: string;
  onSignOut: () => void;
  onRefresh: () => void;
}> = ({ restaurantName, status, reason, onSignOut, onRefresh }) => {
  const isExpired = status === 'expired';
  const isPending = status === 'pending';

  return (
    <div className="min-h-screen bg-[#FAF8F6] flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-[#EAE5E2] rounded-xl p-8 md:p-10 text-center">
        <div className="w-14 h-14 rounded-full bg-[#F9EFEF] text-[#9E1B22] flex items-center justify-center mx-auto mb-5">
          <ShieldOff className="w-7 h-7" />
        </div>
        <p className="text-xs font-medium text-[#9E1B22] mb-2">
          {isPending ? 'Approval Pending' : isExpired ? 'Subscription Expired' : 'Account Suspended'}
        </p>
        <h1 className="text-2xl font-bold text-[#1C1917] mb-3">{restaurantName}</h1>
        <p className="text-sm text-[#57534E] leading-relaxed mb-6">
          {isPending
            ? 'Your restaurant workspace has been registered and is awaiting platform owner activation. All setup details are safely preserved.'
            : isExpired
            ? 'Your active subscription period has ended. All menu items, orders, bills, tables, and customer records are safely stored. Renew your subscription to immediately restore full access.'
            : 'Access to this restaurant workspace is currently turned off by the platform administrator. All business records, menus, orders, and bills remain safely preserved.'}
        </p>
        {reason ? (
          <div className="bg-[#FAF8F6] border border-[#EAE5E2] rounded-lg px-4 py-3 text-sm text-[#1C1917] mb-6 text-left">
            <span className="font-medium text-[#57534E]">Note: </span>
            {reason}
          </div>
        ) : null}
        <p className="text-xs text-[#57534E] mb-6">
          Contact support at <span className="font-medium text-[#1C1917]">support@zxistore21.in</span> to renew or reactivate this account.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#9E1B22] text-white text-sm font-medium rounded-lg hover:bg-[#7D151B] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Check Status
          </button>
          <button
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#EAE5E2] text-[#1C1917] text-sm font-medium rounded-lg hover:bg-[#FAF8F6] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
