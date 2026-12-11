# Security Specification — BusyDesk Accounting

## 1. Data Invariants & Master Source of Truth
- **Master Source of Truth**: `/companies/{companyId}` holds `ownerId`. Every subcollection (`/accounts/{accountId}`, `/items/{itemId}`, `/vouchers/{voucherId}`) derives authorization synchronously via the Master Gate `get(/databases/$(database)/documents/companies/$(companyId)).data.ownerId == request.auth.uid`.
- **Identity Integrity**: `ownerId` must equal `request.auth.uid` on creation and is immutable on update. `companyId` in subcollection documents must match the parent `{companyId}` wildcard and is immutable on update.
- **Verified Authentication**: All read and write operations require `request.auth != null && request.auth.token.email_verified == true`.
- **Terminal State Locking**: Once a voucher reaches `status == 'cancelled'`, no subsequent update is permitted.
- **Strict Timestamps**: `createdAt == request.time` on create (immutable thereafter); `updatedAt == request.time` on create and update.
- **Bounded Arrays & Strict Keys**: `items` (`<= 50` elements) and `entries` (`2..50` elements) are bounded and type-checked. All documents enforce `keys().hasAll(...) && keys().hasOnly(...)` and action-based `affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `get(/companies/comp_1)` with `auth == null`.
2. **Unverified Email Write**: `create(/companies/comp_1)` with `email_verified: false`.
3. **Identity Spoofing**: `create(/companies/comp_1)` with `ownerId: "victim_uid"` while authenticated as `"attacker_uid"`.
4. **Cross-Tenant PII Read**: `get(/companies/comp_1)` (contains company email/phone/address) by non-owner `"other_uid"`.
5. **Orphaned Subcollection Write**: `create(/companies/nonexistent_comp/accounts/acc_1)` where parent company does not exist.
6. **Cross-Tenant Subcollection Hijack**: `create(/companies/victim_comp/vouchers/v_1)` by attacker setting `ownerId: "attacker_uid"`.
7. **Shadow Field Injection**: `create(/companies/comp_1/accounts/acc_1)` including ghost key `isAdmin: true`.
8. **ID Poisoning**: `create(/companies/bad..id$with/slashes)` or 200-char ID failing `isValidId()`.
9. **Value Poisoning on Update**: `update(/companies/comp_1)` setting `name` to a 500-char string or boolean.
10. **Immutable Field Tampering**: `update(/companies/comp_1/vouchers/v_1)` modifying `createdAt`, `ownerId`, or `companyId`.
11. **Terminal State Bypass**: `update(/companies/comp_1/vouchers/v_cancelled)` attempting to change `status` from `'cancelled'` back to `'posted'`.
12. **Array Resource Exhaustion**: `create(/companies/comp_1/vouchers/v_big)` with 51+ line items or empty `entries: []`.
