import { User, StampEvent } from '../types';
import { callApi, remember, session, forget } from './api';
const SYNC_CHANNEL = new BroadcastChannel('loyalink_global_sync');

export const checkAdminSession = () => session()?.role === 'admin';
export const loginAdmin = async (username: string, password: string) => {
  const res = await callApi('adminLogin', {username, password});
  if (!res.success || !res.token) throw new Error(res.error || 'Login gagal.');
  remember({role:'admin',token:res.token});
};
export const getSessionUser = async (_force = false): Promise<User | null> => {
  const current = session();
  if (!current?.id || current.role !== 'member') return null;
  const res = await callApi('getUser',{id:current.id});
  return res.success ? res.user : null;
};
export const loginUser = async (phone: string, birthDate: string): Promise<User> => {
  const res = await callApi('login',{username:phone,password:birthDate});
  if (!res.success || !res.token) throw new Error(res.error || 'Login gagal.');
  remember({role:'member',id:res.user.id,token:res.token});
  return res.user;
};
export const logoutUser = () => {
  void callApi('logout');
  forget();
};
export const getUserHistory = async (userId: string): Promise<StampEvent[]> => {
  const res = await callApi('getHistory', { userId });
  return res?.success ? res.history : [];
};

// --- STAMP OPERATIONS ---

export const resetStampsForUser = async (userId: string): Promise<User | null> => {
  const res = await callApi('resetStamps', {}, { userId });
  if (res?.success) {
    SYNC_CHANNEL.postMessage({ type: 'DB_UPDATE' });
    return res.user;
  }
  return null;
};

export const applyStampToUser = async (userId: string, count: number = 1): Promise<User | null> => {
  const res = await callApi('addStamp', {userId, count});
  if (!res?.success) return null;
  SYNC_CHANNEL.postMessage({type:'DB_UPDATE'});
  if (res.voucher) SYNC_CHANNEL.postMessage({type:'VOUCHER_EARNED',voucher:res.voucher});
  return res.user;
};

export const fetchUserById = async (userId: string): Promise<User | null> => {
  const res = await callApi('getUser', { id: userId });
  return res?.success ? res.user : null;
};

export const fetchUserByPhone = async (phone: string): Promise<User | null> => {
  const res = await callApi('lookupPhone', {phone});
  return res.success ? res.user : null;
};

// --- ADMIN SERVICES ---

export const getAllUsersList = async (): Promise<User[]> => {
  const res = await callApi('getAll');
  return res?.users || [];
};

export const fetchDashboardData = async (): Promise<any> => {
  const res = await callApi('getDashboardData');
  return res?.success ? res.data : null;
};

export const fetchVoucherStats = async (): Promise<any> => {
  const res = await callApi('getVoucherStats');
  return res?.success ? res.stats : null;
};

export const fetchWATemplates = async (): Promise<Record<string, string> | null> => {
  const res = await callApi('getWATemplates');
  return res?.success ? res.templates : null;
};

export const saveWATemplates = async (templates: Record<string, string>): Promise<boolean> => {
  const res = await callApi('saveWATemplates', {}, { templates });
  return res?.success === true;
};


export const fetchAllTransactions = async (): Promise<any[]> => {
  const res = await callApi('getTransactions');
  if (res?.success && Array.isArray(res.transactions)) {
    return res.transactions;
  }
  return [];
};

const csv = (v: unknown) => {
  const text = String(v ?? '');
  const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g,'""') + '"';
};

export const generateTransactionCSV = (transactions: any[]): string => {
  if (transactions.length === 0) return 'No transactions recorded.';

  // Sort newest first
  const sorted = [...transactions].sort((a, b) => b.timestamp - a.timestamp);

  const headers = ['Date', 'Time', 'Member Name', 'Member ID', 'Action', 'Amount'];
  const rows = sorted.map((l: any) => {
    const d = new Date(l.timestamp);
    return [
      d.toLocaleDateString(),
      d.toLocaleTimeString(),
      csv(l.userName),
      l.userId,
      l.type.toUpperCase(),
      l.amount || 1
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
};

export const generateMembersCSV = async (): Promise<string> => {
  const [users, transactions] = await Promise.all([getAllUsersList(), fetchAllTransactions()]);
  if (users.length === 0) return 'No members registered.';

  // Last check-in (stamp added) per user, from transaction history
  const lastCheckInPerUser: Record<string, number> = {};
  transactions.forEach((tx: any) => {
    if (tx.type !== 'add') return;
    const uid = String(tx.userId);
    const ts = Number(tx.timestamp);
    if (!lastCheckInPerUser[uid] || ts > lastCheckInPerUser[uid]) {
      lastCheckInPerUser[uid] = ts;
    }
  });

  const headers = ['Name', 'Username', 'Email', 'Phone', 'Address', 'Birth Date', 'Current Stamps', 'Total Stamps (Lifetime)', 'Member ID', 'Sign Up Date', 'Last Check-in / Sign Up', 'Last Activity Type'];
  const rows = users.map((u: User) => {
    const lastCheckInTs = lastCheckInPerUser[String(u.id)];
    const hasCheckedIn = !!lastCheckInTs;
    const signUpDate = u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '';
    const lastActivityDate = hasCheckedIn ? new Date(lastCheckInTs).toLocaleDateString() : signUpDate;
    const lastActivityType = hasCheckedIn ? 'Check-in' : 'Sign Up';
    return [
      csv(u.name),
      u.username || '',
      u.email,
      u.phone,
      csv(u.address),
      u.birthDate || '',
      u.stamps,
      u.totalStamps ?? u.stamps,
      u.id,
      signUpDate,
      lastActivityDate,
      lastActivityType
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
};

// --- SUBSCRIPTIONS ---

export const subscribeToGlobalUpdates = (callback: () => void) => {
  const handler = (msg: any) => {
    if (msg.data?.type === 'DB_UPDATE') callback();
  };
  SYNC_CHANNEL.addEventListener('message', handler);
  return () => {
    SYNC_CHANNEL.removeEventListener('message', handler);
  };
};