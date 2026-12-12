import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';

export interface Option {
  id: string;
  label: string;
  sub?: string;
}

/** A simple bottom-sheet select (no native picker dependency). Supports multi-select. */
export function Picker({
  placeholder,
  options,
  value,
  onChange,
  disabled,
  multiple,
}: {
  placeholder: string;
  options: Option[];
  value: string | string[];
  onChange: (v: string | string[]) => void;
  disabled?: boolean;
  multiple?: boolean;
}) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const label = selected.length
    ? options
        .filter((o) => selected.includes(o.id))
        .map((o) => o.label)
        .join(', ')
    : placeholder;

  const pick = (id: string) => {
    if (!multiple) {
      onChange(id);
      setOpen(false);
      return;
    }
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
  };

  return (
    <>
      <Pressable
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          borderWidth: 1,
          borderColor: c.line,
          borderRadius: 12,
          paddingHorizontal: 14,
          paddingVertical: 13,
          backgroundColor: disabled ? c.subtle : c.surface,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, color: selected.length ? c.ink : c.inkSubtle }}>
          {label}
        </Text>
        <Ionicons name="chevron-down" size={18} color={c.inkMuted} />
      </Pressable>
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: c.scrim }} onPress={() => setOpen(false)} />
        <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '70%', paddingBottom: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderColor: c.line }}>
            <Text style={{ flex: 1, fontWeight: '700', fontSize: 16, color: c.ink }}>{placeholder}</Text>
            <Pressable onPress={() => setOpen(false)}>
              <Text style={{ color: c.primary, fontWeight: '700' }}>Done</Text>
            </Pressable>
          </View>
          <FlatList
            data={options}
            keyExtractor={(o) => o.id}
            ListEmptyComponent={<Text style={{ padding: 20, color: c.inkMuted }}>Nothing to show</Text>}
            renderItem={({ item }) => {
              const on = selected.includes(item.id);
              return (
                <Pressable onPress={() => pick(item.id)} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, color: c.ink, fontWeight: on ? '700' : '400' }}>{item.label}</Text>
                    {item.sub && <Text style={{ fontSize: 12, color: c.inkMuted }}>{item.sub}</Text>}
                  </View>
                  {on && <Ionicons name="checkmark-circle" size={22} color={c.primary} />}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </>
  );
}
