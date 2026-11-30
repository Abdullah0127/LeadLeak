// ==========================================
// MIGRATION: WEBSITE URL UNIQUE INDEX
// ==========================================
//
// Replaces the legacy unique index "organization_1_url_1" (which also
// counted archived websites) with a partial unique index that only applies
// to non-archived websites, so a deleted website's URL can be added again.
//
// DRY RUN (default, read-only):   node scripts/migrateWebsiteUrlIndex.js
// APPLY CHANGES:                  node scripts/migrateWebsiteUrlIndex.js --apply
//
// With --apply the script:
//   1. Sets isArchived: false on websites that have no isArchived field
//      (the partial index only covers documents where isArchived is false).
//   2. Aborts if any duplicate active (organization, url) pairs exist.
//   3. Creates the new partial unique index (if missing).
//   4. Drops the legacy "organization_1_url_1" index (if present).
//
// No website, history, or alert records are deleted.
// Models are intentionally not imported so Mongoose does not build indexes.

import dns from "node:dns";
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const LEGACY_INDEX = "organization_1_url_1";
const NEW_INDEX = "organization_1_url_1_active_unique";
const apply = process.argv.includes("--apply");

const run = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not set.");
  }

  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  const websites = mongoose.connection.db.collection("websites");

  console.log(`Database: ${mongoose.connection.db.databaseName}`);
  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN (no changes)"}`);

  const indexNames = (await websites.indexes()).map((index) => index.name);
  const missingArchivedField = await websites.countDocuments({
    isArchived: { $exists: false },
  });

  const duplicateGroups = await websites
    .aggregate([
      { $match: { isArchived: { $ne: true } } },
      {
        $group: {
          _id: { organization: "$organization", url: "$url" },
          count: { $sum: 1 },
        },
      },
      { $match: { count: { $gt: 1 } } },
    ])
    .toArray();

  console.log(`Existing indexes: ${indexNames.join(", ")}`);
  console.log(`Websites missing isArchived: ${missingArchivedField}`);
  console.log(`Duplicate active (organization, url) groups: ${duplicateGroups.length}`);

  if (duplicateGroups.length > 0) {
    throw new Error(
      "Duplicate active websites exist. Resolve them before migrating.",
    );
  }

  if (!apply) {
    console.log("Dry run complete. Re-run with --apply to make changes.");
    return;
  }

  if (missingArchivedField > 0) {
    const result = await websites.updateMany(
      { isArchived: { $exists: false } },
      { $set: { isArchived: false } },
    );
    console.log(`Set isArchived: false on ${result.modifiedCount} website(s).`);
  }

  if (!indexNames.includes(NEW_INDEX)) {
    await websites.createIndex(
      { organization: 1, url: 1 },
      {
        unique: true,
        name: NEW_INDEX,
        partialFilterExpression: { isArchived: false },
      },
    );
    console.log(`Created index ${NEW_INDEX}.`);
  }

  // Drop the legacy index only after the new one exists, so active
  // duplicates are never left unprotected.
  if (indexNames.includes(LEGACY_INDEX)) {
    await websites.dropIndex(LEGACY_INDEX);
    console.log(`Dropped legacy index ${LEGACY_INDEX}.`);
  }

  console.log("Migration complete.");
};

run()
  .catch((error) => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
