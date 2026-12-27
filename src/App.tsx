import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { auth, db, emailToKey, googleProvider, isSuperAdminEmail } from './firebase';
import { PlatformSettings, SubscriptionPlan, UserProfile, UserRole } from './types';
import { fetchActivePlans, STARTER_PLANS } from './services/dataService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAControls';
import { PublicLanding } from './components/PublicLanding';
import { AuthPortal } from './components/AuthPortal';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { RestaurantWorkspace } from './components/RestaurantWorkspace';
import { CustomerQRMenu } from './components/CustomerQRMenu';

type AppRoute = 'landing' | 'auth' | 'admin' | 'workspace' | 'qr_menu';

interface ActiveWorkspace {
  restaurantId: string;
  role: UserRole;
  isSuperAdminViewing?: boolean;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [route, setRoute] = useState<AppRoute>('landing');
  const [plans, setPlans] = useState<SubscriptionPlan[]>(
    STARTER_PLANS.map((p) => ({ id: `plan_${p.code}`, ...p }))
  );
  const [autoApprove, setAutoApprove] = useState(true);
  const [preselectedPlanId, setPreselectedPlanId] = useState<string | undefined>(undefined);
  const [workspace, setWorkspace] = useState<ActiveWorkspace | null>(null);
  const [authError, setAuthError] = useState('');
  const [qrParams, setQrParams] = useState<{ r: string; t: string; token: string } | null>(null);

