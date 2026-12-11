const test = require("node:test");
const assert = require("node:assert/strict");
const { simulateTransfer, balanceMinor, toMinor } = require("../demo/ledger");
const fresh = () => ({
  accounts: ["checking", "savings"],
  entries: [{ account: "checking", type: "CREDIT", amount: 100 }],
  receipts: [],
});
const request = { fromAccount: "checking", toAccount: "savings", amount: 10, idempotencyKey: "fictional-request" };

test("a sequential retry returns the same receipt, without changing either balance or the entries", () => {
  const original = fresh();
  const first = simulateTransfer(original, request);
  assert.equal(first.replayed, false);
  assert.equal(first.state.receipts.length, 1);
  assert.deepEqual(first.state.entries.slice(1), [
    { account: "checking", type: "DEBIT", amount: 10, transaction: first.receipt.id },
    { account: "savings", type: "CREDIT", amount: 10, transaction: first.receipt.id },
  ]);
  assert.equal(balanceMinor(first.state.entries, "checking"), 9000);
  assert.equal(balanceMinor(first.state.entries, "savings"), 1000);
  const retry = simulateTransfer(first.state, request);
  assert.equal(retry.replayed, true);
  assert.equal(retry.receipt, first.receipt);
  assert.deepEqual(retry.state, first.state);
  assert.equal(original.entries.length, 1);
});

test("insufficient funds and mismatched retry data do not produce entries", () => {
  const original = fresh();
  assert.throws(() => simulateTransfer(original, { ...request, amount: 100.01 }), /Insufficient/);
  const first = simulateTransfer(original, request);
  assert.throws(() => simulateTransfer(first.state, { ...request, amount: 11 }), /different transfer/);
  assert.equal(first.state.entries.length, 3);
});

test("currency validation accepts cents and rejects fractional cents and non-numeric amounts", () => {
  assert.equal(toMinor(10.31), 1031);
  assert.equal(toMinor(10.311), null);
  assert.equal(toMinor("10.31"), null);
});
