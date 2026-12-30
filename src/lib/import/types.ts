import type { CellMergeSpan } from '@/lib/excel';

export type ImportModuleId =
  | 'student'
  | 'staff'
  | 'attendance'
  | 'exam_marks'
  | 'fee_records'
  | (string & {});

export type ImportFieldDataType =
  | 'string'
  | 'email'
  | 'phone'
  | 'date'
  | 'number'
  | 'integer'
  | 'enum'
  | 'boolean';

export interface ImportFieldDefinition<TFieldKey extends string = string> {
  readonly key: TFieldKey;
  readonly label: string;
  readonly required: boolean;
  readonly category: string;
  readonly dataType: ImportFieldDataType;
  readonly description?: string;
  readonly synonyms: readonly string[];
  readonly negativeHints?: readonly string[];
  readonly contextHints?: readonly string[];
  readonly virtualGroup?: boolean;
}

export interface ValidationIssue {
  fieldKey?: string;
  fieldLabel?: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface RowTransformResult<TRecord> {
  record: TRecord;
  issues: ValidationIssue[];
}

export interface RequiredFieldGroupConstraint<TFieldKey extends string = string> {
  readonly fieldKey: TFieldKey;
  readonly label: string;
  readonly satisfiedByAnyOf?: readonly TFieldKey[];
}

export interface ImportModuleSchema<
  TFieldKey extends string = string,
  TRecord = Record<string, unknown>,
> {
  readonly moduleId: ImportModuleId;
  readonly moduleLabel: string;
  readonly maxRows: number;
  readonly fields: readonly ImportFieldDefinition<TFieldKey>[];
  readonly requiredFields: readonly RequiredFieldGroupConstraint<TFieldKey>[];
  readonly validateRow: (
    mappedValues: Partial<Record<TFieldKey, string>>,
    context: { sourceRowNumber: number; rawRow: string[] }
  ) => RowTransformResult<TRecord>;
  readonly getDuplicateCheckValues?: (
    record: TRecord
  ) => ReadonlyArray<{ key: string; label: string; value: string }>;
}

export interface RawSheetInput {
  sheetName: string;
  grid: string[][];
  merges: CellMergeSpan[];
}

export interface DetectedHeaderColumn {
  colIndex: number;
  rawParts: string[];
  displayLabel: string;
  leafHeader: string;
  normalizedLabel: string;
  normalizedLeaf: string;
  sampleValues: string[];
  isMergedHeader: boolean;
}

export interface HeaderCandidateSummary {
  rowIndex: number;
  rowNumber: number;
  previewText: string;
  score: number;
  nonEmptyCount: number;
}

export interface HeaderDetectionResult {
  headerRowIndex: number;
  headerRowCount: 1 | 2;
  dataStartRowIndex: number;
  columns: DetectedHeaderColumn[];
  candidateRows: HeaderCandidateSummary[];
  expandedGrid: string[][];
  totalDataRowsEstimate: number;
}

export type MappingMatchConfidence =
  | 'exact'
  | 'synonym'
  | 'fuzzy'
  | 'manual'
  | 'unmapped';

export interface ColumnMappingEntry<TFieldKey extends string = string> {
  colIndex: number;
  sourceHeader: string;
  leafHeader: string;
  sampleValues: string[];
  isMergedHeader: boolean;
  targetField: TFieldKey | null;
  confidence: MappingMatchConfidence;
  score: number;
  matchedAlias?: string;
  isManualOverride: boolean;
}

export interface MappingConflict<TFieldKey extends string = string> {
  targetField: TFieldKey;
  fieldLabel: string;
  conflictingColIndices: number[];
  conflictingHeaders: string[];
}

export interface RequiredFieldStatus<TFieldKey extends string = string> {
  fieldKey: TFieldKey;
  label: string;
  satisfied: boolean;
  satisfiedByColIndex?: number;
  satisfiedViaField?: TFieldKey;
}

export interface MappingAnalysisResult<TFieldKey extends string = string> {
  mappings: ColumnMappingEntry<TFieldKey>[];
  conflicts: MappingConflict<TFieldKey>[];
  requiredStatuses: RequiredFieldStatus<TFieldKey>[];
  missingRequiredFields: RequiredFieldStatus<TFieldKey>[];
  isReadyToValidate: boolean;
}

export interface ValidatedImportRow<TRecord> {
  sourceRowNumber: number;
  record: TRecord;
  issues: ValidationIssue[];
  isValid: boolean;
  isDuplicateInFile: boolean;
  duplicateFields: string[];
}

export interface ImportDatasetValidationResult<TRecord> {
  rows: ValidatedImportRow<TRecord>[];
  validRows: ValidatedImportRow<TRecord>[];
  errorRowCount: number;
  warningRowCount: number;
  duplicateInFileCount: number;
  truncatedRowCount?: number;
}
