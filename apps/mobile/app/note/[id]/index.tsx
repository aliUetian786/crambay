import { useQuery } from '@tanstack/react-query';
import { formatPrice, formatRemaining, type NoteDetailDto, type PaymentInfoDto } from '@noteloop/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Alert, Badge, Button, Card, Empty, H1, Loader, Muted, Screen } from '../../../src/components/ui';
import { api, errorMessage } from '../../../src/lib/api';
import { useAuth } from '../../../src/lib/auth';
import { OrderNumber, useOrder } from '../../../src/lib/order';
import { useTheme } from '../../../src/lib/theme';

export default function NoteDetail() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['note', id], queryFn: () => api<NoteDetailDto>(`/notes/${id}`) });
  // Buyers get their order number (with the price and payment accounts) as soon as they open the note.
  const mine = q.data?.myAccess;
  const canOrder = !!q.data && user?.role === 'BUYER' && !q.data.isOwner && !mine?.hasActiveAccess && mine?.status !== 'PENDING';
  const order = useOrder(id, canOrder);
  const info = useQuery({ queryKey: ['payment-info'], queryFn: () => api<PaymentInfoDto>('/purchases/payment-info'), enabled: canOrder });

  if (q.isLoading) return <Loader />;
  if (!q.data) return <Screen><Empty title="Note not found" text={q.error ? errorMessage(q.error) : undefined} /></Screen>;
  const n = q.data;
  const a = n.myAccess;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        <Badge label={n.subject.name.toUpperCase()} />
        {n.isFeatured && <Badge label="FEATURED" />}
      </View>
      <H1>{n.title}</H1>
      <Muted>{n.description}</Muted>
      <Card>
        {[
          ['University', n.university.name],
          ['Department', n.department.name],
          ['Semester', `Semester ${n.semester}`],
          ['Pages', `${n.pageCount} (${n.previewPages} free preview)`],
          ['Seller', n.seller.name],
        ].map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <Muted>{k}</Muted>
            <Text style={{ flex: 1, textAlign: 'right', fontWeight: '600', color: c.ink }}>{v}</Text>
          </View>
        ))}
      </Card>
      <Text style={{ fontSize: 30, fontWeight: '900', color: c.ink }}>{formatPrice(n.price)}</Text>

      <Button title={`Preview first ${n.previewPages} pages`} variant="secondary" onPress={() => router.push(`/viewer/${n.id}`)} />

      {n.isOwner ? (
        <Alert tone="info">This is your note.</Alert>
      ) : a?.hasActiveAccess ? (
        <>
          <Button title="Read full note" variant="success" onPress={() => router.push(`/viewer/${n.id}`)} />
          <Muted style={{ textAlign: 'center' }}>Access: {formatRemaining(a.accessEnd)}</Muted>
        </>
      ) : a?.status === 'PENDING' ? (
        <Alert tone="warning">Your payment for order {a.orderCode} is being reviewed. You&apos;ll get a notification when it&apos;s approved.</Alert>
      ) : user?.role === 'BUYER' ? (
        <>
          {a?.status === 'REJECTED' && <Alert>Your last payment was rejected{a.rejectionReason ? `: ${a.rejectionReason}` : ''}.</Alert>}
          {a && !a.hasActiveAccess && (a.status === 'APPROVED' || a.status === 'REVOKED') && <Alert tone="warning">Your access has ended. Buy again to keep reading.</Alert>}
          {order.data ? <OrderNumber code={order.data.orderCode} /> : order.error ? <Alert>{errorMessage(order.error)}</Alert> : null}
          {!!info.data?.accounts.length && (
            <Card>
              <Muted style={{ fontSize: 12 }}>Send {formatPrice(n.price)} to any of these</Muted>
              {info.data.accounts.map((acc) => (
                <View key={acc.id}>
                  <Text selectable style={{ color: c.ink, fontWeight: '700' }}>
                    {acc.method} · <Text style={{ fontFamily: 'monospace' }}>{acc.accountNumber}</Text>
                  </Text>
                  <Muted style={{ fontSize: 12 }}>
                    {acc.accountTitle}
                    {acc.bankName ? ` · ${acc.bankName}` : ''}
                  </Muted>
                </View>
              ))}
            </Card>
          )}
          <Button title="I've paid: confirm payment" onPress={() => router.push(`/note/${n.id}/buy`)} />
        </>
      ) : (
        <Alert tone="info">Only buyer accounts can purchase notes.</Alert>
      )}
    </Screen>
  );
}
