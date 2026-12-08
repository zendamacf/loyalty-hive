---
"@loyalty-hive/api": patch
---

The API no longer starts when `JWT_ACCESS_SECRET` is not set. Before, it started, and sign-in then failed.
