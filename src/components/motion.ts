import { Platform } from 'react-native';

/** The native animation driver does not exist in the web build; there Animated runs in JS without a warning. */
export const NATIVE_DRIVER = Platform.OS !== 'web';
