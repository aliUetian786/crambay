import { ACCESS_DURATION_LABELS, MAX_CUSTOM_ACCESS_DAYS, type AccessDuration, type AccessGrantInput } from '@nootloop/shared';
import { useQuery } from '@tanstack/react-query';
import type { AdminStatsDto } from '@nootloop/shared';
import { ReactNode, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, API_ORIGIN } from '../lib/api';
import { useTheme } from '../lib/theme';
import { Chip, H1, Input, Muted } from './ui';

/*
 * Building blocks for the admin screens. Colours come only from useTheme().c (three-colour rule).
 */

/** Shared admin stats; the dashboard and the tab-bar badges read the same cache entry. */
export const useAdminStats = (enabled = true) =>
  useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api<AdminStatsDto>('/admin/stats'), refetchInterval: 60_000, enabled });

/** Admin page: title, optional subtitle/actions, pull-to-refresh. */
export function AdminScreen({
  title,
  subtitle,
  actions,
  refreshing,
  onRefresh,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.primary} colors={[c.primary]} /> : undefined}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <H1>{title}</H1>
            {subtitle && <Muted>{subtitle}</Muted>}
          </View>
          {actions}
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Horizontal row of filter chips (scrolls when it doesn't fit). */
export function Segments<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {options.map((o) => (
        <Chip key={o.id} label={o.label} active={value === o.id} onPress={() => onChange(o.id)} />
      ))}
    </ScrollView>
  );
}

/** Small action button for list rows. */
export function SmallButton({
  title,
  onPress,
  variant = 'secondary',
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}) {
  const { c } = useTheme();
  const bg = { primary: c.primary, secondary: c.surface, danger: c.accent }[variant];
  const fg = { primary: c.onPrimary, secondary: c.ink, danger: c.onAccent }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        backgroundColor: bg,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: variant === 'secondary' ? 1 : 0,
        borderColor: c.line,
        opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      <Text style={{ color: fg, fontWeight: '700', fontSize: 13 }}>{title}</Text>
    </Pressable>
  );
}

export function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ false: c.line, true: c.primary }} thumbColor={c.surface} ios_backgroundColor={c.line} />;
}

export function StatCard({ label, value, tone = 'neutral' }: { label: string; value: string | number; tone?: 'primary' | 'accent' | 'neutral' }) {
  const { c, tone: toneColors } = useTheme();
  const t = tone === 'neutral' ? null : toneColors(tone);
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: t?.bg ?? c.surface, borderRadius: 16, padding: 14, borderWidth: t ? 0 : 1, borderColor: c.line, gap: 2 }}>
      <Text style={{ fontSize: 12, fontWeight: '600', color: t?.fg ?? c.inkMuted }}>{label}</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', color: t?.fg ?? c.ink }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

/** Previous / next pager for paginated admin lists. */
export function Pager({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
      <SmallButton title="‹ Previous" disabled={page <= 1} onPress={() => onChange(page - 1)} />
      <Muted>
        Page {page} of {pages}
      </Muted>
      <SmallButton title="Next ›" disabled={page >= pages} onPress={() => onChange(page + 1)} />
    </View>
  );
}

/** Bottom sheet dialog with an optional footer of actions. */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const { c } = useTheme();
  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: c.scrim }} onPress={onClose} />
        <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '88%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderColor: c.line }}>
            <Text style={{ flex: 1, fontWeight: '800', fontSize: 17, color: c.ink }}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={{ color: c.primary, fontWeight: '700' }}>Close</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer && <View style={{ flexDirection: 'row', gap: 10, padding: 16, paddingBottom: 28, borderTopWidth: 1, borderColor: c.line }}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const DURATIONS = Object.keys(ACCESS_DURATION_LABELS) as AccessDuration[];

/** 1 day / 2 weeks / 1 month / 4 months / custom days. */
export function DurationPicker({ value, onChange }: { value: AccessGrantInput; onChange: (v: AccessGrantInput) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {DURATIONS.map((d) => (
          <Chip
            key={d}
            label={ACCESS_DURATION_LABELS[d]}
            active={value.duration === d}
            onPress={() => onChange({ duration: d, customDays: d === 'CUSTOM' ? (value.customDays ?? 7) : undefined })}
          />
        ))}
      </View>
      {value.duration === 'CUSTOM' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Input
            keyboardType="number-pad"
            value={value.customDays ? String(value.customDays) : ''}
            onChangeText={(t) => onChange({ ...value, customDays: t ? Number(t.replace(/\D/g, '')) : undefined })}
            style={{ width: 110 }}
          />
          <Muted>days (max {MAX_CUSTOM_ACCESS_DAYS})</Muted>
        </View>
      )}
    </View>
  );
}

/** Waits until typing pauses, so search boxes don't fire a request on every keystroke. */
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * Signed file URLs from the API may name the computer as "localhost" (local dev storage), which a phone
 * can't reach. Point them at the same API host the app already talks to.
 */
export const deviceUrl = (url: string) => url.replace(/^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?/, API_ORIGIN);

/** Label/value row used in detail sheets. */
export function InfoRow({ label, value, mono }: { label: string; value: ReactNode; mono?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Text style={{ width: 110, color: c.inkMuted, fontSize: 14 }}>{label}</Text>
      <Text style={{ flex: 1, color: c.ink, fontSize: 14, fontFamily: mono ? Platform.select({ ios: 'Menlo', default: 'monospace' }) : undefined }}>{value}</Text>
    </View>
  );
}
