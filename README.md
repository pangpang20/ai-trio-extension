# MultiPane — Configurable Split-Screen Browser Extension

> Open any 2-5 websites **side by side** in one window — configure the URLs yourself and send the same prompt to all of them at once.

![Chrome](https://img.shields.io/badge/Chrome-supported-brightgreen?logo=googlechrome) ![Edge](https://img.shields.io/badge/Edge-supported-brightgreen?logo=microsoftedge) ![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue)

---

## What is MultiPane?

MultiPane is a Chrome/Edge extension that opens any configured websites in a resizable split-screen layout inside a single browser window. Instead of switching between tabs to compare answers, you can enter one prompt and submit it to every visible panel at once.

It uses your existing browser sessions, so no API keys or extra logins are required.

---

## Features

- **Split-screen layout** — Any 2-5 configured websites visible at once in resizable panels
- **Send to all** — Type once in the shared input bar, submit to every visible configured site
- **Configurable URLs** — Choose 2-5 slots and enter the address you want for each one
- **White prompt input** — The shared input box uses a white background
- **Per-panel URL navigation** — Click the ⌁ icon on any panel to navigate it to another URL
- **Panel toggle** — Show or hide individual panels from the top bar
- **Resizable dividers** — Drag the dividers between panels to adjust their width
- **New chat** — Start a fresh conversation in every visible configured panel
- **Per-panel reload** — Reload a single panel without affecting the others

---

## Install

1. Build output: use the repository-root `dist/` folder
2. Open `chrome://extensions` or `edge://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked**
5. Select `dist/`
6. Click the MultiPane toolbar icon to open the split screen

---

## Configure websites

1. Click **⚙ Config** in the top bar
2. Choose **2-5 slots**
3. Enter a URL for each slot you want to use
4. Click **Save and reload**

Empty slots are ignored. URLs are saved in browser storage and restored the next time MultiPane opens.

---

## How to use

### Sending input to all panels

Type into the white input bar at the bottom and press **Enter**. Use **Shift + Enter** for a newline.

The extension sends the same message to every visible configured panel. Each panel's content script looks for a common textarea, text input, or contenteditable input, inserts the text, and then clicks a send button or presses Enter.

### Navigating one panel

Click the **⌁** icon next to a panel's reload button, paste a URL, and press Enter. That panel navigates independently.

### Starting new chats

Click **＋ 新建会话** in the composer. Each visible panel's content script looks for a new-chat control (button, link, or test-id), and otherwise navigates to the site root. Restored drafts are cleared, and the toast reports per-site success or failure instead of always claiming success.

### Showing/hiding panels

Click a site name in the top bar to toggle that panel. Hidden panels are skipped when sending.

---

## Permissions

| Permission | Reason |
|---|---|
| `tabs` / `windows` | Open and manage the split-screen window |
| `declarativeNetRequest` | Strip iframe-blocking response headers |
| `storage` | Persist configured slot count and URLs |
| `host_permissions` | Inject content scripts into configured websites |

---

## Limitations

- Some sites block iframe embedding in ways that cannot be bypassed by removing response headers.
- The generic input detection targets common textarea/text-input/contenteditable editors; unusual custom editors may need site-specific selectors.
- Browser-extension pages and Chrome Web Store pages are excluded from content script injection.

---

## License

MIT — do whatever you want with it.
