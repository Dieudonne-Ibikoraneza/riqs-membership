/** Missing legacy expiry is handled by the existing activation checks. Invalid dates fail closed. */
export function isMembershipExpired(expiry: string | null | undefined, now = Date.now()): boolean {
  if (!expiry) return false;
  const timestamp = new Date(expiry).getTime();
  return !Number.isFinite(timestamp) || now >= timestamp;
}
