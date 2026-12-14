import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EMAIL_VERIFICATION_REQUIRED, NEW_DEVICE_COOLDOWN_HOURS, updateProfileSchema, type DevicesDto, type UserDto } from '@nootloop/shared';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { CatalogFields, CatalogValue } from '../../src/components/CatalogFields';
import { Alert, Badge, Button, Card, Field, formatDate, H1, H2, Input, Muted, Screen, ThemeSwitch } from '../../src/components/ui';
import { api, errorMessage, filePart } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { FieldErrors, serverErrors, validate } from '../../src/lib/queries';
import { useTheme } from '../../src/lib/theme';

export default function Profile() {
  const { c } = useTheme();
  const { user, setUser, logout } = useAuth();
  const u = user!;
  const [name, setName] = useState(u.name);
  const [catalog, setCatalog] = useState<CatalogValue>({
    universityId: u.university?.id ?? '',
    departmentId: u.department?.id ?? '',
    subjectIds: u.subjects.map((s) => s.id),
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const v = validate(updateProfileSchema, u.role === 'ADMIN' ? { name } : { name, ...catalog });
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setMsg(null);
    try {
      setUser(await api<UserDto>('/users/me', { method: 'PATCH', body: v.data }));
      setMsg({ tone: 'success', text: 'Profile saved' });
    } catch (e) {
      setErrors(serverErrors(e));
      setMsg({ tone: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const pickAvatar = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const fd = new FormData();
    fd.append('file', filePart(a.uri, a.fileName ?? 'avatar.jpg', a.mimeType ?? 'image/jpeg'));
    try {
      setUser(await api<UserDto>('/users/me/avatar', { method: 'POST', body: fd }));
    } catch (e) {
      setMsg({ tone: 'error', text: errorMessage(e) });
    }
  };

  return (
    <Screen>
      <H1>Profile</H1>
      <Card style={{ alignItems: 'center', gap: 6 }}>
        <Pressable onPress={pickAvatar}>
          {u.avatarUrl ? (
            <Image source={{ uri: u.avatarUrl }} style={{ width: 88, height: 88, borderRadius: 44 }} />
          ) : (
            <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 32, fontWeight: '800', color: c.primary }}>{u.name.charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <Text style={{ color: c.primary, fontSize: 12, textAlign: 'center', marginTop: 4 }}>Change photo</Text>
        </Pressable>
        <H2>{u.name}</H2>
        <Muted>{u.email}</Muted>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {u.role && <Badge label={u.role} />}
          {(EMAIL_VERIFICATION_REQUIRED || u.emailVerified) && <Badge label={u.emailVerified ? 'APPROVED' : 'PENDING'} />}
        </View>
        {EMAIL_VERIFICATION_REQUIRED && !u.emailVerified && <Muted style={{ textAlign: 'center' }}>Check your inbox to verify your email before buying or uploading.</Muted>}
      </Card>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Field label="Full name" error={errors.name}>
        <Input value={name} onChangeText={setName} />
      </Field>
      {u.role !== 'ADMIN' && <CatalogFields value={catalog} onChange={setCatalog} errors={errors} />}
      <Button title="Save changes" onPress={save} loading={busy} />
      {EMAIL_VERIFICATION_REQUIRED && !u.emailVerified && (
        <Button
          title="Resend verification email"
          variant="secondary"
          onPress={() =>
            api('/auth/resend-verification', { method: 'POST' })
              .then(() => setMsg({ tone: 'success', text: 'Verification email sent' }))
              .catch((e) => setMsg({ tone: 'error', text: errorMessage(e) }))
          }
        />
      )}
      <Field label="Appearance">
        <ThemeSwitch />
      </Field>
      {u.role !== 'ADMIN' && <Devices onSignOutHere={() => void logout()} />}
      <Button title="Log out" variant="danger" onPress={() => void logout()} />
    </Screen>
  );
}

/** Device limit: max 2 devices; sign one out to use another (a brand-new device needs 24 h after the last one). */
function Devices({ onSignOutHere }: { onSignOutHere: () => void }) {
  const { c } = useTheme();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['devices'], queryFn: () => api<DevicesDto>('/users/me/devices') });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/users/me/devices/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['devices'] }),
  });
  const d = q.data;
  return (
    <Card>
      <H2>Your devices</H2>
      <Muted>
        Your account works on up to {d?.max ?? 2} devices at a time. To use another device, sign out on one of these first. A new device can be added{' '}
        {NEW_DEVICE_COOLDOWN_HOURS} hours after the last new one.
      </Muted>
      {(q.error || remove.error) && <Alert>{errorMessage(q.error ?? remove.error)}</Alert>}
      {d?.devices.map((dev) => (
        <View key={dev.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.ink, fontWeight: '700' }}>
              {dev.name}
              {dev.isCurrent ? '  (this device)' : ''}
            </Text>
            <Muted style={{ fontSize: 12 }}>Added {formatDate(dev.addedAt, true)}</Muted>
          </View>
          <Button title="Sign out" variant="secondary" onPress={() => (dev.isCurrent ? onSignOutHere() : remove.mutate(dev.id))} loading={remove.isPending && remove.variables === dev.id} />
        </View>
      ))}
      {d?.newDeviceAllowedAt && <Muted style={{ fontSize: 12 }}>A new device can be added after {formatDate(d.newDeviceAllowedAt, true)}.</Muted>}
    </Card>
  );
}
