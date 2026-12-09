"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CloudOff, RefreshCw, WifiOff } from "lucide-react";
import { PWA_UI_COPY } from "@/lib/i18n/pwa";
import {
  listQueuedMutations,
  removeSyncedMutations,
} from "@/lib/pwa/offline-db";
import { toast } from "@/components/ui/toast";

export type ShellPreference = "auto" | "web" | "webapp";
export type ResolvedShell = "web" | "webapp";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaContextValue {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  syncNow: () => Promise<void>;
  shellPreference: ShellPreference;
  resolvedShell: ResolvedShell;
  setShellPreference: (mode: ShellPreference) => void;
  isStandalone: boolean;
  isIosSafari: boolean;
  canNativeInstall: boolean;
  promptInstall: () => Promise<void>;
}

const PwaContext = React.createContext<PwaContextValue | null>(null);

const SHELL_STORAGE_KEY = "cadenza-shell-mode";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function getOnlineSnapshot() {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

function getOnlineServerSnapshot() {
  return true;
}

function subscribeShellPref(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("cadenza:shell-changed", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("cadenza:shell-changed", cb);
  };
}

function getShellPrefSnapshot(): ShellPreference {
  try {
    const val = localStorage.getItem(SHELL_STORAGE_KEY);
    if (val === "web" || val === "webapp" || val === "auto") return val;
  } catch {
    // Ignore storage errors
  }
  return "auto";
}

function getShellPrefServerSnapshot(): ShellPreference {
  return "auto";
}

function subscribeStandalone(cb: () => void) {
  const mql = window.matchMedia("(display-mode: standalone)");
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}

function getStandaloneSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  const iosStandalone =
    "standalone" in window.navigator &&
    Boolean((window.navigator as { standalone?: boolean }).standalone);
  return (
    iosStandalone || window.matchMedia("(display-mode: standalone)").matches
  );
}

function getStandaloneServerSnapshot(): boolean {
  return false;
}

function getIosSafariSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

