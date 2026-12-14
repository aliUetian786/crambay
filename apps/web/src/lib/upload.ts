import type { CreateNoteInput, NoteUploadTargetDto, SellerNoteDto } from '@noteloop/shared';
import { api, ApiError } from './api';

/** Upload progress: 0–1 while the PDF is sent, then `null` while the server checks it. */
export type UploadProgress = (fraction: number | null) => void;

/**
 * Upload a note. The PDF goes straight from the browser to private storage through a one-time URL
 * (no detour through the API, no 4.5 MB serverless body limit); the API then checks it and creates the note.
 * With local development storage there is no such URL, so the PDF is sent to the API as multipart.
 */
export async function uploadNote(fields: CreateNoteInput, file: File, onProgress: UploadProgress): Promise<SellerNoteDto> {
  const target = await api<NoteUploadTargetDto>('/seller/notes/upload-url', { method: 'POST' });

  if (!target.url || !target.fileKey) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined) fd.append(k, String(v));
    fd.append('file', file);
    onProgress(null);
    return api<SellerNoteDto>('/seller/notes', { method: 'POST', body: fd });
  }

  await putFile(target.url, file, onProgress);
  onProgress(null);
  return api<SellerNoteDto>('/seller/notes/from-upload', { method: 'POST', body: { ...fields, fileKey: target.fileKey } });
}

/** PUT with XMLHttpRequest, because fetch cannot report upload progress. */
function putFile(url: string, file: File, onProgress: UploadProgress): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'application/pdf');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new ApiError(xhr.status, { message: 'The upload failed. Please try again.' }));
    xhr.onerror = () => reject(new ApiError(0, { message: 'Network error during upload. Check your connection and try again.' }));
    xhr.send(file);
  });
}
