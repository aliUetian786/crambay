import { useQuery } from '@tanstack/react-query';
import type { PurchaseDto } from '@nootloop/shared';
import { Text, View } from 'react-native';
import { Muted } from '../components/ui';
import { api } from './api';
import { useTheme } from './theme';

/**
 * The buyer's order number for a note. The API creates it the first time the buyer opens the note
 * and keeps returning the same one until it is approved or rejected.
 */
export function useOrder(noteId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['order', noteId],
    queryFn: () => api<PurchaseDto>('/purchases/orders', { method: 'POST', body: { noteId } }),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}

/** Big order number (long-press to copy). */
export function OrderNumber({ code, compact }: { code: string; compact?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ borderWidth: 1, borderColor: c.primary, backgroundColor: c.primarySoft, borderRadius: 14, padding: 12, gap: 2 }}>
      <Muted style={{ fontSize: 12 }}>Your order number</Muted>
      <Text selectable style={{ fontSize: 24, fontWeight: '900', letterSpacing: 2, color: c.primary, fontFamily: 'monospace' }}>
        {code}
      </Text>
      {!compact && <Muted style={{ fontSize: 12 }}>Quote this number when you pay and when you confirm your payment. Long-press to copy.</Muted>}
    </View>
  );
}
