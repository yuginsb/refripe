import { Redirect } from 'expo-router';

/** OAuth comes back to refripe://auth/callback in the apps; the session is set by the auth adapter. */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
