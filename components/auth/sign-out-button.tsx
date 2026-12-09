"use client";

import { LogOut } from "lucide-react";
import { clearOfflineStorage } from "@/lib/pwa/offline-db";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  const handleSignOut = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await clearOfflineStorage();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.controller?.postMessage({
        type: "CLEAR_USER_CACHE",
      });
    }
    event.currentTarget.submit();
  };

  return (
    <form action="/auth/signout" method="post" onSubmit={handleSignOut}>
      <Button type="submit" variant="secondary" className="w-full gap-2">
        <LogOut className="h-4 w-4" aria-hidden="true" />
        <span>Keluar dari Akun</span>
      </Button>
    </form>
  );
}
