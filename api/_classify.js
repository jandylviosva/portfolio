// Rule-based lead scoring for contact-form messages. No external calls.
// Returns { score (0-100 chance it is spam or a scam), tag, reasons[] }.

const GOOD_WORDS = /\b(shopify|store|shop|products?|theme|liquid|klaviyo|ecommerce|e-commerce|listing|listings|migrat\w*|setup|set up|virtual assistant|\bva\b|hire|hiring|quote|rates?|budget|pricing|retainer|catalog|inventory)\b/gi;
const PITCH_WORDS = /\b(partner program|partnership|partner with us|revenue stream|marketing head|i came across (your|jv)|we help (brands|stores|businesses)|commission|affiliate|backlinks?|guest post|rank(ing)? (on )?(google|#?1)|seo (services|audit|package)|lead generation|increase your (traffic|sales)|web design (services|company)|marketing agency|crypto|bitcoin|investment|forex|loan|casino|viagra|whatsapp me|telegram|wire transfer|gift card|dear (sir|madam|friend)|congratulations|you have (won|been selected)|limited time offer|click (here|the link))\b/gi;
const GENERIC_APPT = /\b(next available appointment|book (an )?appointment|schedule (an )?appointment|new patient|get started within)\b/i;
const CALL_ME = /(\bcall me\b|\bcall us\b|\btext me\b|\(?\+?\d{1,3}\)?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})/i;
const DISPOSABLE = /@(mailinator|guerrillamail|10minutemail|tempmail|yopmail|trashmail|sharklasers|getnada|dispostable|maildrop)\./i;

function classify({ name, email, message }) {
  let score = 40;
  const reasons = [];
  const add = (n, why) => { score += n; reasons.push((n > 0 ? "+" : "") + n + "  " + why); };
  const text = String(message);
  const links = (text.match(/https?:\/\/|www\./gi) || []).length;
  const goodHits = new Set((text.match(GOOD_WORDS) || []).map(s => s.toLowerCase())).size;

  if (goodHits >= 3) add(-30, "mentions Shopify / store work in detail");
  else if (goodHits >= 1) add(-15, "mentions Shopify or store work");
  else add(+15, "never mentions Shopify, a store or your services");

  if (text.length < 25) add(+20, "very short message");
  else if (text.length >= 80 && text.length <= 2000) add(-8, "a reasonable amount of detail");

  const pitchHits = new Set((text.match(PITCH_WORDS) || []).map(m => m.toLowerCase())).size;
  if (pitchHits) add(Math.min(30 + (pitchHits - 1) * 10, 50), "sales pitch or scam wording (" + pitchHits + " phrase" + (pitchHits > 1 ? "s" : "") + ")");
  if (GENERIC_APPT.test(text)) add(+22, "generic 'appointment' template that doesn't fit your business");
  if (CALL_ME.test(text) && goodHits < 3) add(+15, "pushes you to call or text a phone number");
  if (links >= 2) add(+15, links + " links in the message");
  else if (links === 1) add(+6, "contains a link");
  if (DISPOSABLE.test(email)) add(+30, "disposable email address");
  const replyTo = (text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []).filter(e => e.toLowerCase() !== email.toLowerCase());
  if (replyTo.length) add(+12, "asks you to reply to a different email address");
  if (name.length > 3 && name === name.toUpperCase() && /[A-Z]/.test(name)) add(+8, "name is all capitals");
  if (/(.)\1{5,}/.test(text) || /[^\x00-\x7F]/.test(text) && goodHits === 0 && text.length < 60) add(+10, "gibberish or unusual characters");

  score = Math.max(2, Math.min(98, Math.round(score)));
  const tag = score <= 30 ? "GOOD LEAD" : score <= 65 ? "UNSURE" : "LIKELY SPAM/SCAM";
  return { score, tag, reasons };
}

module.exports = { classify };
