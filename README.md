# Wire Room drawing mailbox

Drawings Claude makes for Wire Room's daily posts, waiting to be posted to Community.

- Open one in Wire Room with `https://wireroom.onrender.com/?drawing=<file name without .json>`.
- It opens read-only on the map. **Copy to my map**, then post it to Community. That Community post's link is the one to share.
- This branch holds data only. Render deploys from `main`, so adding a file here never rebuilds the site.
- File format: `{ "title": "...", "annotations": [ ...the items Wire Room saves... ] }`. File names use a-z, 0-9 and dashes only.
