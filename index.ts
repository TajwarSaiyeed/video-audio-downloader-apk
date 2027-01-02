import { isRunningInExpoGo, registerRootComponent } from 'expo';
import * as NativeSplash from 'expo-splash-screen';
import App from './App';

void NativeSplash.preventAutoHideAsync().catch(() => undefined);

if (!isRunningInExpoGo()) {
  NativeSplash.setOptions({ fade: true, duration: 120 });
}

registerRootComponent(App);
