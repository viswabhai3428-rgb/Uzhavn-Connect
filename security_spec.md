# Uzhavan Connect: Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any path not explicitly matched is denied (`allow read, write: if false`).
2. **PII Isolation (`users/{userId}`)**: Farmer profiles containing `email` and `name` are strictly readable and writable ONLY by `request.auth.uid == userId`. No blanket `isSignedIn()` reads or list queries are permitted on `users`.
3. **Private Farm Isolation**: `farm_locations`, `soil_information`, `image_analyses`, `saved_recommendations`, `farming_calendars`, and `weather_alerts` require `resource.data.userId == request.auth.uid` on `get`, `list`, `update`, and `delete`, and `incoming().userId == request.auth.uid` on `create`.
4. **Verified Identity & Zero Self-Assigned Privilege**: All writes require `request.auth != null && request.auth.token.email_verified == true`. User profile `role` is restricted to non-privileged farmer/researcher values (`small_farmer`, `medium_farmer`, `agri_worker`, `student`, `agri_officer`).
5. **Strict Schema & No Shadow Fields**: Every collection validates `data.keys().hasAll([...]) && data.keys().hasOnly([...])` inside a standalone `isValid[Entity](data)` helper invoked on BOTH `create` and `update`.
6. **Temporal & Ownership Immutability**: `createdAt == request.time` on `create`; `updatedAt == request.time`, `incoming().userId == existing().userId`, and `incoming().createdAt == existing().createdAt` on `update`.
7. **Path ID Poisoning & Resource Exhaustion Guards**: Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars). Every string and array enforces explicit `.size()` bounds.
8. **Secure List Queries**: Every `allow list` rule evaluates `resource.data` directly (`existing().userId == request.auth.uid` for private collections; `existing().isPublic == true || existing().userId == request.auth.uid` for shared community/research/marketplace listings; `existing().buyerId == request.auth.uid || existing().sellerId == request.auth.uid` for private enquiries) with zero `get()`/`exists()` lookups inside `list`.
9. **Marketplace Listings & Owner-Only Mutations**: `equipment_rentals`, `seed_listings`, and `agri_products` allow signed-in users to browse public listings (`isPublic == true`), while create/update/delete are strictly restricted to the verified listing owner (`userId == request.auth.uid`) with strict schema blueprints and `affectedKeys().hasOnly(...)` guards.
10. **Participant-Isolated Enquiries & Referential Integrity (`marketplace_enquiries`)**: Rental and buyer enquiries are strictly readable/listable ONLY by `buyerId == request.auth.uid || sellerId == request.auth.uid`. Creating an enquiry verifies that the referenced listing exists and its owner matches `incoming().sellerId`. Terminal state locking prevents any modification once `status == 'closed'`, and tiered updates allow only sellers to reply (`['status', 'sellerReply', 'updatedAt']`) and buyers to close (`['status', 'updatedAt']`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Private Read**: Anonymous client calls `getDoc(/farm_locations/loc-1)` -> DENIED.
2. **Cross-User PII Read**: User B calls `getDoc(/users/userA)` -> DENIED.
3. **Users Collection Scrape**: User A calls `getDocs(/users)` -> DENIED (`list` forbidden).
4. **Identity Spoofing on Create**: User A creates `/farm_locations/loc-2` or `/equipment_rentals/eq-1` with `userId: "userB"` -> DENIED.
5. **Shadow Field Injection (Privilege Escalation)**: User A creates `/users/userA` or `/seed_listings/s-1` with extra field `isAdmin: true` -> DENIED (`hasOnly` rejects).
6. **PII Leak in Community Report**: User A creates `/farmer_reports/rep-1` with extra `phoneNumber: "9876543210"` -> DENIED (`hasOnly` rejects).
7. **ID Poisoning Attack**: User A creates `/farm_locations/${'a'.repeat(500)}` or `/agri_products/bad$id!` -> DENIED (`isValidId` rejects).
8. **Timestamp Backdating**: User A creates `/soil_information/soil-1` or `/equipment_rentals/eq-2` with client-forged `createdAt` instead of `serverTimestamp()` -> DENIED (`createdAt == request.time`).
9. **Immutable Field Tampering on Update**: User A updates `/farming_calendars/cal-1` or `/agri_products/prod-1` changing `userId` or `createdAt` -> DENIED (`affectedKeys().hasOnly(...)` + immutability check).
10. **Value Poisoning on Update**: User A updates `/farming_calendars/cal-1` setting `tasks` to a string or `/equipment_rentals/eq-1` setting `rentalPrice: -500` -> DENIED (`isValid[Entity]` runs on update).
11. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/seed_listings/s-2` -> DENIED (`isVerified()` rejects).
12. **Cross-User Enquiry Eavesdropping / Orphaned Enquiry / Terminal State Tampering**: User C reads User A & B's `/marketplace_enquiries/enq-1` -> DENIED; User A creates enquiry for nonexistent listing or spoofed `sellerId` -> DENIED; Seller updates a `'closed'` enquiry -> DENIED.
