import { User } from 'firebase/auth';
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
  writeBatch,
} from 'firebase/firestore';
import {
  Bill,
  BillSource,
  BillStatus,
  FIELD_LIMITS,
  Invitation,
  UserProfile,
  UserRole,
  VisitLog,
  VisitMethod,
  VisitOutcome,
  Workspace,
  WorkspaceMember,
  clampAmount,
  clampStr,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { makeSafeId } from './format';
import { ParsedBillRow } from './sheets';

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const email = (user.email || '').toLowerCase();
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: Record<string, unknown> = {
      uid: user.uid,
      email: clampStr(email, FIELD_LIMITS.email),
      displayName: clampStr(user.displayName || email.split('@')[0] || 'Pengguna', FIELD_LIMITS.displayName),
      activeWorkspaceId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return {
      uid: user.uid,
      email: String(profile.email),
      displayName: String(profile.displayName),
      activeWorkspaceId: '',
      createdAt: null,
      updatedAt: null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setActiveWorkspace(uid: string, workspaceId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeWorkspaceId: clampStr(workspaceId, FIELD_LIMITS.id),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchPendingInvitationsForUser(email: string): Promise<Invitation[]> {
  const cleanEmail = email.toLowerCase().trim();
  if (!cleanEmail) return [];
  const path = 'invitations';
  try {
    const q = query(
      collection(db, path),
      where('email', '==', cleanEmail),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Invitation, 'id'>) }))
      .filter((inv) => inv.status === 'pending');
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchOwnedWorkspaces(uid: string): Promise<Workspace[]> {
  const path = 'workspaces';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Workspace, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchWorkspaceById(workspaceId: string): Promise<Workspace | null> {
  const path = `workspaces/${workspaceId}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', workspaceId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Workspace, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchMemberRecord(
  workspaceId: string,
  uid: string
): Promise<WorkspaceMember | null> {
  const path = `workspaces/${workspaceId}/members/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', workspaceId, 'members', uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<WorkspaceMember, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createWorkspaceForOwner(
  user: User,
  name: string
): Promise<{ workspace: Workspace; member: WorkspaceMember }> {
  const workspaceId = makeSafeId('ws');
  const email = (user.email || '').toLowerCase();
  const displayName = clampStr(user.displayName || email.split('@')[0] || 'Atasan', FIELD_LIMITS.displayName);
  const wsName = clampStr(name || 'Tim Collection Lapangan', FIELD_LIMITS.workspaceName);

  const wsRef = doc(db, 'workspaces', workspaceId);
  const memberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);
  const userRef = doc(db, 'users', user.uid);

  const wsPayload = {
    name: wsName,
    ownerId: user.uid,
    ownerEmail: clampStr(email, FIELD_LIMITS.email),
    spreadsheetId: '',
    spreadsheetTitle: '',
    sheetName: '',
    spreadsheetUrl: '',
    lastSyncedAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const memberPayload = {
    uid: user.uid,
    email: clampStr(email, FIELD_LIMITS.email),
    displayName,
    role: 'atasan' as UserRole,
    area: 'Semua Area',
    phone: '',
    inviteId: '',
    active: true,
    addedByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    // Create workspace first so isWorkspaceOwner rule succeeds when writing owner member doc
    await setDoc(wsRef, wsPayload);
    const batch = writeBatch(db);
    batch.set(memberRef, memberPayload);
    batch.update(userRef, {
      activeWorkspaceId: workspaceId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      workspace: {
        id: workspaceId,
        name: wsName,
        ownerId: user.uid,
        ownerEmail: email,
        spreadsheetId: '',
        spreadsheetTitle: '',
        sheetName: '',
        spreadsheetUrl: '',
        lastSyncedAt: '',
        createdAt: null,
        updatedAt: null,
      },
      member: {
        id: user.uid,
        ...memberPayload,
        createdAt: null,
        updatedAt: null,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`);
  }
}

export async function acceptInvitation(user: User, invite: Invitation): Promise<void> {
  const email = (user.email || '').toLowerCase();
  const displayName = clampStr(
    invite.displayName || user.displayName || email.split('@')[0] || 'Tim Collection',
    FIELD_LIMITS.displayName
  );
  const memberRef = doc(db, 'workspaces', invite.workspaceId, 'members', user.uid);
  const inviteRef = doc(db, 'invitations', invite.id);
  const userRef = doc(db, 'users', user.uid);

  try {
    const batch = writeBatch(db);
    batch.set(memberRef, {
      uid: user.uid,
      email: clampStr(email, FIELD_LIMITS.email),
      displayName,
      role: invite.role,
      area: clampStr(invite.area, FIELD_LIMITS.area),
      phone: clampStr(invite.phone, FIELD_LIMITS.phone),
      inviteId: invite.id,
      active: true,
      addedByUid: invite.invitedByUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(inviteRef, {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      activeWorkspaceId: invite.workspaceId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `invitations/${invite.id}`);
  }
}

export async function updateWorkspaceSheetConfig(
  workspaceId: string,
  config: {
    name?: string;
    spreadsheetId: string;
    spreadsheetTitle: string;
    sheetName: string;
    spreadsheetUrl: string;
    lastSyncedAt: string;
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  try {
    const payload: Record<string, unknown> = {
      spreadsheetId: clampStr(config.spreadsheetId, FIELD_LIMITS.spreadsheetId),
      spreadsheetTitle: clampStr(config.spreadsheetTitle, FIELD_LIMITS.spreadsheetTitle),
      sheetName: clampStr(config.sheetName, FIELD_LIMITS.sheetName),
      spreadsheetUrl: clampStr(config.spreadsheetUrl, FIELD_LIMITS.spreadsheetUrl),
      lastSyncedAt: clampStr(config.lastSyncedAt, FIELD_LIMITS.lastSyncedAt),
      updatedAt: serverTimestamp(),
    };
    if (config.name !== undefined) {
      payload.name = clampStr(config.name, FIELD_LIMITS.workspaceName);
    }
    await updateDoc(doc(db, 'workspaces', workspaceId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  const path = `workspaces/${workspaceId}/members`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceMember, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchWorkspaceInvitations(
  workspaceId: string,
  supervisorUid: string
): Promise<Invitation[]> {
  const path = 'invitations';
  try {
    const q = query(
      collection(db, path),
      where('invitedByUid', '==', supervisorUid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Invitation, 'id'>) }))
      .filter((inv) => inv.workspaceId === workspaceId && inv.status !== 'accepted');
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createInvitation(
  workspace: Workspace,
  inviter: User,
  input: {
    email: string;
    displayName: string;
    role: UserRole;
    area: string;
    phone: string;
  }
): Promise<Invitation> {
  const id = makeSafeId('inv');
  const email = clampStr(input.email.toLowerCase(), FIELD_LIMITS.email);
  const payload = {
    workspaceId: workspace.id,
    workspaceName: clampStr(workspace.name, FIELD_LIMITS.workspaceName),
    email,
    displayName: clampStr(input.displayName || email.split('@')[0], FIELD_LIMITS.displayName),
    role: input.role,
    area: clampStr(input.area, FIELD_LIMITS.area),
    phone: clampStr(input.phone, FIELD_LIMITS.phone),
    status: 'pending' as const,
    invitedByUid: inviter.uid,
    invitedByEmail: clampStr((inviter.email || '').toLowerCase(), FIELD_LIMITS.email),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'invitations', id), payload);
    return { id, ...payload, createdAt: null, updatedAt: null };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invitations/${id}`);
  }
}

export async function deleteInvitation(inviteId: string): Promise<void> {
  const path = `invitations/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'invitations', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function updateMemberStatusOrRole(
  workspaceId: string,
  memberId: string,
  updates: {
    displayName?: string;
    role?: UserRole;
    area?: string;
    phone?: string;
    active?: boolean;
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}/members/${memberId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) payload.displayName = clampStr(updates.displayName, FIELD_LIMITS.displayName);
    if (updates.role !== undefined) payload.role = updates.role;
    if (updates.area !== undefined) payload.area = clampStr(updates.area, FIELD_LIMITS.area);
    if (updates.phone !== undefined) payload.phone = clampStr(updates.phone, FIELD_LIMITS.phone);
    if (updates.active !== undefined) payload.active = updates.active;
    await updateDoc(doc(db, 'workspaces', workspaceId, 'members', memberId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchWorkspaceBills(
  workspaceId: string,
  role: UserRole,
  userEmail: string
): Promise<Bill[]> {
  const path = `workspaces/${workspaceId}/bills`;
  try {
    const q =
      role === 'atasan'
        ? query(collection(db, path), limit(250))
        : query(
            collection(db, path),
            where('assignedToEmail', '==', userEmail.toLowerCase()),
            limit(250)
          );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Bill, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface CreateBillInput {
  invoiceNo: string;
  customerName: string;
  customerPhone: string;
  address: string;
  area: string;
  amountDue: number;
  amountPaid: number;
  dueDate: string;
  status: BillStatus;
  assignedToEmail: string;
  assignedToName: string;
  assignedToUid?: string;
  reminderDate: string;
  reminderTime: string;
  reminderNote: string;
  lastVisitNote?: string;
  rowNumber?: string;
  salesName?: string;
  merchantName?: string;
  salesOrder?: string;
  salesOrderDate?: string;
  deliveryDate?: string;
  totalSales?: number;
  totalInvoice?: number;
  supplier?: string;
  sheetRowIndex?: number;
  source: BillSource;
}

export async function createBill(
  workspaceId: string,
  creatorUid: string,
  input: CreateBillInput
): Promise<string> {
  const billId = makeSafeId('bill');
  const path = `workspaces/${workspaceId}/bills/${billId}`;
  const amountDue = clampAmount(input.amountDue);
  const amountPaid = clampAmount(input.amountPaid);
  let status = input.status;
  if (amountDue > 0 && amountPaid >= amountDue) status = 'paid';

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'bills', billId), {
      workspaceId,
      invoiceNo: clampStr(input.invoiceNo, FIELD_LIMITS.invoiceNo) || billId,
      customerName: clampStr(input.customerName, FIELD_LIMITS.customerName),
      customerPhone: clampStr(input.customerPhone, FIELD_LIMITS.phone),
      address: clampStr(input.address, FIELD_LIMITS.address),
      area: clampStr(input.area, FIELD_LIMITS.area),
      amountDue,
      amountPaid,
      dueDate: clampStr(input.dueDate, FIELD_LIMITS.dueDate),
      status,
      assignedToEmail: clampStr(input.assignedToEmail.toLowerCase(), FIELD_LIMITS.email),
      assignedToName: clampStr(input.assignedToName, FIELD_LIMITS.displayName),
      assignedToUid: clampStr(input.assignedToUid || '', FIELD_LIMITS.id),
      reminderDate: clampStr(input.reminderDate, FIELD_LIMITS.reminderDate),
      reminderTime: clampStr(input.reminderTime, FIELD_LIMITS.reminderTime),
      reminderNote: clampStr(input.reminderNote, FIELD_LIMITS.reminderNote),
      lastVisitNote: clampStr(input.lastVisitNote || '', FIELD_LIMITS.lastVisitNote),
      lastVisitAt: '',
      rowNumber: clampStr(input.rowNumber || '', FIELD_LIMITS.rowNumber),
      salesName: clampStr(input.salesName || '', FIELD_LIMITS.salesName),
      merchantName: clampStr(input.merchantName || '', FIELD_LIMITS.merchantName),
      salesOrder: clampStr(input.salesOrder || '', FIELD_LIMITS.salesOrder),
      salesOrderDate: clampStr(input.salesOrderDate || '', FIELD_LIMITS.salesOrderDate),
      deliveryDate: clampStr(input.deliveryDate || '', FIELD_LIMITS.deliveryDate),
      totalSales: clampAmount(input.totalSales ?? 0),
      totalInvoice: clampAmount(input.totalInvoice ?? 0),
      supplier: clampStr(input.supplier || '', FIELD_LIMITS.supplier),
      sheetRowIndex: Math.max(0, Math.min(FIELD_LIMITS.maxRowIndex, Math.round(input.sheetRowIndex || 0))),
      source: input.source,
      createdByUid: creatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return billId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateBillBySupervisor(
  workspaceId: string,
  billId: string,
  updates: Partial<CreateBillInput>
): Promise<void> {
  const path = `workspaces/${workspaceId}/bills/${billId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.invoiceNo !== undefined) payload.invoiceNo = clampStr(updates.invoiceNo, FIELD_LIMITS.invoiceNo);
    if (updates.customerName !== undefined) payload.customerName = clampStr(updates.customerName, FIELD_LIMITS.customerName);
    if (updates.customerPhone !== undefined) payload.customerPhone = clampStr(updates.customerPhone, FIELD_LIMITS.phone);
    if (updates.address !== undefined) payload.address = clampStr(updates.address, FIELD_LIMITS.address);
    if (updates.area !== undefined) payload.area = clampStr(updates.area, FIELD_LIMITS.area);
    if (updates.amountDue !== undefined) payload.amountDue = clampAmount(updates.amountDue);
    if (updates.amountPaid !== undefined) payload.amountPaid = clampAmount(updates.amountPaid);
    if (updates.dueDate !== undefined) payload.dueDate = clampStr(updates.dueDate, FIELD_LIMITS.dueDate);
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.assignedToEmail !== undefined)
      payload.assignedToEmail = clampStr(updates.assignedToEmail.toLowerCase(), FIELD_LIMITS.email);
    if (updates.assignedToName !== undefined)
      payload.assignedToName = clampStr(updates.assignedToName, FIELD_LIMITS.displayName);
    if (updates.assignedToUid !== undefined)
      payload.assignedToUid = clampStr(updates.assignedToUid, FIELD_LIMITS.id);
    if (updates.reminderDate !== undefined)
      payload.reminderDate = clampStr(updates.reminderDate, FIELD_LIMITS.reminderDate);
    if (updates.reminderTime !== undefined)
      payload.reminderTime = clampStr(updates.reminderTime, FIELD_LIMITS.reminderTime);
    if (updates.reminderNote !== undefined)
      payload.reminderNote = clampStr(updates.reminderNote, FIELD_LIMITS.reminderNote);
    if (updates.lastVisitNote !== undefined)
      payload.lastVisitNote = clampStr(updates.lastVisitNote, FIELD_LIMITS.lastVisitNote);
    if (updates.rowNumber !== undefined)
      payload.rowNumber = clampStr(updates.rowNumber, FIELD_LIMITS.rowNumber);
    if (updates.salesName !== undefined)
      payload.salesName = clampStr(updates.salesName, FIELD_LIMITS.salesName);
    if (updates.merchantName !== undefined)
      payload.merchantName = clampStr(updates.merchantName, FIELD_LIMITS.merchantName);
    if (updates.salesOrder !== undefined)
      payload.salesOrder = clampStr(updates.salesOrder, FIELD_LIMITS.salesOrder);
    if (updates.salesOrderDate !== undefined)
      payload.salesOrderDate = clampStr(updates.salesOrderDate, FIELD_LIMITS.salesOrderDate);
    if (updates.deliveryDate !== undefined)
      payload.deliveryDate = clampStr(updates.deliveryDate, FIELD_LIMITS.deliveryDate);
    if (updates.totalSales !== undefined)
      payload.totalSales = clampAmount(updates.totalSales);
    if (updates.totalInvoice !== undefined)
      payload.totalInvoice = clampAmount(updates.totalInvoice);
    if (updates.supplier !== undefined)
      payload.supplier = clampStr(updates.supplier, FIELD_LIMITS.supplier);
    if (updates.sheetRowIndex !== undefined)
      payload.sheetRowIndex = Math.max(0, Math.min(FIELD_LIMITS.maxRowIndex, Math.round(updates.sheetRowIndex)));
    await updateDoc(doc(db, 'workspaces', workspaceId, 'bills', billId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteBill(workspaceId: string, billId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/bills/${billId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'bills', billId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteBillsBatch(workspaceId: string, billIds: string[]): Promise<number> {
  const uniqueIds = Array.from(new Set(billIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;

  const chunkSize = 400; // Stay safely under Firestore's 500-operation batch limit
  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'bills', id));
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/bills`);
    }
  }
  return uniqueIds.length;
}

export async function recordFieldVisitAndUpdateBill(
  workspaceId: string,
  bill: Bill,
  actor: { uid: string; email: string; displayName: string },
  input: {
    outcome: VisitOutcome;
    visitMethod: VisitMethod;
    amountCollected: number;
    promisedDate: string;
    reminderDate: string;
    reminderTime: string;
    reminderNote: string;
    note: string;
    photoDataUrl?: string;
    photoCapturedAt?: string;
    photoLocation?: string;
    photoAddress?: string;
  }
): Promise<void> {
  const visitId = makeSafeId('vis');
  const billRef = doc(db, 'workspaces', workspaceId, 'bills', bill.id);
  const visitRef = doc(db, 'workspaces', workspaceId, 'visits', visitId);

  const collected = clampAmount(input.amountCollected);
  const newAmountPaid =
    input.outcome === 'paid'
      ? Math.max(bill.amountDue, bill.amountPaid + collected)
      : clampAmount(bill.amountPaid + collected);

  let nextStatus: BillStatus = bill.status;
  if (input.outcome === 'paid' || (bill.amountDue > 0 && newAmountPaid >= bill.amountDue)) {
    nextStatus = 'paid';
  } else if (input.outcome === 'partial') {
    nextStatus = 'partial';
  } else if (input.outcome === 'promised') {
    nextStatus = 'promised';
  } else if (input.outcome === 'refused') {
    nextStatus = 'failed';
  }

  const nowIso = new Date().toISOString();

  try {
    const batch = writeBatch(db);
    batch.update(billRef, {
      status: nextStatus,
      amountPaid: newAmountPaid,
      reminderDate: clampStr(input.reminderDate || input.promisedDate, FIELD_LIMITS.reminderDate),
      reminderTime: clampStr(input.reminderTime, FIELD_LIMITS.reminderTime),
      reminderNote: clampStr(input.reminderNote, FIELD_LIMITS.reminderNote),
      lastVisitNote: clampStr(input.note, FIELD_LIMITS.lastVisitNote),
      lastVisitAt: clampStr(nowIso, FIELD_LIMITS.lastVisitAt),
      updatedAt: serverTimestamp(),
    });
    const rawPhoto = input.photoDataUrl || '';
    const safePhoto =
      rawPhoto.length <= FIELD_LIMITS.photoDataUrl &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(rawPhoto)
        ? rawPhoto
        : '';

    batch.set(visitRef, {
      workspaceId,
      billId: bill.id,
      invoiceNo: clampStr(bill.invoiceNo, FIELD_LIMITS.invoiceNo),
      customerName: clampStr(bill.customerName, FIELD_LIMITS.customerName),
      collectorUid: actor.uid,
      collectorEmail: clampStr(actor.email.toLowerCase(), FIELD_LIMITS.email),
      collectorName: clampStr(actor.displayName, FIELD_LIMITS.displayName),
      outcome: input.outcome,
      visitMethod: input.visitMethod,
      amountCollected: collected,
      promisedDate: clampStr(input.promisedDate, FIELD_LIMITS.dueDate),
      note: clampStr(input.note, FIELD_LIMITS.visitNote),
      photoDataUrl: safePhoto,
      photoCapturedAt: safePhoto ? clampStr(input.photoCapturedAt || '', FIELD_LIMITS.photoCapturedAt) : '',
      photoLocation: safePhoto ? clampStr(input.photoLocation || '', FIELD_LIMITS.photoLocation) : '',
      photoAddress: safePhoto ? clampStr(input.photoAddress || '', FIELD_LIMITS.photoAddress) : '',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/bills/${bill.id}`);
  }
}

export async function importBillsBatch(
  workspaceId: string,
  creatorUid: string,
  rows: ParsedBillRow[],
  existingBills: Bill[],
  members: WorkspaceMember[],
  source: BillSource
): Promise<{ created: number; updated: number }> {
  const existingByInvoice = new Map<string, Bill>();
  existingBills.forEach((b) => existingByInvoice.set(b.invoiceNo.toLowerCase().trim(), b));

  const memberByEmail = new Map<string, WorkspaceMember>();
  members.forEach((m) => memberByEmail.set(m.email.toLowerCase().trim(), m));

  let created = 0;
  let updated = 0;

  // Firestore batch cap is 500 writes
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (const row of chunk) {
      const key = row.invoiceNo.toLowerCase().trim();
      const matched = existingByInvoice.get(key);
      const assignedEmail = row.assignedToEmail.toLowerCase().trim();
      const member = memberByEmail.get(assignedEmail);
      const assignedToUid = member?.uid || matched?.assignedToUid || '';
      const assignedToName = row.assignedToName || member?.displayName || matched?.assignedToName || '';

      if (matched) {
        const ref = doc(db, 'workspaces', workspaceId, 'bills', matched.id);
        batch.update(ref, {
          rowNumber: clampStr(row.rowNumber, FIELD_LIMITS.rowNumber),
          salesName: clampStr(row.salesName, FIELD_LIMITS.salesName),
          merchantName: clampStr(row.merchantName, FIELD_LIMITS.merchantName),
          salesOrder: clampStr(row.salesOrder, FIELD_LIMITS.salesOrder),
          salesOrderDate: clampStr(row.salesOrderDate, FIELD_LIMITS.salesOrderDate),
          deliveryDate: clampStr(row.deliveryDate, FIELD_LIMITS.deliveryDate),
          totalSales: clampAmount(row.totalSales),
          totalInvoice: clampAmount(row.totalInvoice),
          supplier: clampStr(row.supplier, FIELD_LIMITS.supplier),
          customerName: clampStr(row.customerName, FIELD_LIMITS.customerName),
          customerPhone: clampStr(row.customerPhone, FIELD_LIMITS.phone),
          address: clampStr(row.address, FIELD_LIMITS.address),
          area: clampStr(row.area, FIELD_LIMITS.area),
          amountDue: clampAmount(row.amountDue),
          amountPaid: clampAmount(row.amountPaid),
          dueDate: clampStr(row.dueDate, FIELD_LIMITS.dueDate),
          status: row.status,
          assignedToEmail: clampStr(assignedEmail, FIELD_LIMITS.email),
          assignedToName: clampStr(assignedToName, FIELD_LIMITS.displayName),
          assignedToUid: clampStr(assignedToUid, FIELD_LIMITS.id),
          reminderDate: clampStr(row.reminderDate, FIELD_LIMITS.reminderDate),
          reminderTime: clampStr(row.reminderTime, FIELD_LIMITS.reminderTime),
          reminderNote: clampStr(row.reminderNote, FIELD_LIMITS.reminderNote),
          lastVisitNote: clampStr(row.lastVisitNote || matched.lastVisitNote, FIELD_LIMITS.lastVisitNote),
          sheetRowIndex: row.sheetRowIndex,
          source,
          updatedAt: serverTimestamp(),
        });
        updated += 1;
      } else {
        const billId = makeSafeId('bill');
        const ref = doc(db, 'workspaces', workspaceId, 'bills', billId);
        batch.set(ref, {
          workspaceId,
          rowNumber: clampStr(row.rowNumber, FIELD_LIMITS.rowNumber),
          salesName: clampStr(row.salesName, FIELD_LIMITS.salesName),
          merchantName: clampStr(row.merchantName, FIELD_LIMITS.merchantName),
          salesOrder: clampStr(row.salesOrder, FIELD_LIMITS.salesOrder),
          salesOrderDate: clampStr(row.salesOrderDate, FIELD_LIMITS.salesOrderDate),
          deliveryDate: clampStr(row.deliveryDate, FIELD_LIMITS.deliveryDate),
          totalSales: clampAmount(row.totalSales),
          totalInvoice: clampAmount(row.totalInvoice),
          supplier: clampStr(row.supplier, FIELD_LIMITS.supplier),
          invoiceNo: clampStr(row.invoiceNo, FIELD_LIMITS.invoiceNo),
          customerName: clampStr(row.customerName, FIELD_LIMITS.customerName),
          customerPhone: clampStr(row.customerPhone, FIELD_LIMITS.phone),
          address: clampStr(row.address, FIELD_LIMITS.address),
          area: clampStr(row.area, FIELD_LIMITS.area),
          amountDue: clampAmount(row.amountDue),
          amountPaid: clampAmount(row.amountPaid),
          dueDate: clampStr(row.dueDate, FIELD_LIMITS.dueDate),
          status: row.status,
          assignedToEmail: clampStr(assignedEmail, FIELD_LIMITS.email),
          assignedToName: clampStr(assignedToName, FIELD_LIMITS.displayName),
          assignedToUid: clampStr(assignedToUid, FIELD_LIMITS.id),
          reminderDate: clampStr(row.reminderDate, FIELD_LIMITS.reminderDate),
          reminderTime: clampStr(row.reminderTime, FIELD_LIMITS.reminderTime),
          reminderNote: clampStr(row.reminderNote, FIELD_LIMITS.reminderNote),
          lastVisitNote: clampStr(row.lastVisitNote, FIELD_LIMITS.lastVisitNote),
          lastVisitAt: '',
          sheetRowIndex: row.sheetRowIndex,
          source,
          createdByUid: creatorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created += 1;
      }
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/bills`);
    }
  }

  return { created, updated };
}

export async function fetchVisitLogs(
  workspaceId: string,
  role: UserRole,
  uid: string
): Promise<VisitLog[]> {
  const path = `workspaces/${workspaceId}/visits`;
  try {
    const q =
      role === 'atasan'
        ? query(collection(db, path), limit(150))
        : query(collection(db, path), where('collectorUid', '==', uid), limit(100));
    const snap = await getDocs(q);
    const logs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VisitLog, 'id'>) }));
    return logs.sort((a, b) => {
      const ta =
        a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
          ? (a.createdAt as { toMillis: () => number }).toMillis()
          : 0;
      const tb =
        b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
          ? (b.createdAt as { toMillis: () => number }).toMillis()
          : 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
