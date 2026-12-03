"use client";
import { useEffect, useState } from "react";
export const privatePhotoChangedEvent = "miruvia-private-photos-changed";
// Hide already-rendered originals in other tabs without discarding note drafts.
export function usePrivatePhotoChanged() {
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    const hide = () => setChanged(true);
    window.addEventListener(privatePhotoChangedEvent, hide);
    return () => window.removeEventListener(privatePhotoChangedEvent, hide);
  }, []);
  return changed;
}
