import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPurchaseSchema,
  formatPrice,
  paymentConfirmationMessage,
  whatsappLink,
  type NoteDetailDto,
  type PaymentInfoDto,
  type PurchaseDto,
} from '@noteloop/shared';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { Alert, Button, Card, Field, H1, H2, Input, Loader, Muted, Screen } from '../../../src/components/ui';
import { api, errorMessage, filePart } from '../../../src/lib/api';
import { useAuth } from '../../../src/lib/auth';
import { OrderNumber, useOrder } from '../../../src/lib/order';
import { FieldErrors, serverErrors, validate } from '../../../src/lib/queries';
import { useTheme } from '../../../src/lib/theme';

/**
 * Manual payment: the buyer has an order number, pays outside the app, then confirms either here
 * (transaction ID + screenshot) or on WhatsApp (message pre-filled with the order number).
 */
export default function Buy() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const qc = useQueryClient();
  const note = useQuery({ queryKey: ['note', id], queryFn: () => api<NoteDetailDto>(`/notes/${id}`) });
  const info = useQuery({ queryKey: ['payment-info'], queryFn: () => api<PaymentInfoDto>('/purchases/payment-info') });
  const blocked = !!note.data?.myAccess?.hasActiveAccess || note.data?.myAccess?.status === 'PENDING';
  const order = useOrder(id, !!note.data && !blocked);
  const [accountId, setAccountId] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [proof, setProof] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'upload' | 'whatsapp' | null>(null);
  const [done, setDone] = useState<{ via: 'upload' | 'whatsapp'; order: PurchaseDto } | null>(null);

  if (note.isLoading || info.isLoading || (order.isLoading && !blocked)) return <Loader />;
  if (!note.data) return <Screen><Alert>Note not found</Alert></Screen>;
  const n = note.data;

  if (done) {
    return (
      <Screen>
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 40 }}>
          <Ionicons name="checkmark-circle" size={64} color={c.primary} />
          <H1 style={{ textAlign: 'center' }}>{done.via === 'whatsapp' ? 'Confirmation sent' : 'Payment submitted'}</H1>
        </View>
        <OrderNumber code={done.order.orderCode} compact />
        <Muted style={{ textAlign: 'center' }}>
          {done.via === 'whatsapp' ? 'Attach your payment screenshot in WhatsApp and send the message. ' : ''}
          Your order is pending. An admin will verify your payment and notify you when you can read the full note.
        </Muted>
        <Button title="My purchases" onPress={() => router.replace('/purchases')} />
      </Screen>
    );
  }
  if (blocked) {
    return (
      <Screen>
        <Alert tone="info">
          {n.myAccess!.hasActiveAccess ? 'You already own this note.' : `An admin is checking your payment for order ${n.myAccess!.orderCode}.`}
        </Alert>
      </Screen>
    );
  }
  if (!order.data) return <Screen><Alert>{order.error ? errorMessage(order.error) : "Can't start this order"}</Alert></Screen>;
  const o = order.data;
  const accounts = info.data?.accounts ?? [];
  const whatsapp = info.data?.whatsappNumber ?? '';
  const account = accounts.find((a) => a.id === accountId);

  const afterConfirm = async (via: 'upload' | 'whatsapp', updated: PurchaseDto) => {
    await qc.invalidateQueries({ queryKey: ['note', id] });
    await qc.invalidateQueries({ queryKey: ['purchases'] });
    qc.removeQueries({ queryKey: ['order', id] });
    setDone({ via, order: updated });
  };

  const pickProof = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled && r.assets[0]) setProof(r.assets[0]);
  };

  const submit = async () => {
    const v = validate(createPurchaseSchema, { noteId: n.id, transactionId, paymentAccountId: accountId || undefined });
    const errs = { ...v.errors };
    if (!proof) errs.proof = 'Upload a screenshot of your payment';
    if (accounts.length && !accountId) errs.paymentAccountId = 'Select the account you paid into';
    setErrors(errs);
    if (!v.data || Object.keys(errs).length) return;
    const fd = new FormData();
    fd.append('noteId', n.id);
    fd.append('transactionId', v.data.transactionId);
    if (accountId) fd.append('paymentAccountId', accountId);
    fd.append('proof', filePart(proof!.uri, proof!.fileName ?? 'proof.jpg', proof!.mimeType ?? 'image/jpeg'));
    setBusy('upload');
    setError(null);
    try {
      await afterConfirm('upload', await api<PurchaseDto>('/purchases', { method: 'POST', body: fd }));
    } catch (e) {
      setErrors(serverErrors(e));
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmOnWhatsapp = async () => {
    const text = paymentConfirmationMessage({
      orderCode: o.orderCode,
      noteTitle: n.title,
      amount: o.amount,
      buyerName: user!.name,
      buyerEmail: user!.email,
      transactionId: transactionId.trim() || null,
      paidTo: account ? `${account.method} ${account.accountNumber}` : null,
    });
    setBusy('whatsapp');
    setError(null);
    try {
      await Linking.openURL(whatsappLink(whatsapp, text));
      await afterConfirm('whatsapp', await api<PurchaseDto>(`/purchases/${o.id}/whatsapp`, { method: 'POST' }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <H1>{n.title}</H1>
      <Text style={{ fontSize: 28, fontWeight: '900', color: c.primary }}>{formatPrice(o.amount)}</Text>
      <OrderNumber code={o.orderCode} />
      {error && <Alert>{error}</Alert>}

      <H2>1. Send payment</H2>
      <Muted>{info.data?.instructions}</Muted>
      {accounts.length === 0 && <Alert tone="warning">Payment accounts haven&apos;t been set up yet.</Alert>}
      {accounts.map((a) => (
        <Pressable key={a.id} onPress={() => setAccountId(a.id)}>
          <Card style={accountId === a.id ? { borderColor: c.primary, borderWidth: 2, backgroundColor: c.primarySoft } : undefined}>
            <Text style={{ fontWeight: '800', color: c.ink }}>{a.method}</Text>
            <Text selectable style={{ fontSize: 16, fontFamily: 'monospace', color: c.ink }}>
              {a.accountNumber}
            </Text>
            <Muted>
              {a.accountTitle}
              {a.bankName ? ` · ${a.bankName}` : ''}
            </Muted>
          </Card>
        </Pressable>
      ))}
      {errors.paymentAccountId && <Text style={{ color: c.accentInk, fontSize: 12 }}>{errors.paymentAccountId}</Text>}

      <H2>2. Confirm here</H2>
      <Field label="Transaction ID" error={errors.transactionId}>
        <Input value={transactionId} onChangeText={setTransactionId} placeholder="From your JazzCash / Easypaisa / bank receipt" autoCapitalize="characters" />
      </Field>
      <Field label="Payment screenshot" error={errors.proof}>
        <Pressable
          onPress={pickProof}
          style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: proof ? c.primary : c.line, borderRadius: 16, padding: 16, alignItems: 'center', gap: 8 }}
        >
          {proof ? (
            <Image source={{ uri: proof.uri }} style={{ width: '100%', height: 220, borderRadius: 10 }} resizeMode="contain" />
          ) : (
            <>
              <Ionicons name="image" size={28} color={c.inkMuted} />
              <Muted>Tap to choose a screenshot</Muted>
            </>
          )}
        </Pressable>
      </Field>
      <Button title="Submit payment proof" onPress={submit} loading={busy === 'upload'} disabled={!accounts.length || !!busy} />

      {!!whatsapp && (
        <>
          <H2>…or confirm on WhatsApp</H2>
          <Muted>
            Opens WhatsApp with your order number {o.orderCode}, the note, the price and your account email already written. Attach the payment screenshot and
            send.
          </Muted>
          <Button title="Send confirmation on WhatsApp" variant="secondary" onPress={confirmOnWhatsapp} loading={busy === 'whatsapp'} disabled={!!busy} />
        </>
      )}
    </Screen>
  );
}
