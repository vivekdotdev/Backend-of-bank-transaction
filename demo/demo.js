const { simulateTransfer, balanceMinor } = globalThis.DemoLedger;
const byId = id => document.getElementById(id);
const money = value => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value);
const initial = () => ({
  accounts: ["checking", "savings"],
  entries: [{ account: "checking", type: "CREDIT", amount: 100 }],
  receipts: [],
});
let state = initial();
let lastRequest = null;
function render() {
  for (const account of state.accounts) byId(account).textContent = money(balanceMinor(state.entries, account) / 100);
  byId("retry").disabled = !lastRequest;
  const rows = state.entries.filter(entry => entry.transaction).slice().reverse().map(entry => {
    const row = document.createElement("tr");
    for (const value of [entry.transaction, entry.account, entry.type, money(entry.amount)]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    return row;
  });
  if (!rows.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 4;
    cell.textContent = "No transfers yet.";
    row.append(cell);
    rows.push(row);
  }
  byId("entries").replaceChildren(...rows);
}
function transfer(request) {
  try {
    const result = simulateTransfer(state, request);
    state = result.state;
    lastRequest = request;
    byId("status").textContent = result.replayed
      ? `Reused receipt ${result.receipt.id}. No new entries; balances unchanged.`
      : `Completed ${result.receipt.id}. One debit and one credit added.`;
    render();
  } catch (error) { byId("status").textContent = error.message; }
}
byId("transfer").addEventListener("submit", event => {
  event.preventDefault();
  const fromAccount = byId("direction").value;
  transfer({ fromAccount, toAccount: fromAccount === "checking" ? "savings" : "checking",
    amount: byId("amount").valueAsNumber, idempotencyKey: "demo-" + (state.receipts.length + 1) });
});
byId("retry").addEventListener("click", () => { if (lastRequest) transfer(lastRequest); });
byId("reset").addEventListener("click", () => {
  state = initial();
  lastRequest = null;
  byId("transfer").reset();
  byId("status").textContent = "Reset. Start with the suggested ₹10 transfer.";
  render();
});
render();
