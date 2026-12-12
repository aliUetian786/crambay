import { Redirect } from 'expo-router';
import { homeFor, useAuth } from '../src/lib/auth';

export default function Index() {
  const { user } = useAuth();
  if (!user) return <Redirect href="/login" />;
  if (!user.profileCompleted) return <Redirect href="/complete-profile" />;
  return <Redirect href={homeFor(user.role)} />;
}