  // Detect QR Menu deep link on boot
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    const r = params.get('r');
    const t = params.get('t');
    const token = params.get('token');
    if (view === 'menu' && r && t && token) {
      setQrParams({ r, t, token });
      setRoute('qr_menu');
    }
  }, []);

  // Load public active subscription plans & auto-approve setting
  useEffect(() => {
    const loadCatalog = async () => {
      const list = await fetchActivePlans();
      if (list.length > 0) setPlans(list);
      try {
        const sSnap = await getDoc(doc(db, 'platform_settings', 'global'));
        if (sSnap.exists()) {
          setAutoApprove((sSnap.data() as PlatformSettings).autoApproveRestaurants ?? true);
        }
      } catch {
        // default true
      }
    };
    void loadCatalog();
  }, []);

  const resolveUserWorkspace = async (u: User) => {
    // 1. Check Super Admin status
    let adminFlag = isSuperAdminEmail(u.email);
    if (!adminFlag) {
      try {
        const admSnap = await getDoc(doc(db, 'platform_admins', u.uid));
        if (admSnap.exists()) adminFlag = true;
      } catch {
        // not admin
      }
    }
    setIsAdmin(adminFlag);
    if (adminFlag) {
      setRoute('admin');
      return;
    }

    // 2. Check existing user profile
    try {
      const profSnap = await getDoc(doc(db, 'users', u.uid));
      if (profSnap.exists()) {
        const prof = profSnap.data() as UserProfile;
        if (prof.restaurantId) {
          setWorkspace({ restaurantId: prof.restaurantId, role: prof.role || 'owner' });
          setRoute('workspace');
          return;
        }
      }
    } catch {
      // proceed to fallback checks
    }

    // 3. Check exact-email staff directory invite
    if (u.email) {
      try {
        const dirSnap = await getDoc(doc(db, 'staff_directory', emailToKey(u.email)));
        if (dirSnap.exists()) {
          const entry = dirSnap.data() as {
            restaurantId: string;
            role: UserRole;
            active: boolean;
            staffDocId: string;
          };
          if (entry.active && entry.restaurantId) {
            await setDoc(
              doc(db, 'restaurants', entry.restaurantId, 'staff', u.uid),
              {
                name: u.displayName || u.email.split('@')[0],
                email: u.email.toLowerCase(),
                role: entry.role,
                active: true,
                linkedUid: u.uid,
                updatedAt: new Date().toISOString(),
              },
              { merge: true }
            );
            await setDoc(
              doc(db, 'users', u.uid),
              {
                uid: u.uid,
                email: u.email.toLowerCase(),
                displayName: u.displayName || u.email.split('@')[0],
                restaurantId: entry.restaurantId,
                role: entry.role,
                updatedAt: new Date().toISOString(),
              },
              { merge: true }
            );
            setWorkspace({ restaurantId: entry.restaurantId, role: entry.role });
            setRoute('workspace');
            return;
          }
        }
      } catch {
        // continue to owner check
      }
    }

    // 4. Check owned restaurant query
    try {
      const q = query(collection(db, 'restaurants'), where('ownerUid', '==', u.uid), limit(1));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const restId = snap.docs[0].id;
        setWorkspace({ restaurantId: restId, role: 'owner' });
        setRoute('workspace');
        return;
      }
    } catch {
      // proceed to registration
    }

    // 5. No tenant yet — guide to Restaurant Registration
    setRoute('auth');
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u && route !== 'qr_menu') {
        await resolveUserWorkspace(u);
      } else if (!u) {
        setIsAdmin(false);
        setWorkspace(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [route === 'qr_menu']);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await resolveUserWorkspace(result.user);
    } catch (err) {
      setAuthError(
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Sign-in popup was closed before completing.'
          : 'Could not complete Google Sign-In. Please allow popups and try again.'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setUser(null);
    setIsAdmin(false);
    setWorkspace(null);
    setRoute('landing');
  };

  const handlePreviewQRMenu = (restaurantId: string, tableId: string, qrToken: string) => {
    setQrParams({ r: restaurantId, t: tableId, token: qrToken });
    setRoute('qr_menu');
  };

  const renderContent = () => {
    if (route === 'qr_menu' && qrParams) {
      return (
        <CustomerQRMenu
          restaurantId={qrParams.r}
          tableId={qrParams.t}
          qrToken={qrParams.token}
          onExit={() => {
            window.history.replaceState({}, '', '/');
            setQrParams(null);
            setRoute(workspace ? 'workspace' : isAdmin ? 'admin' : 'landing');
          }}
        />
      );
    }

    if (!authReady) {
      return (
        <div className="min-h-screen bg-[#FAF8F6] flex items-center justify-center">
          <p className="text-sm text-[#57534E]">Loading RUNWAY 2...</p>
        </div>
      );
    }

    if (route === 'admin' && user && isAdmin) {
      return (
        <SuperAdminPanel
          adminEmail={user.email || ''}
          adminUid={user.uid}
          onSignOut={() => void handleSignOut()}
          onOpenRestaurantWorkspace={(restId) => {
            setWorkspace({ restaurantId: restId, role: 'owner', isSuperAdminViewing: true });
            setRoute('workspace');
          }}
        />
      );
    }

    if (route === 'workspace' && user && workspace) {
      return (
        <RestaurantWorkspace
          restaurantId={workspace.restaurantId}
          userUid={user.uid}
          userName={user.displayName || user.email?.split('@')[0] || 'Staff'}
          userRole={workspace.role}
          isSuperAdminViewing={workspace.isSuperAdminViewing}
          onExitToAdmin={() => {
            setWorkspace(null);
            setRoute('admin');
          }}
          onSignOut={() => void handleSignOut()}
          onPreviewQRMenu={handlePreviewQRMenu}
        />
      );
    }

    if (route === 'auth') {
      return (
        <AuthPortal
          user={user}
          plans={plans}
          preselectedPlanId={preselectedPlanId}
          autoApprove={autoApprove}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
          authError={authError}
          onRegistered={(restId) => {
            setWorkspace({ restaurantId: restId, role: 'owner' });
            setRoute('workspace');
          }}
          onBack={() => setRoute('landing')}
        />
      );
    }

    return (
      <PublicLanding
        plans={plans}
        onGetStarted={(planId) => {
          setPreselectedPlanId(planId);
          setRoute('auth');
        }}
        onOpenLogin={() => {
          if (user && isAdmin) setRoute('admin');
          else if (user && workspace) setRoute('workspace');
          else setRoute('auth');
        }}
      />
    );
  };

  return (
    <ErrorBoundary>
      {renderContent()}
      <OfflineIndicator />
      <SpeedInsights />
    </ErrorBoundary>
  );
}
