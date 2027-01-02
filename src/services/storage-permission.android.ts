import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';

const NOTIF_PERM_ASKED_KEY = '@vidsave_notif_perm_asked';

function getStoragePermissions() {
  return Number(Platform.Version) >= 33
    ? [
        PermissionsAndroid.PERMISSIONS.READ_MEDIA_VIDEO,
        PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO,
      ]
    : [
        PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
        PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
      ];
}

export async function hasStoragePermission(): Promise<boolean> {
  const permissions = getStoragePermissions();
  const checks = await Promise.all(permissions.map((perm) => PermissionsAndroid.check(perm)));
  return checks.every(Boolean);
}

export async function requestStoragePermission(): Promise<boolean> {
  const permissions = getStoragePermissions();
  const checks = await Promise.all(permissions.map((perm) => PermissionsAndroid.check(perm)));
  if (checks.every(Boolean)) return true;

  const results = await PermissionsAndroid.requestMultiple(permissions);
  return permissions.every((perm) => results[perm] === PermissionsAndroid.RESULTS.GRANTED);
}

export async function ensureLegacyWritePermission(): Promise<boolean> {
  if (Number(Platform.Version) >= 29) return true;
  const hasWrite = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE
  );
  if (hasWrite) return true;

  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export async function requestNotificationPermissionOnce(): Promise<boolean> {
  if (Number(Platform.Version) < 33) return true;
  const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  if (granted) return true;

  const asked = await AsyncStorage.getItem(NOTIF_PERM_ASKED_KEY);
  if (asked === '1') return false;

  await AsyncStorage.setItem(NOTIF_PERM_ASKED_KEY, '1');
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}
