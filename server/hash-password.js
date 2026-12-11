/**
 * Utility CLI to generate a bcrypt password hash for server/.env
 * Usage: npm run hash-password -- "YourStrongPassword"
 */

const bcrypt = require("bcryptjs");

const password = process.argv[2];

if (!password || password.length < 8) {
  console.error("Usage: npm run hash-password -- \"<password-min-8-chars>\"");
  process.exit(1);
}

const saltRounds = 12;
const hash = bcrypt.hashSync(password, saltRounds);
console.log("\nAdd this line to server/.env:\n");
console.log(`ADMIN_PASSWORD_HASH=${hash}\n`);
