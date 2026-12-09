# SquadLink Firestore Security Specification

## 1. Data Invariants
1. **Owner Isolation**: Every `users`, `companions`, `sessions`, `highlights`, and `phoneLinks` document is strictly owned by `request.auth.uid`. No user may read, list, update, or delete another user's records.
2. **PII Protection**: User `email` is stored inside `/users/{userId}` and is readable/writable ONLY when `request.auth.uid == userId` (`allow list` is explicitly `false`).
3. **Master Gate on Subcollections**: `/sessions/{sessionId}/messages/{messageId}` MUST validate parent ownership via `get(/databases/$(database)/documents/sessions/$(sessionId)).data.ownerId == request.auth.uid` and enforce that the parent session is still `status == 'active'` on create.
4. **Terminal State Locking**: Once a `GamingSession` reaches `status == 'completed'`, no further updates are permitted on that session document.
5. **Temporal & ID Integrity**: Every `create` enforces `createdAt == request.time`, `updatedAt == request.time`, `isValidId()`, and strict `keys().hasAll(...) && keys().hasOnly(...)` schema checks. Every `update` enforces `isValid*()` + action-based `diff().affectedKeys().hasOnly(...)` + immutable `ownerId` / `createdAt`.
6. **Verified Accounts**: All writes require `request.auth != null && request.auth.token.email_verified == true`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Read `/sessions/sess_1` with `auth: null`.
2. **Identity Spoofing on Companion Create**: Create `/companions/c1` with `ownerId: "victim_uid"` while signed in as `"attacker_uid"`.
3. **Shadow Field Injection**: Create `/highlights/h1` including undeclared `"isAdmin": true` ghost field.
4. **Unverified Email Write**: Create `/companions/c1` with `auth.token.email_verified: false`.
5. **Cross-User Session List**: Query `/sessions` without `ownerId == request.auth.uid` (or matching another user's docs).
6. **PII Enumeration**: Attempt `list` on `/users` collection or `get` on `/users/other_uid`.
7. **ID Poisoning**: Create `/highlights/` with 200-char or invalid-char document ID `"bad/id$123..."`.
8. **Resource Exhaustion String**: Create `/companions/c1` with `personality` string > 1000 chars.
9. **Unbounded Array**: Create `/sessions/s1` with `memorableQuotes` containing 20 strings (> 8 max).
10. **Terminal State Bypass**: Update `/sessions/s1` where `existing().status == 'completed'` to reopen it or mutate `summary`.
11. **Timestamp Forgery**: Create `/highlights/h1` with backdated `createdAt` instead of server `request.time`.
12. **Orphaned / Cross-Owner Subcollection Message**: Create `/sessions/victim_session/messages/m1` as `"attacker_uid"`.
