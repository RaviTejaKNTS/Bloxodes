const FIRST_RETRY_MS = 2000;
const MAX_RETRY_MS = 60 * 1000;

/**
 * The visitor's clicks that the server has not confirmed yet. They are kept as changes, not as a
 * full list, so they can go on top of saved progress that arrives later.
 */
export class ProgressEdits {
  private version = 0;
  private resetVersion = 0;
  private changes = new Map<string, { on: boolean; version: number }>();

  private key: string | undefined;

  // Keep unconfirmed clicks across navigation in this tab. Never guess the account.
  bind(userId: string, page: string) {
    const key = JSON.stringify(["progress-edits", userId, page]);
    if (this.key === key) return;
    try {
      const raw = window.sessionStorage.getItem(key);
      if (raw && !this.resetVersion) {
        const saved = JSON.parse(raw);
        if (saved.reset === true) this.resetVersion = ++this.version;
        // Clicks made on this visit before the session resolved take priority.
        if (Array.isArray(saved.changes)) {
          for (const pair of saved.changes) {
            if (!Array.isArray(pair)) continue;
            const [id, on] = pair;
            if (typeof id === "string" && typeof on === "boolean" && !this.changes.has(id)) {
              this.changes.set(id, { on, version: ++this.version });
            }
          }
        }
      }
    } catch {
      // Storage may be blocked or contain an invalid entry.
    }
    this.key = key;
    if (this.waiting) this.persist();
  }

  detach() {
    this.key = undefined;
  }

  private persist() {
    if (!this.key) return;
    try {
      if (!this.waiting) window.sessionStorage.removeItem(this.key);
      else window.sessionStorage.setItem(this.key, JSON.stringify({
        reset: this.resetVersion > 0,
        changes: Array.from(this.changes, ([id, change]) => [id, change.on])
      }));
    } catch {
      // Keep the in-memory queue if browser storage isn't available.
    }
  }

  set(id: string, on: boolean) {
    this.version += 1;
    this.changes.set(id, { on, version: this.version });
    this.persist();
  }

  /** The visitor removed everything. */
  reset() {
    this.version += 1;
    this.resetVersion = this.version;
    this.changes.clear();
    this.persist();
  }

  /** Forgets every click, for example because another account took over. */
  discard() {
    this.detach();
    this.version += 1;
    this.resetVersion = 0;
    this.changes.clear();
  }

  /** Forgets removals made while someone else's progress was on screen. Added items still count. */
  discardRemovals() {
    this.resetVersion = 0;
    for (const [id, change] of this.changes) {
      if (!change.on) this.changes.delete(id);
    }
  }

  get waiting(): boolean {
    return this.resetVersion > 0 || this.changes.size > 0;
  }

  /** Take this before a save and give it to `confirm` after. Later clicks then stay in the queue. */
  mark(): number {
    return this.version;
  }

  /** The server saved everything up to `mark`, or only `id` when the save was for one item. */
  confirm(mark: number, id?: string) {
    if (id === undefined && this.resetVersion <= mark) this.resetVersion = 0;
    for (const [changedId, change] of this.changes) {
      if (change.version <= mark && (id === undefined || changedId === id)) this.changes.delete(changedId);
    }
    this.persist();
  }

  applyTo(saved: Iterable<string>): string[] {
    const ids = new Set(this.resetVersion > 0 ? [] : saved);
    for (const [id, { on }] of this.changes) {
      if (on) ids.add(id);
      else ids.delete(id);
    }
    return Array.from(ids);
  }
}

/**
 * Reads saved progress and asks again until there is an answer. A failed read is null. It must never
 * count as empty progress, because the next save would then erase what the account has.
 * Returns a function that stops it.
 */
export function loadUntilAnswered(
  load: () => Promise<string[] | null>,
  onAnswer: (saved: string[]) => void
): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wait = FIRST_RETRY_MS;

  async function attempt() {
    const saved = await load();
    if (stopped) return;
    if (saved) {
      onAnswer(saved);
      return;
    }
    timer = setTimeout(() => void attempt(), wait);
    wait = Math.min(wait * 2, MAX_RETRY_MS);
  }
  void attempt();

  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
