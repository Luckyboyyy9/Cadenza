import { ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/db/server";
import { maskEmail } from "@/lib/auth/security";
import { PWA_UI_COPY } from "@/lib/i18n/pwa";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { AppShell } from "@/components/pwa/app-shell";
import { InstallPromptCard } from "@/components/pwa/install-prompt-card";
import { ShellModeToggle } from "@/components/pwa/shell-mode-toggle";
import { AppHeader } from "@/components/ui/app-header";
import { BentoCard } from "@/components/ui/bento-card";
import { BottomNav } from "@/components/ui/bottom-nav";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/profile");
  }

  return (
    <AppShell>
      <AppHeader
        title="Profil"
        subtitle="Akun terverifikasi & pengaturan tampilan"
      />

      <div className="space-y-4">
        <BentoCard className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck
              className="h-4 w-4 text-zone-easy-strong dark:text-zone-easy"
              aria-hidden="true"
            />
            <span>Sesi Aktif</span>
          </div>

          <div className="space-y-1 text-sm">
            <p className="text-muted">Email</p>
            <p className="font-mono text-foreground">
              {user.email ? maskEmail(user.email) : "Tersembunyi"}
            </p>
          </div>

          <SignOutButton />
        </BentoCard>

        <BentoCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                Mode Tampilan (Web / Web App)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {PWA_UI_COPY.shellSwitcher.descriptionWeb}{" "}
                {PWA_UI_COPY.shellSwitcher.descriptionWebApp}
              </p>
            </div>
            <ShellModeToggle />
          </div>
        </BentoCard>

        <InstallPromptCard compact />
      </div>

      <BottomNav activePath="/profile" />
    </AppShell>
  );
}
