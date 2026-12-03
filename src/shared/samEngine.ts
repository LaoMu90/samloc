import type { Card, ComboType, EvaluatedCombo, Rank, Suit } from './types';

export const SUITS: Suit[] = ['S', 'C', 'D', 'H'];
export const RANKS: Rank[] = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

export const RANK_LABEL: Record<Rank, string> = {
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
  15: '2',
};

export const SUIT_SYMBOL: Record<Suit, string> = {
  S: '♠',
  C: '♣',
  D: '♦',
  H: '♥',
};

export function createStandardDeck(): Card[] {
  const deck: Card[] = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) {
      deck.push({ id: `${rank}${suit}`, rank, suit });
    }
  }
  return deck;
}

export function cardDisplayLabel(card: Card): string {
  return `${RANK_LABEL[card.rank]}${SUIT_SYMBOL[card.suit]}`;
}

export function isRedSuit(suit: Suit): boolean {
  return suit === 'D' || suit === 'H';
}

export function sortCardsByRank(cards: Card[]): Card[] {
  const suitOrder: Record<Suit, number> = { S: 0, C: 1, D: 2, H: 3 };
  return [...cards].sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return suitOrder[a.suit] - suitOrder[b.suit];
  });
}

export function sortCardsGrouped(cards: Card[]): Card[] {
  const sorted = sortCardsByRank(cards);
  const counts = new Map<Rank, Card[]>();
  for (const c of sorted) {
    const arr = counts.get(c.rank) ?? [];
    arr.push(c);
    counts.set(c.rank, arr);
  }
  const quads: Card[] = [];
  const triples: Card[] = [];
  const pairs: Card[] = [];
  const singles: Card[] = [];
  for (const rank of RANKS) {
    const group = counts.get(rank);
    if (!group) continue;
    if (group.length === 4) quads.push(...group);
    else if (group.length === 3) triples.push(...group);
    else if (group.length === 2) pairs.push(...group);
    else singles.push(...group);
  }
  return [...singles, ...pairs, ...triples, ...quads];
}

/**
 * Evaluates a set of cards into a legal Vietnamese Sâm Lốc combination.
 * Sâm Lốc rules:
 * - Suits do NOT determine rank strength.
 * - Straight (Sảnh): >= 3 consecutive cards.
 *   Allowed special straights: A-2-3... (A=1, 2=2, 3=3), 2-3-4... (2=2, 3=3, 4=4),
 *   and standard 3-4-5...Q-K-A (A=14).
 *   Forbidden: K-A-2 (wrapping around A to 2).
 */
