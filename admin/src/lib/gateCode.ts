const STORAGE_KEY = 'sigo_admin_gate';

interface GateData {
  code: string;
  verifiedUsers: string[];
}

function loadGate(): GateData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { code: '', verifiedUsers: [] };
    const parsed = JSON.parse(raw);
    return {
      code: typeof parsed.code === 'string' ? parsed.code : '',
      verifiedUsers: Array.isArray(parsed.verifiedUsers) ? parsed.verifiedUsers : [],
    };
  } catch {
    return { code: '', verifiedUsers: [] };
  }
}

function saveGate(data: GateData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function getGateCode(): string {
  return loadGate().code;
}

export function hasGateCode(): boolean {
  return loadGate().code.length === 6;
}

export function isUserVerified(userId: string): boolean {
  return loadGate().verifiedUsers.includes(userId);
}

export function setGateCode(code: string) {
  const data = loadGate();
  data.code = code;
  data.verifiedUsers = [];
  saveGate(data);
}

export function markUserVerified(userId: string) {
  const data = loadGate();
  if (!data.verifiedUsers.includes(userId)) {
    data.verifiedUsers.push(userId);
    saveGate(data);
  }
}

export function resetAllVerifications() {
  const data = loadGate();
  data.verifiedUsers = [];
  saveGate(data);
}

export function verifyGateCode(code: string): boolean {
  return loadGate().code === code;
}

export function clearGate() {
  localStorage.removeItem(STORAGE_KEY);
}
