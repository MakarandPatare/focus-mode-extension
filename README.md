<p align="center">
  <img src="icons/icon-128.png" width="80" alt="Focus Mode icon" />
</p>

<h1 align="center">Focus Mode — Tab Lock</h1>

<p align="center">
  A free, open-source Chrome extension that caps how many tabs you can have open.<br/>
  Set a limit → extras get closed → no new tabs beyond the limit. That's it.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/manifest-v3-blue" alt="Manifest V3" />
  <img src="https://img.shields.io/github/license/MakarandPatare/focus-mode-extension" alt="MIT License" />
  <img src="https://img.shields.io/badge/zero-data%20collected-brightgreen" alt="No data collected" />
</p>

---

## The problem

You open Chrome to study. One tab. Then "let me just check one thing" becomes five tabs, then twelve, then suddenly it's been an hour and you haven't studied at all.

**Focus Mode** fixes this. You set a maximum number of tabs (1, 3, 5 — whatever you want) and the extension enforces it. Try to open a new tab beyond the limit? Instantly closed. No willpower required.

## How it works

| You choose | What happens |
|---|---|
| **Allow only 1 tab** | All other tabs are closed (you'll be warned first). You're locked to one tab. |
| **Allow up to N tabs** (your current count) | All your current tabs stay open. You just can't open any *new* ones. |
| **Custom number** | Enter any number — even higher than your current tab count. You can open tabs freely until you hit the ceiling, then you're locked. |

While focus mode is on:
- ✅ Switch freely between any open tabs
- ✅ Close tabs whenever you want (the limit stays, so you can re-open up to it)
- ✅ Closing a tab frees up a slot — you can open a new one
- ❌ Opening a tab beyond the limit? Blocked instantly
- ❌ Opening a new window? Its tabs get closed if they'd push you over

## Install

### From the Chrome Web Store (recommended)

> Coming soon — the extension is being submitted for review.

### Load it yourself (for development or early access)

1. Download or clone this repository
2. Open **chrome://extensions** in Chrome
3. Turn on **Developer mode** (top-right toggle)
4. Click **Load unpacked** and select the project folder
5. Pin the extension to your toolbar for quick access

> **Incognito support:** By default, Chrome disables extensions in incognito. To also enforce the tab limit in incognito windows: go to **chrome://extensions** → click **Details** on Focus Mode → enable **Allow in Incognito**.

## Usage

1. Click the Focus Mode icon in the toolbar
2. Pick a limit:
   - **🔒 Allow only 1 tab** — strict single-tab mode
   - **🔒 Allow up to N tabs** — freeze at your current count
   - **Custom input** — type any number you want
3. The badge on the icon shows your current limit
4. Open the popup anytime to see `current / max` tab count
5. Click **Turn off focus mode** when you're done

**Keyboard shortcut:** `Ctrl+Shift+Y` (Windows/Linux) or `⌘⇧Y` (macOS)

## Screenshots

<p align="center">
  <em>Screenshots coming soon.</em>
</p>

## Privacy

**Focus Mode collects zero data.** No analytics, no tracking, no network requests. Ever.

The only thing stored is your focus mode setting (on/off and the tab limit number), saved locally in your browser via `chrome.storage.local`. It never leaves your machine.

Full privacy policy: [PRIVACY.md](PRIVACY.md)

## Permissions explained

| Permission | Why |
|---|---|
| `tabs` | Count open tabs and close the ones that exceed your limit |
| `storage` | Remember your setting between browser restarts |

That's all. No `<all_urls>`, no host permissions, no content scripts, no remote code.

## Project structure

```
focus-mode-extension/
├── manifest.json             # Chrome extension manifest (MV3)
├── background.js             # Service worker — enforces the tab limit
├── popup.html / .css / .js   # Extension popup UI
├── src/core/focusPolicy.js   # Pure logic (no Chrome APIs)
├── icons/                    # Extension icons (16–128px)
├── test/                     # Unit + integration tests
├── LICENSE                   # MIT
└── PRIVACY.md                # Privacy policy
```

## Development

```bash
# Run all tests
npm test

# Syntax-check every source file
npm run check

# Package a .zip for Chrome Web Store upload
npm run zip
```

Tests use Node.js built-in test runner — no dependencies to install.

## Publishing to the Chrome Web Store

Here's the step-by-step process to publish this extension:

### 1. Create a developer account

- Go to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
- Sign in with your Google account
- Pay the one-time **$5 registration fee**

### 2. Prepare store assets

You'll need these files (upload them on the dashboard, not in the zip):

| Asset | Size | Notes |
|---|---|---|
| Store icon | 128×128 px | Already at `icons/icon-128.png` |
| Screenshot(s) | 1280×800 or 640×400 | Take screenshots of the popup in action. Save to `store/` |
| Small promo tile | 440×280 px | Optional but recommended |
| Marquee promo tile | 1400×560 px | Optional |

### 3. Build the zip

```bash
npm run zip
```

This creates `dist/focus-mode-extension.zip` containing only the files Chrome needs.

### 4. Upload and fill out the listing

1. In the Developer Dashboard, click **New Item**
2. Upload `dist/focus-mode-extension.zip`
3. Fill in:
   - **Name:** Focus Mode — Tab Lock
   - **Description:** (copy from manifest or write a longer version)
   - **Category:** Productivity
   - **Language:** English
   - **Privacy policy URL:** Link to `PRIVACY.md` on your GitHub repo (e.g., `https://github.com/MakarandPatare/focus-mode-extension/blob/main/PRIVACY.md`)
4. Upload your screenshot(s) and promo images
5. In **Privacy practices**, check:
   - ✅ "This extension does not collect or use any user data"
   - Justify the `tabs` permission: *"To count open tabs and close excess tabs when the user-configured limit is reached."*
   - Justify the `storage` permission: *"To persist the user's focus mode settings across browser sessions."*

### 5. Submit for review

Click **Submit for review**. Google typically reviews within 1–3 business days. You'll get an email when it's approved (or if changes are needed).

### 6. After approval

- Your extension gets a Chrome Web Store URL — add it to this README
- Future updates: bump the `version` in `manifest.json`, run `npm run zip`, upload the new zip on the dashboard

## Known limitations

- It limits the **count** of tabs, not *which* tabs — you're free to navigate anywhere within the limit
- Chrome may briefly flash a new tab before the extension closes it (Chrome doesn't offer a way to prevent tab creation, only to close it after)
- Incognito enforcement requires the user to manually enable "Allow in Incognito" in chrome://extensions
- The extension can't block other apps (Safari, Firefox, etc.)

## License

[MIT](LICENSE) — do whatever you want with it.
