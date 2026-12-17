// ==========================================
// LOAD .env BEFORE ANY OTHER MODULE
// ==========================================
// ES module imports run before the importing file's own code, so a
// `dotenv.config()` call in server.js would run AFTER models and services
// had already read process.env. Importing this file first fixes that.
// Existing environment variables are never overwritten.

import dotenv from "dotenv";

dotenv.config({ quiet: true });
