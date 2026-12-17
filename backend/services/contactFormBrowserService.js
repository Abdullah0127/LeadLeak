import { validatePublicWebsite } from "../utils/websiteSecurity.js";
import { withBrowserContext } from "./browserPool.js";

// ==========================================
// CONTACT FORM BROWSER SERVICE
// ==========================================
// Opens a contact page in a real (headless) browser, fills the form with
// clearly-labelled test data, submits it and decides whether the site
// confirmed the submission.
//
// Security:
// - The page URL, every redirect and every sub-request must resolve to
//   public IP addresses (validatePublicWebsite); anything else is blocked.
// - Downloads and service workers are disabled; each test runs in its own
//   isolated browser context that is destroyed afterwards.
// - Loopback addresses are only reachable when NODE_ENV=test (automated
//   suite) or, for the legacy fixture on port 4179, NODE_ENV=development.
//
// Speed:
// - Images, media and fonts are never downloaded.
// - The browser process is shared (see browserPool.js).

const NAVIGATION_TIMEOUT_MS = 30000;
const FIELD_TIMEOUT_MS = 3000;
const SUBMIT_WAIT_MS = 20000;
const POLL_INTERVAL_MS = 300;
const HARD_TIMEOUT_MS = 90000;
const MAX_FIELDS_TO_FILL = 40;

const BLOCKED_RESOURCE_TYPES = new Set(["image", "media", "font"]);
const SUBMISSION_RESOURCE_TYPES = new Set(["document", "xhr", "fetch"]);

// Analytics and ad requests are not form submissions.
const TRACKER_HOST =
  /(google-analytics|googletagmanager|analytics|doubleclick|facebook|fbcdn|hotjar|clarity\.ms|segment\.(io|com)|mixpanel|sentry|stats\.wp\.com|pixel|tiktok|linkedin|bing\.com|newrelic|nr-data|intercom|crisp|tawk|hubspot\.com\/__ptq|matomo|plausible)/i;

export const FORM_TEST_EMAIL =
  process.env.FORM_TEST_EMAIL || "leadleak-monitor@example.com";

export const FORM_TEST_MESSAGE =
  "This is an automated LeadLeak test to confirm that your contact form is working. No reply is needed.";

// ==========================================
// NETWORK GUARD
// ==========================================

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

const nodeEnv = () => String(process.env.NODE_ENV || "").toLowerCase();

export const isLoopbackAllowed = (url) => {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (!LOOPBACK_HOSTS.has(parsed.hostname)) return false;

  if (nodeEnv() === "test") return true;

  return nodeEnv() === "development" && parsed.port === "4179";
};

const validateUrlForBrowser = async (url) => {
  if (isLoopbackAllowed(url)) return;
  await validatePublicWebsite(url);
};

// Installs a route handler that blocks private destinations and heavy
// resources. Host checks are cached for the lifetime of the context.
const installNetworkGuard = async (context) => {
  const hostChecks = new Map();

  const isAllowedHost = (url) => {
    const parsed = new URL(url);
    const key = `${parsed.protocol}//${parsed.host}`;

    if (!hostChecks.has(key)) {
      hostChecks.set(
        key,
        validateUrlForBrowser(url).then(
          () => true,
          () => false,
        ),
      );
    }

    return hostChecks.get(key);
  };

  await context.route("**/*", async (route) => {
    const request = route.request();

    try {
      const url = request.url();

      if (!/^https?:/i.test(url)) {
        await route.abort("blockedbyclient");
        return;
      }

      if (BLOCKED_RESOURCE_TYPES.has(request.resourceType())) {
        await route.abort("blockedbyclient");
        return;
      }

      if (await isAllowedHost(url)) {
        await route.continue();
      } else {
        await route.abort("blockedbyclient");
      }
    } catch {
      await route.abort("blockedbyclient").catch(() => {});
    }
  });
};

// ==========================================
// IN-PAGE HELPERS (run inside the browser)
// ==========================================
// These functions are serialised into the page by Playwright, so they must
// not use anything from this module's scope.

