import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { HashRouter, useNavigate, useLocation } from 'react-router-dom';
import { AppShell, NavTab } from './components/AppShell';
import { AdminDashboard } from './components/AdminDashboard';
import { ComplaintsView } from './components/ComplaintsView';
import { EmployeeDashboard } from './components/EmployeeDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { OnboardingForm } from './components/OnboardingForm';
import { ProfileSettingsView } from './components/ProfileSettingsView';
import { SupervisorDashboard } from './components/SupervisorDashboard';
import { TaskTemplatesView } from './components/TaskTemplatesView';
import { WorkLogView } from './components/WorkLogView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from './firebase';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import {
  ALL_BRANCHES_SCOPE,
  AppNotification,
  AttendanceLog,
  ComplaintDailyLog,
  ComplaintJurisdiction,
  StandardBranchTask,
  TaskTemplate,
  UserProfile,
  WorkLog,
} from './types';
import {
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from './services/firestoreService';
import { NotificationPanel } from './components/NotificationPanel';

/** NavTab ↔ URL hash path mapping */
const TAB_TO_PATH: Record<NavTab, string> = {
  'emp-dashboard': '/dashboard',
  'emp-logs':      '/logs',
  'emp-complaints': '/complaints',
  'emp-templates': '/templates',
  'sup-overview':  '/team',
  'sup-reviews':   '/reviews',
  'sup-templates': '/branch-tasks',
  'admin-overview': '/admin',
  'profile':       '/profile',
};

const PATH_TO_TAB: Record<string, NavTab> = Object.fromEntries(
  Object.entries(TAB_TO_PATH).map(([k, v]) => [v, k as NavTab])
);

const AuthenticatedWorkspace: React.FC = () => {
  const {
    firebaseUser,
    profile,
    supervisors,
    branchSupervisorIds,
    authLoading,
    adminLoading,
    isAdmin,
    adminError,
    profileLoading,
    signOut,
  } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  // URL hash बाट activeTab derive गर्छ
  const pathToTab = (p: string): NavTab | null => PATH_TO_TAB[p] ?? null;
  const currentPath = location.pathname || '/dashboard';
  const tabFromPath = pathToTab(currentPath);

  const [activeTab, setActiveTab] = useState<NavTab>('emp-dashboard');

  // URL → state sync (initial + back/forward)
  useEffect(() => {
    if (tabFromPath) setActiveTab(tabFromPath);
  }, [tabFromPath]);

  // Tab click → URL navigate
  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    navigate(TAB_TO_PATH[tab]);
  };
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [standardTasks, setStandardTasks] = useState<StandardBranchTask[]>([]);
  const [employeeLogs, setEmployeeLogs] = useState<WorkLog[]>([]);
  const [employeeAttendanceLogs, setEmployeeAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [employeeJurisdictions, setEmployeeJurisdictions] = useState<ComplaintJurisdiction[]>([]);
  const [employeeComplaintLogs, setEmployeeComplaintLogs] = useState<ComplaintDailyLog[]>([]);
  const [subordinates, setSubordinates] = useState<UserProfile[]>([]);
  const [teamLogs, setTeamLogs] = useState<WorkLog[]>([]);
  const [teamAttendanceLogs, setTeamAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [teamJurisdictions, setTeamJurisdictions] = useState<ComplaintJurisdiction[]>([]);
  const [teamComplaintLogs, setTeamComplaintLogs] = useState<ComplaintDailyLog[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allLogs, setAllLogs] = useState<WorkLog[]>([]);
  const [allAttendanceLogs, setAllAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [allJurisdictions, setAllJurisdictions] = useState<ComplaintJurisdiction[]>([]);
  const [allComplaintLogs, setAllComplaintLogs] = useState<ComplaintDailyLog[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  // Admin date-range filter — default: current BS year-month
  const currentBsYearMonth = (() => {
    const now = new Date();
    // approximate BS year (Nepal is ~56-57 years ahead of AD)
    const bsYear = now.getFullYear() + 56;
    const bsMonth = String(now.getMonth() + 1).padStart(2, '0');
    return `${bsYear}-${bsMonth}`;
  })();
  const [adminFilterMonth, setAdminFilterMonth] = useState<string>(currentBsYearMonth);

  // Notifications
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifPanelOpen, setNotifPanelOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!firebaseUser) {
      setNotifications([]);
      return;
    }
    const unsub = subscribeToNotifications(firebaseUser.uid, setNotifications);
    return unsub;
  }, [firebaseUser]);

  // Sync the default landing tab when the user's access level is known.
  useEffect(() => {
    if (isAdmin) {
      if (!tabFromPath || tabFromPath !== 'admin-overview') {
        setActiveTab('admin-overview');
        navigate('/admin', { replace: true });
      }
      return;
    }
    if (!profile) return;
    setActiveTab((prev) => {
      let next = prev;
      if (profile.role === 'supervisor' && prev.startsWith('emp-')) {
        next = 'sup-overview';
      } else if (profile.role === 'employee' && prev.startsWith('sup-')) {
        next = 'emp-dashboard';
      } else if (prev === 'admin-overview') {
        next = profile.role === 'supervisor' ? 'sup-overview' : 'emp-dashboard';
      }
      if (next !== prev) navigate(TAB_TO_PATH[next], { replace: true });
      return next;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, isAdmin]);

  // Attach only the listeners allowed for the current access level.
  useEffect(() => {
    if (!firebaseUser || (!profile && !isAdmin)) {
      setTemplates([]);
      setStandardTasks([]);
      setEmployeeLogs([]);
      setEmployeeAttendanceLogs([]);
      setEmployeeJurisdictions([]);
      setEmployeeComplaintLogs([]);
      setSubordinates([]);
      setTeamLogs([]);
      setTeamAttendanceLogs([]);
      setTeamJurisdictions([]);
      setTeamComplaintLogs([]);
      setAllUsers([]);
      setAllLogs([]);
      setAllAttendanceLogs([]);
      setAllJurisdictions([]);
      setAllComplaintLogs([]);
      return;
    }

    setDataLoading(true);

    if (isAdmin) {
      let loadedCollections = 0;
      const markLoaded = () => {
        loadedCollections += 1;
        if (loadedCollections >= 6) setDataLoading(false);
      };
      // users collection — full scan ठीक छ (staff count सानो)
      const unsubscribeUsers = onSnapshot(
        collection(db, 'users'),
        (snap) => {
          setAllUsers(
            snap.docs
              .map((item) => item.data() as UserProfile)
              .sort((a, b) => a.name.localeCompare(b.name))
          );
          markLoaded();
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'users');
        }
      );
      // work_logs — adminFilterMonth ले paginate गर्छ
      const unsubscribeLogs = onSnapshot(
        query(collection(db, 'work_logs'), where('bsYearMonth', '==', adminFilterMonth)),
        (snap) => {
          setAllLogs(snap.docs.map((item) => item.data() as WorkLog));
          markLoaded();
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'work_logs');
        }
      );
      // attendance_logs — same month filter
      const unsubscribeAttendance = onSnapshot(
        query(collection(db, 'attendance_logs'), where('bsYearMonth', '==', adminFilterMonth)),
        (snap) => {
          setAllAttendanceLogs(snap.docs.map((item) => item.data() as AttendanceLog));
          markLoaded();
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'attendance_logs');
        }
      );
      // jurisdictions — full (reference data, small)
      const unsubscribeJurisdictions = onSnapshot(
        collection(db, 'complaint_jurisdictions'),
        (snap) => {
          setAllJurisdictions(
            snap.docs.map((item) => item.data() as ComplaintJurisdiction)
          );
          markLoaded();
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'complaint_jurisdictions');
        }
      );
      // complaint_daily_logs — month filter
      const unsubscribeComplaintLogs = onSnapshot(
        query(collection(db, 'complaint_daily_logs'), where('bsYearMonth', '==', adminFilterMonth)),
        (snap) => {
          setAllComplaintLogs(
            snap.docs.map((item) => item.data() as ComplaintDailyLog)
          );
          markLoaded();
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'complaint_daily_logs');
        }
      );
      const unsubscribeStandardTasks = onSnapshot(
        collection(db, 'standard_tasks'),
        (snap) => {
          setStandardTasks(snap.docs.map((item) => item.data() as StandardBranchTask));
          markLoaded();
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'standard_tasks');
        }
      );
      return () => {
        unsubscribeUsers();
        unsubscribeLogs();
        unsubscribeAttendance();
        unsubscribeJurisdictions();
        unsubscribeComplaintLogs();
        unsubscribeStandardTasks();
      };
    }

    if (!profile) return;

    setAllUsers([]);
    setAllLogs([]);
    setAllAttendanceLogs([]);
    setAllJurisdictions([]);
    setAllComplaintLogs([]);

    if (profile.role === 'employee') {
      const tplQuery = query(
        collection(db, 'task_templates'),
        where('userId', '==', profile.uid)
      );
      const unsubTemplates = onSnapshot(
        tplQuery,
        (snap) => {
          setTemplates(snap.docs.map((d) => d.data() as TaskTemplate));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'task_templates');
        }
      );

      const logsQuery = query(
        collection(db, 'work_logs'),
        where('userId', '==', profile.uid)
      );
      const unsubLogs = onSnapshot(
        logsQuery,
        (snap) => {
          setEmployeeLogs(snap.docs.map((d) => d.data() as WorkLog));
          setDataLoading(false);
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'work_logs');
        }
      );

      const jurQuery = query(
        collection(db, 'complaint_jurisdictions'),
        where('userId', '==', profile.uid)
      );
      const unsubJur = onSnapshot(
        jurQuery,
        (snap) => {
          setEmployeeJurisdictions(
            snap.docs
              .map((d) => d.data() as ComplaintJurisdiction)
              .sort((a, b) => a.jurisdictionName.localeCompare(b.jurisdictionName))
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'complaint_jurisdictions');
        }
      );

      const cmpQuery = query(
        collection(db, 'complaint_daily_logs'),
        where('userId', '==', profile.uid)
      );
      const unsubCmp = onSnapshot(
        cmpQuery,
        (snap) => {
          setEmployeeComplaintLogs(
            snap.docs.map((d) => d.data() as ComplaintDailyLog)
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'complaint_daily_logs');
        }
      );

      const attQuery = query(
        collection(db, 'attendance_logs'),
        where('userId', '==', profile.uid)
      );
      const unsubAtt = onSnapshot(
        attQuery,
        (snap) => {
          setEmployeeAttendanceLogs(snap.docs.map((d) => d.data() as AttendanceLog));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'attendance_logs');
        }
      );

      const stdTaskQuery = query(
        collection(db, 'standard_tasks'),
        where('department', 'in', [profile.department, ALL_BRANCHES_SCOPE])
      );
      const unsubStdTasks = onSnapshot(
        stdTaskQuery,
        (snap) => {
          setStandardTasks(snap.docs.map((d) => d.data() as StandardBranchTask));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'standard_tasks');
        }
      );

      return () => {
        unsubTemplates();
        unsubLogs();
        unsubJur();
        unsubCmp();
        unsubAtt();
        unsubStdTasks();
      };
    } else {
      // Supervisor listeners (strictly scoped by supervisorId & department)
      const subQuery = query(
        collection(db, 'users'),
        where('supervisorId', '==', profile.uid)
      );
      const unsubSubs = onSnapshot(
        subQuery,
        (snap) => {
          setSubordinates(
            snap.docs
              .map((d) => d.data() as UserProfile)
              .sort((a, b) => a.name.localeCompare(b.name))
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'users');
        }
      );

      const teamLogsQuery = query(
        collection(db, 'work_logs'),
        where('supervisorId', '==', profile.uid)
      );
      const unsubTeamLogs = onSnapshot(
        teamLogsQuery,
        (snap) => {
          setTeamLogs(snap.docs.map((d) => d.data() as WorkLog));
          setDataLoading(false);
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'work_logs');
        }
      );

      const teamAttQuery = query(
        collection(db, 'attendance_logs'),
        where('supervisorId', '==', profile.uid)
      );
      const unsubTeamAtt = onSnapshot(
        teamAttQuery,
        (snap) => {
          setTeamAttendanceLogs(snap.docs.map((d) => d.data() as AttendanceLog));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'attendance_logs');
        }
      );

      const teamJurQuery = query(
        collection(db, 'complaint_jurisdictions'),
        where('supervisorId', '==', profile.uid)
      );
      const unsubTeamJur = onSnapshot(
        teamJurQuery,
        (snap) => {
          setTeamJurisdictions(
            snap.docs.map((d) => d.data() as ComplaintJurisdiction)
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'complaint_jurisdictions');
        }
      );

      const teamCmpQuery = query(
        collection(db, 'complaint_daily_logs'),
        where('supervisorId', '==', profile.uid)
      );
      const unsubTeamCmp = onSnapshot(
        teamCmpQuery,
        (snap) => {
          setTeamComplaintLogs(
            snap.docs.map((d) => d.data() as ComplaintDailyLog)
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'complaint_daily_logs');
        }
      );

      const supStdTaskQuery = query(
        collection(db, 'standard_tasks'),
        where('department', 'in', [profile.department, ALL_BRANCHES_SCOPE])
      );
      const unsubSupStdTasks = onSnapshot(
        supStdTaskQuery,
        (snap) => {
          setStandardTasks(snap.docs.map((d) => d.data() as StandardBranchTask));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'standard_tasks');
        }
      );

      return () => {
        unsubSubs();
        unsubTeamLogs();
        unsubTeamAtt();
        unsubTeamJur();
        unsubTeamCmp();
        unsubSupStdTasks();
      };
    }
  }, [firebaseUser, profile, isAdmin, adminFilterMonth]);

  if (authLoading || (firebaseUser && (profileLoading || adminLoading))) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {/* top nav skeleton */}
        <div className="h-1 bg-[#1e3a8a]" />
        <div className="hidden lg:flex h-16 bg-[#1e3a8a] px-6 items-center gap-4">
          <div className="w-9 h-9 rounded-full bg-white/20 animate-pulse" />
          <div className="h-4 w-40 bg-white/20 rounded animate-pulse" />
        </div>
        <div className="flex flex-1">
          <div className="hidden lg:block w-68 bg-[#1e3a8a] p-4 space-y-2">
            {[1,2,3,4].map(n => (
              <div key={n} className="h-9 rounded-lg bg-white/10 animate-pulse" />
            ))}
          </div>
          <div className="flex-1 p-6 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[1,2,3,4].map(n => (
                <div key={n} className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="h-3 w-20 bg-slate-100 rounded animate-pulse" />
                  <div className="h-6 w-16 bg-slate-100 rounded animate-pulse" />
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-slate-200 p-5">
              <div className="h-48 bg-slate-100 rounded animate-pulse" />
            </div>
            <div className="text-center pt-4">
              <p className="text-xs text-slate-400 animate-pulse">प्रणाली लोड हुँदैछ...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginScreen />;
  }

  if (!profile && !isAdmin) {
    return (
      <>
        {adminError && (
          <div
            role="alert"
            className="mx-auto mt-4 max-w-3xl rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"
          >
            {adminError}
          </div>
        )}
        <OnboardingForm />
      </>
    );
  }

  const workspaceProfile: UserProfile = profile ?? {
    uid: firebaseUser.uid,
    name: firebaseUser.displayName || firebaseUser.email || 'प्रशासक',
    designation: 'प्रशासक',
    role: 'employee',
    supervisorId: '',
    department: 'प्रशासन',
  };

  return (
    <AppShell
      profile={workspaceProfile}
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      onSignOut={signOut}
      isAdmin={isAdmin}
      unreadCount={unreadCount}
      onBellClick={() => setNotifPanelOpen((p) => !p)}
    >
      {notifPanelOpen && (
        <NotificationPanel
          notifications={notifications}
          onClose={() => setNotifPanelOpen(false)}
          onMarkAllRead={() =>
            markAllNotificationsRead(firebaseUser.uid, notifications)
          }
          onMarkRead={markNotificationRead}
          onNavigate={handleSelectTab}
        />
      )}
      {adminError && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"
        >
          {adminError}
        </div>
      )}
      {isAdmin ? (
        <AdminDashboard
          users={allUsers}
          logs={allLogs}
          attendanceLogs={allAttendanceLogs}
          jurisdictions={allJurisdictions}
          complaintLogs={allComplaintLogs}
          standardTasks={standardTasks}
          branchSupervisorIds={branchSupervisorIds}
          loading={dataLoading}
          adminUid={firebaseUser.uid}
          filterMonth={adminFilterMonth}
          onFilterMonthChange={setAdminFilterMonth}
        />
      ) : activeTab === 'profile' ? (
        <ProfileSettingsView />
      ) : workspaceProfile.role === 'supervisor' ? (
        <SupervisorDashboard
          supervisor={workspaceProfile}
          subordinates={subordinates}
          teamLogs={teamLogs}
          teamAttendanceLogs={teamAttendanceLogs}
          teamJurisdictions={teamJurisdictions}
          teamComplaintLogs={teamComplaintLogs}
          standardTasks={standardTasks}
          loading={dataLoading}
          mode={
            activeTab === 'sup-reviews'
              ? 'reviews'
              : activeTab === 'sup-templates'
                ? 'templates'
                : 'overview'
          }
        />
      ) : activeTab === 'emp-templates' ? (
        <TaskTemplatesView
          userId={workspaceProfile.uid}
          department={workspaceProfile.department}
          templates={templates}
          standardTasks={standardTasks}
          loading={dataLoading}
        />
      ) : activeTab === 'emp-complaints' ? (
        <ComplaintsView
          profile={workspaceProfile}
          jurisdictions={employeeJurisdictions}
          dailyLogs={employeeComplaintLogs}
          loading={dataLoading}
          onGoToWorkLogs={() => handleSelectTab('emp-logs')}
        />
      ) : activeTab === 'emp-logs' ? (
        <WorkLogView
          profile={workspaceProfile}
          templates={templates}
          standardTasks={standardTasks}
          jurisdictions={employeeJurisdictions}
          logs={employeeLogs}
          complaintLogs={employeeComplaintLogs}
          attendanceLogs={employeeAttendanceLogs}
          loading={dataLoading}
          onNavigateToTemplates={() => handleSelectTab('emp-templates')}
          onNavigateToComplaints={() => handleSelectTab('emp-complaints')}
        />
      ) : (
        <EmployeeDashboard
          profile={workspaceProfile}
          supervisors={supervisors}
          logs={employeeLogs}
          attendanceLogs={employeeAttendanceLogs}
          jurisdictions={employeeJurisdictions}
          complaintLogs={employeeComplaintLogs}
          loading={dataLoading}
          onGoToLogs={() => handleSelectTab('emp-logs')}
          onGoToComplaints={() => handleSelectTab('emp-complaints')}
        />
      )}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <HashRouter>
        <AuthProvider>
          <PwaUpdateBanner />
          <AuthenticatedWorkspace />
        </AuthProvider>
      </HashRouter>
    </ErrorBoundary>
  );
}
