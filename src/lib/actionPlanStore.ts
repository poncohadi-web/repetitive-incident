import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { IncidentRow } from '../data/incidents';
import { OperationType, db, handleFirestoreError } from './firebase';

export const SOLUTION_CATEGORIES = ['Ultimate', 'Workaround', 'Belum tercatat'] as const;
export const PO_STATUSES = ['Need PO', 'No Need PO', 'Belum tercatat'] as const;
export const WORKFLOW_STATUSES = ['Open', 'Closed', 'Belum tercatat'] as const;

export type SolutionCategory = (typeof SOLUTION_CATEGORIES)[number];
export type PoStatus = (typeof PO_STATUSES)[number];
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

export interface SavedActionUpdate {
  ownerId: string;
  rowKey: string;
  area: string;
  regional: string;
  segment: string;
  inc: number;
  action: string;
  category: SolutionCategory;
  po: PoStatus;
  actionStatus: WorkflowStatus;
  problem: WorkflowStatus;
  note: string;
  updatedAtIso?: string;
}

export interface ActionUpdatePayload {
  action: string;
  category: SolutionCategory;
  po: PoStatus;
  actionStatus: WorkflowStatus;
  problem: WorkflowStatus;
  note: string;
}

function sanitizeCategory(val: string): SolutionCategory {
  return (SOLUTION_CATEGORIES as readonly string[]).includes(val)
    ? (val as SolutionCategory)
    : 'Belum tercatat';
}

function sanitizePo(val: string): PoStatus {
  return (PO_STATUSES as readonly string[]).includes(val) ? (val as PoStatus) : 'Belum tercatat';
}

function sanitizeStatus(val: string): WorkflowStatus {
  return (WORKFLOW_STATUSES as readonly string[]).includes(val)
    ? (val as WorkflowStatus)
    : 'Belum tercatat';
}

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function validateActionUpdateInput(
  row: IncidentRow,
  input: ActionUpdatePayload
): ActionUpdatePayload {
  const action = clampString(input.action, 500);
  const note = clampString(input.note, 300);

  if (row.area.trim().length < 1 || row.area.trim().length > 60) {
    throw new Error('Data Area melebihi batas panjang yang diizinkan.');
  }
  if (row.regional.trim().length < 1 || row.regional.trim().length > 80) {
    throw new Error('Data Regional melebihi batas panjang yang diizinkan.');
  }
  if (row.segment.trim().length < 1 || row.segment.trim().length > 240) {
    throw new Error('Data Segmen melebihi batas panjang yang diizinkan.');
  }
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(row.rowKey)) {
    throw new Error('ID baris incident tidak valid.');
  }

  return {
    action,
    category: sanitizeCategory(input.category),
    po: sanitizePo(input.po),
    actionStatus: sanitizeStatus(input.actionStatus),
    problem: sanitizeStatus(input.problem),
    note,
  };
}

export async function fetchUserActionUpdates(
  uid: string
): Promise<Record<string, SavedActionUpdate>> {
  const path = `users/${uid}/actionUpdates`;
  try {
    const q = query(collection(db, 'users', uid, 'actionUpdates'), where('ownerId', '==', uid), limit(200));
    const snapshot = await getDocs(q);
    const map: Record<string, SavedActionUpdate> = {};
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const updatedAtRaw = data.updatedAt as { toDate?: () => Date } | undefined;
      map[docSnap.id] = {
        ownerId: String(data.ownerId ?? uid),
        rowKey: String(data.rowKey ?? docSnap.id),
        area: String(data.area ?? ''),
        regional: String(data.regional ?? ''),
        segment: String(data.segment ?? ''),
        inc: Number(data.inc ?? 0),
        action: String(data.action ?? ''),
        category: sanitizeCategory(String(data.category ?? '')),
        po: sanitizePo(String(data.po ?? '')),
        actionStatus: sanitizeStatus(String(data.actionStatus ?? '')),
        problem: sanitizeStatus(String(data.problem ?? '')),
        note: String(data.note ?? ''),
        updatedAtIso: updatedAtRaw?.toDate ? updatedAtRaw.toDate().toISOString() : undefined,
      };
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserActionUpdate(
  uid: string,
  row: IncidentRow,
  input: ActionUpdatePayload
): Promise<SavedActionUpdate> {
  const sanitized = validateActionUpdateInput(row, input);
  const path = `users/${uid}/actionUpdates/${row.rowKey}`;
  const ref = doc(db, 'users', uid, 'actionUpdates', row.rowKey);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        action: sanitized.action,
        category: sanitized.category,
        po: sanitized.po,
        actionStatus: sanitized.actionStatus,
        problem: sanitized.problem,
        note: sanitized.note,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        rowKey: row.rowKey,
        area: row.area.trim().slice(0, 60),
        regional: row.regional.trim().slice(0, 80),
        segment: row.segment.trim().slice(0, 240),
        inc: Math.max(0, Math.min(100000, Number(row.inc) || 0)),
        action: sanitized.action,
        category: sanitized.category,
        po: sanitized.po,
        actionStatus: sanitized.actionStatus,
        problem: sanitized.problem,
        note: sanitized.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }

  return {
    ownerId: uid,
    rowKey: row.rowKey,
    area: row.area.trim().slice(0, 60),
    regional: row.regional.trim().slice(0, 80),
    segment: row.segment.trim().slice(0, 240),
    inc: Math.max(0, Math.min(100000, Number(row.inc) || 0)),
    ...sanitized,
    updatedAtIso: new Date().toISOString(),
  };
}

export async function deleteUserActionUpdate(uid: string, rowKey: string): Promise<void> {
  const path = `users/${uid}/actionUpdates/${rowKey}`;
  const ref = doc(db, 'users', uid, 'actionUpdates', rowKey);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
