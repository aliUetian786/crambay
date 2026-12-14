import { registerSchema } from '@noteloop/shared';
import { Link } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { CatalogFields, CatalogValue } from '../../src/components/CatalogFields';
import { GoogleSignIn, googleConfigured } from '../../src/components/GoogleSignIn';
import { RolePicker } from '../../src/components/RolePicker';
import { Alert, Button, Field, H1, Input, Muted, Screen } from '../../src/components/ui';
import { errorMessage } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { FieldErrors, serverErrors, validate } from '../../src/lib/queries';
import { useTheme } from '../../src/lib/theme';

export default function Signup() {
  const { c } = useTheme();
  const { register, google } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: '' });
  const [catalog, setCatalog] = useState<CatalogValue>({ universityId: '', departmentId: '', subjectIds: [] });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const v = validate(registerSchema, { ...form, ...catalog });
    setErrors(v.errors);
    if (!v.data) return setError('Please fix the highlighted fields');
    setBusy(true);
    setError(null);
    try {
      await register(v.data);
    } catch (e) {
      setErrors(serverErrors(e));
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const onGoogle = useCallback((t: string) => void google(t).catch((e) => setError(errorMessage(e))), [google]);

  return (
    <Screen style={{ paddingTop: 40 }}>
      <H1>Create your account</H1>
      <Muted>Join NoteLoop to buy or sell study notes.</Muted>
      {error && <Alert>{error}</Alert>}
      {googleConfigured && (
        <>
          <GoogleSignIn onToken={onGoogle} onError={setError} />
          <Muted style={{ textAlign: 'center' }}>or sign up with email</Muted>
        </>
      )}
      <RolePicker value={form.role} onChange={(role) => setForm({ ...form, role })} error={errors.role} />
      <Field label="Full name" error={errors.name}>
        <Input value={form.name} onChangeText={(name) => setForm({ ...form, name })} autoComplete="name" />
      </Field>
      <Field label="Email" error={errors.email}>
        <Input value={form.email} onChangeText={(email) => setForm({ ...form, email })} keyboardType="email-address" autoCapitalize="none" />
      </Field>
      <Field label="Password" error={errors.password} hint="8+ characters with a letter and a number">
        <Input value={form.password} onChangeText={(password) => setForm({ ...form, password })} secureTextEntry />
      </Field>
      <CatalogFields value={catalog} onChange={setCatalog} errors={errors} />
      <Button title="Create account" onPress={submit} loading={busy} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
        <Muted>Already have an account?</Muted>
        <Link href="/login" style={{ color: c.primary, fontWeight: '700' }}>
          Log in
        </Link>
      </View>
    </Screen>
  );
}
