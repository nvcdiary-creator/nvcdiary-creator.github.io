import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { AppShell, NavTab } from './components/AppShell';
import { AdminDashboard } from './components/AdminDashboard';
import { ComplaintsView } from './components/ComplaintsView';
import { EmployeeDashboard } from './components/EmployeeDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OnboardingForm } from './components/OnboardingForm';
import { ProfileSettingsView } from './components/ProfileSettingsView';
import { SupervisorDashboard } from './components/SupervisorDashboard';
import { TaskTemplatesView } from './components/TaskTemplatesView';
import { WorkLogView } from './components/WorkLogView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from './firebase';
import {
  ALL_BRANCHES_SCOPE,
  AttendanceLog,
  ComplaintDailyLog,
  ComplaintJurisdiction,
  StandardBranchTask,
  TaskTemplate,
  UserProfile,
  WorkLog,
} from './types';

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

  const [activeTab, setActiveTab] = useState<NavTab>('emp-dashboard');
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

  // Sync the default landing tab when the user's access level is known.
  useEffect(() => {
    if (isAdmin) {
      setActiveTab('admin-overview');
      return;
    }
    if (!profile) return;
    setActiveTab((prev) => {
      if (profile.role === 'supervisor' && prev.startsWith('emp-')) {
        return 'sup-overview';
      }
      if (profile.role === 'employee' && prev.startsWith('sup-')) {
        return 'emp-dashboard';
      }
      if (prev === 'admin-overview') {
        return profile.role === 'supervisor' ? 'sup-overview' : 'emp-dashboard';
      }
      return prev;
    });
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
      const unsubscribeLogs = onSnapshot(
        collection(db, 'work_logs'),
        (snap) => {
          setAllLogs(snap.docs.map((item) => item.data() as WorkLog));
          markLoaded();
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'work_logs');
        }
      );
      const unsubscribeAttendance = onSnapshot(
        collection(db, 'attendance_logs'),
        (snap) => {
          setAllAttendanceLogs(snap.docs.map((item) => item.data() as AttendanceLog));
          markLoaded();
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'attendance_logs');
        }
      );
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
      const unsubscribeComplaintLogs = onSnapshot(
        collection(db, 'complaint_daily_logs'),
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
  }, [firebaseUser, profile, isAdmin]);

  if (authLoading || (firebaseUser && (profileLoading || adminLoading))) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#1e3a8a] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">प्रणाली लोड हुँदैछ...</p>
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
      onSelectTab={setActiveTab}
      onSignOut={signOut}
      isAdmin={isAdmin}
    >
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
          onGoToWorkLogs={() => setActiveTab('emp-logs')}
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
          onNavigateToTemplates={() => setActiveTab('emp-templates')}
          onNavigateToComplaints={() => setActiveTab('emp-complaints')}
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
          onGoToLogs={() => setActiveTab('emp-logs')}
          onGoToComplaints={() => setActiveTab('emp-complaints')}
        />
      )}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AuthenticatedWorkspace />
        <OfflineIndicator />
      </AuthProvider>
    </ErrorBoundary>
  );
}