// Describes every <form> on the page and marks the chosen one's fields.
const analyzeForms = ({ markFormIndex, maxFields }) => {
  const isVisible = (element) => {
    if (!element || !element.isConnected) return false;
    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") return false;
    if (Number(style.opacity) === 0) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    // Honeypots are often pushed off-screen.
    if (rect.right < 0 || rect.bottom < 0) return false;
    return true;
  };

  const labelText = (element) => {
    const parts = [];
    if (element.id) {
      const label = document.querySelector(`label[for="${CSS.escape(element.id)}"]`);
      if (label) parts.push(label.innerText);
    }
    const wrapping = element.closest("label");
    if (wrapping) parts.push(wrapping.innerText);
    const aria = element.getAttribute("aria-label");
    if (aria) parts.push(aria);
    return parts.join(" ").replace(/\s+/g, " ").trim().slice(0, 120);
  };

  const controlType = (element) => {
    const tag = element.tagName.toLowerCase();
    return tag === "input" ? (element.getAttribute("type") || "text").toLowerCase() : tag;
  };

  const firstOption = (element) => {
    if (element.tagName.toLowerCase() !== "select") return null;
    const option = Array.from(element.options).find((item) => !item.disabled && item.value !== "");
    return option ? option.value : null;
  };

  const isRequired = (element) =>
    element.required || element.getAttribute("aria-required") === "true";

  const captchaSelector = [
    '.g-recaptcha:not([data-size="invisible"])',
    'iframe[src*="recaptcha/api2/anchor"]',
    'iframe[src*="recaptcha/enterprise/anchor"]',
    ".h-captcha",
    'iframe[src*="hcaptcha.com"]',
    ".cf-turnstile",
    'iframe[src*="challenges.cloudflare.com"]',
  ].join(",");

  const forms = Array.from(document.querySelectorAll("form"));

  const described = forms.map((form, formIndex) => {
    const controls = Array.from(form.querySelectorAll("input, textarea, select"));

    const fields = controls.map((element) => ({
      tag: element.tagName.toLowerCase(),
      type: controlType(element),
      name: element.getAttribute("name") || "",
      id: element.id || "",
      placeholder: element.getAttribute("placeholder") || "",
      label: labelText(element),
      required: isRequired(element),
      visible: isVisible(element),
    }));

    const visibleFields = fields.filter(
      (field) => field.visible && !["hidden", "submit", "button", "reset", "image"].includes(field.type),
    );
    const action = (form.getAttribute("action") || "").toLowerCase();
    const hasPassword = fields.some((field) => field.type === "password");
    const hasTextarea = visibleFields.some((field) => field.tag === "textarea");
    const hasEmail = visibleFields.some(
      (field) => field.type === "email" || /e-?mail/i.test(`${field.name} ${field.id} ${field.placeholder} ${field.label}`),
    );
    const looksLikeSearch =
      form.getAttribute("role") === "search" ||
      action.includes("search") ||
      fields.some((field) => field.type === "search" || field.name === "s");

    let score = 0;
    if (hasTextarea) score += 3;
    if (hasEmail) score += 3;
    if (visibleFields.length >= 2) score += 1;
    if (looksLikeSearch) score -= 5;
    if (hasPassword) score -= 10;

    const formType = form.classList.contains("wpcf7-form")
      ? "contact_form_7"
      : form.classList.contains("elementor-form")
        ? "elementor"
        : "custom";

    const captchaRoot = form.closest(".wpcf7, .elementor-widget-form") || form;

    return {
      formIndex,
      formType,
      method: (form.getAttribute("method") || "get").toLowerCase(),
      action: form.getAttribute("action") || "",
      id: form.id || "",
      score,
      visible: isVisible(form) || visibleFields.length > 0,
      hasCaptcha: Boolean(captchaRoot.querySelector(captchaSelector)),
      fieldCount: visibleFields.length,
      fields: visibleFields.slice(0, maxFields).map((field) => ({
        tag: field.tag,
        type: field.type,
        name: field.name,
        id: field.id,
        placeholder: field.placeholder,
        label: field.label,
        required: field.required,
      })),
    };
  });

  const ranked = described.filter((form) => form.visible).sort((a, b) => b.score - a.score);
  const recommendedIndex = ranked.length && ranked[0].score > 0 ? ranked[0].formIndex : null;

  const targetIndex =
    markFormIndex === null || markFormIndex === undefined ? recommendedIndex : markFormIndex;

  let marked = null;

  if (targetIndex !== null && targetIndex >= 0 && forms[targetIndex]) {
    const form = forms[targetIndex];
    form.setAttribute("data-leadleak-form", "1");

    const fillable = [];

    Array.from(form.querySelectorAll("input, textarea, select")).forEach((element, position) => {
      const type = controlType(element);
      if (!isVisible(element) || element.disabled || element.readOnly) return;
      if (["hidden", "submit", "button", "reset", "image", "password", "search"].includes(type)) return;

      element.setAttribute("data-leadleak-field", String(position));

      fillable.push({
        marker: String(position),
        tag: element.tagName.toLowerCase(),
        type,
        name: element.getAttribute("name") || "",
        id: element.id || "",
        placeholder: element.getAttribute("placeholder") || "",
        autocomplete: element.getAttribute("autocomplete") || "",
        label: labelText(element),
        required: isRequired(element),
        hasValue: Boolean(element.value) && element.tagName.toLowerCase() !== "select",
        checked: Boolean(element.checked),
        firstOptionValue: firstOption(element),
        min: element.getAttribute("min"),
        maxLength: element.maxLength > 0 ? element.maxLength : null,
      });
    });

    marked = {
      formIndex: targetIndex,
      formType: described[targetIndex].formType,
      hasCaptcha: described[targetIndex].hasCaptcha,
      fields: fillable.slice(0, maxFields),
    };
  }

  return { title: document.title, forms: described, recommendedIndex, marked };
};

