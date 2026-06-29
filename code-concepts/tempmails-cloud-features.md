# TempMails.cloud — Feature Analysis & Build Blueprint

> **Source analyzed:** https://tempmails.cloud/
> **Purpose:** Document every feature of the reference site so we can build an equivalent
> temporary / disposable email web app.
> **Last analyzed:** 2026-06-29

---

## 1. What the website is

A **disposable / temporary email** service. A visitor lands on the page and is
instantly handed a working throwaway email address (no signup). They use that
address to receive verification emails, OTPs, and activation links — then the
address (and its inbox) self-destructs after a short lifetime. The main use case
is avoiding spam in your real inbox while still being able to sign up for sites,
trials, and downloads.

---

## 2. Core Features (must-have)

| # | Feature | Detail |
|---|---------|--------|
| 1 | **Instant address generation** | A working temp address appears in under ~2 seconds on page load — no registration, no personal data. |
| 2 | **Real, functional inbox** | Receives genuine emails from any sender (OTPs, verification codes, activation links). |
| 3 | **Live inbox view** | Lists received messages; click to open and read full content. |
| 4 | **Auto OTP detection** | System scans incoming mail, auto-extracts the one-time password / code, and highlights it with a one-click copy button. |
| 5 | **Copy email address** | One-click "copy to clipboard" for the generated address. |
| 6 | **Refresh inbox** | Manual + automatic polling to fetch new mail. |
| 7 | **New / change address** | "New Email" button generates a fresh disposable address. |
| 8 | **Expiry countdown** | Visible timer (e.g. `⏱ Email expires in 10:00`) with a percentage-remaining bar. |
| 9 | **Auto-deletion** | Address + all emails are wiped when the session timer expires. |
| 10 | **Empty / count states** | Clear inbox states: `📬 Inbox 0`, `📭 Inbox is empty`. |

---

## 3. Email Management Features

- Copy address to clipboard.
- Refresh (manual button + background auto-refresh polling).
- Generate a new address on demand.
- Session-based retention — mail kept only until the countdown ends.
- Auto-expiration (default ~10 minutes) with countdown + progress indicator.
- Auto-deletion of all data on expiry.

---

## 4. UI / UX Elements

- **Hero / generator block** at the top: the address, copy button, "New Email" button, and countdown.
- **Status / loading indicator**: e.g. `Initializing… GuerrillaMail API`.
- **Three-step visual guide**: `1 Copy email → 2 Sign up anywhere → 3 OTP appears here`.
- **Inbox panel**: message list with sender, subject, time; empty-state messaging.
- **Dark mode** interface (a highlighted selling point).
- **Language selector** dropdown — **60+ languages / locales** (i18n).
- **Responsive design** — desktop, tablet, mobile; no native app required.

---

## 5. Additional / Trust Features

- 100% anonymous — no signup, no personal data collection.
- Works on all devices and browsers without installing an app.
- Worldwide functionality across platforms.
- Safety / privacy assurance section with checkmarks.

---

## 6. Pages / Site Structure

| Page | Purpose |
|------|---------|
| **Home** | The temp-mail generator + inbox (primary tool). |
| **Blog** | SEO content / articles. |
| **About Us** | Company/site info. |
| **Contact Us** | Contact form / details. |
| **Privacy Policy** | Required legal page (esp. for a privacy tool). |
| **Disclaimer** | Liability / usage disclaimer. |
| **Terms and Conditions** | Legal terms of use. |

---

## 7. SEO / Content Sections (on the home page)

- **FAQ** — ~8 detailed Q&A covering common use cases.
- **"Why Use Temporary Email"** — spam prevention, OTP receipt, developer testing, free trials, paywall access.
- **Step-by-step usage guide** (~5 steps).
- **"Temp Mail vs Regular Email"** comparison table.
- **Safety assurance** section.
- **"Popular Uses for Disposable Email in 2025"** — ~5 categories.

These content blocks exist mainly to rank in search engines — important to replicate for organic traffic.

---

## 8. Backend / API

- The reference site is **powered by the GuerrillaMail API** (a free public temp-mail API).
- It uses **real GuerrillaMail domains** so the addresses actually receive mail.
- Status text confirms: `Initializing… GuerrillaMail API`.

