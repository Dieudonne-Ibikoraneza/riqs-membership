"use client";

import { useEffect, useState } from 'react';
import { isMembershipExpired } from '@/lib/membershipExpiry';

export function useMembershipExpired(expiry: string | null | undefined): boolean {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!expiry || isMembershipExpired(expiry)) return;
    const timeout = window.setTimeout(() => setNow(Date.now()),
      Math.min(Math.max(new Date(expiry).getTime() - Date.now() + 1, 1), 2147483647));
    const onFocus = () => setNow(Date.now());
    window.addEventListener('focus', onFocus);
    return () => { window.clearTimeout(timeout); window.removeEventListener('focus', onFocus); };
  }, [expiry, now]);
  return isMembershipExpired(expiry, Math.max(now, Date.now()));
}
