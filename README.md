# Bank Transfer Ledger

A Node.js and MongoDB portfolio project that models account-to-account transfers with one debit and one credit. The account balance is derived from ledger entries rather than stored as an editable number. The API is a learning project, not a banking service.

## Open the no-account demo

The [Ledger Lab](demo/) is a stand-alone browser simulation. It uses fictional balances, has no network calls or logins, and resets when you refresh. To try it, open `demo/index.html` locally, or host only the `demo` directory on a static host. There is no build or secret configuration. Do not publish or point the demo at your real API or database.

1. Check the opening balances: **₹100.00** checking and **₹0.00** savings.
2. Send the prefilled **₹10.00** transfer. The balances become ₹90.00 and ₹10.00 and the receipt has one debit and one credit.
3. Select **Retry last transfer**. You get the same receipt and nothing moves a second time.
4. Select **Reset demo** to begin again.

## Run the API locally

Install Node.js 22 or 24 and MongoDB configured as a replica set. A standalone MongoDB server cannot run multi-document transactions.

```sh
npm ci
npm test
```

Use a local `.env` (never commit it):

```dotenv
MONGO_URI=mongodb://127.0.0.1:27017/ledger_dev?replicaSet=rs0
JWT_SECRET=replace-with-a-long-random-local-secret
PORT=3000
```

Start with `npm start`; `GET /` reports whether the service started. Email is disabled unless all four optional Gmail OAuth2 variables are set: `EMAIL_USER`, `CLIENT_ID`, `CLIENT_SECRET`, and `REFRESH_TOKEN`. Do not provide them for testing.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Manage a test session |
| POST | `/api/accounts` | Create an account |
| GET | `/api/accounts`, `/api/accounts/balance/:accountId` | Review balances |
| POST | `/api/transactions` | Transfer using `fromAccount`, `toAccount`, `amount`, and `idempotencyKey` |
| POST | `/api/transactions/system/initial-funds` | Seed funds using a separately provisioned system account |

The first completed transfer returns HTTP 201. A retry with the same sender, key, receiver and amount returns HTTP 200 and the original receipt; using the same sender and key for different details returns HTTP 409. A per-sender write inside the transaction lets MongoDB retry concurrent writers before checking the receipt and ledger balance. The receipt and both entries commit together.

## Verify

`npm test` runs the browser ledger rules and a transfer-controller test with model fixtures. To also run the real HTTP and MongoDB regression, supply a loopback replica-set URI without a database name. The test creates and drops its own randomly named database:

```sh
LEDGER_TEST_MONGO_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0' npm test
```

The regression registers two fictional users, gives one a test opening credit, repeats the same transfer, and checks both balances, the matching receipt, and the number and direction of ledger entries. It never sends email. See [test/](test/) for the assertions.
