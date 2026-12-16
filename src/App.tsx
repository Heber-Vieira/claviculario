import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Compass,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { useSidebarState } from './hooks/useSidebarState';
import { AdminPortal } from './components/AdminPortal';
import { BrandLogo } from './components/BrandLogo';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import {
  HelpCenterModal,
  type HelpProfileTab,
  resolveHelpProfileFromPortal,
} from './components/HelpCenterModal';
import { LgpdPolicyModal } from './components/LgpdPolicyModal';
import { OperationalDashboard } from './components/OperationalDashboard';
import { OperatorPortal } from './components/OperatorPortal';
import { RequesterPortal } from './components/RequesterPortal';
import { ReservationAlertPopup } from './components/ReservationAlertPopup';
import { ShiftHandoverModal } from './components/ShiftHandoverModal';
import { Sidebar, type SidebarNavItem } from './components/Sidebar';
import {
  SpotlightTourOverlay,
  TOUR_SEEN_STORAGE_KEY,
} from './components/SpotlightTourOverlay';
import { StaffLoginModal } from './components/StaffLoginModal';
import { TopNavbar } from './components/TopNavbar';
import { WallQrCodeModal } from './components/WallQrCodeModal';
import {
  DEFAULT_NOTIFICATION_SERVERS_CONFIG,
  formatOverdueDuration,
  keyVaultEngine,
  renderCollectionTemplate,
} from './services/keyVaultEngine';
import { soundAlert } from './services/soundAlert';
import {
  clearStaffAuthToken,
  createStaffSession,
  dispatchOverdueNotification,
  hasStaffAuthToken,
  saveServerNotificationConfig,
  syncOperatorsWithServer,
} from './services/notificationClient';
import {
  applyColorModeToDocument,
  applyThemePaletteToDocument,
  type ColorMode,
  DEFAULT_THEME_PALETTE,
  getStoredColorMode,
  saveColorMode,
} from './services/themePalette';
import {
  evaluateOperatorScheduleAt,
  formatScheduleSummary,
  getOperatorEffectiveSchedule,
} from './services/workSchedule';
import type { KeyVaultState, OperatorUser, PortalRole } from './types/keyVault';

const SESSION_STAFF_KEY = 'keyvault_staff_session_id';
const OPERATOR_SESSION_MINIMAL_KEY = 'clavitech_op_session_minimal';
const OPERATOR_MINIMAL_KEY_ADMIN = 'clavitech_minimal_mode_admin';

function getStoredMinimalModeForRole(role?: OperatorUser['role'] | null): boolean {
  const defaultForRole = role === 'Operador';
  if (typeof window === 'undefined' || !role) return defaultForRole;
  try {
    if (role === 'Operador') {
      const raw = window.sessionStorage.getItem(OPERATOR_SESSION_MINIMAL_KEY);
      if (raw === null) return true;
      return raw === 'true';
    }
    const raw = window.localStorage.getItem(OPERATOR_MINIMAL_KEY_ADMIN);
    if (raw === null) return false;
    return raw === 'true';
  } catch {
    return defaultForRole;
  }
}

function saveMinimalModeForRole(role: OperatorUser['role'], enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (role === 'Operador') {
      window.sessionStorage.setItem(OPERATOR_SESSION_MINIMAL_KEY, String(enabled));
    } else {
      window.localStorage.setItem(OPERATOR_MINIMAL_KEY_ADMIN, String(enabled));
    }
  } catch {
    // Ignore
  }
}

function resetOperatorSessionMinimalMode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(OPERATOR_SESSION_MINIMAL_KEY);
    window.localStorage.removeItem('clavitech_minimal_mode_operador');
    window.localStorage.removeItem('clavitech_operator_minimal_mode');
  } catch {
    // Ignore
  }
}

function detectExclusiveRequesterLink(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('portal') === 'solicitante' || window.location.hash === '#/solicitante';
}

const PORTAL_TITLES: Record<PortalRole, string> = {
  dashboard: 'Dashboard Executivo',
  operador: 'Operação do Claviculário',
  solicitante: 'Portal do Solicitante',
  administrador: 'Administração do Sistema',
};

