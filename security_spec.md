# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Ownership of Task Templates**: A `task_templates` document belongs exclusively to `userId == request.auth.uid`. No other user (not even a supervisor) may read, list, create, update, or delete another employee's templates.
2. **Strict Isolation of Employee Work Logs**: An employee can only read, list, create, update (when `draft`), or delete (when `draft`) their own `work_logs` (`userId == request.auth.uid`). An employee can NEVER read or query another employee's `work_logs`.
3. **Supervisor Scoped Visibility & Approval**: A supervisor (`users/{uid}.role == 'supervisor'`) can only read/list `work_logs` and `users` documents where `supervisorId == request.auth.uid`, and can only update `work_logs` from `status: 'submitted'` to `status: 'reviewed'`.
4. **Submission Locking (Terminal/Protected States)**: Once a `work_logs` entry moves from `'draft'` to `'submitted'`, the employee cannot edit or delete it. Once `'reviewed'`, it is terminally locked against all non-admin mutations.
5. **Immutable Identity & Temporal Integrity**: `uid`, `userId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.
6. **Supervisor Directory Isolation**: `users` contains personal profile assignments and is never blanket-readable; `supervisors_directory` exposes only non-PII work directory metadata (`uid, name, designation, department`) for supervisor selection.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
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
