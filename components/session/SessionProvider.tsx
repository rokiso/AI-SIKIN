"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { AppUserSession } from "@/lib/session/types";
import { privacyTabId } from "@/lib/privacy/tab-events";
import { privatePhotoChangedEvent } from "@/components/privacy/usePrivatePhotoChanged";

const SessionContext = createContext<AppUserSession | null>(null);

export function SessionProvider({
  children,
  session,
}: {
  children: ReactNode;
  session: AppUserSession;
}) {
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("miruvia-private-session")
        : null;
    if (channel)
      channel.onmessage = (event: MessageEvent<unknown>) => {
        if (
          event.data &&
          typeof event.data === "object" &&
          "type" in event.data &&
          event.data.type === "logout"
        )
          window.location.replace("/mypage");
        else if (
          event.data &&
          typeof event.data === "object" &&
          "type" in event.data &&
          event.data.type === "photosChanged" &&
          "sender" in event.data &&
          event.data.sender !== privacyTabId
        )
          window.dispatchEvent(new Event(privatePhotoChangedEvent));
      };
    return () => {
      window.removeEventListener("pageshow", restore);
      channel?.close();
    };
  }, []);
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function useAppUserSession(): AppUserSession {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useAppUserSession requires SessionProvider");
  return session;
}
