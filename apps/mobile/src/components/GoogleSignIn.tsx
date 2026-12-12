import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { Button } from './ui';

WebBrowser.maybeCompleteAuthSession();

const ids = {
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
};
export const googleConfigured = !!(ids.webClientId || ids.androidClientId || ids.iosClientId);

/** Google Sign-In: gets an ID token on the device; the API verifies it with Google. */
function GoogleButtonInner({ onToken, onError }: { onToken: (idToken: string) => void; onError: (m: string) => void }) {
  const [request, response, prompt] = Google.useIdTokenAuthRequest(ids);

  useEffect(() => {
    if (response?.type === 'success') {
      const token = response.params.id_token;
      if (token) onToken(token);
      else onError('Google did not return an ID token');
    } else if (response?.type === 'error') onError(response.error?.message ?? 'Google sign-in failed');
  }, [response, onToken, onError]);

  return <Button title="Continue with Google" variant="secondary" disabled={!request} onPress={() => void prompt()} />;
}

export function GoogleSignIn(props: { onToken: (idToken: string) => void; onError: (m: string) => void }) {
  if (!googleConfigured) return null;
  return <GoogleButtonInner {...props} />;
}
