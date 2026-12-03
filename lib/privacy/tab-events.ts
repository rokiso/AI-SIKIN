// No account IDs, photo IDs, tokens or record contents enter this channel.
export const privacyTabId = typeof window === "undefined" ? "server" : crypto.randomUUID();
export function notifyPrivacyTabs(type: "logout" | "photosChanged") {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel("miruvia-private-session");
  channel.postMessage({ type, sender: privacyTabId });
  channel.close();
}
