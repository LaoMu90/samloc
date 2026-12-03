import fs from 'fs';
import path from 'path';
import type { LeaderboardEntry, MatchRecord } from '../src/shared/types.ts';

interface PersistedData {
  leaderboard: Record<string, LeaderboardEntry>;
  matchHistory: MatchRecord[];
  antiCheatBlockedCount: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'samloc-store.json');
const MAX_MATCH_HISTORY = 120;

export class PersistentStore {
  private data: PersistedData = {
    leaderboard: {},
    matchHistory: [],
    antiCheatBlockedCount: 0,
  };

  constructor() {
    this.ensureDir();
    this.load();
  }

  private ensureDir(): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  private load(): void {
    try {
      // Confinement check
      if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) return;
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedData>;
        this.data = {
          leaderboard: parsed.leaderboard && typeof parsed.leaderboard === 'object' ? parsed.leaderboard : {},
          matchHistory: Array.isArray(parsed.matchHistory) ? parsed.matchHistory : [],
          antiCheatBlockedCount:
            typeof parsed.antiCheatBlockedCount === 'number' ? parsed.antiCheatBlockedCount : 0,
        };
      }
    } catch {
      // Start clean if file is corrupted or absent
      this.data = {
        leaderboard: {},
        matchHistory: [],
        antiCheatBlockedCount: 0,
      };
    }
  }

  private save(): void {
    try {
      this.ensureDir();
      if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) return;
      const tmpPath = path.resolve(DATA_DIR, `samloc-store.${process.pid}.tmp`);
      fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmpPath, STORE_PATH);
    } catch {
      // Non-fatal persistence error in read-only environments
    }
  }

  public recordMatch(
    match: MatchRecord,
    humanParticipants: Array<{ playerName: string; isWinner: boolean; chipDelta: number; isSamWin: boolean }>
  ): void {
    this.data.matchHistory.unshift(match);
    if (this.data.matchHistory.length > MAX_MATCH_HISTORY) {
      this.data.matchHistory.length = MAX_MATCH_HISTORY;
    }

    const now = Date.now();
    for (const p of humanParticipants) {
      const key = p.playerName.trim().toLowerCase();
      if (!key) continue;
      const existing = this.data.leaderboard[key] ?? {
        playerKey: key,
        playerName: p.playerName.trim(),
        wins: 0,
        gamesPlayed: 0,
        samWins: 0,
        bestStreak: 0,
        currentStreak: 0,
        totalNetChips: 0,
        lastPlayedAt: now,
      };

      existing.playerName = p.playerName.trim();
      existing.gamesPlayed += 1;
      existing.totalNetChips += p.chipDelta;
      existing.lastPlayedAt = now;

      if (p.isWinner) {
        existing.wins += 1;
        existing.currentStreak += 1;
        if (existing.currentStreak > existing.bestStreak) {
          existing.bestStreak = existing.currentStreak;
        }
        if (p.isSamWin) {
          existing.samWins += 1;
        }
      } else {
        existing.currentStreak = 0;
      }

      this.data.leaderboard[key] = existing;
    }

    this.save();
  }

  public incrementBlockedViolations(): void {
    this.data.antiCheatBlockedCount += 1;
    this.save();
  }

  public getLeaderboard(limit = 50): LeaderboardEntry[] {
    return Object.values(this.data.leaderboard)
      .sort((a, b) => {
        // Primary sort strictly by number of wins (số ván thắng) as requested
        if (b.wins !== a.wins) return b.wins - a.wins;
        // Tie-breakers: win rate, samWins, totalNetChips
        const rateA = a.gamesPlayed > 0 ? a.wins / a.gamesPlayed : 0;
        const rateB = b.gamesPlayed > 0 ? b.wins / b.gamesPlayed : 0;
        if (Math.abs(rateB - rateA) > 0.001) return rateB - rateA;
        if (b.samWins !== a.samWins) return b.samWins - a.samWins;
        return b.totalNetChips - a.totalNetChips;
      })
      .slice(0, limit);
  }

  public getMatchHistory(roomId?: string, limit = 50): MatchRecord[] {
    const filtered = roomId
      ? this.data.matchHistory.filter((m) => m.roomId === roomId)
      : this.data.matchHistory;
    return filtered.slice(0, limit);
  }

  public getBlockedViolationsCount(): number {
    return this.data.antiCheatBlockedCount;
  }
}

export const store = new PersistentStore();