export function evaluateCombo(cards: Card[]): EvaluatedCombo | null {
  if (!cards || cards.length === 0) return null;

  // Check duplicate card IDs
  const idSet = new Set(cards.map((c) => c.id));
  if (idSet.size !== cards.length) return null;

  const sorted = sortCardsByRank(cards);
  const n = sorted.length;

  if (n === 1) {
    const c = sorted[0];
    return {
      type: 'SINGLE',
      length: 1,
      highValue: c.rank,
      label: c.rank === 15 ? 'Heo (2)' : `Lá ${RANK_LABEL[c.rank]}`,
      cards: sorted,
    };
  }

  const allSameRank = sorted.every((c) => c.rank === sorted[0].rank);
  if (allSameRank) {
    const r = sorted[0].rank;
    if (n === 2) {
      return {
        type: 'PAIR',
        length: 2,
        highValue: r,
        label: r === 15 ? 'Đôi Heo (2)' : `Đôi ${RANK_LABEL[r]}`,
        cards: sorted,
      };
    }
    if (n === 3) {
      return {
        type: 'TRIPLE',
        length: 3,
        highValue: r,
        label: `Sám ${RANK_LABEL[r]}`,
        cards: sorted,
      };
    }
    if (n === 4) {
      return {
        type: 'FOUR_OF_A_KIND',
        length: 4,
        highValue: r,
        label: `Tứ quý ${RANK_LABEL[r]}`,
        cards: sorted,
      };
    }
    return null;
  }

  // Check Straight (>= 3 unique ranks)
  if (n >= 3) {
    const uniqueRanks = new Set(sorted.map((c) => c.rank));
    if (uniqueRanks.size !== n) return null;

    // Case 1: Standard straight without 2 (ranks 3..14, where A=14)
    const hasTwo = uniqueRanks.has(15);
    if (!hasTwo) {
      let consecutive = true;
      for (let i = 1; i < n; i++) {
        if (sorted[i].rank !== sorted[i - 1].rank + 1) {
          consecutive = false;
          break;
        }
      }
      if (consecutive) {
        const low = sorted[0].rank;
        const high = sorted[n - 1].rank;
        return {
          type: 'STRAIGHT',
          length: n,
          highValue: high,
          label: `Sảnh ${n} (${RANK_LABEL[low]}–${RANK_LABEL[high]})`,
          cards: sorted,
        };
      }
    } else {
      // Case 2: Low straight involving 2 (A=1, 2=2, 3=3 ... max up to K=13, NEVER K-A-2)
      // Remap: 14 (A) -> 1, 15 (2) -> 2, others stay 3..13
      const remapped = sorted
        .map((c) => ({
          card: c,
          seqVal: c.rank === 14 ? 1 : c.rank === 15 ? 2 : c.rank,
        }))
        .sort((a, b) => a.seqVal - b.seqVal);

      // Must NOT contain both King (13) and Ace (1) and 2 (2) unless it's length 13 (impossible with 10-card hand)
      let consecutive = true;
      for (let i = 1; i < remapped.length; i++) {
        if (remapped[i].seqVal !== remapped[i - 1].seqVal + 1) {
          consecutive = false;
          break;
        }
      }
      if (consecutive) {
        const orderedCards = remapped.map((x) => x.card);
        const lowRank = orderedCards[0].rank;
        const highRank = orderedCards[orderedCards.length - 1].rank;
        const highVal = remapped[remapped.length - 1].seqVal;
        return {
          type: 'STRAIGHT',
          length: n,
          highValue: highVal,
          label: `Sảnh ${n} (${RANK_LABEL[lowRank]}–${RANK_LABEL[highRank]})`,
          cards: orderedCards,
        };
      }
    }
  }

  return null;
}

/**
 * Checks if `play` legally beats `tableCombo` in Vietnamese Sâm Lốc.
 * Remember: Sâm Lốc ignores suit, so rank/highValue must be strictly greater.
 * Special rule: Four of a Kind (Tứ quý) beats a single 2 (Heo) or a smaller Four of a Kind.
 */
export function canBeat(
  play: EvaluatedCombo,
  tableCombo: EvaluatedCombo | null
): { valid: boolean; isChatHeo: boolean; reason?: string } {
  if (!tableCombo) {
    return { valid: true, isChatHeo: false };
  }

  // Tứ quý chặt 1 lá 2 (Heo)
  if (
    tableCombo.type === 'SINGLE' &&
    tableCombo.highValue === 15 &&
    play.type === 'FOUR_OF_A_KIND'
  ) {
    return { valid: true, isChatHeo: true };
  }

  if (play.type !== tableCombo.type) {
    return {
      valid: false,
      isChatHeo: false,
      reason: 'Phải đánh cùng loại bộ bài lớn hơn (hoặc dùng Tứ quý chặt 2).',
    };
  }

  if (play.type === 'STRAIGHT' && play.length !== tableCombo.length) {
    return {
      valid: false,
      isChatHeo: false,
      reason: `Sảnh chặn phải cùng độ dài (${tableCombo.length} lá).`,
    };
  }

  if (play.highValue > tableCombo.highValue) {
    const isChatTuQuy = play.type === 'FOUR_OF_A_KIND';
    return { valid: true, isChatHeo: isChatTuQuy };
  }

  return {
    valid: false,
    isChatHeo: false,
    reason: 'Giá trị bộ bài phải lớn hơn hẳn (Sâm Lốc không tính chất).',
  };
}

