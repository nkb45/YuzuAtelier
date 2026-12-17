# Security Summary

**Reviewed Files**: 24
**Issues Resolved**: 15

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated Git Sandbox | `server.ts` | 1746 | All `/api/git/*` routes lacked authentication and shared `/tmp/yuzucode-git/<projectId>` across all users without disk limits. | High | Fixed | Enforced `requireVerifiedFirebaseUser` and `gitRateLimiter` on all `/api/git/*` endpoints, isolated repos under `/tmp/yuzucode-git/<uid>/<projectId>`, and capped repo count (30) and size (10 MB). |
| Compiler & Sample Abuse | `server.ts` | 2097 | `/api/compiler/*`, `/api/judge0/*`, and `/api/samples/fetch` had no rate limiting or caching. | High | Fixed | Added per-IP/UID sliding-window rate limiters (`compilerRateLimiter`, `samplesRateLimiter`) and a 10-minute TTL cache on `/api/samples/fetch`. |
| AI Quota Race & Fail-Open | `server.ts` | 260 | Concurrent requests checked quota before async Gemini calls, `getLiveAiConfig` cached fail-open defaults on transient Firestore errors, and `fs.writeFileSync` blocked the event loop. | High | Fixed | Replaced check+record with atomic `reserveAiRpdUsage` before external calls, failed closed (or kept prior cached state) without caching open defaults on transient errors, and switched quota persistence to debounced async writes. |
| Git Keystroke Loop | `src/components/AdvancedWidgets.tsx` | 1370 | `GitClientWidget` subscribed to full file contents and triggered `POST /api/git/sync-status` on every editor keystroke. | High | Fixed | Stored latest files in a ref and restricted automatic Git syncs to verified sign-in, project/file-count changes, explicit `yuzu-project-saved` events, and manual/Git actions. |
| Hardcoded Admin Emails | `src/utils/aiAccessUtils.ts`, `firestore.rules`, `src/components/AccountMenu.tsx` | 1 | Personal admin emails were hardcoded into source code, client bundles, and Firestore rules. | Medium | Fixed | Removed personal emails from source, tests, and `firestore.rules`; restricted admin checks to `AI_ADMIN_EMAILS` env config on the server, `/admins/<uid>` Firestore documents, and `GET /api/ai/me`. |
| Rules & HTTPS Validation | `firestore.rules`, `src/utils/publicProfileUtils.ts`, `src/services/publicProfileService.ts`, `src/services/themeStoreService.ts` | 37 | Color tokens accepted arbitrary strings, only `tags[0]` was validated, plain `http://` URLs were permitted, and unpublishing themes deleted parent docs while orphaning `likes`. | Medium | Fixed | Enforced hex/rgb/rgba/hsl/hsla regex on colors, validated every tag entry in `tags`, enforced `https://` URLs on both reads and writes, and updated `unpublishThemeFromStore` to set `status: 'unpublished'`. |
| Subdirectory Git Sync | `server.ts` | 1085 | Git cleanup and branch checkout scanned only the top-level directory, losing nested files in subdirectories. | Medium | Fixed | Added recursive repository traversal and empty-directory pruning while excluding `.git`. |
| Multi-File C++ & Flags | `src/utils/cppUtils.ts`, `src/App.tsx`, `src/components/WidgetsContent.tsx` | 110 | Multi-file `#include "..."` headers and `-D` compiler defines were ignored during online execution. | Medium | Fixed | Added `bundleCppSourceForExecution` with cycle detection and `-D` macro injection, and clarified single-unit constraints in the compiler widget. |
| Shared Editor Undo Stack | `src/components/CodeEditorPane.tsx` | 501 | Switching file tabs replaced the active document in a single `EditorState`, mixing Undo/Redo history across files. | Medium | Fixed | Maintained a per-file `EditorState` cache keyed by file ID and swapped states cleanly on tab switches. |
| React 19 Trash Update & Unstoppable Stress Test | `src/App.tsx` | 1548 | Trash/restore relied on a closure inside a React state updater (risking skipped IndexedDB saves), and `runStressTest` ignored `AbortController` / execution phase. | Medium | Fixed | Precomputed immutable updated projects with refreshed `updatedAt` before saving, and wired `AbortController` plus `stopExecution` into `runStressTest`. |
| Error Privacy & PII | `src/firebase.ts` | 54 | `handleFirestoreError` embedded user emails, UIDs, and provider metadata in thrown errors and logs. | Medium | Fixed | Stripped all user PII from `FirestoreErrorInfo` and error messages while preserving safe operation/path/code diagnostics. |
| Prototype & Regex Hardening | `src/utils/connectionEngine.ts`, `src/utils/storage.ts` | 811 | `getValueByPath` allowed `__proto__`/`constructor`/`prototype`, unbounded regex predicates risked UI hangs, and `mergeGlobalSettings`/`validateBackupPayload` lacked strict whitelisting. | Medium | Fixed | Blocked unsafe property keys and non-own lookups, added regex length/nested-quantifier and input-length guards, whitelisted `GlobalSettings` keys, and validated nested backup arrays/objects. |
| Account Switch & Performance | `src/App.tsx`, `src/utils/storage.ts`, `src/components/IdeShellChrome.tsx` | 461 | Signing into another account overwrote local projects silently, keystrokes triggered full-IDE re-renders and 50-project `JSON.stringify` diffs, and IndexedDB opened/closed per call. | Medium | Fixed | Added an account-switch backup/discard/merge confirmation dialog and 50-project cap toast, isolated cursor position updates via ref subscription, replaced full-payload hashing with dirty-reference tracking, and cached a singleton `IDBDatabase` connection. |
| HTTP Security Headers | `server.ts` | 1183 | Production responses lacked `Content-Security-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`. | Low | Fixed | Added `Permissions-Policy`, conditional `Strict-Transport-Security` over HTTPS, and production `Content-Security-Policy` headers scoped to required Firebase/Google Fonts origins. |
| Parser & Dependency Hygiene | `src/utils/cppUtils.ts`, `package.json` | 19 | `formatCppCode` miscounted braces in raw string literals and inline block comments, `evaluateMathExpression` failed on `1e-5`, and build/lint tools sat in `dependencies`. | Low | Fixed | Updated `formatCppCode` for raw strings and inline block comments, added signed exponent and bitwise `&`/`|` parsing to `evaluateMathExpression`, and moved build/lint packages to `devDependencies`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Git Sandbox Isolation | `server.ts` | Requires verified Firebase ID tokens (`requireVerifiedFirebaseUser`), enforces per-UID rate limits, and confines working trees to `/tmp/yuzucode-git/<uid>/<projectId>`. |
| AI Quota Enforcement | `server.ts` | Reserves daily quota synchronously before calling Gemini and fails closed when live config cannot be verified. |
| Firestore Rules & URLs | `firestore.rules` | Restricts admin privileges to `/admins/<uid>`, validates color formats and all theme tags, and enforces `https://` for external links and avatars. |
| Prototype & Regex Safety | `src/utils/connectionEngine.ts` | Rejects `__proto__`/`constructor`/`prototype`, requires own properties, and bounds regex complexity and input length. |
| Backup & Storage Validation | `src/utils/storage.ts` | Whitelists `GlobalSettings` keys and validates backup schema types and bounds before import. |

