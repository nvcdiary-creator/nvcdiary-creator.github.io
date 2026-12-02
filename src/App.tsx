import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { AppShell, NavTab } from './components/AppShell';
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
import { TaskTemplate, UserProfile, WorkLog } from './types';

const AuthenticatedWorkspace: React.FC = () => {
  const { firebaseUser, profile, authLoading, profileLoading, signOut } = useAuth();

  const [activeTab, setActiveTab] = useState<NavTab>('emp-dashboard');
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [employeeLogs, setEmployeeLogs] = useState<WorkLog[]>([]);
  const [subordinates, setSubordinates] = useState<UserProfile[]>([]);
  const [teamLogs, setTeamLogs] = useState<WorkLog[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  // Sync default landing tab when role is known
  useEffect(() => {
    if (!profile) return;
    setActiveTab((prev) => {
      if (profile.role === 'supervisor' && prev.startsWith('emp-')) {
        return 'sup-overview';
      }
      if (profile.role === 'employee' && prev.startsWith('sup-')) {
        return 'emp-dashboard';
      }
      return prev;
    });
  }, [profile]);

  // Attach role-specific Firestore listeners ONLY when authenticated & profile exists
  useEffect(() => {
    if (!firebaseUser || !profile) {
      setTemplates([]);
      setEmployeeLogs([]);
      setSubordinates([]);
      setTeamLogs([]);
      return;
    }

    setDataLoading(true);

    if (profile.role === 'employee') {
      const tplQuery = query(
        collection(db, 'task_templates'),
        where('userId', '==', profile.uid)
      );
      const unsubTemplates = onSnapshot(
        tplQuery,
        (snap) => {
          const list = snap.docs.map((d) => d.data() as TaskTemplate);
          setTemplates(list);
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
          const list = snap.docs.map((d) => d.data() as WorkLog);
          setEmployeeLogs(list);
          setDataLoading(false);
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'work_logs');
        }
      );

      return () => {
        unsubTemplates();
        unsubLogs();
      };
    } else {
      // Supervisor listeners (strictly scoped by supervisorId)
      const subQuery = query(
        collection(db, 'users'),
        where('supervisorId', '==', profile.uid)
      );
      const unsubSubs = onSnapshot(
        subQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as UserProfile)
            .sort((a, b) => a.name.localeCompare(b.name));
          setSubordinates(list);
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
          const list = snap.docs.map((d) => d.data() as WorkLog);
          setTeamLogs(list);
          setDataLoading(false);
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'work_logs');
        }
      );

      return () => {
        unsubSubs();
        unsubTeamLogs();
      };
    }
  }, [firebaseUser, profile]);

  if (authLoading || (firebaseUser && profileLoading)) {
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

  if (!profile) {
    return <OnboardingForm />;
  }

  return (
    <AppShell
      profile={profile}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onSignOut={signOut}
    >
      {activeTab === 'profile' ? (
        <ProfileSettingsView />
      ) : profile.role === 'supervisor' ? (
        <SupervisorDashboard
          supervisor={profile}
          subordinates={subordinates}
          teamLogs={teamLogs}
          loading={dataLoading}
          mode={activeTab === 'sup-reviews' ? 'reviews' : 'overview'}
        />
      ) : activeTab === 'emp-templates' ? (
        <TaskTemplatesView
          userId={profile.uid}
          templates={templates}
          loading={dataLoading}
        />
      ) : activeTab === 'emp-logs' ? (
        <WorkLogView
          profile={profile}
          templates={templates}
          logs={employeeLogs}
          loading={dataLoading}
          onNavigateToTemplates={() => setActiveTab('emp-templates')}
        />
      ) : (
        <EmployeeDashboard
          logs={employeeLogs}
          loading={dataLoading}
          onGoToLogs={() => setActiveTab('emp-logs')}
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
      </AuthProvider>
    </ErrorBoundary>
  );
}