function subscribeNoop() {
  return () => {};
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const isOnline = React.useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getOnlineServerSnapshot,
  );
  const shellPreference = React.useSyncExternalStore(
    subscribeShellPref,
    getShellPrefSnapshot,
    getShellPrefServerSnapshot,
  );
  const isStandalone = React.useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    getStandaloneServerSnapshot,
  );

  const [pendingCount, setPendingCount] = React.useState(0);
  const [isSyncing, setIsSyncing] = React.useState(false);
  const syncInFlightRef = React.useRef(false);
  const [installEvent, setInstallEvent] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const isIosSafari = React.useSyncExternalStore(
    subscribeNoop,
    getIosSafariSnapshot,
    () => false,
  );

  const resolvedShell: ResolvedShell =
    shellPreference === "auto"
      ? isStandalone
        ? "webapp"
        : "web"
      : shellPreference;

  React.useEffect(() => {
    document.documentElement.setAttribute("data-shell", resolvedShell);
  }, [resolvedShell]);

  // Register Serwist Service Worker cleanly
  React.useEffect(() => {
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      navigator.serviceWorker
        .register("/serwist/sw.js", { scope: "/" })
        .catch(() => {
          // Non-fatal in unsupported / private contexts
        });
    }
  }, []);

  // Listen for native beforeinstallprompt
  React.useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setInstallEvent(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const refreshPendingCount = React.useCallback(async () => {
    const items = await listQueuedMutations();
    setPendingCount(items.length);
  }, []);

  const syncNow = React.useCallback(async () => {
    if (
      syncInFlightRef.current ||
      (typeof navigator !== "undefined" && !navigator.onLine)
    ) {
      return;
    }

    const queue = await listQueuedMutations();
    setPendingCount(queue.length);
    if (queue.length === 0) return;

    syncInFlightRef.current = true;
    setIsSyncing(true);
    try {
      const response = await fetch("/api/pwa/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mutations: queue }),
      });

      if (!response.ok) return;

      const data = (await response.json()) as {
        results: Array<{
          id: string;
          status: "applied" | "skipped_older" | "error";
        }>;
      };

      const doneIds = data.results
        .filter((r) => r.status === "applied" || r.status === "skipped_older")
        .map((r) => r.id);

      const appliedCount = data.results.filter(
        (r) => r.status === "applied",
      ).length;
      const skippedCount = data.results.filter(
        (r) => r.status === "skipped_older",
      ).length;

      if (doneIds.length > 0) {
        await removeSyncedMutations(doneIds);
        await refreshPendingCount();
        toast.success(
          PWA_UI_COPY.banner.syncDoneToast(appliedCount, skippedCount),
        );
        router.refresh();
      }
    } catch {
      // Remain queued until network is stable
    } finally {
      syncInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, [refreshPendingCount, router]);

  // Listen to queue changes & online reconnect events, plus initial async sync
  React.useEffect(() => {
    let active = true;

    const loadAndMaybeSync = async () => {
      const items = await listQueuedMutations();
      if (!active) return;
      setPendingCount(items.length);
      if (items.length > 0 && navigator.onLine) {
        await syncNow();
      }
    };

    void loadAndMaybeSync();

    const handleQueueUpdate = () => {
      void listQueuedMutations().then((items) => {
        if (active) setPendingCount(items.length);
      });
    };
    const handleOnline = () => {
      void syncNow();
    };

    window.addEventListener("cadenza:queue-updated", handleQueueUpdate);
    window.addEventListener("online", handleOnline);
    return () => {
      active = false;
      window.removeEventListener("cadenza:queue-updated", handleQueueUpdate);
      window.removeEventListener("online", handleOnline);
    };
  }, [syncNow]);

  const setShellPreference = React.useCallback((mode: ShellPreference) => {
    try {
      localStorage.setItem(SHELL_STORAGE_KEY, mode);
      window.dispatchEvent(new CustomEvent("cadenza:shell-changed"));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const promptInstall = React.useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }, [installEvent]);

  const value = React.useMemo<PwaContextValue>(
    () => ({
      isOnline,
      pendingCount,
      isSyncing,
      syncNow,
      shellPreference,
      resolvedShell,
      setShellPreference,
      isStandalone,
      isIosSafari,
      canNativeInstall: Boolean(installEvent),
      promptInstall,
    }),
    [
      isOnline,
      pendingCount,
      isSyncing,
      syncNow,
      shellPreference,
      resolvedShell,
      setShellPreference,
      isStandalone,
      isIosSafari,
      installEvent,
      promptInstall,
    ],
  );

  return (
    <PwaContext.Provider value={value}>
      {!isOnline || pendingCount > 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="sticky top-0 z-40 border-b border-border bg-surface-2/95 px-4 py-2.5 backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-foreground">
              {!isOnline ? (
                <WifiOff
                  className="h-4 w-4 shrink-0 text-warning-strong dark:text-warning"
                  aria-hidden="true"
                />
              ) : (
                <CloudOff
                  className="h-4 w-4 shrink-0 text-secondary"
                  aria-hidden="true"
                />
              )}
              <div>
                <span className="font-bold">
                  {!isOnline
                    ? PWA_UI_COPY.banner.offlineTitle
                    : PWA_UI_COPY.banner.pendingTitle(pendingCount)}
                </span>
                {!isOnline && pendingCount > 0 ? (
                  <span className="ml-1.5 text-muted">
                    ({PWA_UI_COPY.banner.pendingTitle(pendingCount)})
                  </span>
                ) : null}
              </div>
            </div>

            {isOnline && pendingCount > 0 ? (
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={isSyncing}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1 font-sans text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {isSyncing
                    ? PWA_UI_COPY.banner.syncingLabel
                    : PWA_UI_COPY.banner.syncNowBtn}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {children}
    </PwaContext.Provider>
  );
}

export function usePwa(): PwaContextValue {
  const ctx = React.useContext(PwaContext);
  if (!ctx) {
    return {
      isOnline: true,
      pendingCount: 0,
      isSyncing: false,
      syncNow: async () => {},
      shellPreference: "auto",
      resolvedShell: "web",
      setShellPreference: () => {},
      isStandalone: false,
      isIosSafari: false,
      canNativeInstall: false,
      promptInstall: async () => {},
    };
  }
  return ctx;
}
