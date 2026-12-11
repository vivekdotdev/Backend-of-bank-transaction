require("dotenv").config({ quiet: true });
const app = require("./src/app.js");
const connectToDB = require("./src/config/db.js");

async function start() {
  if (!process.env.JWT_SECRET) throw new Error("Set a local JWT_SECRET before starting the API.");
  await connectToDB();
  const server = app.listen(Number(process.env.PORT || 3000), () => {
    console.log(`Ledger listening on port ${server.address().port}`);
  });
}

start().catch(() => {
  console.error("Ledger could not start. Check local MongoDB and JWT configuration.");
  process.exit(1);
});
