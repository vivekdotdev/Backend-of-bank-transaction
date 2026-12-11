const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");

const uri = process.env.LEDGER_TEST_MONGO_URI;
test("real HTTP retry reuses a MongoDB receipt and leaves both balances and entries intact", { skip: !uri }, async t => {
  // Never aim a destructive test fixture at a remote or application database.
  assert.match(uri, /^mongodb:\/\/(?:127\.0\.0\.1|localhost):\d+\/(?:\?|$)/);
  process.env.JWT_SECRET = "synthetic-only-" + randomUUID();
  for (const key of ["EMAIL_USER", "CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN"]) delete process.env[key];

  const mongoose = require("mongoose");
  const app = require("../src/app.js");
  const ledgerModel = require("../src/models/ledger.model");
  const transactionModel = require("../src/models/transaction.model");
  const dbName = "ledger_test_" + randomUUID().replaceAll("-", "");
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 6000 });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  await Promise.all([ledgerModel.init(), transactionModel.init()]);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));

  const base = "http://127.0.0.1:" + server.address().port;
  async function request(path, { body, token } = {}) {
    const response = await fetch(base + path, {
      method: body !== undefined ? "POST" : "GET",
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, data: await response.json() };
  }
  async function newAccount(label) {
    const email = label + "@example.invalid", password = randomUUID();
    const registered = await request("/api/auth/register", { body: { email, password, name: "Fictional " + label } });
    assert.equal(registered.status, 201);
    assert.equal(Object.hasOwn(registered.data.user, "password"), false);
    const login = await request("/api/auth/login", { body: { email, password } });
    assert.equal(login.status, 200);
    const { token } = login.data;
    const created = await request("/api/accounts", { body: {}, token });
    assert.equal(created.status, 201);
    return { token, id: created.data.account._id };
  }
  const sender = await newAccount("sun");
  const receiver = await newAccount("moon");
  // Test fixture creates the opening credit without email, systems or real funds.
  await ledgerModel.create({ account: sender.id, type: "CREDIT", amount: 100, transaction: new mongoose.Types.ObjectId() });
  const body = { fromAccount: sender.id, toAccount: receiver.id, amount: 10, idempotencyKey: "fictional-request" };
  const first = await request("/api/transactions", { body, token: sender.token });
  assert.equal(first.status, 201, JSON.stringify(first.data));
  assert.equal(first.data.transaction.status, "COMPLETED");
  const repeat = await request("/api/transactions", { body, token: sender.token });
  assert.equal(repeat.status, 200, JSON.stringify(repeat.data));
  assert.equal(repeat.data.replayed, true);
  assert.equal(repeat.data.transaction._id, first.data.transaction._id);

  for (const [account, expected] of [[sender, 90], [receiver, 10]]) {
    const balance = await request("/api/accounts/balance/" + account.id, { token: account.token });
    assert.equal(balance.status, 200);
    assert.equal(balance.data.balance, expected);
  }
  assert.equal(await transactionModel.countDocuments(), 1);
  const entries = await ledgerModel.find({ transaction: first.data.transaction._id }).sort({ type: 1 }).lean();
  assert.deepEqual(entries.map(entry => [entry.type, String(entry.account), entry.amount]), [
    ["CREDIT", receiver.id, 10], ["DEBIT", sender.id, 10],
  ]);
  assert.equal(await ledgerModel.countDocuments(), 3);
});
