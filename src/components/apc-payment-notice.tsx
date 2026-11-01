export function ApcPaymentNotice({ error }: { error?: string }) {
  return (
    <div role={error ? "alert" : "note"} className={`rounded-md border p-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300" : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"}`}>
      {error || "Scheduling is allowed only after the APC + Stamp Fee and any unpaid membership fees needed to cover two membership years are paid and verified. Unpaid candidates cannot be scheduled."}
    </div>
  );
}
