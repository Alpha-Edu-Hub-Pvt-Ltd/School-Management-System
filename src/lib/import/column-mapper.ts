import { normalizeHeaderText, tokenizeHeader } from '@/lib/import/header-detector';
import type {
  ColumnMappingEntry,
  DetectedHeaderColumn,
  ImportFieldDefinition,
  ImportModuleSchema,
  MappingAnalysisResult,
  MappingConflict,
  MappingMatchConfidence,
  RequiredFieldStatus,
} from '@/lib/import/types';

function bigrams(str: string): string[] {
  const compact = str.replace(/\s+/g, '');
  if (compact.length < 2) return compact ? [compact] : [];
  const pairs: string[] = [];
  for (let i = 0; i < compact.length - 1; i++) {
    pairs.push(compact.slice(i, i + 2));
  }
  return pairs;
}

export function computeHeaderSimilarity(a: string, b: string): number {
  const normA = normalizeHeaderText(a);
  const normB = normalizeHeaderText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const tokensA = tokenizeHeader(normA);
  const tokensB = tokenizeHeader(normB);
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let tokenOverlap = 0;
  setA.forEach((tok) => {
    if (setB.has(tok)) tokenOverlap++;
  });
  const jaccard =
    setA.size + setB.size - tokenOverlap > 0
      ? tokenOverlap / (setA.size + setB.size - tokenOverlap)
      : 0;

  const biA = bigrams(normA);
  const biB = bigrams(normB);
  if (biA.length === 0 || biB.length === 0) return jaccard;

  const countsB = new Map<string, number>();
  for (const bg of biB) {
    countsB.set(bg, (countsB.get(bg) ?? 0) + 1);
  }
  let biHits = 0;
  for (const bg of biA) {
    const rem = countsB.get(bg) ?? 0;
    if (rem > 0) {
      biHits++;
      countsB.set(bg, rem - 1);
    }
  }
  const dice = (2 * biHits) / (biA.length + biB.length);
  return Math.max(dice, jaccard);
}

interface CandidateScore<TFieldKey extends string> {
  colIndex: number;
  fieldKey: TFieldKey;
  score: number;
  confidence: MappingMatchConfidence;
  matchedAlias?: string;
}

function scoreColumnAgainstField<TFieldKey extends string>(
  col: DetectedHeaderColumn,
  field: ImportFieldDefinition<TFieldKey>
): CandidateScore<TFieldKey> | null {
  const fullNorm = col.normalizedLabel;
  const leafNorm = col.normalizedLeaf;
  if (!fullNorm && !leafNorm) return null;

  const fullTokens = new Set(tokenizeHeader(fullNorm));
  const negativePenalty =
    field.negativeHints?.some((hint) => {
      const normHint = normalizeHeaderText(hint);
      return normHint ? fullTokens.has(normHint) : false;
    })
      ? 0.45
      : 0;

  const contextBonus =
    field.contextHints?.some((hint) => {
      const normHint = normalizeHeaderText(hint);
      return normHint ? fullTokens.has(normHint) : false;
    })
      ? 0.05
      : 0;

  const candidatesToCompare = Array.from(new Set([fullNorm, leafNorm].filter(Boolean)));
  const fieldKeyNorm = normalizeHeaderText(field.key);
  const fieldLabelNorm = normalizeHeaderText(field.label);

  let bestScore = 0;
  let bestConfidence: MappingMatchConfidence = 'unmapped';
  let bestAlias: string | undefined;

  for (const headerText of candidatesToCompare) {
    if (headerText === fieldKeyNorm || headerText === fieldLabelNorm) {
      const score = Math.min(1, 0.99 - negativePenalty + contextBonus);
      if (score > bestScore) {
        bestScore = score;
        bestConfidence = 'exact';
        bestAlias = headerText === fieldKeyNorm ? field.key : field.label;
      }
    }

    for (const synonym of field.synonyms) {
      const synNorm = normalizeHeaderText(synonym);
      if (!synNorm) continue;

      if (headerText === synNorm) {
        const isFullComposite = headerText === fullNorm && fullNorm !== leafNorm;
        const base = isFullComposite ? 0.98 : 0.94;
        const score = Math.min(1, base - negativePenalty + contextBonus);
        if (score > bestScore) {
          bestScore = score;
          bestConfidence = 'synonym';
          bestAlias = synonym;
        }
      } else {
        const synTokens = tokenizeHeader(synNorm);
        const headerTokenSet = new Set(tokenizeHeader(headerText));
        const allSynTokensContained =
          synTokens.length >= 2 && synTokens.every((tok) => headerTokenSet.has(tok));

        if (allSynTokensContained) {
          const coverageRatio =
            headerTokenSet.size > 0 ? synTokens.length / headerTokenSet.size : 0;
          const score = Math.max(
            0,
            Math.min(0.95, 0.85 + coverageRatio * 0.08 - negativePenalty + contextBonus)
          );
          if (score > bestScore) {
            bestScore = score;
            bestConfidence = 'synonym';
            bestAlias = synonym;
          }
        } else {
          const sim = computeHeaderSimilarity(headerText, synNorm);
          if (sim >= 0.78) {
            const score = Math.max(0, sim * 0.9 - negativePenalty + contextBonus);
            if (score > bestScore) {
              bestScore = score;
              bestConfidence = 'fuzzy';
              bestAlias = synonym;
            }
          }
        }
      }
    }
  }

  if (bestScore < 0.7) return null;

  return {
    colIndex: col.colIndex,
    fieldKey: field.key,
    score: Math.round(bestScore * 1000) / 1000,
    confidence: bestConfidence,
    matchedAlias: bestAlias,
  };
}

