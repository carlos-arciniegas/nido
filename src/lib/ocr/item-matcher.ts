import type { InventoryItem, ReceiptImportLine } from "../types.ts";
import { createId, guessCategory, normalizeText } from "../utils.ts";
import type { ParsedReceiptLine } from "./receipt-parser.ts";

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1).fill(0);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        curr[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j++) {
      prev[j] = curr[j];
    }
  }
  return prev[b.length];
}

const STOPWORDS = new Set(["de", "la", "el", "los", "las", "con", "sin", "para", "en", "y", "x"]);

function tokenize(norm: string): string[] {
  return norm
    .split(" ")
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export function computeNameSimilarity(aRaw: string, bRaw: string): number {
  const a = normalizeText(aRaw);
  const b = normalizeText(bRaw);
  if (!a || !b) return 0;
  if (a === b) return 1;

  if (a.includes(b) || b.includes(a)) {
    const minLen = Math.min(a.length, b.length);
    const maxLen = Math.max(a.length, b.length);
    if (minLen >= 4) {
      return Math.max(0.72, minLen / maxLen);
    }
  }

  const tokensA = tokenize(a);
  const tokensB = tokenize(b);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  let matched = 0;
  for (const ta of tokensA) {
    if (
      tokensB.some(
        (tb) =>
          ta === tb ||
          (ta.length >= 4 && tb.length >= 4 && (ta.includes(tb) || tb.includes(ta)))
      )
    ) {
      matched += 1;
    }
  }

  const union = new Set([...tokensA, ...tokensB]).size;
  const jaccard = union > 0 ? matched / union : 0;
  const coverage = matched / Math.min(tokensA.length, tokensB.length);

  const maxChars = Math.max(a.length, b.length);
  const editScore = 1 - levenshtein(a, b) / maxChars;

  return Math.max(jaccard * 0.65 + coverage * 0.35, editScore);
}

export function matchParsedLinesToInventory(
  lines: ParsedReceiptLine[],
  inventory: InventoryItem[]
): ReceiptImportLine[] {
  return lines.map((line) => {
    let bestItem: InventoryItem | null = null;
    let bestScore = 0;

    for (const item of inventory) {
      const score = computeNameSimilarity(line.productName, item.name);
      if (score > bestScore) {
        bestScore = score;
        bestItem = item;
      }
    }

    if (bestItem && bestScore >= 0.55) {
      return {
        tempId: createId("line"),
        include: true,
        rawName: line.rawName,
        productName: bestItem.name,
        action: "match",
        matchedItemId: bestItem.id,
        matchConfidence: bestScore >= 0.78 ? "high" : "medium",
        category: bestItem.category,
        quantity: line.quantity,
        unit: bestItem.unit || line.unit,
        unitPrice: line.unitPrice,
        totalPrice: line.totalPrice,
        isHabitual: bestItem.is_habitual,
      };
    }

    return {
      tempId: createId("line"),
      include: true,
      rawName: line.rawName,
      productName: line.productName,
      action: "create",
      matchedItemId: null,
      matchConfidence: "none",
      category: line.category ?? guessCategory(line.productName),
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unitPrice,
      totalPrice: line.totalPrice,
      isHabitual: false,
    };
  });
}
