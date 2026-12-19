/** Quick checks of the loan engine: pnpm test:math */
import assert from "node:assert/strict";
import { computeLoanState, quoteLoan } from "../src/lib/domain/loan-math";
import type { Loan, Payment } from "../src/lib/domain/types";

const base = { principal: 300_000, interestRate: 20, frequency: "weekly" as const, installmentsCount: 4, startDate: "2026-11-28", skipSundays: true, skipSaturdays: false, skipHolidays: true };

// The notebook example: 300.000 al 20%, 4 cuotas semanales de 90.000.
const flat = quoteLoan({ ...base, interestType: "flat" });
assert.equal(flat.totalAmount, 360_000);
assert.deepEqual(flat.schedule.map((s) => s.amount), [90_000, 90_000, 90_000, 90_000]);

// Interest only: 10% monthly on 300.000 for 3 months; capital with the last one.
const io = quoteLoan({ ...base, interestType: "interest_only", interestRate: 10, frequency: "monthly", installmentsCount: 3 });
assert.deepEqual(io.schedule.map((s) => s.amount), [30_000, 30_000, 330_000]);

// Fixed installment (bank style): 1.000.000 at 5% monthly for 6 months.
const am = quoteLoan({ ...base, interestType: "amortized", principal: 1_000_000, interestRate: 5, frequency: "monthly", installmentsCount: 6 });
assert.equal(am.totalAmount, 1_182_105);
assert.equal(am.schedule.reduce((s, i) => s + i.amount, 0), am.totalAmount);

// Late fee: 1.000 per day after 1 grace day; a late-fee payment does not reduce the balance.
const loan = { ...base, interestType: "flat", totalAmount: flat.totalAmount, schedule: flat.schedule, status: "active", lateFeeMode: "fixed_per_day", lateFeeValue: 1000, graceDays: 1 } as unknown as Loan;
const pays = [
  { amount: 90_000, kind: "installment", paidAt: "2026-12-05T15:00:00.000Z", voided: false },
  { amount: 2_000, kind: "late_fee", paidAt: "2026-12-15T15:00:00.000Z", voided: false },
] as Payment[];
const st = computeLoanState(loan, pays, "2026-12-19");
assert.equal(st.paid, 90_000);
assert.equal(st.balance, 270_000);
assert.equal(st.lateFeePaid, 2_000);
assert.ok(st.lateFeeAccrued > 0 && st.lateFeeDue === st.lateFeeAccrued - 2_000);

console.log("✓ Motor de préstamos OK", { flat: flat.totalAmount, interestOnly: io.totalAmount, amortized: am.totalAmount, lateFeeDue: st.lateFeeDue });
