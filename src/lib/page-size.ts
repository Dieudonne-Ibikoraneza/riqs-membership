"use client";

import { useSyncExternalStore } from "react";

export const PAGE_SIZES = [15, 30, 50, 100];
const key = "riqs.pageSize";
const changed = "riqs-page-size-change";
let sessionSize: number | undefined;

function readSize() {
  if (sessionSize) return sessionSize;
  const entry = document.cookie.split("; ").find(item => item.startsWith(key + "="));
  const size = Number(entry?.slice(key.length + 1));
  return PAGE_SIZES.includes(size) ? size : undefined;
}

function subscribe(refresh: () => void) {
  window.addEventListener(changed, refresh);
  return () => window.removeEventListener(changed, refresh);
}

function saveSize(size: number) {
  if (!PAGE_SIZES.includes(size)) return;
  sessionSize = size;
  document.cookie = key + "=" + size + "; Path=/; Max-Age=31536000; SameSite=Lax";
  window.dispatchEvent(new Event(changed));
}

export function usePageSize(urlSize?: number) {
  const preference = useSyncExternalStore(subscribe, readSize, () => undefined);
  return [preference ?? (urlSize && PAGE_SIZES.includes(urlSize) ? urlSize : 15), saveSize] as const;
}
