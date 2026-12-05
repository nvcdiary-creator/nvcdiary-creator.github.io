# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Ownership of Task Templates**: A `task_templates` document belongs exclusively to `userId == request.auth.uid`. No other user (not even a supervisor) may read, list, create, update, or delete another employee's templates.
2. **Strict Isolation of Employee Work Logs**: An employee can only read, list, create, update (when `draft`), or delete (when `draft`) their own `work_logs` (`userId == request.auth.uid`). An employee can NEVER read or query another employee's `work_logs`.
3. **Supervisor Scoped Visibility & Approval**: A supervisor (`users/{uid}.role == 'supervisor'`) can only read/list `work_logs`, `complaint_jurisdictions`, `complaint_daily_logs`, and `users` documents where `supervisorId == request.auth.uid`, and can only update `work_logs` and `complaint_daily_logs` from `status: 'submitted'` to `status: 'reviewed'`.
4. **Submission Locking (Terminal/Protected States)**: Once a `work_logs` or `complaint_daily_logs` entry moves from `'draft'` to `'submitted'`, the employee cannot edit or delete it. Once `'reviewed'`, it is terminally locked against all non-admin mutations.
5. **Immutable Identity & Temporal Integrity**: `uid`, `userId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.
6. **Admin-Managed Branch Heads**: Only an admin provisions users with the `supervisor` role and writes `/branch_supervisors/{department}` mappings. A mapping is valid only when its supervisor profile and directory entry identify the same branch.
7. **Automatic Branch Assignment**: An employee selects one of the six configured branches at first sign-in. Their `supervisorId` must match that branch's approved mapping; signup is denied until the mapping exists.
8. **Immutable Branch Assignment**: Employees cannot change their branch or supervisor through profile settings. Transfers and branch-head changes are admin-managed.
9. **Supervisor Directory Isolation**: `users` contains personal profile assignments and is never blanket-readable; `supervisors_directory` exposes only non-PII work directory metadata (`uid, name, designation, department`).
10. **Admin Workload Access**: Verified admins (the configured admin email or a provisioned `/admins/{uid}` membership) may read all user profiles, work logs, complaint jurisdictions, and complaint daily logs for the organization-wide workload dashboard. Other users may only check their own admin-membership document; membership changes are provisioned out-of-band.
11. **Complaint Jurisdiction & Daily Log Relational Integrity**: Every `complaint_daily_logs` creation must verify that the referenced `jurisdictionId` exists in `/complaint_jurisdictions/{jurisdictionId}` and belongs to `request.auth.uid`, with `receivedCount >= 0`, `settledCount >= 0`, and `receivedCount + settledCount >= 1`.
12. **Attendance / Day-Status Isolation**: An employee may only create, update, or delete their own `attendance_logs` (`userId == request.auth.uid`, `supervisorId` synced to their profile). Supervisors may read/list only their subordinates' records; admins may read all.
13. **Standard Branch Tasks Governance**: Admins can manage `standard_tasks` for any branch or `'सबै शाखा'`. Supervisors can only create, update, or delete `standard_tasks` scoped to their own assigned branch with `createdByRole == 'supervisor'`. Employees may only read tasks scoped to their branch or `'सबै शाखा'`.

## 2. Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Create `/work_logs/log1` or `/complaint_daily_logs/c1` with `request.auth == null`.
2. **Identity Spoofing on WorkLog / Complaint Create**: Authenticated as `empA`, create `/work_logs/log2` or `/complaint_daily_logs/c2` with `userId: "empB"`.
3. **Cross-Employee Query**: Authenticated as `empA`, `list /work_logs` or `list /complaint_daily_logs` querying `where("userId", "==", "empB")`.
4. **Blanket User Scrape**: Authenticated as `empA`, `list /users` without filtering by `uid` or `supervisorId`.
5. **Self-Role Escalation on Update**: Authenticated as `empA` (`role: 'employee'`), update `/users/empA` changing `role` to `'supervisor'`.
6. **Shadow Ghost Field Injection**: Authenticated as `empA`, create `/task_templates/tpl1` or `/complaint_jurisdictions/jur1` including an undeclared field `isAdminApproved: true`.
7. **ID Poisoning**: Authenticated as `empA`, create `/work_logs/${'a'.repeat(200)}` or `/complaint_daily_logs/bad$id`.
8. **Invalid BS Date Format**: Authenticated as `empA`, create `/work_logs/log3` or `/complaint_daily_logs/c3` with `bsDate: "2026/12/01"` instead of `YYYY-MM-DD`.
9. **Editing Submitted Log**: Authenticated as `empA`, update `/work_logs/log4` or `/complaint_daily_logs/c4` (where `existing().status == 'submitted'`) changing counts or minutes.
10. **Employee Self-Approving Log**: Authenticated as `empA`, update `/work_logs/log4` or `/complaint_daily_logs/c4` changing `status` to `'reviewed'`.
11. **Non-Assigned Supervisor Approval**: Authenticated as `supB` (`supB != log.supervisorId`), update `/work_logs/log4` or `/complaint_daily_logs/c4` changing `status` to `'reviewed'`.
12. **Timestamp Forgery**: Authenticated as `empA`, create `/complaint_jurisdictions/j5` with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`.
13. **Self-Appoint Supervisor During Signup**: Authenticated as a new user, create `/users/{uid}` with `role: "supervisor"`.
14. **Unmapped Branch Signup**: Create an employee profile with a `supervisorId` that does not match the admin-managed mapping for the selected branch.
15. **Unauthorized Branch Mapping**: A non-admin creates or changes `/branch_supervisors/{department}`.
16. **Orphaned Complaint Daily Log**: Authenticated as `empA`, create `/complaint_daily_logs/c6` referencing a nonexistent `jurisdictionId` or one owned by `empB`.
17. **Employee Creating Standard Branch Task**: Authenticated as `empA`, create `/standard_tasks/std1` with `createdByRole: "supervisor"`.
18. **Cross-Branch Standard Task Tampering**: Authenticated as `supA` (Branch A), create or delete a `/standard_tasks` document for Branch B or `'सबै शाखा'`.
19. **Cross-Employee Attendance Modification**: Authenticated as `empA`, create or update `/attendance_logs/att1` with `userId: "empB"`.
