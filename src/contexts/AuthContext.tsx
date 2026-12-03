import React, { createContext, useContext, useEffect, useState } from 'react';
import { FirebaseError } from 'firebase/app';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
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
  BranchSupervisorAssignment,
  SCHEMA_LIMITS,
  SupervisorDirectoryEntry,
  UserProfile,
  NVC_DEPARTMENTS,
  sanitizeString,
} from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  supervisors: SupervisorDirectoryEntry[];
  branchSupervisorIds: Record<string, string>;
  branchAssignmentsLoading: boolean;
  authLoading: boolean;
  adminLoading: boolean;
  isAdmin: boolean;
  adminError: string | null;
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
  const [branchAssignmentsLoading, setBranchAssignmentsLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [adminLoading, setAdminLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthLoading(false);
      setAdminLoading(Boolean(user));
      setAdminError(null);
      if (!user) {
        setProfile(null);
        setSupervisors([]);
        setIsAdmin(false);
        setProfileLoading(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUser) {
      setIsAdmin(false);
      setAdminLoading(false);
      setAdminError(null);
      return;
    }

    setAdminError(null);
    if (
      firebaseUser.emailVerified &&
      firebaseUser.email === 'nvcdiary@gmail.com'
    ) {
      setIsAdmin(true);
      setAdminLoading(false);
      return;
    }

    setAdminLoading(true);
    const unsubscribe = onSnapshot(
      doc(db, 'admins', firebaseUser.uid),
      (snapshot) => {
        setIsAdmin(firebaseUser.emailVerified && snapshot.exists());
        setAdminLoading(false);
        setAdminError(null);
      },
      (error) => {
        setIsAdmin(false);
        setAdminLoading(false);
        if (error instanceof FirebaseError && error.code === 'permission-denied') {
          setAdminError(
            'प्रशासक सदस्यता जाँच गर्न Firestore बाट अनुमति आएन। Firebase Console मा हालको firestore.rules प्रकाशित गर्नुहोस् र थप Admin का लागि admins/{UID} कागजात राखिएको सुनिश्चित गर्नुहोस्।'
          );
          console.warn('Admin membership check denied; publish the current Firestore rules.');
          return;
        }
        handleFirestoreError(error, OperationType.GET, `admins/${firebaseUser.uid}`);
      }
    );

    return () => unsubscribe();
  }, [firebaseUser]);

  // Listen to current user's profile and supervisors directory when authenticated
  useEffect(() => {
    if (!firebaseUser) {
      setSupervisors([]);
      setBranchSupervisorIds({});
      setBranchAssignmentsLoading(false);
      return;
    }

    setBranchAssignmentsLoading(true);

    setProfileLoading(true);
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

    const unsubBranchAssignments = onSnapshot(
      collection(db, 'branch_supervisors'),
      (snap) => {
        const assignments: Record<string, string> = {};
        snap.docs.forEach((branchDoc) => {
          const assignment = branchDoc.data() as BranchSupervisorAssignment;
          assignments[assignment.department] = assignment.supervisorId;
        });
        setBranchSupervisorIds(assignments);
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
      unsubBranchAssignments();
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
    if (!NVC_DEPARTMENTS.some((department) => department === input.department)) {
      throw new Error('कृपया सूचीबाट मान्य शाखा छान्नुहोस्।');
    }

    const supervisorId = branchSupervisorIds[input.department];
    if (!supervisorId) {
      throw new Error('यस शाखाको सुपरीवेक्षक Admin बाट तोकिएको छैन। कृपया प्रशासनलाई सम्पर्क गर्नुहोस्।');
    }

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
    const cleanSupervisorId = sanitizeString(supervisorId, SCHEMA_LIMITS.ID_MAX_LEN);

    const batch = writeBatch(db);
    const userRef = doc(db, 'users', uid);

    batch.set(userRef, {
      uid,
      name: cleanName,
      designation: cleanDesignation,
      role: 'employee',
      supervisorId: cleanSupervisorId,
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
        authLoading,
        adminLoading,
        isAdmin,
        adminError,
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
