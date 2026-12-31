import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../assets/app.js", import.meta.url), "utf8");
const theme = readFileSync(new URL("../assets/theme.js", import.meta.url), "utf8");

test("CSP: every script is external, none inline", () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)].map((m) => m[1]);
  assert.ok(scripts.length >= 2, "theme.js and app.js script tags present");
  for (const attrs of scripts) assert.match(attrs, /\bsrc="assets\/(theme|app)\.js"/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i);
});

test("CSP: theme.js loads synchronously in head, app.js external at body end", () => {
  const head = html.slice(0, html.indexOf("</head>"));
  assert.match(head, /<script src="assets\/theme\.js"><\/script>/);
  assert.doesNotMatch(head, /theme\.js"[^>]*(async|defer)/);
  assert.match(html, /<script type="module" src="assets\/app\.js"><\/script>/);
});

test("CSP: no inline event handlers, style attributes or javascript: URLs", () => {
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  assert.doesNotMatch(html, /javascript:/i);
  assert.doesNotMatch(app, /\son[a-z]+\s*=\s*["']/i);
  assert.doesNotMatch(app, /style\s*=\s*["'`]/);
  assert.doesNotMatch(app + theme, /\beval\s*\(|new Function/);
});

test("CSP: no remote scripts, styles or fonts", () => {
  assert.doesNotMatch(html, /<(script|link)[^>]+(src|href)="https?:\/\//i);
});
