# Duplicate Handle Audit Report

- **Target Database**: `ai-studio-yuzuatelier-97b787d4-2f1c-43d3-ae6a-37653b2cf521`
- **Readable Public Profiles Checked (`isPublic == true`)**: 1
- **Duplicate Handles Found (within readable scope)**: 0

## Duplicate Entries

| handle | uid | createdAt | isPublic |
|---|---|---|---|
| *(none)* | - | - | - |

## Scope Reference (All Readable Profiles)

| handle | uid | createdAt | isPublic |
|---|---|---|---|
| `nqb` | `tmrMJwDK2wZrNleDiYU5qDmSZi62` | `2026-12-18T14:01:49.173Z` | `true` |

## Limitations

- Because `firestore.rules` restricts `publicProfiles` `list` queries to `existing().isPublic == true`, hidden profiles (`isPublic == false`) cannot be enumerated from the client SDK. Any duplicates involving private profiles must be checked directly in the Firebase Console or with Admin-level Firestore access.
- Existing documents were not modified or deleted during this audit.