> **Implication for our build:** the hard part (an actual mail server receiving SMTP)
> can be outsourced to a temp-mail API, OR we run our own mail server. See build options below.

---

## 9. Technology Hints (reference site)

- Built on **WordPress + GeneratePress** theme (a no-code/low-code CMS stack).
- Front-end JavaScript talks to the GuerrillaMail API for the live inbox.
- Pure responsive web — no app.

---

## 10. Feature Checklist for OUR Build

### MVP (Phase 1)
- [ ] Generate a random disposable address on page load.
- [ ] Display address + copy-to-clipboard button.
- [ ] Live inbox: poll for new messages and list them.
- [ ] Open / read a message (HTML + plain text + sender + time).
- [ ] Expiry countdown timer with progress bar.
- [ ] "New Email" / regenerate button.
- [ ] Refresh button + auto-refresh polling.
- [ ] Empty-state + inbox-count UI.
- [ ] Responsive layout.

### Phase 2 (polish & differentiators)
- [ ] Auto OTP/code detection + highlight + copy.
- [ ] Dark mode toggle.
- [ ] Attachment download support.
- [ ] QR code of the address (nice-to-have the reference hints at via "any device").
- [ ] Choose from multiple domains.
- [ ] Custom username (pick the part before @).
- [ ] Multiple simultaneous inboxes.
- [ ] Browser/desktop notification on new mail.

### Phase 3 (growth / content)
- [ ] i18n / language selector.
- [ ] FAQ, "Why use", comparison, usage-guide content sections (SEO).
- [ ] Legal pages: Privacy, Terms, Disclaimer, About, Contact.
- [ ] Blog.

---

## 11. Suggested Architecture for OUR Build

**Two backend strategies:**

| Option | How | Pros | Cons |
|--------|-----|------|------|
| **A. Use a temp-mail API** (fastest) | Front-end calls GuerrillaMail / Mail.tm / 1secmail-style API. | No mail server to run; ship in days. | Dependent on 3rd party; shared domains; rate limits. |
| **B. Run our own mail server** (full control) | Catch-all SMTP inbound (e.g. Postfix/Haraka or Mailgun/Cloudflare Email Routing) writing to a DB; API serves the inbox. | Own domains, branding, no external dependency. | Need to manage SMTP, DNS (MX), spam, storage. |

**Recommended stack (Option A to start, designed to swap to B later):**

```
Frontend:  React / Next.js (or plain HTML+JS to mirror reference simplicity)
           - TailwindCSS for fast responsive + dark mode
           - Components: AddressBar, CountdownTimer, InboxList, MessageView, OtpBadge
State:     localStorage to persist the active session/address until expiry
Backend:   Next.js API routes (proxy to mail API to hide keys + add caching)
           - GET /api/address      -> create/return temp address
           - GET /api/inbox?addr=  -> list messages (polled every ~5s)
           - GET /api/message/:id  -> full message body + attachments
Mail API:  Mail.tm or GuerrillaMail (Phase 1)
           -> later replace with own Cloudflare Email Routing + Worker (Phase 2/B)
Hosting:   Vercel / Netlify (frontend + API), or any Node host
```

**Key implementation notes:**
- Poll the inbox every ~5 seconds; back off when tab is hidden.
- Store `address`, `token`, and `expiresAt` in `localStorage` so a refresh keeps the session.
- Countdown derived from `expiresAt`; on hit zero → clear storage + regenerate.
- OTP detection: regex scan of incoming subject/body for `\b\d{4,8}\b` (and common "code:" patterns), surface the first match with a copy button.
- Sanitize all rendered email HTML (e.g. DOMPurify) — incoming mail is untrusted.

---

## 12. Quick Reference — Candidate Temp-Mail APIs

- **GuerrillaMail API** — what the reference site uses; free, public, real domains.
- **Mail.tm / Mail.gw** — free REST API, JSON, token-based accounts.
- **Cloudflare Email Routing + Workers** — for self-hosted Option B with our own domain.

---

*This document is the spec we will build against. Update the checklists as features land.*
