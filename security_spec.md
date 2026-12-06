# Security Specification & Payload-First TDD (`ActionPlanUpdate`)

## 1. Data Invariants
1. An `ActionPlanUpdate` document can only exist under `/users/{userId}/actionUpdates/{updateId}` where `userId == request.auth.uid`, `request.auth.token.email_verified == true`, and both `userId` and `updateId` match `^[a-zA-Z0-9_-]+$` (`<= 128` chars).
2. `ownerId` must always equal `request.auth.uid` on create and remain immutable on update.
3. `rowKey` must equal the document ID `{updateId}` on create and remain immutable on update.
4. `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on both create and update.
5. `action` (`<= 500` chars), `note` (`<= 300` chars), `area` (`1..60`), `regional` (`1..80`), `segment` (`1..240`), `inc` (`0..100000`), and enums (`category`, `po`, `actionStatus`, `problem`) are strictly enforced on both create and update.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Unauthenticated Create**: `request.auth == null` writing to `/users/u1/actionUpdates/row_1`.
2. **Unverified Email Write**: `request.auth.token.email_verified == false` writing to own path.
3. **Cross-Tenant Identity Spoofing**: User `u1` creating document under `/users/u2/actionUpdates/row_1` or setting `ownerId: "u2"`.
4. **Shadow Ghost Field**: Create or update payload containing extra key `isAdmin: true` or `verified: true`.
5. **ID Poisoning**: Document ID `{updateId}` containing `/` or `> 128` characters (e.g. 1500-char junk string).
6. **rowKey Mismatch**: Create payload where `rowKey !== updateId`.
7. **Timestamp Forgery (Create)**: Create payload passing client timestamp instead of `request.time` for `createdAt` or `updatedAt`.
8. **Immutable Field Tampering (Update)**: Update payload attempting to alter `ownerId`, `rowKey`, `area`, `regional`, `segment`, `inc`, or `createdAt`.
9. **Payload Size Exhaustion (DoW)**: `action` string of 5000 characters (`> 500`) or `note` of 2000 characters (`> 300`).
10. **Invalid Enum Injection**: `category: "Custom"`, `po: "Free"`, `actionStatus: "Deleted"`, or `problem: "Ignored"`.
11. **Type Poisoning**: Passing boolean or array for `action`, or negative number (`-5`) / string `"10"` for `inc`.
12. **Cross-Tenant List / Scraping**: User `u1` querying `list` on `/users/u2/actionUpdates` or reading a document whose `ownerId != request.auth.uid`.
