// Shared rules; also served as a plain script by the standalone demo.
(function (publish) {
  const toMinor = amount => {
    if (typeof amount !== "number" || !Number.isFinite(amount)) return null;
    const minor = Math.round(amount * 100);
    return Number.isSafeInteger(minor) && Math.abs(amount - minor / 100) <= 1e-9 ? minor : null;
  };
  const makeEntries = (fromAccount, toAccount, amount) => [
    { account: fromAccount, type: "DEBIT", amount },
    { account: toAccount, type: "CREDIT", amount },
  ];
  const balanceMinor = (entries, account) => entries.reduce((total, entry) =>
    entry.account !== account ? total : total + (entry.type === "CREDIT" ? 1 : -1) * toMinor(entry.amount), 0);
  function simulateTransfer(state, request) {
    const { fromAccount, toAccount, amount, idempotencyKey } = request;
    if (!state.accounts.includes(fromAccount) || !state.accounts.includes(toAccount) || fromAccount === toAccount) {
      throw new Error("Choose two different demo accounts.");
    }
    const minor = toMinor(amount);
    if (minor === null || minor <= 0) throw new Error("Enter a positive amount with up to two decimal places.");
    if (typeof idempotencyKey !== "string" || !idempotencyKey.trim() || idempotencyKey.length > 128) {
      throw new Error("An idempotency key (up to 128 characters) is required.");
    }
    const existing = state.receipts.find(receipt => receipt.fromAccount === fromAccount && receipt.idempotencyKey === idempotencyKey);
    if (existing) {
      if (existing.toAccount !== toAccount || toMinor(existing.amount) !== minor) {
        throw new Error("That key already belongs to a different transfer.");
      }
      return { state, receipt: existing, replayed: true };
    }
    if (balanceMinor(state.entries, fromAccount) < minor) throw new Error("Insufficient demo funds.");
    const receipt = { ...request, id: "TX-" + (state.receipts.length + 1), status: "COMPLETED" };
    return {
      state: {
        ...state,
        receipts: [...state.receipts, receipt],
        entries: [...state.entries, ...makeEntries(fromAccount, toAccount, amount).map(entry => ({ ...entry, transaction: receipt.id }))],
      },
      receipt,
      replayed: false,
    };
  }
  publish({ toMinor, makeEntries, balanceMinor, simulateTransfer });
})(api => {
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.DemoLedger = api;
});
