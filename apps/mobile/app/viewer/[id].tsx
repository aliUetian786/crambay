import { useQuery } from '@tanstack/react-query';
import type { ViewerSessionDto } from '@noteloop/shared';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { ProtectedViewer } from '../../src/components/ProtectedViewer';
import { Alert, Loader } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';

/** The API decides preview vs full access. A fresh short-lived session is fetched on every open. */
export default function Viewer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({
    queryKey: ['viewer', id],
    queryFn: () => api<ViewerSessionDto>(`/notes/${id}/viewer`),
    gcTime: 0,
    staleTime: 0,
  });
  if (q.isLoading) return <Loader />;
  if (!q.data)
    return (
      <View style={{ padding: 20 }}>
        <Alert>{errorMessage(q.error)}</Alert>
      </View>
    );
  return <ProtectedViewer session={q.data} />;
}
