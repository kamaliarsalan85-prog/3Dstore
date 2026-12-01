# Security Specification & Payload TDD

## 1. Data Invariants
1. **PII Isolation**: User emails, phones, and addresses in `/users/{userId}` are readable and writable only by the owning verified user (`request.auth.uid == userId`) or a verified admin. Non-PII multiplayer display metadata lives in `/publicProfiles/{userId}`.
2. **No Self-Assigned Admin Privilege**: Users cannot create or mutate `/admins/{userId}` unless they are already the bootstrapped Super Admin (`kamaliarsalan85@gmail.com` with `email_verified == true`) or an existing `super_admin` in `/admins`.
3. **Immutable Terminal Order States**: Orders reaching `delivered`, `cancelled`, or `refunded` cannot be mutated by regular users; only verified admins can transition order states.
4. **Validated Review Moderation**: Users can submit reviews only with `status == 'pending'`, `userId == request.auth.uid`, and rating `1..5`; only moderators/admins can set `status` to `approved` or `rejected`.
5. **Query Enforcer**: All `allow list` rules on user-owned collections (`/orders`, `/favorites`, `/users`) restrict `resource.data` to owner or admin.
6. **Temporal Integrity & Path Hardening**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string field has explicit `.size()` bounds.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated profile write**: Anonymous write to `/users/u1` -> Denied.
2. **PII Cross-Read**: User B reading `/users/userA` -> Denied.
3. **Admin Escalation**: Regular user creating `/admins/userB` with `role: "super_admin"` -> Denied.
4. **Spoofed Email Unverified**: Unverified token with admin email accessing `/admins` -> Denied (`email_verified == true` required).
5. **Shadow Ghost Field**: User creating `/reviews/r1` with extra `isVerifiedAdmin: true` -> Denied (`keys().hasOnly(...)`).
6. **ID Poisoning**: Document ID of 2000 characters or containing `/` or `$` -> Denied (`isValidId`).
7. **Review Auto-Approval**: Customer submitting review with `status: "approved"` directly -> Denied.
8. **Order Tampering**: Customer updating `/orders/o1` `totalToman` or `status` to `paid` -> Denied.
9. **Cart Array Bloat**: Cart with `items.size() > 50` -> Denied.
10. **Audit Log Deletion**: Admin attempting `delete` on `/auditLogs/log1` -> Denied (immutable).
11. **Chat Spoofing**: User A sending `/chatMessages/m1` with `senderId: "userB"` -> Denied.
12. **Blanket Order List Scraping**: User A querying `/orders` without `where('userId', '==', uid)` -> Denied.
