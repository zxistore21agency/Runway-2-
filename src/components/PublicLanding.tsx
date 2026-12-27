import React, { useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Check,
  ChevronDown,
  ChefHat,
  CreditCard,
  LayoutDashboard,
  QrCode,
  ShieldCheck,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db, generateId } from '../firebase';
import { SubscriptionPlan } from '../types';
import { formatCurrency } from '../services/dataService';
import { speakWaiterCall, unlockAudioEngine } from '../services/voiceAlert';
import { RunwayLogo } from './BrandMark';
import { PWAInstallButton } from './PWAControls';

interface PublicLandingProps {
  plans: SubscriptionPlan[];
  onGetStarted: (planId?: string) => void;
  onOpenLogin: () => void;
}

const FAQS = [
  {
    q: 'Does each restaurant receive its own white-label dashboard?',
    a: 'Yes. Once a restaurant registers and signs in, the entire dashboard, waiter panel, kitchen display, POS receipts, and customer QR menu display that restaurant’s own name, logo, and brand color. RUNWAY 2 branding stays strictly on the public website and login portal.',
  },
  {
    q: 'How does the voice-based Call Waiter alert work?',
    a: 'When a guest taps Call Waiter from their table QR menu, a live real-time event reaches all active waiter and manager devices. Devices play a crisp chime followed by a spoken announcement such as "TABLE NUMBER ZERO ONE! WAITER CALL! WAITER CALL!" and repeat until a staff member accepts the call. Staff tap Enable Sound once per shift due to browser audio policies.',
  },
  {
    q: 'What happens if a restaurant subscription expires or is switched off?',
    a: 'When the platform owner switches a restaurant OFF or its subscription expires, database security rules immediately block owner, staff, and QR menu access. No restaurant data is ever deleted or modified. Switching access back ON or renewing the plan restores the entire workspace immediately.',
  },
  {
    q: 'Can customers order from the table QR code without creating an account?',
    a: 'Yes. Each table gets a unique printable QR code tied to a secure unguessable token. Guests scan, browse the live menu with variants and add-ons, place orders, track status in real time, call a waiter, request a bill, and open the restaurant’s Google Review page without mandatory signup.',
  },
  {
    q: 'Does RUNWAY 2 verify UPI or card payments securely?',
    a: 'Cash, UPI QR, Card, and split bills are tracked with explicit payment statuses (Unpaid, Partially Paid, Paid, Refunded). Staff record and verify reference numbers before marking UPI payments Paid rather than trusting a guest button click.',
  },
];