// Counts generic success / error phrases currently on the page.
const countSignals = () => {
  const lower = (document.body ? document.body.innerText || "" : "").toLowerCase();
  const success = /(thank(s| you)\b|message (has been |was )?sent|sent successfully|successfully (sent|submitted)|submission (was )?(received|successful)|we('|’)ll (be in touch|get back)|get back to you|received your (message|enquiry|inquiry|request)|message received)/gi;
  const error = /(something went wrong|there (was|has been) (an |a )?(error|problem)|failed to send|could not be sent|couldn't be sent|an error occurred|unable to send)/gi;
  return {
    success: (lower.match(success) || []).length,
    error: (lower.match(error) || []).length,
  };
};

// Looks for a success or failure signal after submitting.
const detectOutcome = ({ indicator, before }) => {
  const isVisible = (element) => {
    if (!element || !element.isConnected) return false;
    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const textOf = (element) =>
    (element?.innerText || element?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 300);

  const firstVisible = (selector) =>
    Array.from(document.querySelectorAll(selector)).find((element) => isVisible(element) && textOf(element));

  const body = document.body ? document.body.innerText || "" : "";
  const lower = body.toLowerCase();
  const form = document.querySelector("[data-leadleak-form]");

  // 1. Text the customer told us to look for.
  if (indicator && lower.includes(indicator.toLowerCase())) {
    return { state: "success", detection: "indicator", message: indicator };
  }

  // 2. Contact Form 7 sets a status class on the form.
  const cf7 = form && form.classList.contains("wpcf7-form") ? form : document.querySelector("form.wpcf7-form");
  if (cf7) {
    const output =
      textOf(cf7.querySelector(".wpcf7-response-output")) ||
      textOf(cf7.closest(".wpcf7")?.querySelector(".wpcf7-response-output"));
    if (cf7.classList.contains("sent")) {
      return { state: "success", detection: "contact_form_7", message: output };
    }
    for (const status of ["failed", "aborted", "spam", "invalid", "unaccepted", "payment-required"]) {
      if (cf7.classList.contains(status)) {
        return {
          state: "failure",
          detection: "contact_form_7",
          code: `CF7_${status.toUpperCase().replace("-", "_")}`,
          message: output || `Contact Form 7 reported: ${status}.`,
        };
      }
    }
  }

  // 3. Popular form plugins: [name, success selector, failure selector].
  const pluginSignals = [
    ["elementor", ".elementor-message-success", ".elementor-message-danger, .elementor-form .elementor-error .elementor-message"],
    ["wpforms", ".wpforms-confirmation-container-full, .wpforms-confirmation-container", ".wpforms-error-container, label.wpforms-error"],
    ["gravity_forms", ".gform_confirmation_message", ".gform_validation_errors, .validation_error"],
    ["ninja_forms", ".nf-response-msg", ".nf-error-msg"],
    ["hubspot", ".submitted-message", ".hs-error-msgs label, .hs_error_rollup"],
    ["formidable", ".frm_message", ".frm_error_style"],
    ["fluent_forms", ".ff-message-success", ".ff-errors-in-stack, .ff-el-is-error .text-danger"],
  ];

  for (const [name, successSelector, failureSelector] of pluginSignals) {
    const success = firstVisible(successSelector);
    if (success) return { state: "success", detection: name, message: textOf(success) };
    const failure = firstVisible(failureSelector);
    if (failure) {
      return { state: "failure", detection: name, code: "FORM_REPORTED_ERROR", message: textOf(failure) };
    }
  }

  // 4. Generic wording that appeared after submitting.
  const successPattern = /(thank(s| you)\b|message (has been |was )?sent|sent successfully|successfully (sent|submitted)|submission (was )?(received|successful)|we('|’)ll (be in touch|get back)|get back to you|received your (message|enquiry|inquiry|request)|message received)/gi;
  const errorPattern = /(something went wrong|there (was|has been) (an |a )?(error|problem)|failed to send|could not be sent|couldn't be sent|an error occurred|unable to send)/gi;

  const snippet = (pattern) => {
    pattern.lastIndex = 0;
    const match = pattern.exec(body);
    if (!match) return "";
    const start = Math.max(0, body.lastIndexOf("\n", match.index) + 1);
    return body.slice(start, start + 200).split("\n")[0].trim();
  };

  if ((lower.match(successPattern) || []).length > before.success) {
    return { state: "success", detection: "text", message: snippet(successPattern) };
  }

  if ((lower.match(errorPattern) || []).length > before.error) {
    return { state: "failure", detection: "text", code: "FORM_REPORTED_ERROR", message: snippet(errorPattern) };
  }

  // Native validation still blocking the form?
  const invalid = form
    ? Array.from(form.querySelectorAll(":invalid"))
        .filter((element) => !["FORM", "FIELDSET"].includes(element.tagName) && isVisible(element))
        .map((element) => element.getAttribute("name") || element.id || element.tagName.toLowerCase())
    : [];

  // Did the form clear its fields (many AJAX forms reset after success)?
  const textFields = form
    ? Array.from(form.querySelectorAll("[data-leadleak-field]")).filter((element) =>
        element.tagName === "TEXTAREA" ||
        ["text", "email", "tel"].includes((element.getAttribute("type") || "text").toLowerCase()),
      )
    : [];

  return {
    state: "pending",
    invalidFields: invalid.slice(0, 10),
    formReset: textFields.length > 0 && textFields.every((element) => !element.value),
  };
};

// ==========================================
// TEST VALUES
// ==========================================

const today = () => new Date().toISOString().slice(0, 10);

const overrideFor = (field, testFields) => {
  if (!testFields) return undefined;
  if (field.name && Object.hasOwn(testFields, field.name)) return testFields[field.name];
  if (field.id && Object.hasOwn(testFields, field.id)) return testFields[field.id];
  return undefined;
};

export const pickTestValue = (field, testFields = {}) => {
  const override = overrideFor(field, testFields);
  if (override !== undefined && override !== null) return String(override);

  const hint = `${field.name} ${field.id} ${field.placeholder} ${field.label} ${field.autocomplete}`.toLowerCase();
  const type = field.type;

  if (type === "email" || /e-?mail/.test(hint)) return FORM_TEST_EMAIL;
  if (type === "tel" || /(phone|\btel\b|mobile|whatsapp|\bcell)/.test(hint)) return "5550100199";
  if (type === "url" || /(website|\burl\b)/.test(hint)) return "https://example.com";
  if (type === "number" || type === "range") return field.min && Number(field.min) > 0 ? String(field.min) : "1";
  if (type === "date") return today();
  if (type === "time") return "12:00";
  if (type === "datetime-local") return `${today()}T12:00`;
  if (type === "month") return today().slice(0, 7);
  if (type === "week") return `${today().slice(0, 4)}-W01`;
  if (type === "color") return "#000000";
  if (field.tag === "textarea" || /(message|comment|enquiry|inquiry|details|question|description)/.test(hint)) {
    return FORM_TEST_MESSAGE;
  }
  if (/(first.?name|fname|given)/.test(hint)) return "LeadLeak";
  if (/(last.?name|lname|surname|family)/.test(hint)) return "Test";
  if (/(company|organi[sz]ation|business|brand)/.test(hint)) return "LeadLeak";
  if (/(subject|topic|title|reason)/.test(hint)) return "LeadLeak form test";
  if (/(zip|postal|postcode)/.test(hint)) return "10001";
  if (/(city|town)/.test(hint)) return "Test City";
  if (/country/.test(hint)) return "United States";
  if (/(address|street)/.test(hint)) return "1 Test Street";
  if (/(budget|price|amount)/.test(hint)) return "1000";

  return "LeadLeak Test";
};

const CONSENT_HINT = /(agree|consent|accept|terms|privacy|gdpr|policy|confirm)/i;

const isTruthy = (value) => value === true || value === "true" || value === "1" || value === "on";

const fillForm = async (page, fields, testFields) => {
  const handledRadioGroups = new Set();
  const skippedRequired = [];
  let fileUploadRequired = false;

  for (const field of fields) {
    const locator = page.locator(`[data-leadleak-field="${field.marker}"]`).first();
    const override = overrideFor(field, testFields);

    try {
      if (field.type === "file") {
        if (field.required) fileUploadRequired = true;
        continue;
      }

      if (field.type === "checkbox") {
        const shouldCheck =
          override !== undefined
            ? isTruthy(override)
            : field.required || CONSENT_HINT.test(`${field.name} ${field.id} ${field.label}`);
        if (shouldCheck && !field.checked) {
          await locator.check({ timeout: FIELD_TIMEOUT_MS, force: true });
        }
        continue;
      }

      if (field.type === "radio") {
        const group = field.name || field.marker;
        if (handledRadioGroups.has(group)) continue;
        handledRadioGroups.add(group);
        if (!field.checked) await locator.check({ timeout: FIELD_TIMEOUT_MS, force: true });
        continue;
      }

      if (field.tag === "select") {
        const value = override !== undefined ? String(override) : field.firstOptionValue;
        if (value !== null && value !== undefined) {
          await locator.selectOption(value, { timeout: FIELD_TIMEOUT_MS });
        }
        continue;
      }

      // Keep values the site filled in itself (unless overridden).
      if (field.hasValue && override === undefined) continue;

      let value = pickTestValue(field, testFields);
      if (field.maxLength && value.length > field.maxLength) value = value.slice(0, field.maxLength);

      await locator.fill(value, { timeout: FIELD_TIMEOUT_MS });
    } catch {
      if (field.required) skippedRequired.push(field.name || field.id || field.type);
    }
  }

  return { skippedRequired, fileUploadRequired };
};

const clickSubmit = async (page) => {
  const candidates = page.locator(
    [
      '[data-leadleak-form] button[type="submit"]',
      '[data-leadleak-form] input[type="submit"]',
      '[data-leadleak-form] button:not([type])',
      '[data-leadleak-form] input[type="image"]',
    ].join(", "),
  );

  const count = await candidates.count();

  for (let index = 0; index < count; index += 1) {
    const candidate = candidates.nth(index);
    if (await candidate.isVisible().catch(() => false)) {
      await candidate.click({ timeout: 5000 });
      return "button";
    }
  }

  // No visible button: submit the way pressing Enter would.
  await page.evaluate(() => {
    const form = document.querySelector("[data-leadleak-form]");
    if (!form) throw new Error("Form disappeared before it could be submitted.");
    if (typeof form.requestSubmit === "function") form.requestSubmit();
    else form.submit();
  });

  return "requestSubmit";
};

// ==========================================
// RESULT HELPERS
// ==========================================

const failed = (code, error, extra = {}) => ({
  success: false,
  result: "failed",
  formSubmitted: false,
  responseTime: null,
  errorCode: code,
  error,
  ...extra,
});

const blocked = (code, error, extra = {}) => ({
  success: false,
  result: "blocked",
  formSubmitted: false,
  responseTime: null,
  errorCode: code,
  error,
  ...extra,
});

// Turns low-level browser errors into messages customers can act on.
const friendlyError = (error) => {
  const message = String(error?.message || error || "");

  if (error?.code === "BUSY") return error.message;
  if (/ERR_NAME_NOT_RESOLVED|ENOTFOUND/i.test(message)) return "The website address could not be found.";
  if (/ERR_CONNECTION_REFUSED|ECONNREFUSED/i.test(message)) return "The website refused the connection.";
  if (/ERR_CERT|SSL|certificate/i.test(message)) return "The website's SSL certificate is not valid.";
  if (/Timeout|timed out/i.test(message)) return "The contact page took too long to load.";
  if (/ERR_BLOCKED_BY_CLIENT|public IP|not allowed|Private|Local websites|Invalid website/i.test(message)) {
    return "The page address is not allowed (it must be a public website).";
  }
  if (/Target (page|closed)|has been closed/i.test(message)) return "The form test was interrupted.";

  return "The contact form could not be tested.";
};

const openPage = async (context, formUrl) => {
  await installNetworkGuard(context);

  const page = await context.newPage();
  page.setDefaultTimeout(10000);

  const response = await page.goto(formUrl, {
    waitUntil: "domcontentloaded",
    timeout: NAVIGATION_TIMEOUT_MS,
  });

  // Give script-built forms (Elementor, HubSpot...) a moment to render.
  // Error pages are reported straight away instead.
  if (response && response.status() < 400) {
    await page.waitForLoadState("load", { timeout: 8000 }).catch(() => {});
    await page.waitForSelector("form", { timeout: 5000 }).catch(() => {});
  }

  return { page, response };
};

const runInBrowser = (formUrl, fn) =>
  withBrowserContext(async (context) => {
    let timedOut = false;
    const killer = setTimeout(() => {
      timedOut = true;
      context.close().catch(() => {});
    }, HARD_TIMEOUT_MS);

    try {
      await validateUrlForBrowser(formUrl);
      return await fn(context);
    } catch (error) {
      if (timedOut) {
        const timeoutError = new Error("The form test took too long and was stopped.");
        timeoutError.code = "TIMEOUT";
        throw timeoutError;
      }
      throw error;
    } finally {
      clearTimeout(killer);
    }
  });

const isSubmissionRequest = (request) => {
  if (!SUBMISSION_RESOURCE_TYPES.has(request.resourceType())) return false;

  try {
    if (TRACKER_HOST.test(new URL(request.url()).hostname)) return false;
  } catch {
    return false;
  }

  return request.method() !== "GET" || request.isNavigationRequest();
};

// ==========================================
// INSPECT CONTACT FORM PAGE
// ==========================================

export const inspectContactFormPage = async (formUrl) => {
  try {
    return await runInBrowser(formUrl, async (context) => {
      const { page, response } = await openPage(context, formUrl);

      if (!response) {
        throw new Error("The page did not return a response.");
      }

      const analysis = await page.evaluate(analyzeForms, {
        markFormIndex: -1,
        maxFields: MAX_FIELDS_TO_FILL,
      });

      return {
        success: true,
        pageStatus: response.status(),
        pageUrl: page.url(),
        title: analysis.title,
        formsFound: analysis.forms.length,
        recommendedFormIndex: analysis.recommendedIndex,
        forms: analysis.forms,
      };
    });
  } catch (error) {
    return {
      success: false,
      errorCode: error?.code === "BUSY" ? "BUSY" : "INSPECT_ERROR",
      error: error?.code === "TIMEOUT" ? error.message : friendlyError(error),
    };
  }
};

// ==========================================
// SUBMIT A CONTACT FORM
// ==========================================

export const submitContactForm = async (
  formUrl,
  { formIndex = null, testFields = {}, successIndicator = "" } = {},
) => {
  try {
    return await runInBrowser(formUrl, async (context) => {
      const { page, response } = await openPage(context, formUrl);

      if (!response) {
        return failed("PAGE_UNREACHABLE", "The contact page did not respond.");
      }

      const pageStatus = response.status();

      if (pageStatus >= 400) {
        return failed("PAGE_HTTP_ERROR", `The contact page returned HTTP ${pageStatus}.`, { pageStatus });
      }

      const analysis = await page.evaluate(analyzeForms, {
        markFormIndex: formIndex,
        maxFields: MAX_FIELDS_TO_FILL,
      });

      if (!analysis.marked) {
        return failed(
          "FORM_NOT_FOUND",
          analysis.forms.length === 0
            ? "No form was found on the contact page."
            : "The selected form was not found on the page. Open the monitor settings and choose the form again.",
          { pageStatus },
        );
      }

      const formType = analysis.marked.formType;

      if (analysis.marked.hasCaptcha) {
        return blocked(
          "CAPTCHA_DETECTED",
          "This form is protected by a CAPTCHA, so it cannot be tested automatically.",
          { pageStatus, formType },
        );
      }

      if (analysis.marked.fields.length === 0) {
        return failed("FORM_HAS_NO_FIELDS", "The form has no fields that can be filled in.", {
          pageStatus,
          formType,
        });
      }

      const { fileUploadRequired } = await fillForm(page, analysis.marked.fields, testFields || {});

      if (fileUploadRequired) {
        return blocked(
          "FILE_UPLOAD_REQUIRED",
          "This form requires a file upload, so it cannot be tested automatically.",
          { pageStatus, formType },
        );
      }

      // ---------- watch the network while submitting ----------

      const submissions = [];
      const requestFailures = [];
      let requestsStarted = 0;
      let navigated = false;

      page.on("request", (request) => {
        if (isSubmissionRequest(request)) requestsStarted += 1;
      });

      page.on("response", (submitResponse) => {
        const request = submitResponse.request();
        if (isSubmissionRequest(request)) {
          submissions.push({ status: submitResponse.status(), navigation: request.isNavigationRequest() });
        }
      });

      page.on("requestfailed", (request) => {
        if (isSubmissionRequest(request)) {
          requestFailures.push(request.failure()?.errorText || "request failed");
        }
      });

      page.on("framenavigated", (frame) => {
        if (frame === page.mainFrame()) navigated = true;
      });

      const before = await page.evaluate(countSignals);
      const startUrl = page.url();
      const startTime = Date.now();

      await clickSubmit(page);

      // ---------- wait for a confirmation ----------

      let outcome = { state: "pending" };
      const deadline = startTime + SUBMIT_WAIT_MS;

      while (Date.now() < deadline) {
        await page.waitForTimeout(POLL_INTERVAL_MS);

        try {
          outcome = await page.evaluate(detectOutcome, {
            indicator: successIndicator || "",
            // A new page starts with a clean slate.
            before: navigated && page.url() !== startUrl ? { success: 0, error: 0 } : before,
          });
        } catch {
          // The page is navigating; try again on the next tick.
          continue;
        }

        if (outcome.state !== "pending") break;

        const elapsed = Date.now() - startTime;
        const serverError = submissions.find((item) => item.status >= 400);

        if (serverError && elapsed > 3000) {
          outcome = {
            state: "failure",
            detection: "network",
            code: "SUBMIT_HTTP_ERROR",
            message: `The website answered the submission with HTTP ${serverError.status}.`,
            submitStatus: serverError.status,
          };
          break;
        }

        // Browser validation stopped the submit: nothing will be sent.
        if (outcome.invalidFields?.length && requestsStarted === 0 && !navigated && elapsed > 3000) {
          break;
        }

        // The button did nothing at all.
        if (requestsStarted === 0 && !navigated && elapsed > 8000) {
          break;
        }

        if (requestFailures.length > 0 && submissions.length === 0 && elapsed > 3000) {
          outcome = {
            state: "failure",
            detection: "network",
            code: "SUBMIT_REQUEST_FAILED",
            message: "The form submission could not reach the server.",
          };
          break;
        }
      }

      const responseTime = Date.now() - startTime;
      const submitStatus = outcome.submitStatus ?? submissions.at(-1)?.status ?? null;
      const base = {
        pageStatus,
        pageUrl: page.url(),
        formType,
        responseTime,
        submitStatus,
        formSubmitted: true,
      };

      if (outcome.state === "success") {
        return {
          ...base,
          success: true,
          result: "working",
          detection: outcome.detection,
          successMessage: outcome.message || "",
        };
      }

      if (outcome.state === "failure") {
        return {
          ...base,
          success: false,
          result: "failed",
          detection: outcome.detection || "network",
          errorCode: outcome.code || "FORM_REPORTED_ERROR",
          error: outcome.message || "The form reported an error after submitting.",
        };
      }

      // ---------- no explicit signal: weaker evidence ----------

      const okSubmission = submissions.find((item) => item.status < 400);

      if (navigated && page.url() !== startUrl && okSubmission) {
        return { ...base, success: true, result: "working", detection: "navigation", successMessage: "" };
      }

      if (okSubmission && outcome.formReset) {
        return { ...base, success: true, result: "working", detection: "form_reset", successMessage: "" };
      }

      if (outcome.invalidFields?.length && requestsStarted === 0) {
        return {
          ...base,
          success: false,
          result: "failed",
          errorCode: "VALIDATION_BLOCKED",
          error: `The form refused the test values (${outcome.invalidFields.join(", ")}). Set test values for these fields in the monitor settings.`,
        };
      }

      if (requestsStarted === 0 && !navigated) {
        return {
          ...base,
          success: false,
          result: "failed",
          errorCode: "NO_SUBMISSION",
          error: "Nothing was sent when the form was submitted. The submit button or form script may be broken.",
        };
      }

      return {
        ...base,
        success: false,
        result: "failed",
        errorCode: "NO_CONFIRMATION",
        error:
          "No confirmation message appeared after submitting. If your form shows a custom message, add its text as the success message in the monitor settings.",
      };
    });
  } catch (error) {
    if (error?.code === "BUSY") {
      return { ...failed("BUSY", error.message), busy: true };
    }

    return failed(
      error?.code === "TIMEOUT" ? "TIMEOUT" : "TEST_ERROR",
      error?.code === "TIMEOUT" ? error.message : friendlyError(error),
    );
  }
};

// ==========================================
// CONTROLLED LOCAL FORM SUBMISSION TEST
// ==========================================
// Kept for the automated fixture test (tests/integration).

export const testLocalContactForm = async (formUrl) => {
  if (!isLoopbackAllowed(formUrl)) {
    return failed("NOT_ALLOWED", "This test is restricted to our local test page.");
  }

  return submitContactForm(formUrl);
};