export default function App() {
  const [state, setState] = useState<KeyVaultState>(() => keyVaultEngine.getState());
  const [isExclusiveLink] = useState<boolean>(() => detectExclusiveRequesterLink());
  const [isPreviewExclusive, setIsPreviewExclusive] = useState<boolean>(false);

  const isOnline = useNetworkStatus();
  const [colorMode, setColorMode] = useState<ColorMode>(() => getStoredColorMode());

  const [authenticatedUserId, setAuthenticatedUserId] = useState<string | null>(() => {
    if (typeof window === 'undefined' || detectExclusiveRequesterLink()) return null;
    try {
      return window.sessionStorage.getItem(SESSION_STAFF_KEY);
    } catch {
      return null;
    }
  });

  const authenticatedUser = useMemo<OperatorUser | null>(() => {
    if (!authenticatedUserId || isExclusiveLink) return null;
    return state.operators.find((o) => o.id === authenticatedUserId && o.active) ?? null;
  }, [authenticatedUserId, state.operators, isExclusiveLink]);

  const authenticatedUserSchedule = useMemo(() => {
    if (!authenticatedUser) return null;
    const schedule = getOperatorEffectiveSchedule(authenticatedUser);
    return {
      summary: formatScheduleSummary(schedule, authenticatedUser.shift),
      eval: evaluateOperatorScheduleAt(schedule, authenticatedUser.shift),
    };
  }, [authenticatedUser]);

  const isOperatorRole = authenticatedUser?.role === 'Operador';
  const operatorShowDashboard = state.operatorCanAccessDashboard ?? false;
  const operatorShowRequester = state.operatorCanAccessRequester ?? false;

  const [activePortal, setActivePortal] = useState<PortalRole>(() => {
    if (!authenticatedUser) return 'solicitante';
    return authenticatedUser.role === 'Operador' ? 'operador' : 'dashboard';
  });
  const [pendingPortal, setPendingPortal] = useState<PortalRole | null>(null);
  const [portalSubTabTarget, setPortalSubTabTarget] = useState<{
    portal: PortalRole;
    subTab?: string;
    nonce: number;
  } | null>(null);
  const [operatorMinimalMode, setOperatorMinimalMode] = useState<boolean>(() =>
    getStoredMinimalModeForRole(authenticatedUser?.role),
  );
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(false);
  const [requesterPortalGuest, setRequesterPortalGuest] = useState<boolean>(false);
  const [wallQrModalOpen, setWallQrModalOpen] = useState<boolean>(false);
  const [shiftHandoverOpen, setShiftHandoverOpen] = useState<boolean>(false);
  const [handoverToast, setHandoverToast] = useState<string | null>(null);
  const [confirmDemoReset, setConfirmDemoReset] = useState<boolean>(false);
  const [confirmDeleteAlertTest, setConfirmDeleteAlertTest] = useState<boolean>(false);
  const [reservationAlertQueue, setReservationAlertQueue] = useState<string[]>([]);
  const [reservationAlertMode, setReservationAlertMode] = useState<'instant' | 'daily-login'>(
    'instant',
  );
  const knownApprovedReservationIdsRef = useRef<Set<string> | null>(null);
  const [helpCenterOpen, setHelpCenterOpen] = useState<boolean>(false);
  const [lgpdFooterModalOpen, setLgpdFooterModalOpen] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [tourProfile, setTourProfile] = useState<HelpProfileTab>('solicitante');
  const [showFirstAccessTourHint, setShowFirstAccessTourHint] = useState<boolean>(() => {
    if (typeof window === 'undefined' || detectExclusiveRequesterLink()) return false;
    try {
      return window.localStorage.getItem(TOUR_SEEN_STORAGE_KEY) !== 'true';
    } catch {
      return false;
    }
  });

  const {
    asideRef,
    sidebarOpen,
    setSidebarOpen,
    sidebarPinned,
    sidebarHoverExpanded,
    setSidebarHoverExpanded,
    isDesktop,
    isExpandedDesktop,
    isCompactVisual,
    clearSidebarCollapseTimer,
    handleSidebarMouseEnter,
    handleSidebarMouseLeave,
    handleToggleSidebarPin,
    collapseAll,
  } = useSidebarState({
    collapseOn: loginModalOpen || wallQrModalOpen || shiftHandoverOpen,
  });

  useEffect(() => {
    const unlockAudio = () => soundAlert.unlock();
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = keyVaultEngine.subscribe((nextState) => {
      setState(nextState);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    applyThemePaletteToDocument(state.themePalette ?? DEFAULT_THEME_PALETTE);
  }, [state.themePalette]);

  useEffect(() => {
    applyColorModeToDocument(colorMode);
  }, [colorMode]);

  useEffect(() => {
    setOperatorMinimalMode(getStoredMinimalModeForRole(authenticatedUser?.role));
  }, [authenticatedUser?.id, authenticatedUser?.role]);

  useEffect(() => {
    if (!authenticatedUser) {
      knownApprovedReservationIdsRef.current = null;
      setReservationAlertQueue([]);
      return;
    }

    const currentApprovedIds = state.reservations
      .filter((r) => r.status === 'Aprovada')
      .map((r) => r.id);

    if (knownApprovedReservationIdsRef.current === null) {
      knownApprovedReservationIdsRef.current = new Set(currentApprovedIds);
      return;
    }

    const newlyArrivedIds = currentApprovedIds.filter(
      (id) => !knownApprovedReservationIdsRef.current!.has(id),
    );

    knownApprovedReservationIdsRef.current = new Set(currentApprovedIds);

    if (newlyArrivedIds.length > 0) {
      soundAlert.playReservationAlert();
      setReservationAlertMode('instant');
      setReservationAlertQueue((prev) => {
        const merged = [...prev];
        newlyArrivedIds.forEach((id) => {
          if (!merged.includes(id)) merged.push(id);
        });
        return merged.filter((id) => currentApprovedIds.includes(id));
      });
    } else {
      setReservationAlertQueue((prev) => {
        const filtered = prev.filter((id) => currentApprovedIds.includes(id));
        return filtered.length === prev.length ? prev : filtered;
      });
    }
  }, [authenticatedUser, state.reservations]);

  useEffect(() => {
    const handleShortcuts = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        collapseAll();
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        setHelpCenterOpen((prev) => !prev);
        return;
      }

      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase() ?? '';
        const isEditable =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          Boolean(target?.isContentEditable);
        if (!isEditable) {
          e.preventDefault();
          setHelpCenterOpen(true);
        }
      }
    };
    window.addEventListener('keydown', handleShortcuts);
    return () => {
      window.removeEventListener('keydown', handleShortcuts);
    };
  }, []);

  const markTourSeen = () => {
    setShowFirstAccessTourHint(false);
    try {
      window.localStorage.setItem(TOUR_SEEN_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage error
    }
  };

  const handleStartTour = (requestedProfile: HelpProfileTab) => {
    markTourSeen();
    let targetProfile = requestedProfile;
    if (requestedProfile === 'administrador') {
      if (authenticatedUser?.role === 'Administrador') {
        setActivePortal('administrador');
      } else {
        targetProfile = authenticatedUser ? 'operador' : 'solicitante';
        setActivePortal(targetProfile === 'operador' ? 'operador' : 'solicitante');
      }
    } else if (requestedProfile === 'operador') {
      if (authenticatedUser) {
        setActivePortal('operador');
      } else {
        targetProfile = 'solicitante';
        setActivePortal('solicitante');
      }
    } else {
      if (isOperatorRole && !operatorShowRequester) {
        targetProfile = 'operador';
        setActivePortal('operador');
      } else {
        setActivePortal('solicitante');
      }
    }

    setTourProfile(targetProfile);
    window.setTimeout(() => {
      setTourOpen(true);
    }, 120);
  };

  useEffect(() => {
    const cleanCompany = (state.companyName ?? '').trim();
    document.title =
      state.showCompanyName && cleanCompany
        ? `ClaviTech · ${cleanCompany} — Gestão Inteligente de Claviculário`
        : 'ClaviTech — Gestão Inteligente de Claviculário';
  }, [state.companyName, state.showCompanyName]);

  useEffect(() => {
    if (isExclusiveLink || isPreviewExclusive || !authenticatedUser) {
      if (activePortal !== 'solicitante') {
        setActivePortal('solicitante');
      }
      return;
    }

    if (
      isOperatorRole &&
      (activePortal === 'administrador' ||
        (activePortal === 'dashboard' && !operatorShowDashboard) ||
        (activePortal === 'solicitante' && !operatorShowRequester))
    ) {
      setActivePortal('operador');
    }
  }, [
    authenticatedUser,
    isOperatorRole,
    operatorShowDashboard,
    operatorShowRequester,
    activePortal,
    isExclusiveLink,
    isPreviewExclusive,
  ]);

  const overdueCount = useMemo(
    () => state.reservations.filter((r) => r.status === 'Atrasada').length,
    [state.reservations],
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      keyVaultEngine.syncOverdueStatuses();
    }, 15_000);
    return () => window.clearInterval(interval);
  }, []);

  const ensureServerSessionForUser = async (user: OperatorUser) => {
    if (hasStaffAuthToken()) return;
    const sessionRes = await createStaffSession(user.registration, user.pin);
    if (sessionRes.ok && user.role === 'Administrador') {
      await syncOperatorsWithServer(keyVaultEngine.getState().operators);
      const localServers = keyVaultEngine.getState().notificationServers;
      if (localServers) {
        await saveServerNotificationConfig(localServers, {});
      }
    }
  };

  useEffect(() => {
    if (!authenticatedUser || isExclusiveLink || isPreviewExclusive) return;
    ensureServerSessionForUser(authenticatedUser);
  }, [authenticatedUser, isExclusiveLink, isPreviewExclusive]);

  useEffect(() => {
    if (!authenticatedUser || isExclusiveLink || isPreviewExclusive) return;
    const policy =
      state.notificationServers?.policy ?? DEFAULT_NOTIFICATION_SERVERS_CONFIG.policy;
    if (!policy.autoSendOnOverdue) return;

    const hasActiveServer = Boolean(
      state.notificationServers?.smtp.enabled ||
        state.notificationServers?.whatsapp.enabled ||
        state.notificationServers?.webhook.enabled ||
        state.notificationServers?.sms.enabled,
    );
    if (!hasActiveServer) return;

    const runAutoChargeCycle = async () => {
      if (!hasStaffAuthToken()) return;
      const now = Date.now();
      const intervalMs = Math.max(5, policy.repeatIntervalMinutes) * 60_000;
      const maxCharges = Math.max(1, policy.maxAutoCharges);
      const currentState = keyVaultEngine.getState();

      const dueForAutoCharge = currentState.reservations.filter((r) => {
        if (r.status !== 'Atrasada') return false;
        if (r.chargeCount >= maxCharges) return false;
        if (!r.lastChargedAt) return true;
        return now - new Date(r.lastChargedAt).getTime() >= intervalMs;
      });

      for (const res of dueForAutoCharge) {
        const key = currentState.keys.find((k) => k.id === res.keyId);
        if (!key) continue;
        const updated = keyVaultEngine.chargeOverdueRequester(
          res.id,
          'Servidor Automático ClaviTech',
        );
        if (!updated) continue;

        const overdueDuration = formatOverdueDuration(updated.dueAt);
        const dueFormatted = new Date(updated.dueAt).toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
        const vars = {
          nome: updated.requester.fullName,
          matricula: updated.requester.registration,
          chave: key.code,
          sala: key.name,
          andar: key.floor,
          atraso: overdueDuration,
          prazo: dueFormatted,
        };
        const smtpSubject =
          currentState.notificationServers?.smtp.subjectTemplate ??
          DEFAULT_NOTIFICATION_SERVERS_CONFIG.smtp.subjectTemplate;

        await dispatchOverdueNotification({
          requester: updated.requester,
          key: {
            code: key.code,
            name: key.name,
            floor: key.floor,
            cabinet: key.cabinet,
            slotFormatted: key.slotFormatted,
          },
          dueAt: updated.dueAt,
          overdueDuration,
          chargeCount: updated.chargeCount,
          isAutomatic: true,
          subjectText: renderCollectionTemplate(smtpSubject, vars),
          messageText: renderCollectionTemplate(policy.messageTemplate, vars),
        });
      }
    };

    const timer = window.setInterval(() => {
      runAutoChargeCycle();
    }, 30_000);
    runAutoChargeCycle();

    return () => window.clearInterval(timer);
  }, [
    authenticatedUser,
    isExclusiveLink,
    isPreviewExclusive,
    state.notificationServers,
    overdueCount,
  ]);

  const handleToggleColorMode = () => {
    const next: ColorMode = colorMode === 'dark' ? 'light' : 'dark';
    setColorMode(next);
    saveColorMode(next);
  };

  const handleChangeColorModeFromAdmin = (mode: ColorMode) => {
    setColorMode(mode);
    applyColorModeToDocument(mode);
  };

  const handleLoginSuccess = (user: OperatorUser) => {
    setAuthenticatedUserId(user.id);
    setRequesterPortalGuest(false);
    if (user.role === 'Operador') {
      resetOperatorSessionMinimalMode();
      setOperatorMinimalMode(true);
    } else {
      setOperatorMinimalMode(getStoredMinimalModeForRole(user.role));
    }
    try {
      window.sessionStorage.setItem(SESSION_STAFF_KEY, user.id);
    } catch {
      // Ignore
    }
    setLoginModalOpen(false);
    const requestedTarget = pendingPortal;
    setPendingPortal(null);
    setActivePortal(
      user.role === 'Operador'
        ? requestedTarget &&
          (requestedTarget === 'operador' ||
            (requestedTarget === 'dashboard' && operatorShowDashboard) ||
            (requestedTarget === 'solicitante' && operatorShowRequester))
          ? requestedTarget
          : 'operador'
        : (requestedTarget ?? 'dashboard'),
    );

    const latestReservations = keyVaultEngine.getState().reservations;
    const now = new Date();
    const todayApprovedSorted = latestReservations
      .filter((r) => {
        if (r.status !== 'Aprovada') return false;
        const d = new Date(r.pickupAt);
        return (
          d.getFullYear() === now.getFullYear() &&
          d.getMonth() === now.getMonth() &&
          d.getDate() === now.getDate()
        );
      })
      .sort((a, b) => new Date(a.pickupAt).getTime() - new Date(b.pickupAt).getTime())
      .map((r) => r.id);

    knownApprovedReservationIdsRef.current = new Set(
      latestReservations.filter((r) => r.status === 'Aprovada').map((r) => r.id),
    );

    if (todayApprovedSorted.length > 0) {
      setReservationAlertMode('daily-login');
      setReservationAlertQueue(todayApprovedSorted);
      soundAlert.playReservationAlert();
    }

    ensureServerSessionForUser(user);
  };

  const handleLogout = () => {
    clearStaffAuthToken();
    setAuthenticatedUserId(null);
    resetOperatorSessionMinimalMode();
    try {
      window.sessionStorage.removeItem(SESSION_STAFF_KEY);
    } catch {
      // Ignore
    }
    setActivePortal('solicitante');
    setRequesterPortalGuest(false);
    setSidebarOpen(false);
  };

  const handleTestOverdueAlert = () => {
    if (!authenticatedUser) return;
    keyVaultEngine.simulateOverdueAlert();
    if (activePortal === 'solicitante') {
      setActivePortal('operador');
    }
  };

  const handleSelectNavPortal = (portal: PortalRole) => {
    collapseAll();
    if (portal === 'solicitante') {
      if (isOperatorRole && !operatorShowRequester) {
        return;
      }
      setActivePortal('solicitante');
      return;
    }

    if (portal === 'dashboard' && isOperatorRole && !operatorShowDashboard) {
      return;
    }

    if (portal === 'administrador' && authenticatedUser?.role !== 'Administrador') {
      return;
    }

    if (!authenticatedUser) {
      setPendingPortal(portal);
      setLoginModalOpen(true);
      return;
    }

    setActivePortal(portal);
  };

  const handleNavigateFromHelp = (portal: PortalRole, targetSubTab?: string) => {
    handleSelectNavPortal(portal);
    if (portal === 'operador' && authenticatedUser) {
      if (targetSubTab === 'full-view') {
        setOperatorMinimalMode(false);
        saveMinimalModeForRole(authenticatedUser.role, false);
      } else if (targetSubTab === 'minimal-view') {
        setOperatorMinimalMode(true);
        saveMinimalModeForRole(authenticatedUser.role, true);
      }
    }
    if (targetSubTab) {
      setPortalSubTabTarget({
        portal,
        subTab: targetSubTab,
        nonce: Date.now(),
      });
    }
  };

  // Exclusive Requester Mode (Wall QR Code)
  if (isExclusiveLink || isPreviewExclusive) {
    return (
      <div className="min-h-[100dvh] bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col overflow-x-clip">
        <TopNavbar
          variant="exclusive"
          isOnline={isOnline}
          colorMode={colorMode}
          onToggleColorMode={handleToggleColorMode}
          onOpenHelpCenter={() => setHelpCenterOpen(true)}
          leftSlot={
            <BrandLogo
              companyLogo={state.companyLogo}
              companyName={state.companyName}
              showCompanyName={state.showCompanyName}
            />
          }
          rightExtraSlot={
            isPreviewExclusive && !isExclusiveLink ? (
              <button
                type="button"
                onClick={() => setIsPreviewExclusive(false)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar ao Painel
              </button>
            ) : undefined
          }
        />

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-5 sm:px-8 sm:py-6">
          <RequesterPortal state={state} />
        </main>

        <HelpCenterModal
          isOpen={helpCenterOpen}
          activePortal="solicitante"
          isAdmin={false}
          state={state}
          currentUser={null}
          onClose={() => setHelpCenterOpen(false)}
          onStartTour={handleStartTour}
        />

        <SpotlightTourOverlay
          isOpen={tourOpen}
          profile="solicitante"
          onClose={() => setTourOpen(false)}
          onComplete={() => {
            markTourSeen();
            setTourOpen(false);
          }}
        />

        {authenticatedUser && (
          <ReservationAlertPopup
            state={state}
            reservationIds={reservationAlertQueue}
            mode={reservationAlertMode}
            operatorLabel={`${authenticatedUser.fullName} (${authenticatedUser.registration})`}
            isAdminContext={authenticatedUser.role === 'Administrador'}
            onDismissOne={(id) =>
              setReservationAlertQueue((prev) => prev.filter((item) => item !== id))
            }
            onDismissAll={() => setReservationAlertQueue([])}
            onLocateInCabinet={() => {
              setIsPreviewExclusive(false);
              setActivePortal('operador');
            }}
          />
        )}
      </div>
    );
  }

  // Default Landing View: Full-page Login Screen when unauthenticated
  if (!authenticatedUser && !requesterPortalGuest && !isExclusiveLink && !isPreviewExclusive) {
    return (
      <>
        <StaffLoginModal
          isOpen
          mode="page"
          operators={state.operators}
          companyName={state.companyName}
          companyLogo={state.companyLogo}
          showCompanyName={state.showCompanyName}
          onClose={() => {}}
          onLoginSuccess={handleLoginSuccess}
          onOpenRequesterPortal={() => {
            setRequesterPortalGuest(true);
            setActivePortal('solicitante');
          }}
          onOpenLgpdPolicy={() => setLgpdFooterModalOpen(true)}
          onOpenHelpCenter={() => setHelpCenterOpen(true)}
        />

        <HelpCenterModal
          isOpen={helpCenterOpen}
          activePortal="solicitante"
          isAdmin={false}
          state={state}
          currentUser={null}
          onClose={() => setHelpCenterOpen(false)}
          onStartTour={handleStartTour}
        />

        <LgpdPolicyModal
          isOpen={lgpdFooterModalOpen}
          onClose={() => setLgpdFooterModalOpen(false)}
          companyName={state.companyName}
          retentionDays={state.lgpdSettings?.retentionDays}
        />
      </>
    );
  }

  const staffLabel = authenticatedUser
    ? `${authenticatedUser.fullName} (${authenticatedUser.registration})`
    : 'Equipe';

  const simulatedAlertCount = state.reservations.filter((r) =>
    r.id.startsWith('res-sim-'),
  ).length;

  const navItems: SidebarNavItem[] = [
    ...(!isOperatorRole || operatorShowDashboard
      ? [
          {
            id: 'dashboard' as const,
            label: 'Dashboard',
            icon: LayoutDashboard,
            locked: !authenticatedUser,
          },
        ]
      : []),
    {
      id: 'operador',
      label: 'Operador',
      icon: KeyRound,
      locked: !authenticatedUser,
      badge: authenticatedUser && overdueCount > 0 ? overdueCount : undefined,
    },
    ...(!isOperatorRole || operatorShowRequester
      ? [
          {
            id: 'solicitante' as const,
            label: 'Solicitante',
            icon: ClipboardList,
            locked: false,
          },
        ]
      : []),
    ...(authenticatedUser?.role === 'Administrador'
      ? [
          {
            id: 'administrador' as const,
            label: 'Administrador',
            icon: ShieldCheck,
            locked: false,
          },
        ]
      : []),
  ];

  const homePortal: PortalRole = authenticatedUser
    ? isOperatorRole && !operatorShowDashboard
      ? 'operador'
      : 'dashboard'
    : 'solicitante';

  const isOperatorMinimalShell = Boolean(
    authenticatedUser &&
      activePortal === 'operador' &&
      operatorMinimalMode &&
      !isExclusiveLink &&
      !isPreviewExclusive,
  );

  const userInitials = authenticatedUser
    ? authenticatedUser.fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('')
    : '';

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-app)] text-[var(--text-primary)] flex overflow-x-clip">
      {!isOperatorMinimalShell && (
        <Sidebar
          asideRef={asideRef}
          isOpen={sidebarOpen}
          isPinned={sidebarPinned}
          isHoverExpanded={sidebarHoverExpanded}
          isDesktop={isDesktop}
          isExpandedDesktop={isExpandedDesktop}
          isCompactVisual={isCompactVisual}
          activePortal={activePortal}
          navItems={navItems}
          companyLogo={state.companyLogo}
          companyName={state.companyName}
          showCompanyName={state.showCompanyName}
          homePortal={homePortal}
          authenticatedUser={authenticatedUser}
          userInitials={userInitials}
          authenticatedUserSchedule={
            authenticatedUserSchedule
              ? {
                  summary: authenticatedUserSchedule.summary,
                  status: authenticatedUserSchedule.eval.status,
                  statusLabel: authenticatedUserSchedule.eval.statusLabel,
                }
              : null
          }
          onCloseMobile={() => setSidebarOpen(false)}
          onMouseEnter={handleSidebarMouseEnter}
          onMouseLeave={handleSidebarMouseLeave}
          onFocusExpand={() => {
            clearSidebarCollapseTimer();
            setSidebarHoverExpanded(true);
          }}
          onBlurCollapse={() => setSidebarHoverExpanded(false)}
          onTogglePin={handleToggleSidebarPin}
          onSelectPortal={handleSelectNavPortal}
          onOpenHelpCenter={() => setHelpCenterOpen(true)}
          onOpenShiftHandover={() => setShiftHandoverOpen(true)}
          onTestOverdueAlert={handleTestOverdueAlert}
          simulatedAlertCount={simulatedAlertCount}
          onClearOverdueTest={() => setConfirmDeleteAlertTest(true)}
          onOpenLogin={() => {
            setPendingPortal(null);
            setLoginModalOpen(true);
          }}
        />
      )}

      {/* Main Content Shell (auto-retractable offset: 72px rail in auto mode, 240px when pinned, 0 in operator minimal shell) */}
      <div
        onMouseDown={() => {
          if (sidebarHoverExpanded) {
            clearSidebarCollapseTimer();
            setSidebarHoverExpanded(false);
          }
        }}
        className={`flex flex-1 flex-col min-w-0 lg:transition-[padding-left] lg:duration-200 lg:ease-out ${
          isOperatorMinimalShell ? 'pl-0' : sidebarPinned ? 'lg:pl-[240px]' : 'lg:pl-[72px]'
        }`}
      >
        {!isOperatorMinimalShell && (
          <TopNavbar
            variant="shell"
            isOnline={isOnline}
            colorMode={colorMode}
            onToggleColorMode={handleToggleColorMode}
            onOpenHelpCenter={() => setHelpCenterOpen(true)}
            leftSlot={
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Abrir menu lateral"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] lg:hidden cursor-pointer"
                >
                  <Menu className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleToggleSidebarPin}
                  title={
                    sidebarPinned
                      ? 'Recolher menu automaticamente'
                      : 'Fixar menu principal aberto'
                  }
                  aria-label={
                    sidebarPinned
                      ? 'Recolher menu automaticamente'
                      : 'Fixar menu principal aberto'
                  }
                  className="hidden lg:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] cursor-pointer"
                >
                  {sidebarPinned ? (
                    <PanelLeftClose className="h-4 w-4" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" />
                  )}
                </button>

                <div className="min-w-0">
                  <span className="block truncate text-xs font-bold text-[var(--text-primary)] sm:text-sm">
                    {PORTAL_TITLES[activePortal]}
                  </span>
                  <span className="hidden sm:block truncate text-[11px] text-[var(--text-secondary)]">
                    Claviculário Eletrônico Corporativo
                  </span>
                </div>
              </div>
            }
            rightExtraSlot={
              authenticatedUser ? (
                <>
                  <button
                    type="button"
                    data-tour="shift-handover"
                    onClick={() => setShiftHandoverOpen(true)}
                    title="Conferir resumo e registrar recebimento do turno"
                    className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                    Passagem de Turno
                  </button>

                  <button
                    type="button"
                    onClick={handleTestOverdueAlert}
                    className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Testar Alerta
                  </button>

                  {simulatedAlertCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAlertTest(true)}
                      title="Excluir reserva(s) simulada(s) pelo teste de alerta"
                      className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                      Excluir Teste ({simulatedAlertCount})
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleLogout}
                    title={`Conectado como ${authenticatedUser.fullName}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" />
                    Sair
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPendingPortal(null);
                    setLoginModalOpen(true);
                  }}
                  style={{ backgroundColor: 'var(--primary-color)' }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  Entrar
                </button>
              )
            }
          />
        )}

        {/* Main Content */}
        <main
          id="top"
          className={
            isOperatorMinimalShell
              ? 'w-full max-w-none flex-1 px-2.5 py-2 sm:px-4 sm:py-2.5'
              : 'mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8'
          }
        >
          {(!authenticatedUser ||
            (activePortal === 'solicitante' && (!isOperatorRole || operatorShowRequester))) && (
            <RequesterPortal state={state} />
          )}

          {authenticatedUser &&
            activePortal === 'dashboard' &&
            (!isOperatorRole || operatorShowDashboard) && (
              <OperationalDashboard
                state={state}
                currentUser={authenticatedUser}
                onNavigatePortal={handleSelectNavPortal}
              />
            )}

          {authenticatedUser && activePortal === 'operador' && (
            <OperatorPortal
              state={state}
              operatorLabel={staffLabel}
              canAllocateSlots={authenticatedUser.role === 'Administrador'}
              onOpenWallQr={() => setWallQrModalOpen(true)}
              minimalMode={operatorMinimalMode}
              onToggleMinimalMode={() => {
                setOperatorMinimalMode((prev) => {
                  const next = !prev;
                  saveMinimalModeForRole(authenticatedUser.role, next);
                  return next;
                });
              }}
              onLogout={handleLogout}
              onOpenHelpCenter={() => setHelpCenterOpen(true)}
              requestedSubTab={
                portalSubTabTarget?.portal === 'operador' ? portalSubTabTarget : null
              }
            />
          )}

          {authenticatedUser &&
            authenticatedUser.role === 'Administrador' &&
            activePortal === 'administrador' && (
              <AdminPortal
                state={state}
                adminLabel={staffLabel}
                onOpenWallQr={() => setWallQrModalOpen(true)}
                colorMode={colorMode}
                onChangeColorMode={handleChangeColorModeFromAdmin}
                requestedSubTab={
                  portalSubTabTarget?.portal === 'administrador' ? portalSubTabTarget : null
                }
              />
            )}
        </main>

        {/* Quiet Footer */}
        {!isOperatorMinimalShell && (
        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-3.5">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--text-secondary)] sm:px-6 lg:px-8">
            <span>ClaviTech · Claviculário Eletrônico Corporativo</span>

            {authenticatedUser?.role === 'Administrador' &&
              (confirmDemoReset ? (
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-red-600 dark:text-red-400">
                    Confirmar restauração total?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      keyVaultEngine.resetDemoData();
                      setConfirmDemoReset(false);
                    }}
                    className="rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 cursor-pointer"
                  >
                    Sim, restaurar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDemoReset(false)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDemoReset(true)}
                  className="font-medium text-[var(--text-secondary)] hover:text-[var(--primary-color)] hover:underline cursor-pointer"
                >
                  Restaurar dados iniciais
                </button>
              ))}
            <button
              type="button"
              onClick={() => setLgpdFooterModalOpen(true)}
              className="font-medium text-[var(--primary-color)] hover:underline cursor-pointer"
            >
              Política de Privacidade (LGPD · Lei nº 13.709/2018)
            </button>
          </div>
        </footer>
        )}
      </div>

      <StaffLoginModal
        isOpen={loginModalOpen}
        mode="modal"
        operators={state.operators}
        companyName={state.companyName}
        companyLogo={state.companyLogo}
        showCompanyName={state.showCompanyName}
        onClose={() => {
          setLoginModalOpen(false);
          setPendingPortal(null);
        }}
        onLoginSuccess={handleLoginSuccess}
        onOpenRequesterPortal={() => {
          setLoginModalOpen(false);
          setPendingPortal(null);
          setRequesterPortalGuest(true);
          setActivePortal('solicitante');
        }}
        onOpenLgpdPolicy={() => setLgpdFooterModalOpen(true)}
        onOpenHelpCenter={() => setHelpCenterOpen(true)}
      />

      <WallQrCodeModal
        isOpen={wallQrModalOpen}
        companyLogo={state.companyLogo}
        companyName={state.companyName}
        showCompanyName={state.showCompanyName}
        onClose={() => setWallQrModalOpen(false)}
        onPreviewExclusiveMode={() => setIsPreviewExclusive(true)}
      />

      {authenticatedUser && (
        <ShiftHandoverModal
          isOpen={shiftHandoverOpen}
          state={state}
          currentUser={authenticatedUser}
          onClose={() => setShiftHandoverOpen(false)}
          onConfirmed={(msg) => {
            setHandoverToast(msg);
            window.setTimeout(() => setHandoverToast(null), 5000);
          }}
        />
      )}

      {handoverToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-3 right-3 sm:left-auto sm:bottom-5 sm:right-5 z-50 flex sm:max-w-sm items-start gap-3 rounded-2xl border border-emerald-200 bg-[var(--bg-surface)] px-4 py-3.5 text-[var(--text-primary)] shadow-xl dark:border-emerald-800/70"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary-color)]" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-xs font-bold text-[var(--text-primary)]">Turno Confirmado</p>
            <p className="text-xs text-[var(--text-secondary)] leading-snug">{handoverToast}</p>
          </div>
          <button
            type="button"
            onClick={() => setHandoverToast(null)}
            aria-label="Fechar notificação"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <HelpCenterModal
        isOpen={helpCenterOpen}
        activePortal={authenticatedUser ? activePortal : 'solicitante'}
        isAdmin={authenticatedUser?.role === 'Administrador'}
        state={state}
        currentUser={authenticatedUser}
        isAuthenticated={Boolean(authenticatedUser)}
        canOperatorAccessDashboard={operatorShowDashboard}
        canOperatorAccessRequester={operatorShowRequester}
        onClose={() => setHelpCenterOpen(false)}
        onStartTour={handleStartTour}
        onNavigateToFeature={handleNavigateFromHelp}
      />

      <SpotlightTourOverlay
        isOpen={tourOpen}
        profile={tourProfile}
        onClose={() => setTourOpen(false)}
        onComplete={() => {
          markTourSeen();
          setTourOpen(false);
        }}
      />

      {showFirstAccessTourHint && !tourOpen && !helpCenterOpen && !loginModalOpen && (
        <div
          role="region"
          aria-label="Boas-vindas e tour guiado"
          className="fixed bottom-4 left-3 right-3 sm:left-auto sm:bottom-5 sm:right-5 z-40 flex sm:max-w-sm items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xl"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: 'var(--primary-color)' }}
          >
            <Compass className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Primeiro acesso ao ClaviTech?
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Faça um tour rápido pelos controles da tela ou abra a Central de Ajuda (? / F1).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleStartTour(
                    resolveHelpProfileFromPortal(
                      authenticatedUser ? activePortal : 'solicitante',
                      authenticatedUser?.role === 'Administrador',
                    ),
                  )
                }
                style={{ backgroundColor: 'var(--primary-color)' }}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
              >
                Iniciar Tour Guiado
              </button>
              <button
                type="button"
                onClick={markTourSeen}
                className="inline-flex min-h-[30px] items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
              >
                Agora não
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={markTourSeen}
            aria-label="Dispensar boas-vindas"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <ConfirmActionModal
        isOpen={confirmDeleteAlertTest}
        title="Excluir teste de alerta?"
        description={`Deseja realmente excluir ${simulatedAlertCount} registro(s) de teste de alerta simulado(s)?`}
        details={[
          'As reservas simuladas (Marcos Vinícius Almeida) serão removidas imediatamente.',
          'As chaves afetadas retornarão ao status Disponível e os logs da simulação serão limpos.',
        ]}
        confirmLabel="Sim, Excluir Teste"
        cancelLabel="Cancelar"
        onCancel={() => setConfirmDeleteAlertTest(false)}
        onConfirm={() => {
          keyVaultEngine.clearSimulatedOverdueAlerts(staffLabel);
          setConfirmDeleteAlertTest(false);
        }}
      />

      <LgpdPolicyModal
        isOpen={lgpdFooterModalOpen}
        onClose={() => setLgpdFooterModalOpen(false)}
        companyName={state.companyName}
        retentionDays={state.lgpdSettings?.retentionDays}
      />
      <ConfirmActionModal
        isOpen={confirmDeleteAlertTest}
        title="Excluir teste de alerta?"
        description={`Deseja realmente excluir ${simulatedAlertCount} registro(s) de teste de alerta simulado(s)?`}
        details={[
          'As reservas simuladas (Marcos Vinícius Almeida) serão removidas imediatamente.',
          'As chaves afetadas retornarão ao status Disponível e os logs da simulação serão limpos.',
        ]}
        confirmLabel="Sim, Excluir Teste"
        cancelLabel="Cancelar"
        onCancel={() => setConfirmDeleteAlertTest(false)}
        onConfirm={() => {
          keyVaultEngine.clearSimulatedOverdueAlerts(staffLabel);
          setConfirmDeleteAlertTest(false);
        }}
      />

      <LgpdPolicyModal
        isOpen={lgpdFooterModalOpen}
        onClose={() => setLgpdFooterModalOpen(false)}
        companyName={state.companyName}
        retentionDays={state.lgpdSettings?.retentionDays}
      />

      {authenticatedUser && (
        <ReservationAlertPopup
          state={state}
          reservationIds={reservationAlertQueue}
          mode={reservationAlertMode}
          operatorLabel={staffLabel}
          isAdminContext={authenticatedUser.role === 'Administrador'}
          onDismissOne={(id) =>
            setReservationAlertQueue((prev) => prev.filter((item) => item !== id))
          }
          onDismissAll={() => setReservationAlertQueue([])}
          onLocateInCabinet={() => {
            if (activePortal !== 'operador') {
              setActivePortal('operador');
            }
          }}
        />
      )}
    </div>
  );
}
