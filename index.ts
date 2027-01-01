import { registerRootComponent } from 'expo';
import * as NativeSplash from 'expo-splash-screen';
import App from './App';

void NativeSplash.preventAutoHideAsync().catch(() => undefined);
NativeSplash.setOptions({ fade: true, duration: 220 });

registerRootComponent(App);