/**
 * Checks Vietnamese Sâm Lốc "Ăn trắng" (Instant Win) on a 10-card starting hand:
 * 1. Sảnh rồng 10 lá (10-card straight)
 * 2. Tứ quý 2 (Four 2s)
 * 3. Đồng màu 10 lá (All 10 cards Red or all 10 cards Black)
 * 4. 5 đôi (Five pairs)
 * 5. 3 sám cô (Three triples)
 */
export function checkInstantWin(hand: Card[]): { win: boolean; reasonLabel: string } | null {
  if (hand.length !== 10) return null;

  const straightCheck = evaluateCombo(hand);
  if (straightCheck && straightCheck.type === 'STRAIGHT' && straightCheck.length === 10) {
    return { win: true, reasonLabel: 'Ăn trắng — Sảnh Rồng 10 lá' };
  }

  const rankCounts = new Map<Rank, number>();
  for (const c of hand) {
    rankCounts.set(c.rank, (rankCounts.get(c.rank) ?? 0) + 1);
  }

  if ((rankCounts.get(15) ?? 0) === 4) {
    return { win: true, reasonLabel: 'Ăn trắng — Tứ quý Heo (2)' };
  }

  const allRed = hand.every((c) => isRedSuit(c.suit));
  const allBlack = hand.every((c) => !isRedSuit(c.suit));
  if (allRed || allBlack) {
    return {
      win: true,
      reasonLabel: allRed ? 'Ăn trắng — 10 lá Đồng Màu Đỏ' : 'Ăn trắng — 10 lá Đồng Màu Đen',
    };
  }

  let pairCount = 0;
  let tripleCount = 0;
  for (const count of rankCounts.values()) {
    if (count >= 4) {
      pairCount += 2;
      tripleCount += 1;
    } else if (count === 3) {
      tripleCount += 1;
      pairCount += 1;
    } else if (count === 2) {
      pairCount += 1;
    }
  }

  if (tripleCount >= 3) {
    return { win: true, reasonLabel: 'Ăn trắng — 3 Sám Cô' };
  }

  if (pairCount >= 5) {
    return { win: true, reasonLabel: 'Ăn trắng — 5 Đôi' };
  }

  return null;
}

/**
 * Checks whether playing `cards` would finish the hand with a 2 (Heo) — "Thối 2".
 * In Sâm Lốc, a player cannot legally win by playing 2 as their final card(s)
 * unless they have no other cards left (which triggers Thối 2 penalty, or we block
 * finishing with 2 when other moves exist).
 */
export function isEndingOnTwo(hand: Card[], playCards: Card[]): boolean {
  if (playCards.length !== hand.length) return false;
  return playCards.every((c) => c.rank === 15);
}

/**
 * Generates candidate legal plays from a hand that beat `tableCombo`.
 * Respects Sâm Lốc's "Báo 1 lá" defense rule if `mustBlockSingle` is true.
 */
