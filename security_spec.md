# Security Specification — Rayhan Live Profile Config

## 1. Data Invariants
1. Only document `/siteConfig/public` is publicly readable (`get`). Collection listing (`list`) on `/siteConfig` is denied.
2. Only a verified admin (`request.auth != null && request.auth.token.email_verified == true` AND either bootstrapped owner email `yfh232124@gmail.com` or UID exists in `/admins/{uid}`) may create, update, or delete `/siteConfig/public`.
3. `ownerId` must match `request.auth.uid` on `create` and is strictly immutable on `update`.
4. `createdAt` must equal `request.time` on `create` and is strictly immutable on `update`. `updatedAt` must equal `request.time` on both `create` and `update`.
5. No `adminPassword`, PII, or base64 media blobs are allowed in `/siteConfig/public`. Strict `hasAll` + `hasOnly` keys block shadow fields on `create`, and `affectedKeys().hasOnly(...)` restricts updatable fields on `update`.
6. All strings, hex colors, enums, numeric sliders, and the `socials` array (`size() <= 80`) are type- and range-checked inside `isValidSiteConfigPublic()`.
7. `/admins/{uid}` is read-only for the matching authenticated UID and denies all client writes and list queries.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated write** to `/siteConfig/public` (`request.auth == null`).
2. **Non-admin signed-in write** from another Google account (`email != 'yfh232124@gmail.com'` and not in `/admins`).
3. **Spoofed unverified admin email** (`email == 'yfh232124@gmail.com'`, `email_verified == false`).
4. **Shadow field injection** on create (adds `adminPassword: "hack"` or `isSuper: true`).
5. **Identity spoofing** on create (`ownerId: "someone-else-uid"`).
6. **Immutable field tampering** on update (alters `ownerId` or `createdAt`).
7. **Forged client timestamp** (`updatedAt: "2020-01-01T00:00:00Z"` instead of `request.time`).
8. **Value poisoning — oversized bio/displayName** (`bio` with 1,000 characters, `displayName` with 200 characters).
9. **Value poisoning — invalid color / enum** (`bgColor: "red;background:url(x)"`, `discordPresence: "ghost"`).
10. **Denial-of-Wallet array blast** (`socials` with 81+ items).
11. **Collection scraping** (`list` query on `/siteConfig` or `/admins`).
12. **Privilege escalation** (client `create` or `update` to `/admins/{myUid}`).
