// ========================================
// Phase 3: real-browser contact form testing
// ========================================

process.env.NODE_ENV = "test";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import { startFormFixtureServer } from "../helpers/formFixtures.js";

let fixture;
let submitContactForm;
let inspectContactFormPage;
let closeBrowserPool;

before(async () => {
  fixture = await startFormFixtureServer();
  ({ submitContactForm, inspectContactFormPage } = await import(
    "../../services/contactFormBrowserService.js"
  ));
  ({ closeBrowserPool } = await import("../../services/browserPool.js"));
});

after(async () => {
  await closeBrowserPool();
  await fixture.stop();
});

test("Forms: a working Contact Form 7 form is detected as working", async () => {
  const result = await submitContactForm(fixture.url("/cf7"));

  assert.equal(result.result, "working", result.error);
  assert.equal(result.detection, "contact_form_7");
  assert.equal(result.formType, "contact_form_7");
  assert.match(result.successMessage, /has been sent/);
  assert.equal(typeof result.responseTime, "number");

  const sent = JSON.parse(fixture.received.at(-1).body);
  assert.equal(sent["your-email"], "leadleak-monitor@example.com");
  assert.match(sent["your-message"], /automated LeadLeak test/);
});

test("Forms: Contact Form 7 reporting a mail failure is detected as failed", async () => {
  const result = await submitContactForm(fixture.url("/cf7-mail-failed"));

  assert.equal(result.result, "failed");
  assert.equal(result.errorCode, "CF7_FAILED");
});

test("Forms: a server error on submit is detected as failed", async () => {
  const result = await submitContactForm(fixture.url("/broken"));

  assert.equal(result.result, "failed");
  assert.equal(result.errorCode, "SUBMIT_HTTP_ERROR");
  assert.equal(result.submitStatus, 500);
});

test("Forms: a submit button that sends nothing is detected as failed", async () => {
  const result = await submitContactForm(fixture.url("/silent-js-error"));

  assert.equal(result.result, "failed");
  assert.equal(result.errorCode, "NO_SUBMISSION");
});

test("Forms: a CAPTCHA-protected form is reported as blocked, not failed", async () => {
  const before = fixture.received.length;
  const result = await submitContactForm(fixture.url("/captcha"));

  assert.equal(result.result, "blocked");
  assert.equal(result.errorCode, "CAPTCHA_DETECTED");
  assert.equal(fixture.received.length, before, "nothing may be submitted");
});

test("Forms: a classic POST + redirect to a thank-you page works", async () => {
  const result = await submitContactForm(fixture.url("/redirect"));

  assert.equal(result.result, "working", result.error);
  assert.ok(["text", "navigation"].includes(result.detection));
});

test("Forms: a page without a form fails with FORM_NOT_FOUND", async () => {
  const result = await submitContactForm(fixture.url("/noform"));

  assert.equal(result.result, "failed");
  assert.equal(result.errorCode, "FORM_NOT_FOUND");
});

test("Forms: a 404 contact page fails with PAGE_HTTP_ERROR", async () => {
  const result = await submitContactForm(fixture.url("/missing-page"));

  assert.equal(result.result, "failed");
  assert.equal(result.errorCode, "PAGE_HTTP_ERROR");
  assert.equal(result.pageStatus, 404);
});

test("Forms: a custom success message is recognised", async () => {
  const withoutHint = await submitContactForm(fixture.url("/custom-indicator"));
  assert.equal(withoutHint.result, "failed");
  assert.equal(withoutHint.errorCode, "NO_CONFIRMATION");

  const withHint = await submitContactForm(fixture.url("/custom-indicator"), {
    successIndicator: "Got it, cheers",
  });
  assert.equal(withHint.result, "working");
  assert.equal(withHint.detection, "indicator");
});

test("Forms: hidden honeypot fields are left empty", async () => {
  const result = await submitContactForm(fixture.url("/honeypot"));

  assert.equal(result.result, "working", result.error);
  assert.equal(JSON.parse(fixture.received.at(-1).body).website, "");
});

test("Forms: the contact form is chosen over a search form", async () => {
  const inspection = await inspectContactFormPage(fixture.url("/two-forms"));

  assert.equal(inspection.success, true);
  assert.equal(inspection.formsFound, 2);
  assert.equal(inspection.recommendedFormIndex, 1);
  assert.ok(inspection.forms[1].fields.some((field) => field.type === "email"));

  const result = await submitContactForm(fixture.url("/two-forms"));
  assert.equal(result.result, "working", result.error);
});

test("Forms: fields the automatic values cannot satisfy use custom test values", async () => {
  const automatic = await submitContactForm(fixture.url("/strict"));
  assert.equal(automatic.result, "failed");
  assert.equal(automatic.errorCode, "VALIDATION_BLOCKED");
  assert.match(automatic.error, /order-code/);

  const custom = await submitContactForm(fixture.url("/strict"), {
    testFields: { "order-code": "ABCDE" },
  });
  assert.equal(custom.result, "working", custom.error);
});

test("Forms: private network addresses are refused outside the test environment", async () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  try {
    const result = await submitContactForm(fixture.url("/cf7"));
    assert.equal(result.result, "failed");
    assert.match(result.error, /not allowed/);

    const inspection = await inspectContactFormPage("http://169.254.169.254/latest/meta-data/");
    assert.equal(inspection.success, false);
  } finally {
    process.env.NODE_ENV = previous;
  }
});

test("Forms: parallel tests share one browser and all finish", async () => {
  const results = await Promise.all(
    ["/cf7", "/two-forms", "/honeypot", "/captcha"].map((path) => submitContactForm(fixture.url(path))),
  );

  assert.deepEqual(
    results.map((result) => result.result),
    ["working", "working", "working", "blocked"],
  );
});