/**
 * Automatically pairs detected spreadsheet columns to module schema target fields using
 * greedy bipartite matching over exact, synonym, contextual, and fuzzy scores.
 */
export function autoMapColumns<TFieldKey extends string, TRecord>(
  columns: DetectedHeaderColumn[],
  schema: ImportModuleSchema<TFieldKey, TRecord>
): ColumnMappingEntry<TFieldKey>[] {
  const scoredCandidates: CandidateScore<TFieldKey>[] = [];

  for (const col of columns) {
    for (const field of schema.fields) {
      const candidate = scoreColumnAgainstField(col, field);
      if (candidate) {
        scoredCandidates.push(candidate);
      }
    }
  }

  scoredCandidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.colIndex - b.colIndex;
  });

  const assignedByCol = new Map<number, CandidateScore<TFieldKey>>();
  const usedFields = new Set<TFieldKey>();

  for (const candidate of scoredCandidates) {
    if (assignedByCol.has(candidate.colIndex)) continue;
    if (usedFields.has(candidate.fieldKey)) continue;
    assignedByCol.set(candidate.colIndex, candidate);
    usedFields.add(candidate.fieldKey);
  }

  return columns.map((col) => {
    const match = assignedByCol.get(col.colIndex);
    return {
      colIndex: col.colIndex,
      sourceHeader: col.displayLabel,
      leafHeader: col.leafHeader,
      sampleValues: col.sampleValues,
      isMergedHeader: col.isMergedHeader,
      targetField: match ? match.fieldKey : null,
      confidence: match ? match.confidence : 'unmapped',
      score: match ? match.score : 0,
      matchedAlias: match?.matchedAlias,
      isManualOverride: false,
    };
  });
}

/**
 * Updates the manual mapping for a single source column (or sets it to null to ignore).
 */
export function applyManualColumnMapping<TFieldKey extends string>(
  mappings: ColumnMappingEntry<TFieldKey>[],
  colIndex: number,
  targetField: TFieldKey | null
): ColumnMappingEntry<TFieldKey>[] {
  return mappings.map((entry) => {
    if (entry.colIndex !== colIndex) return entry;
    return {
      ...entry,
      targetField,
      confidence: targetField ? 'manual' : 'unmapped',
      score: targetField ? 1 : 0,
      matchedAlias: undefined,
      isManualOverride: true,
    };
  });
}

/**
 * Checks required-field coverage and detects duplicate target-field assignments.
 */
export function analyzeMappingState<TFieldKey extends string, TRecord>(
  mappings: ColumnMappingEntry<TFieldKey>[],
  schema: ImportModuleSchema<TFieldKey, TRecord>
): MappingAnalysisResult<TFieldKey> {
  const colsByTarget = new Map<TFieldKey, ColumnMappingEntry<TFieldKey>[]>();
  const fieldByKey = new Map(schema.fields.map((f) => [f.key, f]));

  for (const entry of mappings) {
    if (!entry.targetField) continue;
    const list = colsByTarget.get(entry.targetField) ?? [];
    list.push(entry);
    colsByTarget.set(entry.targetField, list);
  }

  const conflicts: MappingConflict<TFieldKey>[] = [];
  colsByTarget.forEach((entries, targetField) => {
    if (entries.length > 1) {
      conflicts.push({
        targetField,
        fieldLabel: fieldByKey.get(targetField)?.label ?? targetField,
        conflictingColIndices: entries.map((e) => e.colIndex),
        conflictingHeaders: entries.map((e) => e.sourceHeader),
      });
    }
  });

  const requiredStatuses: RequiredFieldStatus<TFieldKey>[] = schema.requiredFields.map((req) => {
    const directCols = colsByTarget.get(req.fieldKey);
    if (directCols && directCols.length > 0) {
      return {
        fieldKey: req.fieldKey,
        label: req.label,
        satisfied: true,
        satisfiedByColIndex: directCols[0].colIndex,
        satisfiedViaField: req.fieldKey,
      };
    }

    if (req.satisfiedByAnyOf) {
      for (const altKey of req.satisfiedByAnyOf) {
        const altCols = colsByTarget.get(altKey);
        if (altCols && altCols.length > 0) {
          return {
            fieldKey: req.fieldKey,
            label: req.label,
            satisfied: true,
            satisfiedByColIndex: altCols[0].colIndex,
            satisfiedViaField: altKey,
          };
        }
      }
    }

    return {
      fieldKey: req.fieldKey,
      label: req.label,
      satisfied: false,
    };
  });

  const missingRequiredFields = requiredStatuses.filter((status) => !status.satisfied);

  return {
    mappings,
    conflicts,
    requiredStatuses,
    missingRequiredFields,
    isReadyToValidate: conflicts.length === 0 && missingRequiredFields.length === 0,
  };
}
