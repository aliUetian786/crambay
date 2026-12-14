import { formatPrice, type NoteCardDto } from '@noteloop/shared';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';

export function NoteCard({ note }: { note: NoteCardDto }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => router.push(`/note/${note.id}`)}
      style={({ pressed }) => ({
        backgroundColor: c.surface,
        borderRadius: 18,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: c.line,
        opacity: pressed ? 0.9 : 1,
      })}
    >
      {/* Soft primary header: calm in both light and dark themes. */}
      <View style={{ backgroundColor: c.primarySoft, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="document-text" size={18} color={c.primary} />
        <Text style={{ color: c.primaryInk, fontWeight: '600', flex: 1 }} numberOfLines={1}>
          {note.subject.name}
        </Text>
        {note.isFeatured && <Ionicons name="sparkles" size={16} color={c.primary} />}
      </View>
      <View style={{ padding: 14, gap: 4 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: c.ink }} numberOfLines={2}>
          {note.title}
        </Text>
        <Text style={{ fontSize: 12, color: c.inkMuted }} numberOfLines={1}>
          {note.university.name} · {note.department.name}
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <Text style={{ fontSize: 12, color: c.inkMuted, flex: 1 }} numberOfLines={1}>
            Sem {note.semester} · {note.pageCount} pages · by {note.seller.name}
          </Text>
          <Text style={{ fontSize: 16, fontWeight: '800', color: c.ink }}>{formatPrice(note.price)}</Text>
        </View>
      </View>
    </Pressable>
  );
}
