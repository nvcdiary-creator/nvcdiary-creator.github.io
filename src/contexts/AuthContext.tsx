import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  SCHEMA_LIMITS,
  SupervisorDirectoryEntry,
  UserProfile,
  sanitizeString,
} from '../types';

const CONFIGURED_ADMIN_EMAIL = 'nvcdiary@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  supervisors: SupervisorDirectoryEntry[];
  branchSupervisorIds: Record<string, string>;
  branchAssignmentsLoading: boolean;
  isAdmin: boolean;
  adminLoading: boolean;
  adminError: string | null;
  authLoading: boolean;
  profileLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  createInitialProfile: (input: {
    name: string;
    designation: string;
    department: string;
  }) => Promise<void>;
  updateUserProfile: (input: {
    name: string;
    designation: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [supervisors, setSupervisors] = useState<SupervisorDirectoryEntry[]>([]);
  const [branchSupervisorIds, setBranchSupervisorIds] = useState<Record<string, string>>({});
  const [branchAssignmentsLoading, setBranchAssignmentsLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthLoading(false);
      if (!user) {
        setProfile(null);
        setSupervisors([]);
        setBranchSupervisorIds({});
        setIsAdmin(false);
        setAdminError(null);
        setAdminLoading(false);
        setBranchAssignmentsLoading(false);
        setProfileLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Verify admin membership (configured email or /admins/{uid})
  useEffect(() => {
    if (!firebaseUser) return;

    let cancelled = false;
    setAdminError(null);

    if (
      firebaseUser.email?.toLowerCase() === CONFIGURED_ADMIN_EMAIL &&
      firebaseUser.emailVerified
    ) {
      setIsAdmin(true);
      setAdminLoading(false);
      return;
    }

    setAdminLoading(true);
    getDoc(doc(db, 'admins', firebaseUser.uid))
      .then((snap) => {
        if (!cancelled) {
          setIsAdmin(snap.exists() && firebaseUser.emailVerified);
          setAdminLoading(false);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setIsAdmin(false);
          setAdminLoading(false);
          setAdminError(
            error instanceof Error
              ? `प्रशासक पहिचान जाँच गर्न सकिएन: ${error.message}`
              : 'प्रशासक पहिचान जाँच गर्न सकिएन।'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  // Listen to current user's profile, supervisors directory, and branch_supervisors when authenticated
  useEffect(() => {
    if (!firebaseUser) return;

    setProfileLoading(true);
    setBranchAssignmentsLoading(true);
    const userDocPath = `users/${firebaseUser.uid}`;

    const unsubProfile = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else {
          setProfile(null);
        }
        setProfileLoading(false);
      },
      (error) => {
        setProfileLoading(false);
        handleFirestoreError(error, OperationType.GET, userDocPath);
      }
    );

    const unsubSupervisors = onSnapshot(
      collection(db, 'supervisors_directory'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SupervisorDirectoryEntry)
          .sort((a, b) => a.name.localeCompare(b.name));
        setSupervisors(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'supervisors_directory');
      }
    );

    const unsubBranchSupervisors = onSnapshot(
      collection(db, 'branch_supervisors'),
      (snap) => {
        const map: Record<string, string> = {};
        for (const d of snap.docs) {
          const data = d.data() as { department?: string; supervisorId?: string };
          const key = data.department || d.id;
          if (key && data.supervisorId) {
            map[key] = data.supervisorId;
          }
        }
        setBranchSupervisorIds(map);
        setBranchAssignmentsLoading(false);
      },
      (error) => {
        setBranchAssignmentsLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'branch_supervisors');
      }
    );

    return () => {
      unsubProfile();
      unsubSupervisors();
      unsubBranchSupervisors();
    };
  }, [firebaseUser]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Google लग-इन प्रक्रियामा त्रुटि देखियो।';
      setAuthError(msg);
    }
  };

  const signOut = async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  };

  const createInitialProfile = async (input: {
    name: string;
    designation: string;
    department: string;
  }) => {
    if (!firebaseUser) throw new Error('प्रयोगकर्ता प्रमाणित छैन।');

    const uid = firebaseUser.uid;
    const cleanName = sanitizeString(input.name, SCHEMA_LIMITS.NAME_MAX_LEN);
    const cleanDesignation = sanitizeString(
      input.designation,
      SCHEMA_LIMITS.DESIGNATION_MAX_LEN
    );
    const cleanDepartment = sanitizeString(
      input.department,
      SCHEMA_LIMITS.DEPARTMENT_MAX_LEN
    );
    const mappedSupervisorId = sanitizeString(
      branchSupervisorIds[cleanDepartment] || '',
      SCHEMA_LIMITS.ID_MAX_LEN
    );

    if (!mappedSupervisorId) {
      throw new Error('यस शाखाको सुपरीवेक्षक Admin बाट तोकिएको छैन। कृपया प्रशासनलाई सम्पर्क गर्नुहोस्।');
    }

    const batch = writeBatch(db);
    const userRef = doc(db, 'users', uid);

    batch.set(userRef, {
      uid,
      name: cleanName,
      designation: cleanDesignation,
      role: 'employee',
      supervisorId: mappedSupervisorId,
      department: cleanDepartment,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
    }
  };

  const updateUserProfile = async (input: {
    name: string;
    designation: string;
  }) => {
    if (!firebaseUser || !profile) throw new Error('प्रोफाइल उपलब्ध छैन।');

    const uid = firebaseUser.uid;
    const cleanName = sanitizeString(input.name, SCHEMA_LIMITS.NAME_MAX_LEN);
    const cleanDesignation = sanitizeString(
      input.designation,
      SCHEMA_LIMITS.DESIGNATION_MAX_LEN
    );

    const batch = writeBatch(db);
    const userRef = doc(db, 'users', uid);

    batch.update(userRef, {
      name: cleanName,
      designation: cleanDesignation,
      updatedAt: serverTimestamp(),
    });

    if (profile.role === 'supervisor') {
      const supRef = doc(db, 'supervisors_directory', uid);
      batch.update(supRef, {
        name: cleanName,
        designation: cleanDesignation,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        supervisors,
        branchSupervisorIds,
        branchAssignmentsLoading,
        isAdmin,
        adminLoading,
        adminError,
        authLoading,
        profileLoading,
        authError,
        signInWithGoogle,
        signOut,
        createInitialProfile,
        updateUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
