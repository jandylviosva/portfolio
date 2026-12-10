// Vercel serverless function: emails the contact form straight to the site owner through Resend.
// Env vars (set in the Vercel project): RESEND_API_KEY, CONTACT_TO, CONTACT_FROM

const { classify } = require("./_classify");

const ALLOWED_ORIGINS = ["https://jvecomva.com", "https://www.jvecomva.com"];

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clean = (v, max) => String(v == null ? "" : v).replace(/[\r\n]+/g, " ").trim().slice(0, max);

module.exports = async function handler(req, res) {
  const origin = req.headers.origin;
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return res.status(403).json({ ok: false });

  const body = typeof req.body === "string" ? safeParse(req.body) : req.body || {};

  // Honeypot: real visitors never fill this hidden field. Pretend success so bots move on.
  if (body.website) return res.status(200).json({ ok: true });

  const name = clean(body.name, 100);
  const email = clean(body.email, 200);
  const message = String(body.message == null ? "" : body.message).trim().slice(0, 5000);
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: "invalid" });
  }

  const key = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO;
  const from = process.env.CONTACT_FROM;
  if (!key || !to || !from) return res.status(500).json({ ok: false, error: "not_configured" });

  const lead = classify({ name, email, message });
  const emoji = lead.tag === "GOOD LEAD" ? "\u{1F7E2}" : lead.tag === "UNSURE" ? "\u{1F7E1}" : "\u{1F534}";
  const summary = lead.tag + " \u00b7 " + lead.score + "% chance of spam/scam";

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: email,
      subject: emoji + " [" + lead.tag + " " + lead.score + "%] Portfolio inquiry from " + name,
      text: summary + "\nWhy: " + (lead.reasons.join("; ") || "no strong signals") + "\n\nName: " + name + "\nEmail: " + email + "\n\n" + message,
      html: "<p><b>" + esc(emoji + " " + summary) + "</b><br><small>" + esc(lead.reasons.join("; ") || "no strong signals") + "</small></p><p><b>Name:</b> " + esc(name) + "<br><b>Email:</b> " + esc(email) + "</p><p>" + esc(message).replace(/\n/g, "<br>") + "</p>",
    }),
  }).catch(() => null);

  if (!r || !r.ok) return res.status(502).json({ ok: false, error: "send_failed" });
  return res.status(200).json({ ok: true });
};

function safeParse(s) { try { return JSON.parse(s); } catch (e) { return {}; } }
