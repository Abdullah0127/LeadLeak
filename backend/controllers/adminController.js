import {
  AdminError,
  extendTrial,
  getMonitoringHealth,
  getOverview,
  getUserDetail,
  getWorkspaceDetail,
  grantPlan,
  listAudit,
  listPayments,
  listUsers,
  listWorkspaces,
  reviewPayment,
  sendUserPasswordReset,
  suspendUser,
  suspendWorkspace,
  unsuspendUser,
  unsuspendWorkspace,
  verifyUserEmail,
} from "../services/adminService.js";

// ==========================================
// PLATFORM ADMIN CONTROLLER (/api/admin)
// ==========================================
// Every route is behind `protect` + `requirePlatformAdmin` (see
// routes/adminRoutes.js). Business rules live in services/adminService.js.

const handle = (context, work) => async (req, res) => {
  try {
    const result = await work(req, res);
    if (!res.headersSent) res.status(200).json({ success: true, ...result });
  } catch (error) {
    if (error instanceof AdminError) {
      return res.status(error.status).json({ success: false, code: error.code, message: error.message });
    }
    console.error(`${context}:`, error?.message || error);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

const actor = (req) => ({ admin: req.user, ip: req.ip });

// Overview
export const overview = handle("Admin Overview Error", async () => getOverview());

// Users
export const users = handle("Admin List Users Error", async (req) => listUsers(req.query));
export const userDetail = handle("Admin User Detail Error", async (req) => getUserDetail(req.params.userId));

export const userSuspend = handle("Admin Suspend User Error", async (req) => {
  await suspendUser({ ...actor(req), userId: req.params.userId, reason: req.body.reason });
  return { message: "Account suspended. The user has been signed out." };
});

export const userUnsuspend = handle("Admin Unsuspend User Error", async (req) => {
  await unsuspendUser({ ...actor(req), userId: req.params.userId, reason: req.body.reason });
  return { message: "Suspension lifted. The user can sign in again." };
});

export const userVerifyEmail = handle("Admin Verify Email Error", async (req) => {
  await verifyUserEmail({ ...actor(req), userId: req.params.userId });
  return { message: "Email address marked as confirmed." };
});

export const userPasswordReset = handle("Admin Password Reset Error", async (req) => {
  const user = await sendUserPasswordReset({ ...actor(req), userId: req.params.userId });
  return { message: `Password reset link sent to ${user.email}.` };
});

// Workspaces
export const workspaces = handle("Admin List Workspaces Error", async (req) => listWorkspaces(req.query));
export const workspaceDetail = handle("Admin Workspace Detail Error", async (req) =>
  getWorkspaceDetail(req.params.organizationId),
);

export const workspaceSuspend = handle("Admin Suspend Workspace Error", async (req) => {
  await suspendWorkspace({ ...actor(req), organizationId: req.params.organizationId, reason: req.body.reason });
  return { message: "Workspace suspended. Its monitoring is paused." };
});

export const workspaceUnsuspend = handle("Admin Unsuspend Workspace Error", async (req) => {
  await unsuspendWorkspace({ ...actor(req), organizationId: req.params.organizationId, reason: req.body.reason });
  return { message: "Suspension lifted. Monitoring resumes within a minute." };
});

export const workspaceExtendTrial = handle("Admin Extend Trial Error", async (req) => {
  const result = await extendTrial({
    ...actor(req),
    organizationId: req.params.organizationId,
    days: req.body.days,
    reason: req.body.reason,
  });
  return { message: `Trial extended by ${req.body.days} day${req.body.days === 1 ? "" : "s"}.`, ...result };
});

export const workspaceGrantPlan = handle("Admin Grant Plan Error", async (req) => {
  const result = await grantPlan({ ...actor(req), organizationId: req.params.organizationId, ...req.body });
  return { message: "Plan updated.", ...result };
});

// Payments
export const payments = handle("Admin List Payments Error", async (req) => listPayments(req.query));

export const paymentApprove = handle("Admin Approve Payment Error", async (req) => {
  const payment = await reviewPayment({ ...actor(req), paymentId: req.params.paymentId, decision: "approve", note: req.body.note });
  return { message: "Payment approved and plan activated.", payment };
});

export const paymentReject = handle("Admin Reject Payment Error", async (req) => {
  const payment = await reviewPayment({ ...actor(req), paymentId: req.params.paymentId, decision: "reject", note: req.body.note });
  return { message: "Payment rejected.", payment };
});

// Monitoring and audit
export const monitoring = handle("Admin Monitoring Error", async () => getMonitoringHealth());
export const audit = handle("Admin Audit Error", async (req) => listAudit(req.query));
