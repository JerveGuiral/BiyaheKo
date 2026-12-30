import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { CONFIG, type AppConfig } from '../config.js';
import { MemoryStore } from './memory-store.js';

const SAVE_EVERY_MS = 5000;

/** What survives a restart. Login codes and live sightings expire in minutes, so they are left out. */
const MAPS = ['users', 'usersByPhoneHash', 'refreshTokens', 'reports', 'reportsByClientUuid', 'corrections'] as const;
const LISTS = ['reportEvents', 'advisories', 'audit'] as const;

function dump(store: MemoryStore): Buffer {
  return serialize(Object.fromEntries([...MAPS, ...LISTS].map((k) => [k, store[k]])));
}

/** Reads a saved snapshot into a new store. A damaged file stops the server instead of being overwritten. */
export function openStore(dataFile?: string): MemoryStore {
  const store = new MemoryStore();
  if (!dataFile || !existsSync(dataFile)) return store;
  const saved = deserialize(readFileSync(dataFile)) as Record<string, Map<string, unknown> | unknown[]>;
  for (const k of MAPS) for (const [id, row] of (saved[k] as Map<string, never>) ?? []) (store[k] as Map<string, never>).set(id, row);
  for (const k of LISTS) (store[k] as unknown[]).push(...((saved[k] as unknown[]) ?? []));
  return store;
}

/**
 * Saves the in-memory store to one file every few seconds and at shutdown, so a small pilot on a
 * single server keeps its accounts and reports through a restart. Phone and vehicle numbers are
 * already encrypted in the store. More than one server, or a public launch, needs PostgreSQL.
 */
@Injectable()
export class SnapshotService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Snapshot');
  private timer?: NodeJS.Timeout;
  private last?: Buffer;

  constructor(
    private readonly store: MemoryStore,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  onModuleInit() {
    if (!this.config.dataFile) return;
    mkdirSync(path.dirname(path.resolve(this.config.dataFile)), { recursive: true });
    this.timer = setInterval(() => {
      try {
        this.save();
      } catch (e) {
        this.log.error(`Could not save data: ${(e as Error).message}`);
      }
    }, SAVE_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
    this.save();
  }

  save(): void {
    const file = this.config.dataFile;
    if (!file) return;
    const data = dump(this.store);
    if (this.last?.equals(data)) return;
    // Write beside the old file, then swap, so a crash never leaves half a file.
    writeFileSync(`${file}.tmp`, data, { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
    this.last = data;
  }
}
