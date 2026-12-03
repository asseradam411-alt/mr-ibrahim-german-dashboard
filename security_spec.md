# AcademiSheet Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Verified Ownership**: Every workspace document and subcollection document belongs to a verified Google account (`request.auth != null && request.auth.token.email_verified == true` and `ownerUid == request.auth.uid`), with `asser.adam411@gmail.com` as the bootstrapped admin of the `main` workspace.
2. **No Cross-Tenant Reads or Blanket Lists**: Unauthenticated users and non-owner users can never `get` or `list` another user's students, parent contact info, or credentials. Every `allow list` validates `resource.data.ownerUid == request.auth.uid` directly without `get()`/`exists()`.
3. **Referential & Atomic Integrity**:
   - Creating a `Credential` requires `existsAfter(/workspaces/{workspaceId}/guys/{accountId})` (atomic batch with `Guy`).
   - Creating an `AttendanceRecord` requires `exists(/workspaces/{workspaceId}/students/{studentId})` and `exists(/workspaces/{workspaceId}/courses/{courseOrSessionId})`.
4. **Temporal & Structural Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time`; `ownerUid` is immutable; document IDs match `^[a-zA-Z0-9_\-]+$`; all strings are length-bounded; shadow fields are rejected via `keys().hasOnly(...)`; optional `guys.permissions` must contain strictly the 5 boolean flags (`viewOverview`, `editStudentLevels`, `manageCourses`, `accessSheets`, `exportExcel`); optional `workspaces.stamp` and `workspaces.secondaryStamp` validate strict field allowlist, enums, and bounded image data URL (`<= 150,000` chars).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: `request.auth == null` reading `/workspaces/main/students/STU-001`.
2. **Unverified email spoof**: `request.auth.token.email == 'asser.adam411@gmail.com'` with `email_verified: false`.
3. **Cross-tenant student PII read**: User B (`uid_b`) reading/listing `/workspaces/uid_a/students`.
4. **Shadow field injection on student**: `create /students/STU-001` with valid fields plus `isAdmin: true`.
5. **Owner spoofing on create**: User B creating `/workspaces/uid_b/students/STU-001` with `ownerUid: 'uid_a'`.
6. **Immutable field tampering on update**: Updating `student.createdAt` or `student.ownerUid`.
7. **Forged client timestamp**: `create /studentLevels/LVL-01` with `createdAt: Timestamp(2020-01-01)`.
8. **ID poisoning**: `create /students/../../etc/passwd` or 300-char doc ID failing `isValidId()`.
9. **String resource exhaustion**: `studentName` with 5,000 characters exceeding `maxLength: 120`.
10. **Invalid role enum / permission shadow key**: `create /guys/ACC-001` with `role: 'superadmin'` or `permissions: { superAdmin: true }`.
11. **Orphaned attendance record**: `create /attendance/ATT-001` referencing nonexistent `studentId: 'STU-999'`.
12. **Orphaned credential without guy**: `create /credentials/ACC-001` without atomically creating `/guys/ACC-001` in the same batch.
