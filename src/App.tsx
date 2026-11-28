import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { X } from 'lucide-react';
import { api, getApiAuthToken, setApiAuthToken, setApiViewerId } from './api/client';
import { AuthModal } from './components/AuthModal';
import { Layout, type ThemeMode } from './components/Layout';
import {
  auth,
  signInWithGooglePopup,
  signOutFromFirebase,
  syncGoogleProfileToFirestore,
} from './firebase';
import { ActionCenterPage } from './pages/ActionCenterPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CreateDecisionPage } from './pages/CreateDecisionPage';
import { DashboardPage } from './pages/DashboardPage';
import { DecisionHistoryPage } from './pages/DecisionHistoryPage';
import { DecisionsPage } from './pages/DecisionsPage';
import { ImpactAnalysisPage } from './pages/ImpactAnalysisPage';
import type {
  AuthUser,
  DashboardPayload,
  Decision,
  Employee,
  PageKey,
  WorkItem,
} from './types';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem('rippleai-theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage access issues
  }
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activePage, setActivePage] = useState<PageKey>('dashboard');
  const [selectedDecisionId, setSelectedDecisionId] = useState<string>('DEC-001');

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [viewer, setViewer] = useState<Employee | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [heroOverrides, setHeroOverrides] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [demoBusy, setDemoBusy] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('rippleai-theme', theme);
    } catch {
      // ignore storage access issues
    }
  }, [theme]);

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ text, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Fixed: selectedDecisionId is NOT in deps so cycling decisions on the hero does NOT trigger redundant refetches
  const loadCoreData = useCallback(async () => {
    try {
      const [boot, dash, decRes, ovRes] = await Promise.all([
        api.getBootstrap(),
        api.getDashboard(),
        api.getDecisions(),
        api.getHeroOverrides(),
      ]);
      setEmployees(boot.employees);
      setWorkItems(boot.workItems);
      setViewer(boot.viewer);
      setDashboard(dash);
      setDecisions(decRes.decisions);
      setHeroOverrides(ovRes.overrides);

      setSelectedDecisionId((prev) => {
        if (decRes.decisions.length === 0) return prev;
        return decRes.decisions.some((d) => d.id === prev) ? prev : decRes.decisions[0].id;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load RippleAI data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadCoreData();
  }, [loadCoreData, refreshTick]);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const handleSelectViewer = useCallback(
    (employeeId: string) => {
      if (authUser && authUser.access_level !== 'admin' && employeeId !== authUser.employee_id) {
        showToast('Role switching is restricted to Admin accounts while signed in.', 'error');
        return;
      }
      setApiViewerId(employeeId);
      const matched = employees.find((e) => e.id === employeeId);
      if (matched) {
        setViewer(matched);
        showToast(
          matched.access_level === 'admin'
            ? `Viewing as ${matched.name} (${matched.role}) — Full confidential clearance active.`
            : `Viewing as ${matched.name} (${matched.role}) — Confidential notes are now redacted.`
        );
      }
      triggerRefresh();
    },
    [authUser, employees, showToast, triggerRefresh]
  );

  const handleAuthenticated = useCallback(
    (token: string, user: AuthUser, mode: 'login' | 'register') => {
      setApiAuthToken(token);
      setApiViewerId(user.employee_id);
      setAuthUser(user);
      setAuthModalOpen(false);
      triggerRefresh();
      showToast(
        mode === 'register'
          ? `Welcome to RippleAI, ${user.name}! Signed in as ${user.role} (${user.access_level}).`
          : `Signed in as ${user.name} (${user.team}).`
      );
    },
    [showToast, triggerRefresh]
  );

  const handleGoogleSignIn = useCallback(async () => {
    setGoogleBusy(true);
    try {
      const { user: fbUser, idToken } = await signInWithGooglePopup();
      const res = await api.loginWithGoogle(idToken);
      setApiAuthToken(res.token);
      setApiViewerId(res.user.employee_id);
      setAuthUser(res.user);
      setAuthModalOpen(false);
      triggerRefresh();
      showToast(`Signed in with Google as ${res.user.name} (${res.user.access_level}).`);

      // Sync verified user profile to Firestore in background
      void syncGoogleProfileToFirestore(fbUser, {
        team: res.user.team,
        role: res.user.role,
        accessLevel: res.user.access_level,
      }).catch(() => {
        // Firestore sync error is already logged structurally by handleFirestoreError
      });
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      const message =
        code === 'auth/popup-blocked'
          ? 'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.'
          : err instanceof Error
            ? err.message
            : 'Google Sign-In failed. Please try again.';
      showToast(message, 'error');
      throw new Error(message);
    } finally {
      setGoogleBusy(false);
    }
  }, [showToast, triggerRefresh]);

  // Automatically restore Google Firebase session across refreshes via fresh ID token
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!active || !fbUser || getApiAuthToken()) return;
      void fbUser
        .getIdToken()
        .then((idToken) => api.loginWithGoogle(idToken))
        .then((res) => {
          if (!active) return;
          setApiAuthToken(res.token);
          setApiViewerId(res.user.employee_id);
          setAuthUser(res.user);
          triggerRefresh();
        })
        .catch(() => {
          // Silent fallback to guest preview if token exchange fails
        });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [triggerRefresh]);

  const handleSignOut = useCallback(async () => {
    try {
      await Promise.allSettled([api.logout(), signOutFromFirebase()]);
    } catch {
      // clear local session even if server logout fails
    }
    setApiAuthToken(null);
    setAuthUser(null);
    setApiViewerId('EMP-001');
    triggerRefresh();
    showToast('Signed out of RippleAI.');
  }, [showToast, triggerRefresh]);

  const handleNavigate = useCallback((page: PageKey, decisionId?: string) => {
    if (decisionId) {
      setSelectedDecisionId(decisionId);
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleSaveHeroOverride = useCallback(
    async (key: string, value: string) => {
      let snapshot: Record<string, string> = {};
      setHeroOverrides((prev) => {
        snapshot = prev;
        const next = { ...prev };
        if (!value.trim()) {
          delete next[key];
        } else {
          next[key] = value.trim();
        }
        return next;
      });

      try {
        const res = await api.saveHeroOverride(key, value);
        setHeroOverrides(res.overrides);
        showToast('Saved inline edit.');
      } catch (err) {
        setHeroOverrides(snapshot);
        showToast(err instanceof Error ? err.message : 'Failed to save edit.', 'error');
      }
    },
    [showToast]
  );

  const handleResetHeroOverrides = useCallback(async () => {
    try {
      await api.resetHeroOverrides();
      setHeroOverrides({});
      showToast('Restored live RippleAI widget defaults.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reset edits.', 'error');
    }
  }, [showToast]);

  const handleInlineUpdateDecision = useCallback(
    async (
      id: string,
      payload: {
        title?: string;
        department?: string;
        category?: string;
        priority?: string;
        schedule_shift_days?: number;
      }
    ) => {
      try {
        await api.inlineUpdateDecision(id, payload);
        triggerRefresh();
        showToast(
          payload.schedule_shift_days !== undefined
            ? `Updated ${id} schedule shift and recalculated downstream ripples.`
            : `Saved inline changes to ${id}.`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to update decision.', 'error');
      }
    },
    [showToast, triggerRefresh]
  );

  const handleRunDemo = useCallback(async () => {
    setDemoBusy(true);
    try {
      const res = await api.runLaunchDemo();
      setSelectedDecisionId(res.decisionId);
      setActivePage('impact');
      triggerRefresh();
      showToast(
        'PS-02 Launch Scenario active: "Product launch postponed by 14 days" — inspecting ripple map.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to launch demo.', 'error');
    } finally {
      setDemoBusy(false);
    }
  }, [showToast, triggerRefresh]);

  const handleResetDemo = useCallback(async () => {
    setDemoBusy(true);
    try {
      await api.resetDemo();
      setHeroOverrides({});
      setSelectedDecisionId('DEC-001');
      triggerRefresh();
      showToast('Sample dataset and hero defaults restored to clean PS-02 baseline.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reset dataset.', 'error');
    } finally {
      setDemoBusy(false);
    }
  }, [showToast, triggerRefresh]);

  const handleApproveDecision = useCallback(
    async (id: string) => {
      try {
        await api.approveDecision(id);
        setSelectedDecisionId(id);
        triggerRefresh();
        showToast(`Approved ${id} and generated cascading impacts & targeted stakeholder actions.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to approve decision.', 'error');
      }
    },
    [showToast, triggerRefresh]
  );

  const handleReverseDecision = useCallback(
    async (id: string, reason: string) => {
      try {
        const res = await api.reverseDecision(id, reason);
        triggerRefresh();
        showToast(
          `Reversed ${id}: ${res.supersededCount} prior notifications superseded and corrective actions issued.`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to reverse decision.', 'error');
      }
    },
    [showToast, triggerRefresh]
  );

  const handleQuickAcknowledge = useCallback(
    async (notificationId: string) => {
      try {
        await api.updateNotification(notificationId, { ack_status: 'Acknowledged' });
        triggerRefresh();
        showToast('Notification acknowledged.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to acknowledge notification.', 'error');
      }
    },
    [showToast, triggerRefresh]
  );

  const handleQuickComplete = useCallback(
    async (notificationId: string) => {
      try {
        await api.updateNotification(notificationId, {
          ack_status: 'Acknowledged',
          action_status: 'Completed',
        });
        triggerRefresh();
        showToast('Action marked completed.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to complete action.', 'error');
      }
    },
    [showToast, triggerRefresh]
  );

  const handleDecisionCreated = useCallback(
    (decisionId: string, approved: boolean) => {
      setSelectedDecisionId(decisionId);
      triggerRefresh();
      if (approved) {
        setActivePage('impact');
        showToast(`Decision ${decisionId} approved and ripple impacts calculated.`);
      } else {
        setActivePage('decisions');
        showToast(`Decision ${decisionId} saved as Draft.`);
      }
    },
    [showToast, triggerRefresh]
  );

  // Full-bleed Alpine Liquid-Glass + Neumorphic Overview Hero
  if (activePage === 'dashboard') {
    return (
      <div className="relative min-h-screen">
        <DashboardPage
          data={dashboard}
          decisions={decisions}
          selectedDecisionId={selectedDecisionId}
          onSelectDecisionId={setSelectedDecisionId}
          employees={employees}
          viewer={viewer}
          onSelectViewer={handleSelectViewer}
          authUser={authUser}
          onOpenSignIn={() => setAuthModalOpen(true)}
          onGoogleSignIn={() => void handleGoogleSignIn().catch(() => {})}
          googleBusy={googleBusy}
          onSignOut={() => void handleSignOut()}
          loading={loading}
          theme={theme}
          onSetTheme={setTheme}
          onNavigate={handleNavigate}
          onRunDemo={handleRunDemo}
          onResetDemo={handleResetDemo}
          onQuickAcknowledge={handleQuickAcknowledge}
          onQuickComplete={handleQuickComplete}
          demoBusy={demoBusy}
          refreshTrigger={refreshTick}
          heroOverrides={heroOverrides}
          onSaveHeroOverride={handleSaveHeroOverride}
          onResetHeroOverrides={handleResetHeroOverrides}
          onInlineUpdateDecision={handleInlineUpdateDecision}
        />

        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
          onGoogleSignIn={handleGoogleSignIn}
          googleBusy={googleBusy}
        />

        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-[14px] text-xs font-medium flex items-center gap-3 neu-glass-popover max-w-[92vw] ${
              toast.kind === 'error'
                ? 'border-red-400/60 text-red-700 dark:text-red-300'
                : 'text-[#22211E] dark:text-[#F3F0E9]'
            }`}
          >
            <span>{toast.text}</span>
            <button
              onClick={() => setToast(null)}
              className="opacity-65 hover:opacity-100 cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={(page) => handleNavigate(page)}
      employees={employees}
      viewer={viewer}
      onSelectViewer={handleSelectViewer}
      authUser={authUser}
      onOpenSignIn={() => setAuthModalOpen(true)}
      onGoogleSignIn={() => void handleGoogleSignIn().catch(() => {})}
      googleBusy={googleBusy}
      onSignOut={() => void handleSignOut()}
      onRunDemo={handleRunDemo}
      onResetDemo={handleResetDemo}
      demoBusy={demoBusy}
      pendingActionCount={dashboard?.kpis.pendingActions ?? 0}
      theme={theme}
      onSetTheme={setTheme}
    >
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        onGoogleSignIn={handleGoogleSignIn}
        googleBusy={googleBusy}
      />
      {toast && (
        <div
          role="status"
          className={`mb-5 px-4 py-3 rounded-[14px] text-xs font-medium flex items-center justify-between gap-3 neu-glass ${
            toast.kind === 'error'
              ? 'border-red-400/60 text-red-700 dark:text-red-300'
              : 'text-[#22211E] dark:text-[#F3F0E9]'
          }`}
        >
          <span>{toast.text}</span>
          <button
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activePage === 'decisions' && (
        <DecisionsPage
          decisions={decisions}
          loading={loading}
          onApprove={handleApproveDecision}
          onReverse={handleReverseDecision}
          onNavigate={handleNavigate}
        />
      )}

      {activePage === 'create' && (
        <CreateDecisionPage
          employees={employees}
          workItems={workItems}
          viewer={viewer}
          onCreated={handleDecisionCreated}
        />
      )}

      {activePage === 'impact' && (
        <ImpactAnalysisPage
          decisions={decisions}
          selectedDecisionId={selectedDecisionId}
          onSelectDecisionId={setSelectedDecisionId}
          onApproveDecision={handleApproveDecision}
          onNavigate={(page) => handleNavigate(page)}
          viewerId={viewer?.id ?? 'EMP-001'}
          theme={theme}
          refreshTrigger={refreshTick}
        />
      )}

      {activePage === 'actions' && (
        <ActionCenterPage
          decisions={decisions}
          viewer={viewer}
          refreshTrigger={refreshTick}
          onActionMutated={triggerRefresh}
        />
      )}

      {activePage === 'history' && (
        <DecisionHistoryPage
          viewerId={viewer?.id ?? 'EMP-001'}
          refreshTrigger={refreshTick}
          onDecisionMutated={triggerRefresh}
          onNavigate={handleNavigate}
        />
      )}

      {activePage === 'analytics' && <AnalyticsPage theme={theme} refreshTrigger={refreshTick} />}
    </Layout>
  );
}
