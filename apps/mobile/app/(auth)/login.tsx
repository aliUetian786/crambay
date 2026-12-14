import { loginSchema } from '@noteloop/shared';
import { Link } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { GoogleSignIn, googleConfigured } from '../../src/components/GoogleSignIn';
import { Alert, Button, Field, H1, Input, Muted, Screen } from '../../src/components/ui';
import { errorMessage, takeSessionEndedReason } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { FieldErrors, validate } from '../../src/lib/queries';
import { useTheme } from '../../src/lib/theme';

export default function Login() {
  const { c } = useTheme();
  const { login, google } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(() => takeSessionEndedReason());
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const v = validate(loginSchema, form);
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setError(null);
    try {
      await login(v.data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const onGoogle = useCallback(
    (t: string) => {
      google(t).catch((e) => setError(errorMessage(e)));
    },
    [google],
  );

  return (
    <Screen style={{ paddingTop: 48 }}>
      <Text style={{ fontSize: 22, fontWeight: '900', color: c.primary }}>NoteLoop</Text>
      <H1>Welcome back</H1>
      <Muted>Log in to buy or sell notes.</Muted>
      {error && <Alert>{error}</Alert>}
      {googleConfigured && (
        <>
          <GoogleSignIn onToken={onGoogle} onError={setError} />
          <Muted style={{ textAlign: 'center' }}>or with email</Muted>
        </>
      )}
      <Field label="Email" error={errors.email}>
        <Input value={form.email} onChangeText={(email) => setForm({ ...form, email })} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      </Field>
      <Field label="Password" error={errors.password}>
        <Input value={form.password} onChangeText={(password) => setForm({ ...form, password })} secureTextEntry autoComplete="password" />
      </Field>
      <Button title="Log in" onPress={submit} loading={busy} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
        <Muted>New to NoteLoop?</Muted>
        <Link href="/signup" style={{ color: c.primary, fontWeight: '700' }}>
          Create an account
        </Link>
      </View>
    </Screen>
  );
}
