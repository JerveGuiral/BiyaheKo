import { Inject, Injectable } from '@nestjs/common';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { ReportStatus } from '@biyaheko/shared-types';
import { AppError } from '../common/problem.filter.js';
import { CONFIG, type AppConfig } from '../config.js';
import { MemoryStore } from '../store/memory-store.js';

/** Reports an LGU has already received stay with the case, without anything that points to the reporter. */
const KEPT_STATUSES: readonly ReportStatus[] = ['forwarded_to_lgu', 'action_taken', 'no_action'];
const DELETED_USER = 'deleted-user';

@Injectable()
export class AccountService {
  constructor(
    private readonly store: MemoryStore,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Deletes the account and its data. Required by Google Play and by RA 10173 (right to erasure). */
  async delete(userId: string): Promise<{ deletedReports: number; anonymisedReports: number }> {
    const { store } = this;
    const user = store.users.get(userId);
    if (!user) throw new AppError(404, 'account_not_found');

    const removed: string[] = [];
    let anonymised = 0;
    for (const r of [...store.reports.values()]) {
      if (r.userId !== userId) continue;
      store.reportsByClientUuid.delete(r.clientUuid);
      if (KEPT_STATUSES.includes(r.status)) {
        r.userId = DELETED_USER;
        r.clientUuid = randomUUID();
        r.note = undefined;
        r.location = undefined;
        anonymised += 1;
      } else {
        store.reports.delete(r.id);
        removed.push(r.id);
      }
    }
    const gone = new Set(removed);
    for (let i = store.reportEvents.length - 1; i >= 0; i--) if (gone.has(store.reportEvents[i]!.reportId)) store.reportEvents.splice(i, 1);
    for (let i = store.sightings.length - 1; i >= 0; i--) if (store.sightings[i]!.userId === userId) store.sightings.splice(i, 1);
    for (const c of [...store.corrections.values()]) if (c.userId === userId) c.userId = DELETED_USER;
    for (const [hash, t] of [...store.refreshTokens]) if (t.userId === userId) store.refreshTokens.delete(hash);
    store.otps.delete(user.phoneHash);
    store.usersByPhoneHash.delete(user.phoneHash);
    store.users.delete(userId);

    // Photos of reports that are gone. Report ids are our own UUIDs, never user input.
    await Promise.all(removed.map((id) => rm(path.resolve(this.config.uploadDir, id), { recursive: true, force: true })));
    return { deletedReports: removed.length, anonymisedReports: anonymised };
  }
}
