import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CreateReportInput, ReportSummary } from '@biyaheko/shared-types';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { api, ApiError } from './api';
import { isKnown } from './auth';

/**
 * Offline-first reports (plan §6.4): a report is saved here first with a client UUID,
 * then sent when there is a connection. The server ignores repeats of the same UUID,
 * so retrying is always safe.
 */
export interface LocalReport {
  clientUuid: string;
  body: CreateReportInput;
  photoUri?: string;
  state: 'queued' | 'sent' | 'failed';
  error?: string;
  server?: ReportSummary;
  photoUploaded?: boolean;
  createdAt: number;
}

interface QueueState {
  items: LocalReport[];
  flushing: boolean;
  enqueue: (r: Omit<LocalReport, 'state' | 'createdAt'>) => void;
  update: (clientUuid: string, patch: Partial<LocalReport>) => void;
  mergeServer: (reports: ReportSummary[]) => void;
  clear: () => void;
}

export const useReportQueue = create<QueueState>()(
  persist(
    (set) => ({
      items: [],
      flushing: false,
      enqueue: (r) => set((s) => ({ items: [{ ...r, state: 'queued', createdAt: Date.now() }, ...s.items] })),
      update: (clientUuid, patch) =>
        set((s) => ({ items: s.items.map((i) => (i.clientUuid === clientUuid ? { ...i, ...patch } : i)) })),
      mergeServer: (reports) =>
        set((s) => ({
          items: s.items.map((i) => {
            const match = reports.find((r) => r.clientUuid === i.clientUuid);
            return match ? { ...i, server: match, state: 'sent' } : i;
          }),
        })),
      clear: () => set({ items: [] }),
    }),
    {
      name: 'biyaheko.reports',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items }),
    },
  ),
);

async function uploadPhoto(reportId: string, uri: string): Promise<void> {
  const form = new FormData();
  // React Native's FormData accepts { uri, name, type } for files.
  form.append('photo', { uri, name: 'plate.jpg', type: 'image/jpeg' } as unknown as Blob);
  await api(`/reports/${reportId}/evidence`, { method: 'POST', form, auth: true, timeoutMs: 60_000 });
}

/** Send everything that is queued. Safe to call often. */
export async function flushReports(): Promise<void> {
  const q = useReportQueue.getState();
  if (q.flushing) return;
  useReportQueue.setState({ flushing: true });
  try {
    for (const item of useReportQueue.getState().items) {
      try {
        if (item.state === 'queued') {
          const server = await api<ReportSummary>('/reports', { method: 'POST', body: item.body, auth: true });
          q.update(item.clientUuid, { state: 'sent', server, error: undefined });
        }
        const server = useReportQueue.getState().items.find((i) => i.clientUuid === item.clientUuid)?.server;
        if (server && item.photoUri && !item.photoUploaded) {
          await uploadPhoto(server.id, item.photoUri);
          q.update(item.clientUuid, { photoUploaded: true });
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) break; // offline: try again later
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429) {
          q.update(item.clientUuid, { state: item.state === 'queued' ? 'failed' : item.state, error: e.code });
        }
      }
    }
  } finally {
    useReportQueue.setState({ flushing: false });
  }
}

export async function refreshMyReports(): Promise<void> {
  // Nothing was ever sent from this phone, so there is nothing to ask for.
  if (!isKnown()) return;
  const res = await api<{ reports: ReportSummary[] }>('/reports/mine', { auth: true });
  useReportQueue.getState().mergeServer(res.reports);
}
