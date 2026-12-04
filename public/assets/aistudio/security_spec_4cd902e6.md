# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Ownership of Task Templates**: A `task_templates` document belongs exclusively to `userId == request.auth.uid`. No other user (not even a supervisor) may read, list, create, update, or delete another employee's templates.
2. **Strict Isolation of Employee Work Logs**: An employee can only read, list, create, update (when `draft`), or delete (when `draft`) their own `work_logs` (`userId == request.auth.uid`). An employee can NEVER read or query another employee's `work_logs`.
3. **Supervisor Scoped Visibility & Approval**: A supervisor (`users/{uid}.role == 'supervisor'`) can only read/list `work_logs` and `users` documents where `supervisorId == request.auth.uid`, and can only update `work_logs` from `status: 'submitted'` to `status: 'reviewed'`.
4. **Submission Locking (Terminal/Protected States)**: Once a `work_logs` entry moves from `'draft'` to `'submitted'`, the employee cannot edit or delete it. Once `'reviewed'`, it is terminally locked against all non-admin mutations.
5. **Immutable Identity & Temporal Integrity**: `uid`, `userId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.
6. **Admin-Managed Branch Heads**: Only an admin provisions users with the `supervisor` role and writes `/branch_supervisors/{department}` mappings. A mapping is valid only when its supervisor profile and directory entry identify the same branch.
7. **Automatic Branch Assignment**: An employee selects one of the six configured branches at first sign-in. Their `supervisorId` must match that branch's approved mapping; signup is denied until the mapping exists.
8. **Immutable Branch Assignment**: Employees cannot change their branch or supervisor through profile settings. Transfers and branch-head changes are admin-managed.
9. **Supervisor Directory Isolation**: `users` contains personal profile assignments and is never blanket-readable; `supervisors_directory` exposes only non-PII work directory metadata (`uid, name, designation, department`).
10. **Admin Workload Access**: Verified admins (the configured admin email or a provisioned `/admins/{uid}` membership) may read all user profiles and work logs for the organization-wide workload dashboard. Other users may only check their own admin-membership document; membership changes are provisioned out-of-band.

## 2. Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Create `/work_logs/log1` with `request.auth == null`.
2. **Identity Spoofing on WorkLog Create**: Authenticated as `empA`, create `/work_logs/log2` with `userId: "empB"`.
3. **Cross-Employee Query**: Authenticated as `empA`, `list /work_logs` querying `where("userId", "==", "empB")`.
4. **Blanket User Scrape**: Authenticated as `empA`, `list /users` without filtering by `uid` or `supervisorId`.
5. **Self-Role Escalation on Update**: Authenticated as `empA` (`role: 'employee'`), update `/users/empA` changing `role` to `'supervisor'`.
6. **Shadow Ghost Field Injection**: Authenticated as `empA`, create `/task_templates/tpl1` including an undeclared field `isAdminApproved: true`.
7. **ID Poisoning**: Authenticated as `empA`, create `/work_logs/${'a'.repeat(200)}` or `/work_logs/bad$id`.
8. **Invalid BS Date Format**: Authenticated as `empA`, create `/work_logs/log3` with `bsDate: "2026/12/01"` instead of `YYYY-MM-DD`.
9. **Editing Submitted Work Log**: Authenticated as `empA`, update `/work_logs/log4` (where `existing().status == 'submitted'`) changing `timeSpentMinutes`.
10. **Employee Self-Approving Work Log**: Authenticated as `empA`, update `/work_logs/log4` changing `status` to `'reviewed'`.
11. **Non-Assigned Supervisor Approval**: Authenticated as `supB` (`supB != log.supervisorId`), update `/work_logs/log4` changing `status` to `'reviewed'`.
12. **Timestamp Forgery**: Authenticated as `empA`, create `/work_logs/log5` with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`.
13. **Self-Appoint Supervisor During Signup**: Authenticated as a new user, create `/users/{uid}` with `role: "supervisor"`.
14. **Unmapped Branch Signup**: Create an employee profile with a `supervisorId` that does not match the admin-managed mapping for the selected branch.
15. **Unauthorized Branch Mapping**: A non-admin creates or changes `/branch_supervisors/{department}`.
16. **Employee Branch Transfer**: An employee updates their own profile to change `department` or `supervisorId`.

## 3. Admin Branch-Head Setup

For each branch, the admin first has the branch head sign in once so their Firebase Authentication UID exists. In Firestore, the admin provisions `users/{uid}` with `role: "supervisor"`, `supervisorId: ""`, the exact branch name in `department`, and the required profile timestamps. The admin also creates the matching `supervisors_directory/{uid}` entry with `uid`, `name`, `designation`, `department`, and `updatedAt`.

Finally, the admin creates `/branch_supervisors/{department}` with exactly these string fields:

```json
{
  "department": "प्रशासन योजना तथा अनुगमन शाखा",
  "supervisorId": "FIREBASE_AUTH_UID"
}
```

The Firestore document ID must be the same exact branch name as `department`. Repeat for the six branches in `src/types.ts`. A branch without a mapping intentionally blocks employee onboarding.

The verified account `nvcdiary@gmail.com` is the configured initial admin. Additional verified admins are provisioned out-of-band by creating `/admins/{firebaseAuthUid}` in Firestore; the document contents are not used by the app. Admin membership documents cannot be enumerated or changed from the client.
