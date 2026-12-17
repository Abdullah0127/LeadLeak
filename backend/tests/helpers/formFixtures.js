// ========================================
// Contact form fixture pages for browser tests
// ========================================
// A loopback HTTP server with one page per scenario. The form browser only
// reaches loopback addresses under NODE_ENV=test.

import http from "node:http";

const page = (title, body, script = "") => `<!doctype html>
<html><head><meta charset="utf-8"><title>${title}</title></head>
<body>
<h1>${title}</h1>
<p>Welcome to our site.</p>
${body}
<script>${script}</script>
</body></html>`;

const standardFields = `
  <label for="name">Your name</label><input id="name" name="your-name" required>
  <label for="email">Email</label><input id="email" type="email" name="your-email" required>
  <label for="msg">Message</label><textarea id="msg" name="your-message" required></textarea>`;

// Posts the form as JSON with fetch and runs `onDone(status, body)`.
const ajaxSubmit = (endpoint, onDone) => `
  const form = document.querySelector('form.target');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const response = await fetch('${endpoint}', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    const body = await response.text();
    (${onDone})(response.status, body, form);
  });`;

const PAGES = {
  "/cf7": page(
    "CF7 contact",
    `<div class="wpcf7"><form class="wpcf7-form target init" action="/contact" method="post">${standardFields}
      <input type="submit" value="Send"><div class="wpcf7-response-output"></div></form></div>`,
    ajaxSubmit("/api/ok", `(status, body, form) => {
      form.classList.remove('init');
      form.classList.add(status === 200 ? 'sent' : 'failed');
      form.querySelector('.wpcf7-response-output').textContent = status === 200 ? 'Thank you for your message. It has been sent.' : 'There was an error trying to send your message.';
    }`),
  ),

  "/cf7-mail-failed": page(
    "CF7 failing",
    `<div class="wpcf7"><form class="wpcf7-form target init" method="post">${standardFields}
      <input type="submit" value="Send"><div class="wpcf7-response-output"></div></form></div>`,
    ajaxSubmit("/api/ok", `(status, body, form) => {
      form.classList.remove('init');
      form.classList.add('failed');
      form.querySelector('.wpcf7-response-output').textContent = 'There was an error trying to send your message. Please try again later.';
    }`),
  ),

  "/broken": page(
    "Broken form",
    `<form class="target" method="post">${standardFields}<button type="submit">Send</button></form>`,
    ajaxSubmit("/api/broken", `() => {}`),
  ),

  "/silent-js-error": page(
    "Dead button",
    `<form class="target" onsubmit="event.preventDefault(); throw new Error('handler crashed')">${standardFields}<button type="submit">Send</button></form>`,
  ),

  "/captcha": page(
    "Captcha form",
    `<form class="target" method="post">${standardFields}<div class="g-recaptcha" data-sitekey="x"></div><button type="submit">Send</button></form>`,
  ),

  "/redirect": page(
    "Classic form",
    `<form class="target" action="/classic-submit" method="post">${standardFields}<button type="submit">Send</button></form>`,
  ),

  "/thanks": page("Thanks", `<p>Thank you! We will get back to you soon.</p>`),

  "/noform": page("No form here", `<p>Call us instead.</p>`),

  "/custom-indicator": page(
    "Custom message",
    `<form class="target" method="post">${standardFields}<button type="submit">Send</button></form><div id="out"></div>`,
    ajaxSubmit("/api/ok", `(status) => { if (status === 200) document.getElementById('out').textContent = 'Got it, cheers mate'; }`),
  ),

  // Hidden honeypot: the server rejects the submission if it is filled.
  "/honeypot": page(
    "Honeypot form",
    `<form class="target" method="post">${standardFields}
      <div style="position:absolute;left:-9999px"><input name="website" tabindex="-1" autocomplete="off"></div>
      <button type="submit">Send</button></form><div id="out"></div>`,
    ajaxSubmit("/api/honeypot", `(status) => { document.getElementById('out').textContent = status === 200 ? 'Message sent successfully' : 'Something went wrong'; }`),
  ),

  // Search form first, real contact form second: the contact form must win.
  "/two-forms": page(
    "Two forms",
    `<form role="search" action="/search"><input type="search" name="s"><button>Search</button></form>
     <form class="target" method="post">${standardFields}<button type="submit">Send</button></form><div id="out"></div>`,
    ajaxSubmit("/api/ok", `(status) => { document.getElementById('out').textContent = 'Thanks, your message was sent'; }`),
  ),

  // Strict pattern that the automatic test value cannot satisfy.
  "/strict": page(
    "Strict form",
    `<form class="target" method="post">${standardFields}
      <label for="code">Order code</label><input id="code" name="order-code" pattern="[A-Z]{5}" required>
      <button type="submit">Send</button></form><div id="out"></div>`,
    ajaxSubmit("/api/ok", `(status) => { document.getElementById('out').textContent = 'Message sent successfully'; }`),
  ),
};

export const startFormFixtureServer = async () => {
  const received = [];
  let brokenMode = false;

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");

    if (req.method === "POST") {
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        received.push({ path: url.pathname, body: raw });

        if (url.pathname === "/api/ok") {
          res.writeHead(brokenMode ? 500 : 200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: !brokenMode }));
          if (brokenMode) return;
          return;
        }

        if (url.pathname === "/api/broken") {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false }));
          return;
        }

        if (url.pathname === "/api/honeypot") {
          const data = JSON.parse(raw || "{}");
          res.writeHead(data.website ? 400 : 200, { "Content-Type": "application/json" });
          res.end("{}");
          return;
        }

        if (url.pathname === "/classic-submit") {
          res.writeHead(303, { Location: "/thanks" });
          res.end();
          return;
        }

        res.writeHead(404);
        res.end();
      });
      return;
    }

    const html = PAGES[url.pathname];

    if (!html) {
      res.writeHead(404, { "Content-Type": "text/html" });
      res.end(page("Not found", "<p>Missing</p>"));
      return;
    }

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const baseURL = `http://127.0.0.1:${server.address().port}`;

  return {
    baseURL,
    url: (path) => `${baseURL}${path}`,
    received,
    // Makes /api/ok answer 500 (simulates a form that broke).
    setBroken: (value) => {
      brokenMode = value;
    },
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
};
