/**
 * Phase 0: Security Rules Invariant & Dirty Dozen Verification Matrix
 * Documents the expected PERMISSION_DENIED outcomes for adversarial payloads.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection:
    | 'users'
    | 'task_templates'
    | 'work_logs'
    | 'supervisors_directory'
    | 'branch_supervisors'
    | 'admins'
    | 'attendance_logs'
    | 'standard_tasks';
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  guardRule: string;
  samplePayload: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Write',
    collection: 'work_logs',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'isVerifiedUser()',
    samplePayload: { id: 'log_1', userId: 'empA', taskTitle: 'Test' },
  },
  {
    id: 2,
    name: 'Identity Spoofing on WorkLog Create',
    collection: 'work_logs',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'incoming().userId == request.auth.uid',
    samplePayload: { id: 'log_2', userId: 'empB', bsDate: '2083-08-15', bsYearMonth: '2083-08' },
  },
  {
    id: 3,
    name: 'Cross-Employee Query',
    collection: 'work_logs',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'resource.data.userId == request.auth.uid || resource.data.supervisorId == request.auth.uid',
    samplePayload: { queryUserId: 'empB' },
  },
  {
    id: 4,
    name: 'Blanket User Scrape',
    collection: 'users',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'resource.data.uid == request.auth.uid || resource.data.supervisorId == request.auth.uid',
    samplePayload: { query: 'all_users' },
  },
  {
    id: 5,
    name: 'Self-Role Escalation on Update',
    collection: 'users',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'incoming().role == existing().role && affectedKeys().hasOnly([...])',
    samplePayload: { role: 'supervisor' },
  },
  {
    id: 6,
    name: 'Shadow Ghost Field Injection',
    collection: 'task_templates',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'data.keys().hasOnly([...])',
    samplePayload: { id: 'tpl_1', userId: 'empA', taskTitle: 'Task', category: 'Admin', isAdminApproved: true },
  },
  {
    id: 7,
    name: 'ID Poisoning',
    collection: 'work_logs',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'isValidId(logId)',
    samplePayload: { id: 'bad$id_' + 'a'.repeat(150) },
  },
  {
    id: 8,
    name: 'Invalid BS Date Format',
    collection: 'work_logs',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: "data.bsDate.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$') && data.bsDate[0:7] == data.bsYearMonth",
    samplePayload: { bsDate: '2026/12/01', bsYearMonth: '2083-08' },
  },
  {
    id: 9,
    name: 'Editing Submitted Work Log',
    collection: 'work_logs',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: "existing().status == 'draft'",
    samplePayload: { timeSpentMinutes: 120 },
  },
  {
    id: 10,
    name: 'Employee Self-Approving Work Log',
    collection: 'work_logs',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: "existing().supervisorId == request.auth.uid && isSupervisorUser() && incoming().status == 'reviewed'",
    samplePayload: { status: 'reviewed', reviewedBy: 'empA' },
  },
  {
    id: 11,
    name: 'Non-Assigned Supervisor Approval',
    collection: 'work_logs',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'existing().supervisorId == request.auth.uid',
    samplePayload: { status: 'reviewed', reviewedBy: 'supB' },
  },
  {
    id: 12,
    name: 'Timestamp Forgery',
    collection: 'work_logs',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'incoming().createdAt == request.time',
    samplePayload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 13,
    name: 'Self-Appoint Supervisor During Signup',
    collection: 'users',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: "incoming().role == 'employee'",
    samplePayload: { role: 'supervisor' },
  },
  {
    id: 14,
    name: 'Create Employee Without Mapped Branch Head',
    collection: 'users',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'hasMappedBranchHead(incoming().supervisorId, incoming().department)',
    samplePayload: { department: 'प्रशासन योजना तथा अनुगमन शाखा', supervisorId: 'otherHead' },
  },
  {
    id: 15,
    name: 'Non-Admin Branch Supervisor Mapping',
    collection: 'branch_supervisors',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'isAdmin()',
    samplePayload: { department: 'प्रशासन योजना तथा अनुगमन शाखा', supervisorId: 'supA' },
  },
  {
    id: 16,
    name: 'Employee Changes Assigned Branch',
    collection: 'users',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'incoming().department == existing().department && incoming().supervisorId == existing().supervisorId',
    samplePayload: { department: 'कानूनी राय तथा परामर्श शाखा', supervisorId: 'supB' },
  },
  {
    id: 17,
    name: 'Non-Admin Admin Membership Enumeration',
    collection: 'admins',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'allow list: if false',
    samplePayload: { query: 'all_admins' },
  },
  {
    id: 18,
    name: 'Employee Creating Standard Branch Task',
    collection: 'standard_tasks',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'isAdmin() || (isSupervisorUser() && incoming().createdByRole == "supervisor")',
    samplePayload: { id: 'std_1', department: 'सबै शाखा', createdByRole: 'supervisor' },
  },
  {
    id: 19,
    name: 'Cross-Branch Standard Task Mutation by Supervisor',
    collection: 'standard_tasks',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'incoming().department == get(...users/uid).data.department',
    samplePayload: { id: 'std_2', department: 'कानूनी राय तथा परामर्श शाखा', createdByRole: 'supervisor' },
  },
  {
    id: 20,
    name: 'Cross-Employee Attendance Modification',
    collection: 'attendance_logs',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    guardRule: 'incoming().userId == request.auth.uid',
    samplePayload: { id: 'att_empB_2083-08-15', userId: 'empB', dayType: 'leave' },
  },
];
