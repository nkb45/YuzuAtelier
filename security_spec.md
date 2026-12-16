# Security Specification — YuzuCode Theme Store

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` contains `email` and is readable/writable strictly by `request.auth.uid == userId` (`list` is always denied). Public `publishedThemes` documents store only `author` (display name) and `authorUid`, never email addresses.
2. **Author Ownership & Immutability**: Only verified signed-in users (`email_verified == true`) can publish a theme, and `authorUid` must equal `request.auth.uid` on creation and cannot be changed on update. Only the author can edit theme content or delete/unpublish it.
3. **Reserved Official IDs**: Official built-in theme IDs (`yuzu-light`, `yuzu-dark`, `yuzu-citrus`) can never be created or overwritten in `publishedThemes`.
4. **Atomic Like Integrity**: `likeCount` can only change by `+1` or `-1` in an atomic batch write paired with creating or deleting `/publishedThemes/{themeId}/likes/{request.auth.uid}`, verified with `existsAfter` / `getAfter`.
5. **Strict Schema & Bounds**: All IDs match `^[a-zA-Z0-9_\-]+$`, all strings enforce `.size()` bounds, all 25 `ThemeColors` keys are verified, and `createdAt`/`updatedAt` must equal `request.time`.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Create**: Creating `/publishedThemes/theme_1` with `authorUid: "victim_uid"` while authenticated as `attacker_uid`.
2. **Unverified Email Write**: Creating `/publishedThemes/theme_2` with `request.auth.token.email_verified == false`.
3. **PII Read Leak**: `get` or `list` on `/users/victim_uid` while signed in as `attacker_uid`.
4. **Shadow Field Injection**: Creating `/publishedThemes/theme_3` with an extra field `isOfficial: true`.
5. **Reserved ID Hijack**: Creating `/publishedThemes/yuzu-light` to spoof an official theme.
6. **Author Takeover on Update**: Updating `/publishedThemes/theme_1` to reassign `authorUid` to `attacker_uid`.
7. **Unauthorized Theme Edit**: Non-author updating `colors` or `name` of `/publishedThemes/theme_1`.
8. **Non-Atomic Like Inflation**: Updating `likeCount: 999` on `/publishedThemes/theme_1` without a matching batch write to `likes/{uid}`.
9. **Double-Like Bypass**: Creating `/publishedThemes/theme_1/likes/victim_uid` as `attacker_uid` or incrementing `likeCount` when like doc already exists.
10. **Timestamp Forgery**: Creating `/publishedThemes/theme_4` with backdated `createdAt` (`!= request.time`).
11. **Resource Exhaustion / ID Poisoning**: Creating `/publishedThemes/` with a 500-char ID or 10KB `description` string.
12. **Unauthorized Unpublish**: Deleting `/publishedThemes/theme_1` while signed in as a different user.
