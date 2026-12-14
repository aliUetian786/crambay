import { toneOf, type ThemePreference } from '@nootloop/shared';
import { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleProp,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../lib/theme';

/*
 * Colour rule: every colour comes from useTheme().c — Neutral, Primary or Accent, in light or dark.
 * No hex values or extra hues in components.
 */

export function Screen({ children, scroll = true, style }: { children: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={[{ padding: 20, paddingBottom: 48, gap: 16 }, style]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1, padding: 20, gap: 16 }, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function H1({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  return <Text style={[{ fontSize: 26, fontWeight: '800', color: c.ink, letterSpacing: -0.5 }, style]}>{children}</Text>;
}
export function H2({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 18, fontWeight: '700', color: c.ink }}>{children}</Text>;
}
export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  return <Text style={[{ fontSize: 14, color: c.inkMuted, lineHeight: 20 }, style]}>{children}</Text>;
}
/** Body text in the main ink colour. */
export function T({ children, style, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const { c } = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontSize: 15, color: c.ink }, style]}>
      {children}
    </Text>
  );
}

type Variant = 'primary' | 'secondary' | 'danger' | 'success' | 'ghost';
export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  // success is not its own hue — it is primary (colour rule).
  const bg = { primary: c.primary, success: c.primary, danger: c.accent, secondary: c.surface, ghost: 'transparent' }[variant];
  const fg = { primary: c.onPrimary, success: c.onPrimary, danger: c.onAccent, secondary: c.ink, ghost: c.primary }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, backgroundColor: bg },
        { opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === 'secondary' && { borderWidth: 1, borderColor: c.line },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: '700', fontSize: 15 }}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: c.inkMuted }}>{label}</Text>
      {children}
      {error ? <Text style={{ color: c.accentInk, fontSize: 12 }}>{error}</Text> : hint ? <Text style={{ color: c.inkSubtle, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  const { c, name } = useTheme();
  return (
    <TextInput
      placeholderTextColor={c.inkSubtle}
      keyboardAppearance={name}
      selectionColor={c.primary}
      {...props}
      style={[
        {
          borderWidth: 1,
          borderColor: c.line,
          backgroundColor: c.surface,
          borderRadius: 12,
          paddingHorizontal: 14,
          paddingVertical: 12,
          fontSize: 15,
          color: c.ink,
        },
        props.multiline && { minHeight: 100, textAlignVertical: 'top' },
        props.style,
      ]}
    />
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: c.line, gap: 8 }, style]}>{children}</View>;
}

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'success' | 'warning' | 'info'; children: ReactNode }) {
  const { tone: toneColors } = useTheme();
  const t = toneColors(tone === 'error' || tone === 'warning' ? 'accent' : 'primary');
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: 12, padding: 12 }}>
      <Text style={{ color: t.fg, fontSize: 14 }}>{children}</Text>
    </View>
  );
}

/** Status pill; the status decides which of the three colours it uses. */
export function Badge({ label }: { label: string }) {
  const { tone } = useTheme();
  const t = tone(toneOf(label));
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ color: t.fg, fontSize: 12, fontWeight: '700' }}>{label.charAt(0) + label.slice(1).toLowerCase()}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        borderRadius: 999,
        borderWidth: 1,
        borderColor: active ? c.primary : c.line,
        backgroundColor: active ? c.primary : c.surface,
        paddingHorizontal: 14,
        paddingVertical: 8,
      }}
    >
      <Text style={{ color: active ? c.onPrimary : c.ink, fontSize: 14, fontWeight: '500' }}>{label}</Text>
    </Pressable>
  );
}

export function Loader() {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, backgroundColor: c.canvas }}>
      <ActivityIndicator size="large" color={c.primary} />
    </View>
  );
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: 32, gap: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, borderRadius: 16 }}>
      <Text style={{ fontWeight: '700', fontSize: 16, color: c.ink }}>{title}</Text>
      {text && <Muted style={{ textAlign: 'center' }}>{text}</Muted>}
      {action}
    </View>
  );
}

/** Light / Dark / System selector (used on the profile screen). */
export function ThemeSwitch() {
  const { preference, setPreference } = useTheme();
  const opts: { id: ThemePreference; label: string }[] = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
    { id: 'system', label: 'System' },
  ];
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {opts.map((o) => (
        <Chip key={o.id} label={o.label} active={preference === o.id} onPress={() => setPreference(o.id)} />
      ))}
    </View>
  );
}

export const formatDate = (d: string | null | undefined, time = false) =>
  d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}) }) : '—';
