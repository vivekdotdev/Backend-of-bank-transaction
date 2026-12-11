const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

test("the transfer controller returns the same receipt on retry and writes one equal debit and credit", async t => {
  for (const key of ["EMAIL_USER", "CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN"]) delete process.env[key];
  const accountModel = require("../src/models/account.model");
  const ledgerModel = require("../src/models/ledger.model");
  const transactionModel = require("../src/models/transaction.model");
  const { createTransaction } = require("../src/controller/transaction.controller");

  const sender = { _id: new mongoose.Types.ObjectId(), currency: "INR" };
  const receiver = { _id: new mongoose.Types.ObjectId(), currency: "INR" };
  const owner = { _id: new mongoose.Types.ObjectId(), email: "demo@example.invalid", name: "Demo user" };
  const session = { name: "fake test session" };
  let receipt;
  const entries = [];
  const debit = String(sender._id), credit = String(receiver._id);
  const balances = { [debit]: 100, [credit]: 0 };
  sender.getBalance = async activeSession => {
    assert.equal(activeSession, session);
    return balances[debit];
  };

  t.mock.method(mongoose.connection, "transaction", handler => handler(session));
  t.mock.method(accountModel, "findOneAndUpdate", async (filter, update, options) => {
    assert.equal(filter.user, owner._id);
    assert.deepEqual(update, { $inc: { ledgerRevision: 1 } });
    assert.equal(options.session, session);
    return sender;
  });
  t.mock.method(accountModel, "findOne", () => ({ session: async activeSession => {
    assert.equal(activeSession, session);
    return receiver;
  } }));
  t.mock.method(transactionModel, "findOne", filter => ({ session: async activeSession => {
    assert.equal(activeSession, session);
    assert.equal(filter.fromAccount, sender._id);
    assert.equal(filter.idempotencyKey, "demo-retry");
    return receipt;
  } }));
  const postReceipt = t.mock.method(transactionModel, "create", async ([transaction], options) => {
    assert.equal(options.session, session);
    receipt = { ...transaction, _id: new mongoose.Types.ObjectId() };
    return [receipt];
  });
  const postEntries = t.mock.method(ledgerModel, "create", async (pair, options) => {
    assert.equal(options.session, session);
    assert.equal(options.ordered, true);
    for (const entry of pair) {
      assert.equal(entry.transaction, receipt._id);
      balances[String(entry.account)] += (entry.type === "CREDIT" ? 1 : -1) * entry.amount;
      entries.push(entry);
    }
  });
  const request = { user: owner, body: { fromAccount: debit, toAccount: credit, amount: 10, idempotencyKey: "demo-retry" } };
  const response = () => ({ status(code) { this.code = code; return this; }, json(body) { return body; } });
  const firstResponse = response();
  const first = await createTransaction(request, firstResponse);
  const retryResponse = response();
  const retry = await createTransaction(request, retryResponse);

  assert.equal(firstResponse.code, 201);
  assert.equal(retryResponse.code, 200);
  assert.equal(first.transaction.status, "COMPLETED");
  assert.equal(retry.transaction._id, first.transaction._id);
  assert.equal(retry.replayed, true);
  assert.deepEqual(balances, { [debit]: 90, [credit]: 10 });
  assert.deepEqual(entries.map(entry => [entry.type, String(entry.account), entry.amount]), [
    ["DEBIT", debit, 10], ["CREDIT", credit, 10],
  ]);
  assert.equal(postReceipt.mock.callCount(), 1);
  assert.equal(postEntries.mock.callCount(), 1);
});
