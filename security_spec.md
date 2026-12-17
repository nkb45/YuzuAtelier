# Security Specification — YuzuCode Theme Store, Account Cloud Sync & Public Profiles

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` contains `email` and is readable/writable strictly by `request.auth.uid == userId` (`list` is always denied). Public `publishedThemes` and `publicProfiles` documents store only public display fields and `uid`/`authorUid`, never email addresses.
2. **Public Profile Privacy & Ownership**: `/publicProfiles/{userId}` may only be created, updated, or deleted by the verified owner (`request.auth.uid == userId` and `email_verified == true`), with immutable `uid` and `createdAt`, server-verified timestamps (`request.time`), and strict key/type/regex bounds. Hidden profiles (`isPublic == false`) cannot be read via `get` or `list` by non-owners; `allow list` requires `existing().isPublic == true`.
3. **Per-Account Cloud Sync Isolation**: `/users/{userId}/sync/settings` and `/users/{userId}/projects/{projectId}` are readable/writable/deletable strictly by the verified owner (`request.auth.uid == userId` and `email_verified == true`), with immutable `ownerUid` and `cloudCreatedAt`, server-verified timestamps (`request.time`), and bounded list/map/string sizes.
4. **Author Ownership & Immutability**: Only verified signed-in users (`email_verified == true`) can publish a theme, and `authorUid` must equal `request.auth.uid` on creation and cannot be changed on update. Only the author can edit theme content or delete/unpublish it.
5. **Reserved Official IDs**: Official built-in theme IDs (`yuzu-light`, `yuzu-dark`, `yuzu-citrus`) can never be created or overwritten in `publishedThemes`.
6. **Atomic Like Integrity**: `likeCount` can only change by `+1` or `-1` in an atomic batch write paired with creating or deleting `/publishedThemes/{themeId}/likes/{request.auth.uid}`, verified with `existsAfter` / `getAfter`.
7. **Strict Schema & Bounds**: All IDs match `^[a-zA-Z0-9_\-]+$`, all strings enforce `.size()` bounds, all URLs (`photoURL`, `authorPhotoUrl`, `websiteUrl`) restrict schemes to `https://`, and `createdAt`/`updatedAt` must equal `request.time`.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Create**: Creating `/publishedThemes/theme_1` with `authorUid: "victim_uid"` or `/publicProfiles/victim_uid` while authenticated as `attacker_uid`.
2. **Unverified Email Write**: Creating `/publishedThemes/theme_2`, `/publicProfiles/attacker_uid`, or `/users/attacker_uid/sync/settings` with `request.auth.token.email_verified == false`.
3. **Cross-User Cloud Sync & Private Profile Read**: Reading or writing `/users/victim_uid/sync/settings`, `/users/victim_uid/projects/proj_1`, or a hidden `/publicProfiles/victim_uid` (`isPublic: false`) while signed in as `attacker_uid`.
4. **Shadow Field & PII Injection**: Creating `/publicProfiles/attacker_uid` with an extra `email` or `isAdmin: true` field, or `/publishedThemes/theme_3` with `isOfficial: true`.
5. **Reserved ID Hijack**: Creating `/publishedThemes/yuzu-light` to spoof an official theme.
6. **Ownership Takeover on Update**: Updating `/publicProfiles/victim_uid` or `/publishedThemes/theme_1` to reassign `uid` / `authorUid` to `attacker_uid`.
7. **Unsafe Scheme Injection**: Creating `/publicProfiles/attacker_uid` with `websiteUrl: "javascript:alert(1)"` or invalid handle characters.
8. **Non-Atomic Like Inflation**: Updating `likeCount: 999` on `/publishedThemes/theme_1` without a matching batch write to `likes/{uid}`.
9. **Double-Like Bypass**: Creating `/publishedThemes/theme_1/likes/victim_uid` as `attacker_uid` or incrementing `likeCount` when like doc already exists.
10. **Timestamp Forgery**: Creating `/publicProfiles/attacker_uid`, `/publishedThemes/theme_4`, or `/users/uid/projects/p1` with backdated `createdAt` (`!= request.time`).
11. **Unscoped List Scraping**: Listing `/publicProfiles` without filtering `isPublic == true`, or deleting `/publicProfiles/victim_uid` / `/publishedThemes/theme_1` while signed in as a different user.
12. **Admin-Only AI Governance**: `/aiAccessConfig/global`, `/aiAllowedUsers/{entryId}`, and `/aiAccessRequests/{userId}` can only be modified by verified admins provisioned in `/admins/{uid}` (or configured via server-side `AI_ADMIN_EMAILS` for backend operations, with `email_verified == true`), except verified users may create/update their own `pending` request under `/aiAccessRequests/{request.auth.uid}` with their verified email. Non-admins cannot list `/aiAllowedUsers` or `/aiAccessRequests`, nor read other users' allowlist entries or access requests.
13. **AI Admin Escalation Rejection**: Any attempt by a non-admin or unverified-email account to write `/aiAccessConfig/global`, approve `/aiAccessRequests/{uid}`, or insert themselves into `/aiAllowedUsers/{entryId}` must return `PERMISSION_DENIED`.

