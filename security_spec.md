# ServiceFlow Africa — Firestore Security Specification

## 1. Data Invariants

1. Every business workspace record (`/businesses/{businessId}`) has an immutable `ownerId` matching the creating authenticated user's UID.
2. Users can only create businesses with `planId == 'free'`, `subscriptionStatus == 'free'`, `foundingOfferClaimed == false`, and `suspended == false`. Self-upgrading plans from the client is strictly forbidden.
3. Every sub-resource (`members`, `services`, `customers`, `quotations`, `invoices`, `jobs`, `payments`) is bound to its parent `/businesses/{businessId}` and enforces the Master Gate (`isBusinessOwner` or authorized member).
4. Public booking profiles (`/publicProfiles/{slug}`) contain only non-PII service metadata; private customer CRM records and business payment records remain strictly private.
5. Incoming public bookings (`/bookings/{bookingId}`) must reference an existing `/publicProfiles/{slug}` with `bookingEnabled == true` and match its `businessId` and `ownerId`.
6. Platform subscription records (`/subscriptions/{subscriptionId}`) cannot be marked `verifiedByServer: true` or `status: 'success'` by ordinary users; only server-verified backend flows or verified platform admins may activate paid subscriptions.
7. Administrator identity requires either `exists(/admins/$(request.auth.uid))` OR `request.auth.token.email == 'michealegbosionu@gmail.com' && request.auth.token.email_verified == true`.
8. Affiliate accounts cannot self-approve, alter commission rates, or inflate earnings from the client SDK.
9. All `allow list` rules explicitly evaluate `resource.data` or bound parent path ownership — zero blanket `isSignedIn()` reads.
10. All string fields enforce `.size()` limits; all IDs enforce `^[a-zA-Z0-9_\-]+$`; all arrays enforce `.size() <= MAX`.

## 2. Adversarial Test Matrix ("Dirty Dozen")

1. **Self-Upgrade Attack**: Business owner attempts to update `planId: 'business'` on `/businesses/{id}` → DENIED.
2. **Email Spoofing Attack**: Unverified account with `email: 'michealegbosionu@gmail.com'` and `email_verified: false` reads `/auditLogs` → DENIED.
3. **Cross-Tenant Read**: User B attempts `get` on User A's `/businesses/{bizA}/customers/{custA}` → DENIED.
4. **Orphaned Booking**: Anonymous user creates booking with fake `businessId` not matching `/publicProfiles/{slug}` → DENIED.
5. **Fake Payment Verification**: User writes `verifiedByServer: true, status: 'success'` to `/subscriptions/{subId}` → DENIED.
6. **Affiliate Self-Approval**: User creates `/affiliates/{uid}` with `status: 'approved'` and `totalEarnedNgn: 500000` → DENIED.
7. **Shadow Field Injection**: User creates customer with extra field `isAdmin: true` → DENIED (`hasOnly` check).
8. **ID Poisoning**: User writes doc with 300-character ID containing invalid symbols → DENIED (`isValidId`).
9. **Blanket Query Scraping**: User queries `/bookings` without `where('ownerId', '==', uid)` → DENIED.
10. **Immutable Owner Tamper**: User updates `ownerId` on `/businesses/{bizId}` → DENIED.
11. **Withdrawal Tampering**: Affiliate updates own withdrawal `status: 'paid'` → DENIED.
12. **Audit Log Deletion**: Any user including attacker attempts to delete `/auditLogs/{logId}` → DENIED.
