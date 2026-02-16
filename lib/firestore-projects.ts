import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc } from 'firebase/firestore';
import type { MixerProject, ProjectListItem } from '@/types/mixer';
import { db, firebaseReady } from '@/lib/firebase';

const PROJECTS_COLLECTION = 'projects';

export const assertFirebase = () => {
  if (!firebaseReady || !db) {
    throw new Error('Firebase config is missing. Add NEXT_PUBLIC_FIREBASE_* variables in .env.local.');
  }
};

export const listProjects = async (): Promise<ProjectListItem[]> => {
  assertFirebase();
  const q = query(collection(db!, PROJECTS_COLLECTION), orderBy('updatedAt', 'desc'), limit(20));
  const snap = await getDocs(q);
  return snap.docs.map((item) => {
    const data = item.data() as MixerProject;
    return {
      id: item.id,
      name: data.name,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt
    };
  });
};

export const getProject = async (id: string): Promise<MixerProject | null> => {
  assertFirebase();
  const snap = await getDoc(doc(db!, PROJECTS_COLLECTION, id));
  if (!snap.exists()) return null;
  return snap.data() as MixerProject;
};

export const createProject = async (project: MixerProject): Promise<void> => {
  assertFirebase();
  await setDoc(doc(db!, PROJECTS_COLLECTION, project.id), project);
};

export const updateProject = async (project: MixerProject): Promise<void> => {
  assertFirebase();
  await updateDoc(doc(db!, PROJECTS_COLLECTION, project.id), {
    ...project,
    updatedAt: Date.now()
  });
};
