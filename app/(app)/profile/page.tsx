import { LogOut, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/db/server";
import { maskEmail } from "@/lib/auth/security";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { BottomNav } from "@/components/ui/bottom-nav";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/profile");
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-xl px-4 pt-6 pb-32">
      <header className="mb-6">
        <h1 className="font-display text-2xl font-bold">Profil</h1>
        <p className="mt-1 text-sm text-muted">
          Akun terverifikasi & pengaturan dasar
        </p>
      </header>

      <BentoCard className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck
            className="h-4 w-4 text-zone-easy-strong"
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

        <form action="/auth/signout" method="post">
          <Button type="submit" variant="secondary" className="w-full gap-2">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Keluar dari Akun</span>
          </Button>
        </form>
      </BentoCard>

      <BottomNav activePath="/profile" />
    </main>
  );
}
