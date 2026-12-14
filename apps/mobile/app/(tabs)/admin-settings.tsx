import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MAX_PREVIEW_PAGES, updateSettingsSchema, type PaymentAccount, type SettingsDto } from '@noteloop/shared';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AdminScreen, SmallButton } from '../../src/components/admin';
import { Alert, Button, Card, Chip, Field, H2, Input, Loader, Muted } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { validate } from '../../src/lib/queries';

const newAccount = (): PaymentAccount => ({ id: Math.random().toString(36).slice(2, 10), method: '', accountTitle: '', accountNumber: '', bankName: '' });

/** Payment details shown to buyers, WhatsApp confirmation number and app defaults. */
export default function AdminSettings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api<SettingsDto>('/admin/settings') });
  const [s, setS] = useState<SettingsDto | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.data) setS(q.data);
  }, [q.data]);

  const setAccount = (i: number, patch: Partial<PaymentAccount>) =>
    s && setS({ ...s, paymentAccounts: s.paymentAccounts.map((a, idx) => (idx === i ? { ...a, ...patch } : a)) });

  const save = async () => {
    if (!s) return;
    const payload = { ...s, paymentAccounts: s.paymentAccounts.map((a) => ({ ...a, bankName: a.bankName || undefined })) };
    const v = validate(updateSettingsSchema, payload);
    if (!v.data) return setMsg({ tone: 'error', text: Object.values(v.errors)[0] ?? 'Please check the form' });
    setBusy(true);
    setMsg(null);
    try {
      const saved = await api<SettingsDto>('/admin/settings', { method: 'PUT', body: v.data });
      qc.setQueryData(['admin', 'settings'], saved);
      setMsg({ tone: 'success', text: 'Settings saved' });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminScreen title="Settings" subtitle="Payment details shown to buyers and app defaults." refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {q.isLoading || !s ? (
        q.error ? <Alert>{errorMessage(q.error)}</Alert> : <Loader />
      ) : (
        <>
          {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <H2>Payment accounts</H2>
                <Muted>Buyers send money to one of these and upload proof.</Muted>
              </View>
              <SmallButton title="+ Add" onPress={() => setS({ ...s, paymentAccounts: [...s.paymentAccounts, newAccount()] })} />
            </View>
            {s.paymentAccounts.length === 0 && <Alert tone="warning">No payment accounts yet. Buyers can&apos;t pay until you add one.</Alert>}
            {s.paymentAccounts.map((a, i) => (
              <Card key={a.id} style={{ gap: 10 }}>
                <Field label="Method">
                  <Input value={a.method} onChangeText={(t) => setAccount(i, { method: t })} placeholder="JazzCash" />
                </Field>
                <Field label="Account title">
                  <Input value={a.accountTitle} onChangeText={(t) => setAccount(i, { accountTitle: t })} />
                </Field>
                <Field label="Account / phone number">
                  <Input value={a.accountNumber} onChangeText={(t) => setAccount(i, { accountNumber: t })} keyboardType="phone-pad" />
                </Field>
                <Field label="Bank (optional)">
                  <Input value={a.bankName ?? ''} onChangeText={(t) => setAccount(i, { bankName: t })} />
                </Field>
                <SmallButton title="Remove account" variant="danger" onPress={() => setS({ ...s, paymentAccounts: s.paymentAccounts.filter((_, idx) => idx !== i) })} />
              </Card>
            ))}
            <Field label="Instructions shown to buyers">
              <Input multiline value={s.paymentInstructions} onChangeText={(t) => setS({ ...s, paymentInstructions: t })} />
            </Field>
          </Card>

          <Card style={{ gap: 12 }}>
            <H2>WhatsApp payment confirmation</H2>
            <Muted>
              Buyers can send their payment screenshot to this number. The message is pre-filled with their order number, note, price and account email. Leave
              empty to hide the WhatsApp option.
            </Muted>
            <Field label="WhatsApp number" hint="With country code, digits only, e.g. 923001234567">
              <Input value={s.whatsappNumber} onChangeText={(t) => setS({ ...s, whatsappNumber: t })} placeholder="923001234567" keyboardType="phone-pad" />
            </Field>
          </Card>

          <Card style={{ gap: 12 }}>
            <H2>Previews</H2>
            <Field label="Default number of free preview pages" hint="Used when a seller doesn't choose. Sellers can pick per note; admins can override.">
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {Array.from({ length: MAX_PREVIEW_PAGES }, (_, i) => i + 1).map((n) => (
                  <Chip key={n} label={`${n} page${n > 1 ? 's' : ''}`} active={s.defaultPreviewPages === n} onPress={() => setS({ ...s, defaultPreviewPages: n })} />
                ))}
              </View>
            </Field>
          </Card>

          <Button title="Save settings" loading={busy} onPress={() => void save()} />
        </>
      )}
    </AdminScreen>
  );
}
