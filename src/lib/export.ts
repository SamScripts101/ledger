import { Platform } from 'react-native';

function downloadCsvOnWeb(csv: string, filename: string) {
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Writes the CSV to a local file and returns its uri. Native only — no-op on web. */
export async function writeCsvFile(csv: string, filename: string): Promise<{ uri?: string }> {
  if (Platform.OS === 'web') return {};
  const { File, Paths } = await import('expo-file-system');
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write('﻿' + csv);
  return { uri: file.uri };
}

/**
 * Web: opens the phone's share sheet with the CSV attached (Mail, Gmail, Messages, Files…).
 * 'unsupported' means this browser can't share files, so the caller should fall back.
 */
export async function shareCsvOnWeb(
  csv: string,
  filename: string,
  text?: string,
  title?: string,
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  const file = new File(['\uFEFF' + csv], filename, { type: 'text/csv' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!nav.share || !nav.canShare?.({ files: [file] })) return 'unsupported';
  try {
    await nav.share({ files: [file], title, text });
    return 'shared';
  } catch {
    return 'cancelled';
  }
}

/** Triggers the platform share sheet (native), or on web the share sheet when supported, else a download. */
export async function shareCsvFile(csv: string, filename: string): Promise<void> {
  if (Platform.OS === 'web') {
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    const canShareFiles = !!nav.share && !!nav.canShare?.({ files: [new File([''], filename, { type: 'text/csv' })] });
    if (canShareFiles) await shareCsvOnWeb(csv, filename);
    else downloadCsvOnWeb(csv, filename);
    return;
  }
  const { uri } = await writeCsvFile(csv, filename);
  if (!uri) return;
  const Sharing = await import('expo-sharing');
  const available = await Sharing.isAvailableAsync();
  if (available) {
    await Sharing.shareAsync(uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
  }
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Web: share a binary file (the Excel export) through the phone's share sheet.
 * Same results as shareCsvOnWeb.
 */
export async function shareBytesOnWeb(
  bytes: Uint8Array,
  filename: string,
  mime: string,
  text?: string,
  title?: string,
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  const file = new File([bytes as unknown as BlobPart], filename, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!nav.share || !nav.canShare?.({ files: [file] })) return 'unsupported';
  try {
    await nav.share({ files: [file], title, text });
    return 'shared';
  } catch {
    return 'cancelled';
  }
}

function downloadBytesOnWeb(bytes: Uint8Array, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Writes a binary file locally and returns its uri. Native only. */
export async function writeBytesFile(bytes: Uint8Array, filename: string): Promise<{ uri?: string }> {
  if (Platform.OS === 'web') return {};
  const { File, Paths } = await import('expo-file-system');
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  return { uri: file.uri };
}

/** Share sheet for the Excel export (web or native), else a download. */
export async function shareXlsxFile(bytes: Uint8Array, filename: string): Promise<void> {
  if (Platform.OS === 'web') {
    const res = await shareBytesOnWeb(bytes, filename, XLSX_MIME);
    if (res === 'unsupported') downloadBytesOnWeb(bytes, filename, XLSX_MIME);
    return;
  }
  const { uri } = await writeBytesFile(bytes, filename);
  if (!uri) return;
  const Sharing = await import('expo-sharing');
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: XLSX_MIME, UTI: 'org.openxmlformats.spreadsheetml.sheet' });
  }
}
