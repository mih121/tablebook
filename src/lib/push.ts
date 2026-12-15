import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

let cached: string | null | undefined; // undefined = not asked yet, null = unavailable

function unavailable() {
  cached = null;
  return undefined;
}

/** Expo push token for this phone, or undefined (web, simulator, no permission, not configured). Never throws. */
export async function getPushToken(): Promise<string | undefined> {
  if (cached !== undefined) return cached ?? undefined;
  try {
    if (Platform.OS === 'web' || !Device.isDevice) return unavailable();
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Bookings',
        importance: Notifications.AndroidImportance.MAX,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return unavailable();
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return unavailable();
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    cached = token;
    return token;
  } catch (e) {
    console.warn('Push registration failed', e);
    cached = null;
    return undefined;
  }
}
