import type { CreateNoteInput, NoteUploadTargetDto, SellerNoteDto } from '@nootloop/shared';
import { createUploadTask, FileSystemUploadType } from 'expo-file-system/legacy';
import { api, filePart } from './api';

/** Upload progress: 0–1 while the PDF is sent, then `null` while the server checks it. */
export type UploadProgress = (fraction: number | null) => void;

/**
 * Upload a note. The PDF is streamed from the phone straight to private storage through a one-time URL
 * (no detour through the API, no serverless body limit); the API then checks it and creates the note.
 * With local development storage there is no such URL, so the PDF is sent to the API as multipart.
 */
export async function uploadNote(
  fields: CreateNoteInput,
  file: { uri: string; name?: string | null },
  onProgress: UploadProgress,
): Promise<SellerNoteDto> {
  const target = await api<NoteUploadTargetDto>('/seller/notes/upload-url', { method: 'POST' });

  if (!target.url || !target.fileKey) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined) fd.append(k, String(v));
    fd.append('file', filePart(file.uri, file.name || 'notes.pdf', 'application/pdf'));
    onProgress(null);
    return api<SellerNoteDto>('/seller/notes', { method: 'POST', body: fd });
  }

  const task = createUploadTask(
    target.url,
    file.uri,
    { httpMethod: 'PUT', uploadType: FileSystemUploadType.BINARY_CONTENT, headers: { 'Content-Type': 'application/pdf' } },
    (p) => p.totalBytesExpectedToSend > 0 && onProgress(p.totalBytesSent / p.totalBytesExpectedToSend),
  );
  let res;
  try {
    res = await task.uploadAsync();
  } catch {
    throw new Error('Network error during upload. Check your connection and try again.');
  }
  if (!res || res.status < 200 || res.status >= 300) throw new Error('The upload failed. Please try again.');

  onProgress(null);
  return api<SellerNoteDto>('/seller/notes/from-upload', { method: 'POST', body: { ...fields, fileKey: target.fileKey } });
}
