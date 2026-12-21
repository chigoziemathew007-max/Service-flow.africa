import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isVerifiedAdminEmail,
  OperationType,
  signOut,
  testConnection,
} from '../lib/firebase';
import { getEffectivePlan, type PlanDefinition } from '../lib/plans';
import type { Business, PlanId, UserProfile } from '../types/models';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  user: User | null;
  profile: UserProfile | null;
  business: Business | null;
  authReady: boolean;
  workspaceLoading: boolean;
  dbConnected: boolean;
  isAdmin: boolean;
  effectivePlanId: PlanId;
  effectivePlan: PlanDefinition;
  subscriptionExpired: boolean;
  inGracePeriod: boolean;
  cancelAtPeriodEnd: boolean;
  daysRemaining: number | null;
  referralCode: string;
  toasts: ToastItem[];
  notify: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
  refreshWorkspace: () => Promise<void>;
  setBusinessState: React.Dispatch<React.SetStateAction<Business | null>>;
  logout: () => Promise<void>;
  navigate: (path: string) => void;
  route: string;
  logSystemEvent: (category: 'auth' | 'database' | 'payment' | 'webhook' | 'subscription' | 'security', severity: 'info' | 'warning' | 'error' | 'critical', message: string, context?: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

function getCurrentRoute(): string {
  const path = window.location.pathname || '/';
  return path;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [dbConnected, setDbConnected] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [route, setRoute] = useState<string>(getCurrentRoute);
  const [referralCode, setReferralCode] = useState<string>('');

  const notify = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((path: string) => {
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({}, '', path);
    }
    const cleanPath = path.split('?')[0] || '/';
    setRoute(cleanPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(getCurrentRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Capture referral code (?ref=CODE) once on boot and log deduplicated click
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref && /^[A-Za-z0-9-]{4,40}$/.test(ref)) {
      const normalized = ref.toUpperCase();
      setReferralCode(normalized);
      try {
        window.sessionStorage.setItem('sfa_ref', normalized);
        const clickKey = `sfa_click_logged_${normalized}`;
        if (!window.sessionStorage.getItem(clickKey)) {
          window.sessionStorage.setItem(clickKey, '1');
          fetch('/api/affiliate/click', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: normalized }),
          }).catch(() => {});
          const clickId = `clk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
          setDoc(doc(db, 'affiliateClicks', clickId), {
            affiliateCode: normalized,
            landingPath: (window.location.pathname || '/').slice(0, 160),
            createdAt: new Date().toISOString(),
          }).catch(() => {});
        }
      } catch {
        // Ignore storage restrictions
      }
    } else {
      try {
        const stored = window.sessionStorage.getItem('sfa_ref');
        if (stored) setReferralCode(stored);
      } catch {
        // Ignore
      }
    }
  }, []);

  // Startup Firestore connection check
  useEffect(() => {
    testConnection().then((ok) => setDbConnected(ok));
  }, []);

  const loadWorkspaceForUser = useCallback(
    async (firebaseUser: User) => {
      setWorkspaceLoading(true);
      try {
        // Ensure user profile exists
        const userRef = doc(db, 'users', firebaseUser.uid);
        let loadedProfile: UserProfile | null = null;
        try {
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            loadedProfile = snap.data() as UserProfile;
          } else {
            const now = new Date().toISOString();
            const newProfile: UserProfile = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || (firebaseUser.email?.split('@')[0] ?? 'Business Owner'),
              ...(firebaseUser.photoURL ? { photoUrl: firebaseUser.photoURL } : {}),
              ...(referralCode ? { referredByCode: referralCode } : {}),
              suspended: false,
              createdAt: now,
              updatedAt: now,
            };
            await setDoc(userRef, newProfile);
            loadedProfile = newProfile;
          }
          setProfile(loadedProfile);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
        }

        // Check admin identity (verified email OR /admins/{uid} document)
        let adminFlag = isVerifiedAdminEmail(firebaseUser.email, firebaseUser.emailVerified);
        if (!adminFlag) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
            if (adminSnap.exists()) adminFlag = true;
          } catch {
            adminFlag = false;
          }
        }
        setIsAdmin(adminFlag);

        // Load user's business workspace
        try {
          const q = query(
            collection(db, 'businesses'),
            where('ownerId', '==', firebaseUser.uid),
            limit(5)
          );
          const bizSnaps = await getDocs(q);
          if (!bizSnaps.empty) {
            const docSnap = bizSnaps.docs[0];
            const data = { id: docSnap.id, ...(docSnap.data() as Business) };
            setBusiness(data);
            if (loadedProfile && loadedProfile.activeBusinessId !== docSnap.id) {
              updateDoc(userRef, {
                activeBusinessId: docSnap.id,
                updatedAt: new Date().toISOString(),
              }).catch(() => {});
            }
          } else {
            setBusiness(null);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'businesses');
        }
      } catch (err) {
        console.error('Workspace load error:', err);
        notify('Could not load your workspace details. Please refresh.', 'error');
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [notify, referralCode]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        await loadWorkspaceForUser(firebaseUser);
      } else {
        setProfile(null);
        setBusiness(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadWorkspaceForUser]);

  const refreshWorkspace = useCallback(async () => {
    if (auth.currentUser) {
      await loadWorkspaceForUser(auth.currentUser);
    }
  }, [loadWorkspaceForUser]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setUser(null);
    setProfile(null);
    setBusiness(null);
    setIsAdmin(false);
    navigate('/');
    notify('You have been signed out safely.', 'info');
  }, [navigate, notify]);

  const logSystemEvent = useCallback(
    (
      category: 'auth' | 'database' | 'payment' | 'webhook' | 'subscription' | 'security',
      severity: 'info' | 'warning' | 'error' | 'critical',
      message: string,
      context?: string
    ) => {
      if (!auth.currentUser) return;
      const id = `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      setDoc(doc(db, 'systemEvents', id), {
        category,
        severity,
        message: message.slice(0, 400),
        context: (context || '').slice(0, 300),
        actorUid: auth.currentUser.uid,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
    },
    []
  );

  const eff = getEffectivePlan(business);

  return (
    <AppContext.Provider
      value={{
        user,
        profile,
        business,
        authReady,
        workspaceLoading,
        dbConnected,
        isAdmin,
        effectivePlanId: eff.planId,
        effectivePlan: eff.plan,
        subscriptionExpired: eff.isExpired,
        inGracePeriod: eff.inGracePeriod,
        cancelAtPeriodEnd: eff.cancelAtPeriodEnd,
        daysRemaining: eff.daysRemaining,
        referralCode,
        toasts,
        notify,
        dismissToast,
        refreshWorkspace,
        setBusinessState: setBusiness,
        logout,
        navigate,
        route,
        logSystemEvent,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