export function findValidMoves(
  hand: Card[],
  tableCombo: EvaluatedCombo | null,
  mustBlockSingle = false
): EvaluatedCombo[] {
  const sorted = sortCardsByRank(hand);
  const results: EvaluatedCombo[] = [];

  const byRank = new Map<Rank, Card[]>();
  for (const c of sorted) {
    const arr = byRank.get(c.rank) ?? [];
    arr.push(c);
    byRank.set(c.rank, arr);
  }

  const addIfLegal = (cards: Card[]) => {
    const combo = evaluateCombo(cards);
    if (!combo) return;
    if (!canBeat(combo, tableCombo).valid) return;
    // Prevent finishing with 2 if there are other cards or if play is purely 2s as last move
    if (isEndingOnTwo(hand, cards) && hand.length > 0) {
      // Allow only if player literally ONLY holds 2s (handled by server as Thối 2)
      const allTwos = hand.every((c) => c.rank === 15);
      if (!allTwos) return;
    }
    results.push(combo);
  };

  // 1. Singles
  if (!tableCombo || tableCombo.type === 'SINGLE') {
    for (const [rank, group] of byRank.entries()) {
      if (tableCombo && rank <= tableCombo.highValue) continue;
      addIfLegal([group[0]]);
    }
  }

  // 2. Pairs
  if (!tableCombo || tableCombo.type === 'PAIR') {
    for (const [rank, group] of byRank.entries()) {
      if (group.length >= 2) {
        if (tableCombo && rank <= tableCombo.highValue) continue;
        addIfLegal(group.slice(0, 2));
      }
    }
  }

  // 3. Triples
  if (!tableCombo || tableCombo.type === 'TRIPLE') {
    for (const [rank, group] of byRank.entries()) {
      if (group.length >= 3) {
        if (tableCombo && rank <= tableCombo.highValue) continue;
        addIfLegal(group.slice(0, 3));
      }
    }
  }

  // 4. Four of a kind (also beats single 2!)
  if (
    !tableCombo ||
    tableCombo.type === 'FOUR_OF_A_KIND' ||
    (tableCombo.type === 'SINGLE' && tableCombo.highValue === 15)
  ) {
    for (const [, group] of byRank.entries()) {
      if (group.length === 4) {
        addIfLegal(group);
      }
    }
  }

  // 5. Straights
  if (!tableCombo || tableCombo.type === 'STRAIGHT') {
    const targetLen = tableCombo ? tableCombo.length : null;
    // Build standard sequence 3..14 (A=14)
    const standardSeq: Card[] = [];
    for (let r = 3 as Rank; r <= 14; r = (r + 1) as Rank) {
      const grp = byRank.get(r);
      if (grp && grp.length > 0) {
        standardSeq.push(grp[0]);
      } else {
        extractStraightsFromRun(standardSeq, targetLen, addIfLegal);
        standardSeq.length = 0;
      }
    }
    extractStraightsFromRun(standardSeq, targetLen, addIfLegal);

    // Build low sequence A(1)-2(2)-3..13
    const lowRanks: Rank[] = [14, 15, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
    const lowSeq: Card[] = [];
    for (const r of lowRanks) {
      const grp = byRank.get(r);
      if (grp && grp.length > 0) {
        lowSeq.push(grp[0]);
      } else {
        extractStraightsFromRun(lowSeq, targetLen, addIfLegal, true);
        lowSeq.length = 0;
      }
    }
    extractStraightsFromRun(lowSeq, targetLen, addIfLegal, true);
  }

  // Deduplicate by card IDs signature
  const seen = new Set<string>();
  let unique = results.filter((combo) => {
    const key = combo.cards.map((c) => c.id).sort().join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // If next player has 1 card left and we're considering singles, prioritize highest single
  if (mustBlockSingle) {
    const singles = unique.filter((m) => m.type === 'SINGLE');
    if (singles.length > 0) {
      const maxSingleVal = Math.max(...singles.map((s) => s.highValue));
      const nonSingles = unique.filter((m) => m.type !== 'SINGLE');
      const highestSingles = singles.filter((s) => s.highValue === maxSingleVal);
      unique = [...nonSingles, ...highestSingles];
    }
  }

  // Sort suggestions nicely: multi-card combos or lowest winning moves first
  unique.sort((a, b) => {
    if (!tableCombo) {
      // Opening a trick: prefer straights/pairs/triples to shed cards, then low singles
      if (b.length !== a.length) return b.length - a.length;
      return a.highValue - b.highValue;
    }
    return a.highValue - b.highValue;
  });

  return unique;
}

function extractStraightsFromRun(
  run: Card[],
  targetLen: number | null,
  onFound: (cards: Card[]) => void,
  requireTwo = false
) {
  if (run.length < 3) return;
  const minLen = targetLen ?? 3;
  const maxLen = targetLen ?? run.length;
  for (let len = minLen; len <= Math.min(maxLen, run.length); len++) {
    for (let start = 0; start <= run.length - len; start++) {
      const slice = run.slice(start, start + len);
      if (requireTwo && !slice.some((c) => c.rank === 15)) continue;
      onFound(slice);
    }
  }
}

export function getComboTypeName(type: ComboType): string {
  switch (type) {
    case 'SINGLE':
      return 'Lẻ';
    case 'PAIR':
      return 'Đôi';
    case 'TRIPLE':
      return 'Sám cô';
    case 'FOUR_OF_A_KIND':
      return 'Tứ quý';
    case 'STRAIGHT':
      return 'Sảnh';
  }
}
