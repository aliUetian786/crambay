import { completeProfileSchema } from '@noteloop/shared';
import { useState } from 'react';
import { CatalogFields, CatalogValue } from '../../src/components/CatalogFields';
import { RolePicker } from '../../src/components/RolePicker';
import { Alert, Button, H1, Muted, Screen } from '../../src/components/ui';
import { errorMessage } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { FieldErrors, serverErrors, validate } from '../../src/lib/queries';

/** After Google sign-up: role, university, department, subjects. */
export default function CompleteProfile() {
  const { user, completeProfile, logout } = useAuth();
  const [role, setRole] = useState<string>(user?.role ?? '');
  const [catalog, setCatalog] = useState<CatalogValue>({ universityId: '', departmentId: '', subjectIds: [] });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const v = validate(completeProfileSchema, { role, ...catalog });
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setError(null);
    try {
      await completeProfile(v.data);
    } catch (e) {
      setErrors(serverErrors(e));
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen style={{ paddingTop: 40 }}>
      <H1>Complete your profile</H1>
      <Muted>Hi {user?.name.split(' ')[0]}! Tell us about your studies so we can show the right notes.</Muted>
      {error && <Alert>{error}</Alert>}
      <RolePicker value={role} onChange={setRole} error={errors.role} />
      <CatalogFields value={catalog} onChange={setCatalog} errors={errors} />
      <Button title="Continue" onPress={submit} loading={busy} />
      <Button title="Log out" variant="ghost" onPress={() => void logout()} />
    </Screen>
  );
}
