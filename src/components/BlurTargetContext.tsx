import type React from 'react';
import { createContext, useContext } from 'react';
import type { View } from 'react-native';

export type BlurTargetRef = React.RefObject<React.ComponentRef<typeof View> | null>;

const BlurTargetContext = createContext<BlurTargetRef | null>(null);

export const BlurTargetProvider = BlurTargetContext.Provider;

export function useBlurTarget(): BlurTargetRef | null {
  return useContext(BlurTargetContext);
}
