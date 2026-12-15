import AsyncStorage from '@react-native-async-storage/async-storage';

export type GuestProfile = { name: string; phone: string; email: string };
const KEY = 'tablebook.profile.v1';

export async function loadProfile(): Promise<GuestProfile> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return { name: '', phone: '', email: '', ...JSON.parse(raw) };
  } catch {}
  return { name: '', phone: '', email: '' };
}

export async function saveProfile(p: GuestProfile) {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(p)); } catch {}
}
