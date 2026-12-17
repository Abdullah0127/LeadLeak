// ========================================
// Website URL uniqueness and workspace deletion monitoring tests
// ========================================
//
// Users and tokens are created directly (not via /api/auth) so these tests
// do not depend on the authentication rate limiter.

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "leadleak_workspace_monitoring_test_secret";
process.env.JWT_EXPIRES_IN = "1d";

let mongoServer;
let server;
let baseURL;

let User;
let Organization;
let Membership;
let Website;
let ContactFormMonitor;
let MonitoringCheck;
let generateToken;
let getWebsitesToMonitor;

before(async () => {
  mongoServer = await MongoMemoryServer.create({
    // A unique database per test file, so parallel files can never share data.
    instance: { dbName: `leadleak_test_${process.pid}_${Date.now()}` },
  });
  process.env.MONGODB_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGODB_URI);

  ({ default: User } = await import("../../models/User.js"));
  ({ default: Organization } = await import("../../models/Organization.js"));
  ({ default: Membership } = await import("../../models/Membership.js"));
  ({ default: Website } = await import("../../models/Website.js"));
  ({ default: ContactFormMonitor } = await import(
    "../../models/ContactFormMonitor.js"
  ));
  ({ default: MonitoringCheck } = await import(
    "../../models/MonitoringCheck.js"
  ));
  ({ default: generateToken } = await import("../../utils/generateToken.js"));
  ({ getWebsitesToMonitor } = await import(
    "../../services/monitoringScheduler.js"
  ));

  // Make sure schema indexes exist before testing uniqueness.
  await Website.init();

  const { app } = await import("../../server.js");
  server = await new Promise((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    instance.on("error", reject);
  });
  baseURL = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

// ========================================
// HELPERS
// ========================================

const createOwnerWithWorkspace = async (email = "owner@example.com") => {
  const user = await User.create({
    name: "Workspace Owner",
    email,
    password: "StrongPass123",
  });
  const organization = await Organization.create({
    name: "Owner Workspace",
    type: "business",
    owner: user._id,
  });
  await Membership.create({
    user: user._id,
    organization: organization._id,
    role: "owner",
    status: "active",
  });
  return { user, organization, token: generateToken(user._id) };
};

const createWebsite = (organization, user, overrides = {}) =>
  Website.create({
    name: "Example",
    url: "https://example.com",
    organization: organization._id,
    addedBy: user._id,
    ...overrides,
  });

const apiRequest = async (path, { method = "GET", token } = {}) => {
  const response = await fetch(`${baseURL}${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { status: response.status, body: await response.json() };
};

// ========================================
// BUG 1: ARCHIVED WEBSITE URL CAN BE RE-ADDED
// ========================================

test("website URL index is a partial unique index on non-archived websites", async () => {
  const indexes = await Website.collection.indexes();
  const urlIndex = indexes.find(
    (index) => index.key.organization === 1 && index.key.url === 1,
  );

  assert.ok(urlIndex, "organization + url index must exist");
  assert.equal(urlIndex.unique, true);
  assert.deepEqual(urlIndex.partialFilterExpression, { isArchived: false });
});

test("a deleted (archived) website URL can be added again", async () => {
  const { user, organization, token } = await createOwnerWithWorkspace();
  const original = await createWebsite(organization, user);

  const deleted = await apiRequest(`/api/websites/${original._id}`, {
    method: "DELETE",
    token,
  });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.body));

  const archived = await Website.findById(original._id);
  assert.equal(archived.isArchived, true, "deleted website is archived, not removed");

  const readded = await createWebsite(organization, user);
  assert.ok(readded._id);
  assert.notEqual(String(readded._id), String(original._id));
  assert.equal(
    await Website.countDocuments({ organization: organization._id }),
    2,
  );
});

test("duplicate active websites in the same workspace are still rejected", async () => {
  const { user, organization } = await createOwnerWithWorkspace();
  await createWebsite(organization, user);

  await assert.rejects(
    () => createWebsite(organization, user),
    (error) => error.code === 11000,
  );
});

test("the same URL can be archived more than once", async () => {
  const { user, organization } = await createOwnerWithWorkspace();
  await createWebsite(organization, user, { isArchived: true });
  await createWebsite(organization, user, { isArchived: true });
  await createWebsite(organization, user);

  assert.equal(
    await Website.countDocuments({ organization: organization._id }),
    3,
  );
});

test("the same URL is allowed in different workspaces", async () => {
  const first = await createOwnerWithWorkspace("first@example.com");
  const second = await createOwnerWithWorkspace("second@example.com");

  await createWebsite(first.organization, first.user);
  await createWebsite(second.organization, second.user);

  assert.equal(await Website.countDocuments(), 2);
});

// ========================================
// BUG 2: DELETED WORKSPACES STOP MONITORING
// ========================================

test("deleting a workspace disables monitoring but keeps websites and history", async () => {
  const { user, organization, token } = await createOwnerWithWorkspace();
  const website = await createWebsite(organization, user, {
    verificationStatus: "verified",
    isMonitoringEnabled: true,
  });
  const formMonitor = await ContactFormMonitor.create({
    organization: organization._id,
    website: website._id,
    name: "Contact form",
    formUrl: "https://example.com/contact",
    isMonitoringEnabled: true,
  });
  await MonitoringCheck.create({
    website: website._id,
    organization: organization._id,
    status: "up",
  });

  const response = await apiRequest(`/api/organizations/${organization._id}`, {
    method: "DELETE",
    token,
  });
  assert.equal(response.status, 200, JSON.stringify(response.body));

  const updatedOrganization = await Organization.findById(organization._id);
  const updatedWebsite = await Website.findById(website._id);
  const updatedFormMonitor = await ContactFormMonitor.findById(formMonitor._id);

  assert.equal(updatedOrganization.isActive, false);
  assert.ok(updatedWebsite, "website record is kept");
  assert.equal(updatedWebsite.isMonitoringEnabled, false);
  assert.equal(updatedWebsite.isArchived, false, "website is not archived");
  assert.equal(updatedFormMonitor.isMonitoringEnabled, false);
  assert.equal(
    await MonitoringCheck.countDocuments({ website: website._id }),
    1,
    "monitoring history is kept",
  );
  assert.deepEqual(await getWebsitesToMonitor(), []);
});

test("scheduler skips websites belonging to inactive workspaces", async () => {
  const active = await createOwnerWithWorkspace("active@example.com");
  const inactive = await createOwnerWithWorkspace("inactive@example.com");

  const activeWebsite = await createWebsite(active.organization, active.user, {
    verificationStatus: "verified",
    isMonitoringEnabled: true,
  });

  // Simulates data from before this fix: an inactive workspace whose
  // website still has monitoring enabled.
  await createWebsite(inactive.organization, inactive.user, {
    url: "https://inactive.example.com",
    verificationStatus: "verified",
    isMonitoringEnabled: true,
  });
  await Organization.updateOne(
    { _id: inactive.organization._id },
    { $set: { isActive: false } },
  );

  const websites = await getWebsitesToMonitor();

  assert.deepEqual(
    websites.map((website) => String(website._id)),
    [String(activeWebsite._id)],
  );
});

test("scheduler still excludes unverified, disabled, and archived websites", async () => {
  const { user, organization } = await createOwnerWithWorkspace();

  await createWebsite(organization, user, {
    url: "https://unverified.example.com",
    isMonitoringEnabled: true,
  });
  await createWebsite(organization, user, {
    url: "https://disabled.example.com",
    verificationStatus: "verified",
    isMonitoringEnabled: false,
  });
  await createWebsite(organization, user, {
    url: "https://archived.example.com",
    verificationStatus: "verified",
    isMonitoringEnabled: true,
    isArchived: true,
  });

  assert.deepEqual(await getWebsitesToMonitor(), []);
});
