import { Button } from '../../shared/design/Controls';
export function GoogleButton({
  onToken,
  onError,
}: {
  onToken: (token: string) => void;
  onError: (message: string) => void;
}) {
  async function connect() {
    const webClientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
    if (!webClientId) return onError('Google sign-in is not configured on this server yet.');
    try {
      const { GoogleSignin } =
        require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
      GoogleSignin.configure({ webClientId, iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID });
      await GoogleSignin.hasPlayServices();
      const result = await GoogleSignin.signIn();
      if (result.data?.idToken) onToken(result.data.idToken);
    } catch {
      onError('Google sign-in could not start. Try your username instead.');
    }
  }
  return <Button secondary label="Continue with Google" onPress={() => void connect()} />;
}
