import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { Platform } from 'react-native';
import { auth } from '../config/firebase';

WebBrowser.maybeCompleteAuthSession();

export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
export const GOOGLE_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

// The hook throws if the client ID for the current platform is undefined,
// so it will always have a value and check `configured` before using it.
const PLACEHOLDER = 'google-client-id-not-set';

/** True only when the client ID needed actually exists. */
export const googleConfigured =
  Platform.OS === 'android'
    ? !!GOOGLE_ANDROID_CLIENT_ID
    : Platform.OS === 'ios'
      ? !!GOOGLE_IOS_CLIENT_ID
      : !!GOOGLE_WEB_CLIENT_ID;

export function useGoogleAuthRequest() {
  const [request, response, promptAsync] = Google.useAuthRequest({
    webClientId: GOOGLE_WEB_CLIENT_ID || PLACEHOLDER,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID || PLACEHOLDER,
    iosClientId: GOOGLE_IOS_CLIENT_ID || PLACEHOLDER,
  });

  return { request, response, promptAsync, configured: googleConfigured };
}

export async function signInWithGoogleIdToken(idToken: string) {
  const credential = GoogleAuthProvider.credential(idToken);
  const result = await signInWithCredential(auth, credential);
  return result.user;
}