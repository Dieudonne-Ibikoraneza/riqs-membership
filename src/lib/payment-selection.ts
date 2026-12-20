export type Payment = {
  id: string;
  applicationId?: string | null;
  txType: string;
  status: string;
  amount: number | string;
  currency: string;
  upgradeAssessmentId?: string | null;
  requiresPaymentReview?: boolean;
  providerTransactionId?: string | null;
  clearedAt?: string | null;
};

export function isAwaitingGatewayConfirmation(payment: Payment): boolean {
  return payment.status === 'Pending_Verification' && !!payment.providerTransactionId
    && !payment.clearedAt && !payment.requiresPaymentReview;
}

export function paymentHistoryRefreshInterval(payments?: readonly Payment[], dialogOpen = false): number | false {
  return !dialogOpen && payments?.some(isAwaitingGatewayConfirmation) ? 10_000 : false;
}

export function hasGatewayStatusChanged(previous?: readonly Payment[], current?: readonly Payment[]): boolean {
  return previous?.some(payment => isAwaitingGatewayConfirmation(payment)
    && current?.some(next => next.id === payment.id && !isAwaitingGatewayConfirmation(next))) ?? false;
}

export function outstandingPayments<T extends Payment>(payments: T[], application?: { id: string; status: string; processing_fee?: number | string }) {
  return payments.filter(payment => {
    if (payment.requiresPaymentReview || !['Unpaid', 'Failed'].includes(payment.status)) return false;
    if (payment.txType !== 'Processing_Fee') return true;
    if (!application || application.id !== payment.applicationId
      || !['Draft', 'Correction_Required', 'Pending', 'Under_Review', 'Pending_Approval'].includes(application.status)) return false;
    if (application.processing_fee !== undefined && Number(application.processing_fee) !== Number(payment.amount)) return false;
    return !payments.some(other => other.applicationId === payment.applicationId
      && other.txType === 'Processing_Fee' && ['Paid', 'Pending_Verification'].includes(other.status)
      && Number(other.amount) === Number(payment.amount) && other.currency === payment.currency);
  });
}
