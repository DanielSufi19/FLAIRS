import { randomBytes, scryptSync } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const [role, rawId] = process.argv.slice(2);
const id = rawId?.trim().toLowerCase();
if (!["staff", "manager"].includes(role) || !/^[a-z0-9][a-z0-9._@-]{2,59}$/.test(id ?? "")) {
  console.error("Usage: node flairs-auth/create-operator.mjs <staff|manager> <admin-id>");
  process.exit(1);
}
const db = new DatabaseSync(process.env.FLAIRS_DB || new URL("./accounts.sqlite", import.meta.url));
db.exec(`
  CREATE TABLE IF NOT EXISTS operator_account (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('staff', 'manager')),
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL
  );
`);
const password = randomBytes(15).toString("base64url");
const salt = randomBytes(16).toString("hex");
const hash = scryptSync(password, salt, 64).toString("hex");
const result = db.prepare("INSERT INTO operator_account VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING").run(id, role, salt, hash);
db.close();
if (!result.changes) {
  console.error("That admin ID already exists.");
  process.exit(1);
}
console.log("Admin ID: " + id);
console.log("Role: " + role);
console.log("Password: " + password);
