import * as MediaLibrary from 'expo-media-library';

export async function hasStoragePermission(): Promise<boolean> {
  const current = await MediaLibrary.getPermissionsAsync(true);
  return current.granted;
}

export async function requestStoragePermission(): Promise<boolean> {
  const current = await MediaLibrary.getPermissionsAsync(true);
  if (current.granted) return true;
  const res = await MediaLibrary.requestPermissionsAsync(true);
  return res.granted;
}

export async function ensureLegacyWritePermission(): Promise<boolean> {
  return true;
}

export async function requestNotificationPermissionOnce(): Promise<boolean> {
  return true;
}
