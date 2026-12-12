const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const filename = require.resolve('../src/lib/payment-selection.ts');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const loaded = { exports: {} };
new Function('exports', compiled.outputText)(loaded.exports);
const { outstandingPayments } = loaded.exports;
const fee = (id, status, extra = {}) => ({ id, applicationId: 'app-1', txType: 'Processing_Fee', status, amount: '10000', currency: 'RWF', ...extra });

test('settled processing attempts leave the outstanding first-year invoice actionable', () => {
  const payments = [fee('failed', 'Failed'), fee('paid', 'Paid'), fee('first-year', 'Unpaid', { txType: 'First_Year_Fee', amount: 50000 })];
  const result = outstandingPayments(payments, { id: 'app-1', status: 'Approved', processing_fee: 10000 });
  assert.deepEqual(result.map(payment => payment.id), ['first-year']);
  assert.equal(payments[0].status, 'Failed');
});

test('processing retries require the current application, quote, eligibility and unresolved obligation', () => {
  const app = { id: 'app-1', status: 'Correction_Required', processing_fee: 10000 };
  assert.equal(outstandingPayments([fee('failed', 'Failed')], app).length, 1);
  assert.equal(outstandingPayments([fee('failed', 'Failed'), fee('pending', 'Pending_Verification')], app).length, 0);
  for (const extra of [{ applicationId: 'old-app' }, { amount: 5000 }, { requiresPaymentReview: true }]) {
    assert.equal(outstandingPayments([fee('failed', 'Failed', extra)], app).length, 0);
  }
  assert.equal(outstandingPayments([fee('failed', 'Failed')], { ...app, status: 'Rejected' }).length, 0);
});

test('separate first-year and renewal invoices sharing an amount retain their obligations', () => {
  const payments = [fee('old-year', 'Paid', { txType: 'First_Year_Fee', amount: 50000 }), fee('new-category', 'Unpaid', { txType: 'First_Year_Fee', amount: 50000 }), fee('renewal', 'Unpaid', { txType: 'Annual_Renewal', amount: 50000 })];
  assert.deepEqual(outstandingPayments(payments).map(payment => payment.id), ['new-category', 'renewal']);
});
