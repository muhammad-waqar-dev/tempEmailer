# TempMail — Disposable Temporary Email

A free, anonymous **temporary / disposable email** web app inspired by
[tempmails.cloud](https://tempmails.cloud/). Get a working throwaway email address
instantly — no signup — to receive verification emails, OTPs, and activation links,
then let it self-destruct.

Built as a **pure static site** (HTML + CSS + vanilla JS, no build step) powered by the
free **[Mail.tm](https://docs.mail.tm/)** REST API, which provides real inboxes and
allows browser (CORS) requests.

> Feature spec this was built from: [code-concepts/tempmails-cloud-features.md](code-concepts/tempmails-cloud-features.md)

---

## 🖼️ Demo

![TempMail app screenshot](app.png)

---

## ✨ Features

- **Instant address** generated on page load — no registration, no personal data.
- **Real, working inbox** — receives genuine emails from any sender.
- **Live auto-refresh** — polls for new mail every few seconds.
- **Auto OTP detection** — pulls the verification code out of incoming mail and offers one-click copy.
- **Copy address** to clipboard with one click.
- **Expiry countdown** with progress bar (default 10 minutes); auto-deletes on expiry.
- **New Email** button to regenerate a fresh address on demand.
- **Read messages** safely in a sandboxed viewer (untrusted HTML is isolated).
- **Attachment** download support.
- **Dark / light mode** toggle (remembered across visits).
- **Session persistence** — a page refresh keeps your current address and inbox.
- **Fully responsive** — desktop, tablet, mobile.
- **Content + legal pages** — FAQ, About, Contact, Privacy, Terms, Disclaimer.

---

## 📁 Project structure

```
TempEmail/
├── index.html            # Main app: generator + inbox + SEO content sections
├── about.html            # About page
├── contact.html          # Contact page
├── privacy.html          # Privacy Policy
├── terms.html            # Terms & Conditions
├── disclaimer.html       # Disclaimer
├── assets/
│   ├── css/styles.css     # All styling (responsive + dark/light themes)
│   └── js/app.js          # App logic + Mail.tm API integration
├── code-concepts/
│   └── tempmails-cloud-features.md   # Reference-site analysis & build blueprint
└── README.md
```

---

## ▶️ How to run

This is a static site, but because the app makes API calls you should serve it over
`http://` (rather than opening `index.html` via `file://`) to avoid browser CORS quirks.
Pick any one:

**VS Code (easiest):** install the *Live Server* extension → right-click `index.html` → **Open with Live Server**.

**Python:**
```bash
python -m http.server 5500
# then open http://localhost:5500
```

**Node:**
```bash
npx serve .
# or: npx http-server -p 5500
```

Then open the printed `http://localhost:...` URL in your browser.

---

## 🔌 How it works (the flow)

1. On load, the app calls Mail.tm to **list active domains**, then **creates a random
   account** (`random@domain`) and **fetches an auth token**.
2. The address + token + a 10-minute `expiresAt` are saved to `localStorage` so a refresh
   keeps the session.
3. A timer **polls `/messages`** every ~8 seconds and renders the inbox.
4. Opening a message fetches its full body and renders it in a **sandboxed `<iframe>`**.
5. Incoming text is scanned for **OTP / verification codes** and surfaced with a copy button.
6. When the countdown hits zero (or you click **New Email**), the account is **deleted** and a fresh one is created.

---

## ⚙️ Configuration

Edit the constants at the top of [assets/js/app.js](assets/js/app.js):

| Constant | Default | Meaning |
|----------|---------|---------|
| `LIFETIME_MS` | `10 * 60 * 1000` | How long an address lives before auto-deletion. |
| `POLL_INTERVAL` | `8000` | Inbox polling interval in ms (Mail.tm allows ~8 req/s). |
| `API` | `https://api.mail.tm` | The temp-mail API base URL. |

---

## 🛣️ Possible next steps

- Add a **language selector** (i18n) like the reference site's 60+ locales.
- Let users **pick the username / domain** instead of fully random.
- **Multiple inboxes** at once.
- **Browser notifications** on new mail.
- **QR code** of the address.
- Swap the backend to your **own domain** via Cloudflare Email Routing + a Worker (full control).

---

## ⚠️ Notes & disclaimer

- This relies on a free third-party API (Mail.tm); availability and rate limits are outside our control.
- Disposable email is for convenience/privacy, **not** for anything illegal. Don't use it for
  important accounts you need to keep — addresses are deleted permanently.
- Incoming email HTML is rendered inside a sandboxed iframe to mitigate XSS, but treat all received content as untrusted.

---

*Educational / learning project.*
