# Ledger Backend

A Node.js and MongoDB portfolio project that simulates account transfers. Each transfer records a debit and a credit, and account balances are calculated from ledger entries rather than stored as editable totals. Use test accounts and funds only.

## Run locally

**Requirements:** Node.js 22 or 24, npm, and a MongoDB connection. Use a replica set (local or Atlas) to try the transfer endpoints, which use MongoDB transactions.

```bash
git clone https://github.com/vivekdotdev/Backend-of-bank-transaction.git
cd Backend-of-bank-transaction
npm ci
```

Create a `.env` file at the project root:

```dotenv
MONGO_URI=mongodb://127.0.0.1:27017/ledger_db?replicaSet=rs0
JWT_SECRET=replace-with-a-long-random-local-secret
```

The sample URI assumes you already initialized a local replica set called `rs0`. Use your own URI if the name or address differs. For email delivery, configure Gmail OAuth2 with `EMAIL_USER`, `CLIENT_ID`, `CLIENT_SECRET`, and `REFRESH_TOKEN`. Without those values, mail verification or notification attempts can log errors. Do not commit real credentials.

```bash
npm start
# In another terminal:
curl http://localhost:3000/
```

The root route returns `Ledger Service is up and running`. It checks the HTTP server, not database readiness.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Register with `name`, `email`, and `password` |
| POST | `/api/auth/login` | Log in and receive an authentication cookie |
| POST | `/api/auth/logout` | Log out |
| POST | `/api/accounts` | Create an account |
| GET | `/api/accounts` | List your accounts |
| GET | `/api/accounts/balance/:accountId` | Read a ledger-derived balance |
| POST | `/api/transactions` | Transfer with `fromAccount`, `toAccount`, `amount`, and `idempotencyKey` |
| POST | `/api/transactions/system/initial-funds` | Fund a test account using a system user |

For a manual check, use two test users, create an account for each, fund the sender, and record both balances. Submit one transfer and compare the balance changes. Repeat the same request with the same idempotency key and verify neither balance changes a second time. Keep each user's authentication cookie in a separate API-client session.

## Code map

- `server.js` starts the HTTP server and initiates the database connection.
- `src/routes` maps API endpoints to controllers and middleware.
- `src/controller` handles account and transfer requests.
- `src/models` defines users, accounts, transactions, and ledger entries.
- `src/services/email.service.js` sends notifications through Nodemailer.

## Test status

`npm test` is currently a placeholder. The steps above describe a manual check, not a verified result or a production-readiness guarantee.
