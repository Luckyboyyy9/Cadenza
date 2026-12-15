"use client";

import * as React from "react";
import { Bell, BellOff, BellRing, Clock, Loader2, Send, X } from "lucide-react";
import { COACH_UI_COPY } from "@/lib/i18n/coach-exercises";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { StickerChip } from "@/components/ui/sticker-chip";
import { toast } from "@/components/ui/toast";

interface NotificationPermissionCardProps {
  compact?: boolean;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const REMINDER_HOURS = [5, 6, 7, 16, 17, 18, 19, 20] as const;

export function NotificationPermissionCard({
  compact = false,
}: NotificationPermissionCardProps) {
  const copy = COACH_UI_COPY.pushCard;

  const [ready, setReady] = React.useState(false);
  const [supported, setSupported] = React.useState(false);
  const [vapidPublicKey, setVapidPublicKey] = React.useState<string | null>(
    null,
  );
  const [activeEndpoint, setActiveEndpoint] = React.useState<string | null>(
    null,
  );
  const [reminderHour, setReminderHour] = React.useState<number>(6);
  const [permissionState, setPermissionState] =
    React.useState<NotificationPermission>("default");
  const [isBusy, setIsBusy] = React.useState(false);
  const [dismissedCompact, setDismissedCompact] = React.useState(false);
  const [pushTroubleshootingMsg, setPushTroubleshootingMsg] = React.useState<
    string | null
  >(null);

  React.useEffect(() => {
    let active = true;

    async function loadPushState() {
      const hasApis =
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;

      let serverKey: string | null = null;
      let existingHour = 6;
      let localEndpoint: string | null = null;

      try {
        const res = await fetch("/api/push/subscribe");
        if (res.ok) {
          const json = (await res.json()) as {
            vapidPublicKey?: string | null;
            subscriptions?: Array<{
              endpoint: string;
              reminder_hour: number;
              enabled: boolean;
            }>;
          };
          serverKey = json.vapidPublicKey ?? null;

          if (hasApis) {
            const reg = await navigator.serviceWorker.getRegistration();
            const sub = reg ? await reg.pushManager.getSubscription() : null;
            if (sub) {
              const match = (json.subscriptions ?? []).find(
                (s) => s.endpoint === sub.endpoint && s.enabled,
              );
              if (match) {
                localEndpoint = sub.endpoint;
                existingHour = match.reminder_hour;
              }
            }
          }
        }
      } catch {
        // Ignore network errors on mount
      }

      if (!active) return;
      setSupported(hasApis);
      setVapidPublicKey(serverKey);
      setActiveEndpoint(localEndpoint);
      setReminderHour(existingHour);
      if (hasApis) {
        setPermissionState(Notification.permission);
      }
      setReady(true);
    }

    void loadPushState();
    return () => {
      active = false;
    };
  }, []);

  async function handleEnable() {
    if (!supported) {
      toast.error(copy.unsupported);
      return;
    }
    if (!vapidPublicKey) {
      toast.error(copy.notConfigured);
      return;
    }

    setIsBusy(true);
    setPushTroubleshootingMsg(null);
    try {
      const perm = await Notification.requestPermission();
      setPermissionState(perm);
      if (perm !== "granted") {
        toast.error(copy.permissionDenied);
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const subJson = subscription.toJSON();
      if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
        throw new Error("Kredensial push browser tidak lengkap.");
      }

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: {
            p256dh: subJson.keys.p256dh,
            auth: subJson.keys.auth,
          },
          reminderHour,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error ?? "Gagal mengaktifkan pengingat.");
      }

      setActiveEndpoint(subJson.endpoint);
      setPushTroubleshootingMsg(null);
      toast.success("Notifikasi pengingat sesi aktif.");
    } catch (error) {
      const rawMsg = error instanceof Error ? error.message.toLowerCase() : "";
      const errName = error instanceof Error ? error.name : "";
      if (
        errName === "AbortError" ||
        rawMsg.includes("push service not available") ||
        rawMsg.includes("registration failed")
      ) {
        setPushTroubleshootingMsg(copy.pushServiceHint);
        toast.error(copy.pushServiceUnavailable);
      } else if (errName === "NotAllowedError") {
        toast.error(copy.permissionDenied);
      } else {
        toast.error(
          error instanceof Error && !/^[a-z0-9\s\-_.:]+$/i.test(error.message)
            ? error.message
            : "Gagal mengaktifkan notifikasi di browser ini.",
        );
      }
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDisable() {
    if (!activeEndpoint) return;
    setIsBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await sub.unsubscribe().catch(() => {});
      }

      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: activeEndpoint }),
      });

      setActiveEndpoint(null);
      toast.info("Pengingat notifikasi dinonaktifkan.");
    } catch {
      toast.error("Gagal menonaktifkan notifikasi.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleHourChange(newHour: number) {
    setReminderHour(newHour);
    if (!activeEndpoint) return;
    try {
      const res = await fetch("/api/push/subscribe", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: activeEndpoint,
          reminderHour: newHour,
        }),
      });
      if (res.ok) {
        toast.success(copy.hourSavedToast);
      }
    } catch {
      // Non-fatal
    }
  }

  async function handleSendTest() {
    setIsBusy(true);
    try {
      const res = await fetch("/api/push/send-reminder", { method: "POST" });
      const json = (await res.json()) as { sent?: number; error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal mengirim pengingat uji.");
        return;
      }
      if ((json.sent ?? 0) > 0) {
        toast.success("Pengingat uji terkirim ke perangkat ini.");
      } else {
        toast.info("Tidak ada langganan push aktif untuk dikirim.");
      }
    } catch {
      toast.error("Koneksi gagal saat mengirim pengingat uji.");
    } finally {
      setIsBusy(false);
    }
  }

  if (!ready) {
    return null;
  }

  // On /today compact view, hide once already subscribed or dismissed or unsupported
  if (
    compact &&
    (activeEndpoint || dismissedCompact || !supported || !vapidPublicKey)
  ) {
    return null;
  }

  if (compact) {
    return (
      <BentoCard variant="inset" className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-secondary">
              <BellRing className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-sans text-sm font-bold text-foreground">
                {copy.title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {copy.valueHint}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDismissedCompact(true)}
            aria-label="Tutup ajakan notifikasi"
            className="-mt-2 -mr-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isBusy}
          onClick={handleEnable}
          className="gap-1.5"
        >
          {isBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copy.enableBtn}</span>
        </Button>

        {pushTroubleshootingMsg ? (
          <p className="rounded-xl border border-warning/35 bg-surface p-3 text-xs leading-relaxed text-foreground">
            {pushTroubleshootingMsg}
          </p>
        ) : null}
      </BentoCard>
    );
  }

  return (
    <section className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-foreground">
            {copy.title}
          </h2>
        </div>

        {activeEndpoint ? (
          <StickerChip variant="success" size="sm">
            {copy.enabledBadge}
          </StickerChip>
        ) : null}
      </div>

      <p className="text-xs leading-relaxed text-muted">{copy.subtitle}</p>

      {!supported ? (
        <p className="rounded-xl border border-border bg-surface-2 p-3 text-xs text-muted">
          {copy.unsupported}
        </p>
      ) : !vapidPublicKey ? (
        <p className="rounded-xl border border-border bg-surface-2 p-3 text-xs text-muted">
          {copy.notConfigured}
        </p>
      ) : permissionState === "denied" ? (
        <p className="rounded-xl border border-warning/35 bg-surface-2 p-3 text-xs text-foreground">
          {copy.permissionDenied}
        </p>
      ) : (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="push-reminder-hour"
              className="block text-xs font-medium text-foreground"
            >
              {copy.hourLabel}
            </label>
            <CustomDropdown
              id="push-reminder-hour"
              size="sm"
              ariaLabel={copy.hourLabel}
              icon={<Clock className="h-3.5 w-3.5" />}
              value={String(reminderHour)}
              onChange={(val) => handleHourChange(Number(val))}
              className="max-w-[200px]"
              options={REMINDER_HOURS.map((h) => ({
                value: String(h),
                label: `${String(h).padStart(2, "0")}:00`,
                subtitle: h < 12 ? "Pagi" : "Sore / Malam",
              }))}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {activeEndpoint ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={handleSendTest}
                  className="gap-1.5"
                >
                  {isBusy ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copy.testBtn}</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={handleDisable}
                  className="gap-1.5 border border-border"
                >
                  <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.disableBtn}</span>
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isBusy}
                onClick={handleEnable}
                className="gap-1.5"
              >
                {isBusy ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copy.enableBtn}</span>
              </Button>
            )}
          </div>

          {pushTroubleshootingMsg ? (
            <p className="rounded-xl border border-warning/35 bg-surface-2 p-3 text-xs leading-relaxed text-foreground">
              {pushTroubleshootingMsg}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
