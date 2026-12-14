import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatPrice, type AdminPurchaseDto, type Paginated, type PurchaseStatus } from '@noteloop/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Text, View } from 'react-native';
import { AdminScreen, deviceUrl, InfoRow, Pager, Segments, Sheet, SmallButton, useDebounced } from '../../src/components/admin';
import { GrantSheet } from '../../src/components/adminSheets';
import { Alert, Badge, Button, Card, Empty, Field, formatDate, Input, Loader, Muted } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { useTheme } from '../../src/lib/theme';

type Tab = PurchaseStatus | 'ALL';
const TABS: { id: Tab; label: string }[] = [
  { id: 'PENDING', label: 'To review' },
  { id: 'AWAITING_PAYMENT', label: 'Awaiting payment' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'REVOKED', label: 'Revoked' },
  { id: 'ALL', label: 'All' },
];

/**
 * Review payments: find the buyer's order number, check the payment, then approve with an access
 * duration (or reject). Opened with ?q=NL-XXXXXX from a notification or ?buyerId=… from a user.
 */
export default function AdminPayments() {
  const { c } = useTheme();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ q?: string; buyerId?: string }>();
  const buyerId = params.buyerId || undefined;
  const [status, setStatus] = useState<Tab>(params.q || buyerId ? 'ALL' : 'PENDING');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(params.q ?? '');
  const q = useDebounced(search.trim());
  const [approving, setApproving] = useState<AdminPurchaseDto | null>(null);
  const [rejecting, setRejecting] = useState<AdminPurchaseDto | null>(null);
  const [proofFor, setProofFor] = useState<AdminPurchaseDto | null>(null);

  // Opening this tab again from a notification / user row brings new params.
  useEffect(() => {
    if (params.q !== undefined) setSearch(params.q);
    if (params.q || params.buyerId) setStatus('ALL');
    setPage(1);
  }, [params.q, params.buyerId]);

  const list = useQuery({
    queryKey: ['admin', 'purchases', status, page, q, buyerId],
    queryFn: () => api<Paginated<AdminPurchaseDto>>('/admin/purchases', { query: { status: status === 'ALL' ? undefined : status, page, q, buyerId } }),
    placeholderData: keepPreviousData,
  });
  const done = () => {
    setApproving(null);
    setRejecting(null);
    void qc.invalidateQueries({ queryKey: ['admin'] });
  };

  return (
    <AdminScreen
      title="Payments"
      subtitle="Find the buyer's order number, check the payment, then grant access."
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    >
      {buyerId && (
        <Card style={{ backgroundColor: c.primarySoft, borderWidth: 0 }}>
          <Text style={{ color: c.primaryInk }}>
            Showing one buyer&apos;s orders{list.data?.items[0] ? ` (${list.data.items[0].buyer.name})` : ''}.
          </Text>
          <SmallButton title="Show everyone" onPress={() => router.setParams({ buyerId: '', q: '' })} />
        </Card>
      )}
      <Input placeholder="Order no. (NL-…), buyer, note or transaction ID" value={search} onChangeText={(t) => (setSearch(t), setPage(1))} autoCapitalize="none" />
      <Segments value={status} options={TABS} onChange={(t) => (setStatus(t), setPage(1))} />

      {list.isLoading ? (
        <Loader />
      ) : list.error ? (
        <Alert>{errorMessage(list.error)}</Alert>
      ) : list.data?.items.length ? (
        <>
          {list.data.items.map((p) => (
            <Card key={p.id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ backgroundColor: c.primarySoft, color: c.primary, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' }}>
                  {p.orderCode}
                </Text>
                <Badge label={p.status === 'AWAITING_PAYMENT' ? 'AWAITING PAYMENT' : p.status} />
                {p.confirmChannel === 'WHATSAPP' && <Badge label="WHATSAPP" />}
                <Text style={{ marginLeft: 'auto', fontWeight: '800', fontSize: 16, color: c.ink }}>{formatPrice(p.amount)}</Text>
              </View>
              <Text style={{ fontWeight: '700', color: c.ink }}>{p.note.title}</Text>
              <Muted>
                {p.buyer.name} · {p.buyer.email}
              </Muted>
              <Muted style={{ fontSize: 12 }}>
                {p.transactionId
                  ? `Txn ${p.transactionId}`
                  : p.confirmChannel === 'WHATSAPP'
                    ? 'Confirmed on WhatsApp: check the chat for this order number'
                    : 'Not confirmed by the buyer yet'}
                {p.paymentAccountLabel ? ` · paid to ${p.paymentAccountLabel}` : ''} ·{' '}
                {p.submittedAt ? `confirmed ${formatDate(p.submittedAt, true)}` : `order issued ${formatDate(p.createdAt, true)}`}
              </Muted>
              {p.status === 'APPROVED' && (
                <Text style={{ fontSize: 12, color: c.primary }}>
                  Access {formatDate(p.accessStart)} → {formatDate(p.accessEnd, true)}
                  {p.approvedBy ? ` · by ${p.approvedBy.name}` : ''}
                </Text>
              )}
              {p.rejectionReason && <Text style={{ fontSize: 12, color: c.accentInk }}>Reason: {p.rejectionReason}</Text>}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                {p.hasProof && <SmallButton title="View proof" onPress={() => setProofFor(p)} />}
                {(p.status === 'PENDING' || p.status === 'AWAITING_PAYMENT') && (
                  <>
                    <SmallButton title="Approve" variant="primary" onPress={() => setApproving(p)} />
                    <SmallButton title="Reject" variant="danger" onPress={() => setRejecting(p)} />
                  </>
                )}
              </View>
            </Card>
          ))}
          <Pager page={page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ) : (
        <Empty
          title={status === 'PENDING' ? 'No payments waiting for review 🎉' : 'Nothing here'}
          text={status === 'PENDING' ? 'Got a WhatsApp message instead? Search its order number above, or open "Awaiting payment".' : undefined}
        />
      )}

      <ProofSheet purchase={proofFor} onClose={() => setProofFor(null)} />
      <GrantSheet purchase={approving} onClose={() => setApproving(null)} onDone={done} />
      <RejectSheet purchase={rejecting} onClose={() => setRejecting(null)} onDone={done} />
    </AdminScreen>
  );
}

function ProofSheet({ purchase, onClose }: { purchase: AdminPurchaseDto | null; onClose: () => void }) {
  const { c } = useTheme();
  const q = useQuery({
    queryKey: ['proof', purchase?.id],
    queryFn: () => api<{ url: string }>(`/purchases/${purchase!.id}/proof`),
    enabled: !!purchase,
    staleTime: 60_000,
  });
  const url = q.data ? deviceUrl(q.data.url) : null;
  return (
    <Sheet open={!!purchase} onClose={onClose} title="Payment proof">
      {q.isLoading ? (
        <ActivityIndicator color={c.primary} style={{ padding: 40 }} />
      ) : q.error ? (
        <Alert>{errorMessage(q.error)}</Alert>
      ) : url ? (
        <>
          <Image source={{ uri: url }} style={{ width: '100%', height: 420, borderRadius: 12, backgroundColor: c.subtle }} resizeMode="contain" />
          <SmallButton title="Open full size" onPress={() => void Linking.openURL(url)} />
        </>
      ) : null}
      {purchase && (
        <View style={{ gap: 6 }}>
          <InfoRow label="Order number" value={purchase.orderCode} mono />
          <InfoRow label="Transaction ID" value={purchase.transactionId ?? '—'} mono />
          <InfoRow label="Amount" value={formatPrice(purchase.amount)} />
          <InfoRow label="Paid to" value={purchase.paymentAccountLabel ?? '—'} />
        </View>
      )}
    </Sheet>
  );
}

function RejectSheet({ purchase, onClose, onDone }: { purchase: AdminPurchaseDto | null; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const m = useMutation({
    mutationFn: () => api(`/admin/purchases/${purchase!.id}/reject`, { method: 'POST', body: { reason } }),
    onSuccess: () => {
      setReason('');
      m.reset();
      onDone();
    },
  });
  return (
    <Sheet
      open={!!purchase}
      onClose={onClose}
      title="Reject payment"
      footer={
        <>
          <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
          <Button title="Reject" variant="danger" style={{ flex: 1 }} disabled={reason.trim().length < 3} loading={m.isPending} onPress={() => m.mutate()} />
        </>
      }
    >
      {purchase && <Muted>Order {purchase.orderCode} · {purchase.buyer.name}</Muted>}
      <Field label="Reason (sent to the buyer)">
        <Input multiline value={reason} onChangeText={setReason} placeholder="e.g. Transaction ID not found / amount doesn't match" />
      </Field>
      {m.error && <Alert>{errorMessage(m.error)}</Alert>}
    </Sheet>
  );
}
