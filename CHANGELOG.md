
## 2.1.1
- Learns a site's own error-message format from a real failed login and replays it for blocked attempts, with the user's own message inserted
- Hardened against: id collisions, live links/buttons in copied errors, oversized captures, unrelated content (cookie banners etc.), table-based (`<td>`/`<tr>`) error layouts
- Panel: auto-learn toggle, per-site freeze/unfreeze/delete
- 46 automated tests