## PoC Verification

### Unauthenticated Git Access & Cross-Tenant Isolation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated Access & Cross-Tenant Sandbox Isolation |
| Impact | High |
| Affected File | `server.ts:1746` |
| Test Scenario | `POST /api/git/sync-status` without `Authorization` header (and authenticated requests from different UIDs targeting the same `projectId`) |

#### How It Was Fixed
Added `requireVerifiedFirebaseUser` and `gitRateLimiter` before all `/api/git/*` handlers and moved repository storage into `/tmp/yuzucode-git/<uid>/<projectId>`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/git/sync-status` reaches `gitAuthGuard` at `server.ts:1746` | Enters `requireVerifiedFirebaseUser` |
| 2 | `extractBearerToken` returns `null` at `server.ts:552` | Rejects with HTTP `401` before accessing filesystem |
| 3 | Authenticated user UID `u1` vs `u2` resolves `resolveSafeGitDir(uid, projectId)` | Confined to `/tmp/yuzucode-git/<uid>/<projectId>` |

#### Conclusion
**Fix Verified** - Unauthenticated callers receive `401` and authenticated callers cannot read or modify another user's repository directory.

---

### Concurrent AI Quota Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Race Condition in Daily Quota Enforcement |
| Impact | High |
| Affected File | `server.ts:487` |
| Test Scenario | Three simultaneous `POST /api/ai/assist` requests sent with `remaining === 1` |

#### How It Was Fixed
Replaced post-response increment with synchronous `reserveAiRpdUsage` prior to awaiting Gemini generation, rolling back only on pre-call validation failures.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Concurrent requests reach `reserveAiRpdUsage` synchronously (`server.ts:1594` / `server.ts:1687`) | Request 1 executes atomically before yielding |
| 2 | Request 1 reserves the single remaining slot (`used` increments immediately) | Requests 2 & 3 see `used >= limit` |
| 3 | Requests 2 & 3 hit quota limit guard | Rejected with HTTP `429` before Gemini call |

#### Conclusion
**Fix Verified** - Concurrent requests cannot exceed the configured daily limit.

---

### Prototype Lookup & ReDoS Guard in Connection Engine
#### Summary
| Field | Value |
|---|---|
| Issue Type | Prototype Chain Access & ReDoS via Imported Rules |
| Impact | Medium |
| Affected File | `src/utils/connectionEngine.ts:811` |
| Test Scenario | Calling `getValueByPath(obj, '__proto__.polluted')` and `evaluatePredicate('aaaa...', 'regex', '(a+)+$')` |

#### How It Was Fixed
Blocked `__proto__`, `constructor`, and `prototype` segments with own-property checks in `getValueByPath`, and blocked excessive pattern lengths and nested quantifiers in `evaluatePredicate`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `getValueByPath` checks `UNSAFE_PATH_KEYS.has(part)` and `Object.prototype.hasOwnProperty.call` | Returns `undefined` immediately |
| 2 | `evaluatePredicate` checks regex length (`<= 128`) and nested quantifiers (`isUnsafeRegexPattern`) | Returns `false` before `new RegExp(...)` |
| 3 | Verified by `src/utils/connectionEngine.test.ts` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unsafe property traversal and catastrophic backtracking patterns are rejected deterministically.
