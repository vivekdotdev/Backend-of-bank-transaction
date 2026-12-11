const mongoose = require("mongoose");
const transactionModel = require("../models/transaction.model.js");
const ledgerModel = require("../models/ledger.model.js");
const accountModel = require("../models/account.model.js");
const emailService = require("../services/email.service.js");
const { toMinor, makeEntries } = require("../../demo/ledger.js");

class TransferError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function transferOwnedFunds(req, res, initialFunding = false) {
  const body = req.body ?? {};
  const { toAccount: receiverInput, amount, idempotencyKey } = body;
  const amountMinor = toMinor(amount);
  if (!mongoose.isObjectIdOrHexString(receiverInput) ||
      (!initialFunding && !mongoose.isObjectIdOrHexString(body.fromAccount)) ||
      amountMinor === null || amountMinor <= 0 ||
      typeof idempotencyKey !== "string" || !idempotencyKey.trim() || idempotencyKey.length > 128) {
    return res.status(400).json({ message: "Provide valid accounts, a positive amount with up to two decimal places, and an idempotency key (1–128 characters)." });
  }

  const toAccount = String(receiverInput).toLowerCase();
  let receipt;
  try {
    receipt = await mongoose.connection.transaction(async session => {
      const sourceFilter = initialFunding
        ? { user: req.user._id, status: "ACTIVE" }
        : { _id: body.fromAccount, user: req.user._id, status: "ACTIVE" };
      // Concurrent writes for the same sender conflict on this document. The
      // transaction retry sees the latest receipt and balance before posting.
      const source = await accountModel.findOneAndUpdate(
        sourceFilter, { $inc: { ledgerRevision: 1 } }, { session, returnDocument: "after" },
      );
      if (!source) throw new TransferError(404, "Active sender account not found.");
      if (String(source._id) === toAccount) throw new TransferError(400, "Choose a different receiver account.");

      const previous = await transactionModel.findOne({
        fromAccount: source._id, idempotencyKey,
      }).session(session);
      if (previous) {
        if (String(previous.toAccount) !== toAccount || toMinor(previous.amount) !== amountMinor) {
          throw new TransferError(409, "This idempotency key belongs to a different transfer.");
        }
        if (previous.status !== "COMPLETED") throw new TransferError(409, "The original transfer is not completed.");
        return { transaction: previous, replayed: true };
      }

      const receiver = await accountModel.findOne({ _id: toAccount, status: "ACTIVE" }).session(session);
      if (!receiver) throw new TransferError(404, "Active receiver account not found.");
      if (source.currency !== receiver.currency) throw new TransferError(400, "Both accounts must use the same currency.");
      if (!initialFunding) {
        const balance = await source.getBalance(session);
        if (Math.round(balance * 100) < amountMinor) throw new TransferError(400, "Insufficient funds.");
      }

      const [transaction] = await transactionModel.create([{
        fromAccount: source._id, toAccount, amount, idempotencyKey, status: "COMPLETED",
      }], { session });
      await ledgerModel.create(
        makeEntries(source._id, toAccount, amount).map(entry => ({ ...entry, transaction: transaction._id })),
        { session, ordered: true },
      );
      return { transaction, replayed: false };
    });
  } catch (error) {
    if (error instanceof TransferError) return res.status(error.status).json({ message: error.message });
    return res.status(503).json({ message: "Unable to confirm the transfer. Retry with the same idempotency key." });
  }

  if (!initialFunding && !receipt.replayed) {
    // Delivery failures must never turn an already committed transfer into a failed response.
    void emailService.sendTransactionEmail(req.user.email, req.user.name, amount, toAccount).catch(() => {});
  }
  const message = receipt.replayed ? "Original transfer already completed." : "Transfer completed.";
  return res.status(receipt.replayed ? 200 : 201).json({ message, ...receipt });
}

const createTransaction = (req, res) => transferOwnedFunds(req, res);
const createInitialFundsTransaction = (req, res) => transferOwnedFunds(req, res, true);

module.exports = { createTransaction, createInitialFundsTransaction };