export const PublicLanding: React.FC<PublicLandingProps> = ({
  plans,
  onGetStarted,
  onOpenLogin,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [voiceDemoPlayed, setVoiceDemoPlayed] = useState(false);
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    restaurantName: '',
    message: '',
  });
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [contactError, setContactError] = useState('');

  const handleVoiceDemo = () => {
    unlockAudioEngine();
    speakWaiterCall('01', 'waiter', {
      enabled: true,
      volume: 1,
      gender: 'female',
      repeatSeconds: 6,
    });
    setVoiceDemoPlayed(true);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError('');
    if (!contactForm.name.trim() || !contactForm.email.includes('@') || contactForm.message.trim().length < 5) {
      setContactError('Please enter your name, a valid email address, and a brief message.');
      return;
    }
    setContactStatus('sending');
    try {
      const id = generateId('inq');
      await setDoc(doc(db, 'support_inquiries', id), {
        name: contactForm.name.trim().slice(0, 120),
        email: contactForm.email.trim().toLowerCase().slice(0, 160),
        phone: contactForm.phone.trim().slice(0, 32),
        restaurantName: contactForm.restaurantName.trim().slice(0, 120),
        message: contactForm.message.trim().slice(0, 1000),
        status: 'open',
        createdAt: new Date().toISOString(),
      });
      setContactStatus('sent');
      setContactForm({ name: '', email: '', phone: '', restaurantName: '', message: '' });
    } catch {
      setContactStatus('error');
      setContactError('Could not submit your inquiry right now. Please email support@zxistore21.in.');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F6] text-[#1C1917]">
      {/* Top Bar — 3-zone contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#EAE5E2]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <RunwayLogo size={28} />
            <span className="font-display text-lg font-extrabold tracking-tight text-[#1C1917]">
              RUNWAY 2
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]">
            <a href="#capabilities" className="hover:text-[#9E1B22] transition-colors whitespace-nowrap shrink-0">
              Platform
            </a>
            <a href="#qr-ordering" className="hover:text-[#9E1B22] transition-colors whitespace-nowrap shrink-0">
              QR Ordering
            </a>
            <a href="#pricing" className="hover:text-[#9E1B22] transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[#9E1B22] transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
            <a href="#contact" className="hover:text-[#9E1B22] transition-colors whitespace-nowrap shrink-0">
              Support
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton variant="light" />
            <button
              onClick={onOpenLogin}
              className="px-4 py-2 text-sm font-medium text-white bg-[#9E1B22] rounded-lg hover:bg-[#7D151B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#9E1B22] mb-4">
                Multi-Restaurant White-Label Software · By ZXISTORE21.IN
              </p>
              <h1
                className="font-display font-bold text-[#1C1917] tracking-tight leading-[1.08] mb-5"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
              >
                One platform to run every restaurant under its own brand.
              </h1>
              <p className="text-base text-[#57534E] leading-relaxed max-w-xl mb-8">
                RUNWAY 2 gives restaurants independent software for QR table ordering, loud voice-based
                waiter call alerts, live Kitchen Display screens, POS billing, staff roles, and sales
                reports—managed centrally by your private Super Admin panel.
              </p>
              <div className="flex flex-wrap items-center gap-3.5">
                <button
                  onClick={() => onGetStarted()}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#9E1B22] text-white text-sm font-semibold rounded-lg hover:bg-[#7D151B] transition-colors cursor-pointer"
                >
                  Register Restaurant
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={handleVoiceDemo}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-white border border-[#EAE5E2] text-[#1C1917] text-sm font-medium rounded-lg hover:border-[#9E1B22]/40 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-[#9E1B22]" />
                  {voiceDemoPlayed ? 'Replay Voice Call Alert' : 'Hear Waiter Voice Alert'}
                </button>
              </div>
              {voiceDemoPlayed && (
                <p className="mt-3 text-xs text-[#57534E]">
                  Played sample announcement: “TABLE NUMBER ZERO ONE! WAITER CALL! WAITER CALL!”
                </p>
              )}
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[320px] lg:min-h-[420px] rounded-xl overflow-hidden border border-[#EAE5E2] bg-[#1C1917]">
                <img
                  src="/src/assets/images/hero_restaurant_dining_1798354105774.jpg"
                  alt="Upscale fine-dining restaurant floor powered by modern POS software"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex flex-col justify-end p-6 md:p-8">
                  <p className="text-xs font-medium text-[#E7D4B5] mb-1">White-Label Hospitality Suite</p>
                  <p className="text-white font-display text-lg font-semibold max-w-md">
                    Every outlet operates independently with its own logo, QR menus, staff logins, and live floor sync.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column outcome strip */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#EAE5E2] border border-[#EAE5E2] rounded-xl overflow-hidden">
            {[
              { value: '100%', label: 'White-label tenant dashboards' },
              { value: 'Real-Time', label: 'Voice waiter & KDS alerts' },
              { value: '4 Roles', label: 'Owner, Manager, Waiter, Kitchen' },
              { value: '1 Switch', label: 'Instant Super Admin access control' },
            ].map((stat) => (
              <div key={stat.label} className="bg-white px-6 py-5">
                <p className="font-display text-xl font-bold text-[#9E1B22] tabular-nums">{stat.value}</p>
                <p className="text-xs text-[#57534E] mt-1">{stat.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Core Capabilities Bento Grid */}
        <section id="capabilities" className="max-w-7xl mx-auto px-6 py-16 border-t border-[#EAE5E2]">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-medium text-[#9E1B22] mb-2">Core Platform Modules</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#1C1917]">
              Built for busy dining floors, kitchens, and SaaS operators.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Marquee Card: Voice Alert */}
            <div className="md:col-span-2 bg-white border border-[#EAE5E2] rounded-xl p-8 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-lg bg-[#F9EFEF] text-[#9E1B22] flex items-center justify-center mb-5">
                  <BellRing className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-bold text-[#1C1917] mb-2">
                  01. Voice-Based Call Waiter System
                </h3>
                <p className="text-sm text-[#57534E] leading-relaxed max-w-2xl">
                  When a table taps Call Waiter, Bill Request, or Water, every active staff device sounds an
                  unmistakable chime and speaks the exact table number repeatedly until a waiter accepts it.
                  Multiple simultaneous calls queue cleanly with duplicate-accept prevention.
                </p>
              </div>
              <div className="mt-6 pt-5 border-t border-[#EAE5E2] flex flex-wrap items-center justify-between gap-4">
                <span className="font-mono text-xs text-[#57534E]">
                  “TABLE NUMBER ZERO TWO! WAITER CALL! WAITER CALL!”
                </span>
                <button
                  onClick={handleVoiceDemo}
                  className="text-xs font-semibold text-[#9E1B22] hover:text-[#7D151B] cursor-pointer"
                >
                  Test Announcement
                </button>
              </div>
            </div>

            {/* White Label */}
            <div className="bg-white border border-[#EAE5E2] rounded-xl p-8">
              <div className="w-10 h-10 rounded-lg bg-[#F9EFEF] text-[#9E1B22] flex items-center justify-center mb-5">
                <LayoutDashboard className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#1C1917] mb-2">
                02. True White-Label Isolation
              </h3>
              <p className="text-sm text-[#57534E] leading-relaxed">
                Each restaurant sees only its own logo, brand color, menu, tables, and transactions.
                Strict database rules enforce tenant isolation with zero cross-account visibility.
              </p>
            </div>

            {/* KDS */}
            <div className="bg-white border border-[#EAE5E2] rounded-xl p-8">
              <div className="w-10 h-10 rounded-lg bg-[#F9EFEF] text-[#9E1B22] flex items-center justify-center mb-5">
                <ChefHat className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#1C1917] mb-2">
                03. Kitchen Display System
              </h3>
              <p className="text-sm text-[#57534E] leading-relaxed">
                Live columns for New, Preparing, Ready, and Completed orders with variants, add-ons,
                prep notes, audio notifications, and instant waiter handoff updates.
              </p>
            </div>

            {/* POS & Billing */}
            <div className="bg-white border border-[#EAE5E2] rounded-xl p-8">
              <div className="w-10 h-10 rounded-lg bg-[#F9EFEF] text-[#9E1B22] flex items-center justify-center mb-5">
                <CreditCard className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#1C1917] mb-2">
                04. POS, Taxes & Split Bills
              </h3>
              <p className="text-sm text-[#57534E] leading-relaxed">
                Generate GST-ready receipts, split bills across guests, accept Cash, Card, or UPI QR
                payments with reference verification, and print clean thermal-ready invoices.
              </p>
            </div>

            {/* Super Admin Control */}
            <div className="bg-white border border-[#EAE5E2] rounded-xl p-8">
              <div className="w-10 h-10 rounded-lg bg-[#F9EFEF] text-[#9E1B22] flex items-center justify-center mb-5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#1C1917] mb-2">
                05. Private Super Admin Switch
              </h3>
              <p className="text-sm text-[#57534E] leading-relaxed">
                Toggle any restaurant ON or OFF instantly. Suspended restaurants lose access
                immediately while every order, menu item, and bill stays safely stored for renewal.
              </p>
            </div>
          </div>
        </section>

        {/* QR Ordering Showcase */}
        <section id="qr-ordering" className="bg-white border-y border-[#EAE5E2]">
          <div className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6">
              <div className="rounded-xl overflow-hidden border border-[#EAE5E2] aspect-[4/3]">
                <img
                  src="/src/assets/images/showcase_qr_table_1798354106452.jpg"
                  alt="Ceramic table tent displaying a restaurant QR ordering code"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-6">
              <p className="text-xs font-medium text-[#9E1B22] mb-2">Contactless Table Ordering</p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#1C1917] mb-4">
                Secure table QR codes connected straight to the kitchen.
              </h2>
              <p className="text-sm text-[#57534E] leading-relaxed mb-6">
                Every dining table gets a downloadable, printable QR code tied to a validated security
                token. Customers browse food photos, pick sizes and add-ons, send special instructions,
                track live status, call a waiter, and open your Google Review page after dining.
              </p>
              <ul className="space-y-3 text-sm text-[#1C1917] mb-8">
                {[
                  'Server-validated QR token prevents spoofed table submissions',
                  'Guest ordering works immediately with zero app download',
                  'Dedicated waiter panel manages assigned tables & service calls',
                  'Optional Google Review invite shown after completed orders',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#9E1B22] mt-0.5 shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <button
                onClick={() => onGetStarted()}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#9E1B22] text-white text-sm font-medium rounded-lg hover:bg-[#7D151B] transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                Launch Your QR Menu
              </button>
            </div>
          </div>
        </section>

        {/* Subscription Plans */}
        <section id="pricing" className="max-w-7xl mx-auto px-6 py-16">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-medium text-[#9E1B22] mb-2">Transparent Subscriptions</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#1C1917] mb-3">
              Flexible plans built for independent restaurants.
            </h2>
            <p className="text-sm text-[#57534E]">
              Start with our default One Month plan or save with quarterly, half-yearly, and annual billing.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-xl p-6 flex flex-col justify-between bg-white border ${
                  plan.isDefault ? 'border-[#9E1B22] ring-1 ring-[#9E1B22]/15' : 'border-[#EAE5E2]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="font-display text-base font-bold text-[#1C1917]">{plan.name}</h3>
                    {plan.isDefault && (
                      <span className="text-[11px] font-semibold text-[#9E1B22]">Default</span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5 mb-2">
                    <span className="font-display text-3xl font-bold text-[#1C1917] tabular-nums">
                      {formatCurrency(plan.price, plan.currency)}
                    </span>
                    <span className="text-xs text-[#57534E]">/ {plan.durationDays} days</span>
                  </div>
                  <p className="text-xs text-[#57534E] leading-relaxed mb-5">{plan.description}</p>
                  <div className="text-xs text-[#1C1917] pb-4 mb-4 border-b border-[#EAE5E2] flex items-center gap-3 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <QrCode className="w-3.5 h-3.5 text-[#9E1B22]" />
                      {plan.maxTables ?? 50} tables
                    </span>
                    <span className="text-[#EAE5E2]">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#9E1B22]" />
                      {plan.maxStaff ?? 25} staff
                    </span>
                  </div>
                  <ul className="space-y-2.5 text-xs text-[#57534E] mb-6">
                    {(plan.features || []).slice(0, 6).map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#9E1B22] mt-0.5 shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  onClick={() => onGetStarted(plan.id)}
                  className={`w-full py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    plan.isDefault
                      ? 'bg-[#9E1B22] text-white hover:bg-[#7D151B]'
                      : 'bg-[#FAF8F6] text-[#1C1917] border border-[#EAE5E2] hover:border-[#9E1B22]/40'
                  }`}
                >
                  Choose {plan.name}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="max-w-4xl mx-auto px-6 py-16 border-t border-[#EAE5E2]">
          <div className="mb-10">
            <p className="text-xs font-medium text-[#9E1B22] mb-2">Common Questions</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#1C1917]">
              Frequently asked questions
            </h2>
          </div>
          <div className="divide-y divide-[#EAE5E2] border-y border-[#EAE5E2]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="font-display text-base font-semibold text-[#1C1917]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#57534E] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-5 text-sm text-[#57534E] leading-relaxed pr-8">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Contact & Support */}
        <section id="contact" className="bg-white border-t border-[#EAE5E2]">
          <div className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-[#9E1B22] mb-2">Contact & Onboarding</p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#1C1917] mb-4">
                Talk to the ZXISTORE21.IN team.
              </h2>
              <p className="text-sm text-[#57534E] leading-relaxed mb-6">
                Need a custom multi-branch plan, onboarding assistance, or help configuring your
                restaurant’s voice alert tablets? Send us a message directly.
              </p>
              <div className="space-y-3 text-sm text-[#1C1917]">
                <p>
                  <span className="text-[#57534E]">Platform Owner: </span>
                  <span className="font-semibold">ZXISTORE21.IN</span>
                </p>
                <p>
                  <span className="text-[#57534E]">Support Email: </span>
                  <span className="font-medium">support@zxistore21.in</span>
                </p>
                <p>
                  <span className="text-[#57534E]">Billing & Renewals: </span>
                  <span className="font-medium">Monthly, Quarterly, Half-Yearly, Yearly & Custom</span>
                </p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form
                onSubmit={handleContactSubmit}
                className="bg-[#FAF8F6] border border-[#EAE5E2] rounded-xl p-6 md:p-8 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Your Name</label>
                    <input
                      type="text"
                      required
                      value={contactForm.name}
                      onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Full name"
                      className="w-full px-3.5 py-2.5 bg-white border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      value={contactForm.email}
                      onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="you@restaurant.com"
                      className="w-full px-3.5 py-2.5 bg-white border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Mobile Number</label>
                    <input
                      type="tel"
                      value={contactForm.phone}
                      onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="+91 98000 00000"
                      className="w-full px-3.5 py-2.5 bg-white border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Restaurant Name</label>
                    <input
                      type="text"
                      value={contactForm.restaurantName}
                      onChange={(e) => setContactForm((p) => ({ ...p, restaurantName: e.target.value }))}
                      placeholder="Optional"
                      className="w-full px-3.5 py-2.5 bg-white border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1.5">Message</label>
                  <textarea
                    required
                    rows={3}
                    value={contactForm.message}
                    onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))}
                    placeholder="Tell us about your restaurant outlets or custom plan requirements..."
                    className="w-full px-3.5 py-2.5 bg-white border border-[#EAE5E2] rounded-lg text-sm focus:outline-none focus:border-[#9E1B22]"
                  />
                </div>
                {contactError && (
                  <p className="text-xs text-[#9E1B22] flex items-center gap-1.5">
                    <X className="w-3.5 h-3.5" />
                    {contactError}
                  </p>
                )}
                {contactStatus === 'sent' && (
                  <p className="text-xs text-[#166534] font-medium flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" />
                    Inquiry received. Our team will reach out shortly.
                  </p>
                )}
                <button
                  type="submit"
                  disabled={contactStatus === 'sending'}
                  className="px-6 py-2.5 bg-[#9E1B22] text-white text-sm font-medium rounded-lg hover:bg-[#7D151B] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {contactStatus === 'sending' ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-[#1C1917] text-[#E7E5E4]">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <RunwayLogo size={24} inverted />
            <span className="font-display font-bold text-white text-sm">RUNWAY 2</span>
            <span className="text-xs text-[#A8A29E]">· Owned by ZXISTORE21.IN</span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#A8A29E]">
            <a href="#capabilities" className="hover:text-white transition-colors">Platform</a>
            <a href="#pricing" className="hover:text-white transition-colors">Pricing</a>
            <a href="#faq" className="hover:text-white transition-colors">FAQ</a>
            <button onClick={onOpenLogin} className="hover:text-white transition-colors cursor-pointer">
              Restaurant Login
            </button>
            <button onClick={onOpenLogin} className="hover:text-white transition-colors cursor-pointer">
              Super Admin
            </button>
          </div>
          <p className="text-xs text-[#A8A29E]">
            © {new Date().getFullYear()} ZXISTORE21.IN. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};
