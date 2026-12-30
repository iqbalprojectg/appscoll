# TagihLapang Security Specification

## 1. Data Invariants
1. **Identity Isolation**: `/users/{userId}` is strictly readable and writable only by the owning UID (`request.auth.uid == userId`).
2. **Verified Email Writes**: All mutations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Workspace Membership Master Gate**: Access to subcollections (`members`, `bills`, `visits`) is derived from the parent `/workspaces/{workspaceId}` owner or verified `/workspaces/{workspaceId}/members/{uid}` document.
4. **No Self-Assigned Roles**: A user cannot create or modify their own `role` to `'atasan'` unless they are the workspace owner or hold a verified pending invitation in `/invitations/{inviteId}` granting that exact role for that exact workspace.
5. **Tiered Field Updates on Bills**: A `collection` role member can only update bills assigned to their verified email or UID, and may only touch collection-progress fields (`status`, `amountPaid`, `reminderDate`, `reminderTime`, `reminderNote`, `lastVisitNote`, `lastVisitAt`, `updatedAt`). They cannot alter `amountDue`, `invoiceNo`, `assignedToEmail`, or delete bills.
6. **Immutable Visit Audit Trail**: `/workspaces/{workspaceId}/visits/{visitId}` documents cannot be updated or deleted once created (except workspace admin/supervisor cannot alter history).
7. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
8. **Strict Key Allowlists & Size Caps**: Every document creation validates `hasAll` and `hasOnly` with string length bounds matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Spoofed User Profile Read**: User B attempts `get /users/userA`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection on Workspace**: User injects `{ isEnterprise: true }` on workspace create. Expected: `PERMISSION_DENIED`.
3. **Self-Promoted Collector Role**: Collector attempts `update /workspaces/ws1/members/colUid` setting `{ role: 'atasan' }`. Expected: `PERMISSION_DENIED`.
4. **Unverified Admin Email Spoof**: Request with `email: 'iqbalgoreca@gmail.com'` and `email_verified: false`. Expected: `PERMISSION_DENIED`.
5. **Bill Tampering by Collector**: Collector updates assigned bill setting `{ amountDue: 0 }`. Expected: `PERMISSION_DENIED`.
6. **Cross-Collector Bill Read**: Collector A reads or lists Collector B's assigned bill without supervisor role. Expected: `PERMISSION_DENIED`.
7. **Bill Creation by Collector**: Collector creates a bill under `/workspaces/ws1/bills/b1`. Expected: `PERMISSION_DENIED`.
8. **Visit Log Forgery**: Collector creates a visit log with `collectorUid: 'someoneElse'`. Expected: `PERMISSION_DENIED`.
9. **Visit Log Deletion/Modification**: Collector updates or deletes an existing visit log. Expected: `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Creating a bill with `createdAt: Timestamp(2020-01-01)`. Expected: `PERMISSION_DENIED`.
11. **Oversized String / ID Poisoning**: Creating a bill with `billId` of length 200 or `customerName` of length 1000. Expected: `PERMISSION_DENIED`.
12. **Blanket Invitation Scraping**: User lists `/invitations` without filtering by their own email or `invitedByUid`. Expected: `PERMISSION_DENIED`.
