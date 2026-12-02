# Login Guard

A small Manifest V3 browser extension (Brave, Chrome, Edge) that stops chosen user IDs or emails from signing in to websites **in your own browser**. Everyone else signs in normally.

It is useful on a shared or office PC when you do not want a particular account to be used from your machine, for example a colleague's account on your workstation.

> **It is a convenience guard, not real security.** It only works in the browser where it is installed. Real access control must be enforced by the website's own administrators.

## Features

- Block list of emails or user IDs (case and whitespace insensitive)
- Works on **all websites** or only on a site list you choose (subdomains included)
- Two layers of protection:
  - **Page layer:** cancels form submit, Enter key and Sign In / Login button clicks before the site's own code runs
  - **Request layer:** wraps `fetch` and `XMLHttpRequest` and cancels login requests whose body contains a blocked ID
- A blocked attempt is shown in **the site's own error format** — learned automatically from a real failed login on that site — with a message **you** choose. Falls back to a generic popup until a format has been learned for that site.
- Optional PIN lock on the control panel
- No network access of its own. Everything stays in `chrome.storage.local`

## Install (unpacked)

1. Download or clone this repository.
2. Open `brave://extensions` (or `chrome://extensions`, `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the `extension/` folder.
5. Click the extension icon, add the IDs to block, and optionally set a PIN.

## Usage

| Action | Where |
|---|---|
| Add or remove a blocked user | Panel, **Blocked users** |
| Limit to specific sites | Panel, **Websites** (one per line, empty = all sites). **Add current site** adds the open tab |
| Change the message shown | Panel, **Message shown to blocked user** |
| Turn learning on/off | Panel, **Auto-learn error format** |
| Freeze / unfreeze / delete a learned site format | Panel, **learned formats list** |
| Lock the panel | Panel, **PIN lock** |
| Switch off temporarily | Panel, **Protection enabled** |

## How login attempts are covered

| Login method | Covered |
|---|---|
| HTML form submit, Enter key, Sign In click | Yes |
| `fetch` / `XMLHttpRequest` with the ID in the body (JSON, form, URL-encoded, FormData) | Yes |
| Password field toggled to plain text | Yes |
| Credentials only in an `Authorization` header | No |
| Encrypted payloads | Page layer only |
| WebSocket, `sendBeacon`, Web Workers | No |
| Single sign-on on another domain | Only if the extension runs there |
| Already signed-in session | No |

## How the error-format learning works

1. **Learning.** After a real (non-blocked) login attempt fails on a site, the extension watches the page for a few seconds for a new element that looks like an error (an `alert` role, error-like class names, or red/warning coloring). Content unrelated to login (cookie notices, promos, newsletters) is excluded. If a match is found, it saves that element's structure and computed style, with its own wording replaced by a placeholder.
2. **Replaying.** When a blocked ID is used, the extension rebuilds the saved structure and style, puts your own message in the placeholder's place, and inserts it where the original appeared (inline near the form, or as a fixed toast). The wording is always what you set in the panel; only the look is copied from the site.
3. **Safety.** Before anything is saved, the captured element is stripped of scripts, inline event handlers, and any `<form>`, `<input>`, `<iframe>`, `<img>` or similar functional tags; links and buttons are converted to inert text so a blocked user can't be sent anywhere by clicking the copied error. `id`/`name` attributes are removed so the copy can't collide with real elements on the page.
4. **Before anything is learned**, or if nothing matching is found, the generic popup is shown instead.
5. **Freezing** a site's learned format (in the panel) stops it from being overwritten by a later capture.

## Limits

- Another browser, a Private/Incognito window or a different PC is not covered.
- Anyone with access to the browser can disable or remove the extension. The PIN protects the panel only.
- A different spelling or alias of the same ID will not match.

## Responsible use

Use this only on devices and accounts you are entitled to control. Do not use it to interfere with someone's access to a service they are authorized to use on their own device, to mislead people about why a login failed in ways that cause harm, or to bypass any site's security. Follow your organisation's IT policy before installing browser extensions on a work PC.

## Development

```bash
npm install
npm test
```

The tests use jsdom with a stubbed `chrome.storage`, so no browser is needed. See [CONTRIBUTING.md](CONTRIBUTING.md).

```
extension/   manifest, content script, inject script (request layer), learn.js (error-format learning), popup
tests/       jsdom test suite (46 tests)
```

## License

[MIT](LICENSE)
