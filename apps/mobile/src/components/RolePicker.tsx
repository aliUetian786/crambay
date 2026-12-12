import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { Field } from './ui';
import { useTheme } from '../lib/theme';

export function RolePicker({ value, onChange, error }: { value: string; onChange: (r: 'SELLER' | 'BUYER') => void; error?: string }) {
  const { c } = useTheme();
  const opts = [
    { id: 'BUYER' as const, title: "I'm a junior", text: 'Buy & read notes', icon: 'cart' as const },
    { id: 'SELLER' as const, title: "I'm a senior", text: 'Upload & sell notes', icon: 'school' as const },
  ];
  return (
    <Field label="I want to" error={error}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {opts.map((o) => {
          const on = value === o.id;
          return (
            <Pressable
              key={o.id}
              onPress={() => onChange(o.id)}
              style={{
                flex: 1,
                padding: 14,
                borderRadius: 14,
                borderWidth: on ? 2 : 1,
                borderColor: on ? c.primary : c.line,
                backgroundColor: on ? c.primarySoft : c.surface,
                gap: 4,
              }}
            >
              <Ionicons name={o.icon} size={20} color={on ? c.primary : c.inkMuted} />
              <Text style={{ fontWeight: '700', color: c.ink }}>{o.title}</Text>
              <Text style={{ fontSize: 12, color: c.inkMuted }}>{o.text}</Text>
            </Pressable>
          );
        })}
      </View>
    </Field>
  );
}
