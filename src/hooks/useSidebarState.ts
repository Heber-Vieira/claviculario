import { useEffect, useRef, useState } from 'react';

const SIDEBAR_PINNED_STORAGE_KEY = 'clavitech_sidebar_pinned';

function getInitialSidebarPinned(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.innerWidth < 1280) return false;
    return window.localStorage.getItem(SIDEBAR_PINNED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface UseSidebarStateOptions {
  collapseOn?: boolean;
}

/**
 * Manages responsive sidebar open/pin/hover-expand state, resize behavior, and persistence.
 */
export function useSidebarState({ collapseOn = false }: UseSidebarStateOptions = {}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState<boolean>(() => getInitialSidebarPinned());
  const [sidebarHoverExpanded, setSidebarHoverExpanded] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );
  const asideRef = useRef<HTMLElement | null>(null);
  const sidebarCollapseTimerRef = useRef<number | null>(null);

  const clearSidebarCollapseTimer = () => {
    if (sidebarCollapseTimerRef.current !== null) {
      window.clearTimeout(sidebarCollapseTimerRef.current);
      sidebarCollapseTimerRef.current = null;
    }
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_PINNED_STORAGE_KEY, String(sidebarPinned));
    } catch {
      // Ignore
    }
  }, [sidebarPinned]);

  useEffect(() => {
    const handleResize = () => {
      const nextWidth = window.innerWidth;
      setViewportWidth(nextWidth);
      if (nextWidth < 1280) {
        setSidebarHoverExpanded(false);
        setSidebarPinned((prev) => (prev ? false : prev));
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (collapseOn) {
      setSidebarHoverExpanded(false);
    }
  }, [collapseOn]);

  useEffect(() => {
    return () => {
      if (sidebarCollapseTimerRef.current !== null) {
        window.clearTimeout(sidebarCollapseTimerRef.current);
      }
    };
  }, []);

  const handleSidebarMouseEnter = () => {
    if (viewportWidth < 1024 || sidebarPinned) return;
    clearSidebarCollapseTimer();
    setSidebarHoverExpanded(true);
  };

  const handleSidebarMouseLeave = () => {
    if (viewportWidth < 1024 || sidebarPinned) return;
    clearSidebarCollapseTimer();
    sidebarCollapseTimerRef.current = window.setTimeout(() => {
      setSidebarHoverExpanded(false);
      sidebarCollapseTimerRef.current = null;
    }, 220);
  };

  const handleToggleSidebarPin = () => {
    clearSidebarCollapseTimer();
    setSidebarPinned((prev) => {
      setSidebarHoverExpanded(false);
      return !prev;
    });
  };

  const collapseAll = () => {
    clearSidebarCollapseTimer();
    setSidebarOpen(false);
    setSidebarHoverExpanded(false);
  };

  const isDesktop = viewportWidth >= 1024;
  const isExpandedDesktop = sidebarPinned || sidebarHoverExpanded;
  const isCompactVisual = isDesktop && !isExpandedDesktop;

  return {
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
  };
}
