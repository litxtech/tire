import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'sigo_admin_gate';

interface GateData {
  code: string;
  verifiedUsers: string[];
}

async function loadGate(): Promise<GateData> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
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

async function saveGate(data: GateData) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export async function getGateCode(): Promise<string> {
  const data = await loadGate();
  return data.code;
}

export async function hasGateCode(): Promise<boolean> {
  const data = await loadGate();
  return data.code.length === 6;
}

export async function isUserVerified(userId: string): Promise<boolean> {
  const data = await loadGate();
  return data.verifiedUsers.includes(userId);
}

export async function setGateCode(code: string) {
  const data = await loadGate();
  data.code = code;
  data.verifiedUsers = [];
  await saveGate(data);
}

export async function markUserVerified(userId: string) {
  const data = await loadGate();
  if (!data.verifiedUsers.includes(userId)) {
    data.verifiedUsers.push(userId);
    await saveGate(data);
  }
}

export async function resetAllVerifications() {
  const data = await loadGate();
  data.verifiedUsers = [];
  await saveGate(data);
}

export async function verifyGateCode(code: string): Promise<boolean> {
  const data = await loadGate();
  return data.code === code;
}

export async function clearGate() {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
