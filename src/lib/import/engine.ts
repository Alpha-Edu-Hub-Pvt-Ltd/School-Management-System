import type {
  ColumnMappingEntry,
  ImportDatasetValidationResult,
  ImportModuleSchema,
  ValidatedImportRow,
  ValidationIssue,
} from '@/lib/import/types';

/**
 * Executes mapped row extraction, module-specific validation/coercion, and in-file
 * duplicate detection uniformly for any `ImportModuleSchema`.
 */
export function transformAndValidateDataset<TFieldKey extends string, TRecord>(
  grid: string[][],
  dataStartRowIndex: number,
  mappings: ColumnMappingEntry<TFieldKey>[],
  schema: ImportModuleSchema<TFieldKey, TRecord>
): ImportDatasetValidationResult<TRecord> {
  const activeMappings = mappings.filter((m) => m.targetField !== null);
  const rows: ValidatedImportRow<TRecord>[] = [];
  let truncatedRowCount = 0;

  for (let r = dataStartRowIndex; r < grid.length; r++) {
    const rawRow = grid[r] || [];
    const hasAnyValue = rawRow.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const mappedValues: Partial<Record<TFieldKey, string>> = {};
    let hasMappedValue = false;

    for (const mapping of activeMappings) {
      if (!mapping.targetField) continue;
      const cellValue = String(rawRow[mapping.colIndex] ?? '').trim();
      mappedValues[mapping.targetField] = cellValue;
      if (cellValue !== '') hasMappedValue = true;
    }

    if (!hasMappedValue) continue;

    if (rows.length >= schema.maxRows) {
      truncatedRowCount++;
      continue;
    }

    const sourceRowNumber = r + 1;
    const { record, issues } = schema.validateRow(mappedValues, {
      sourceRowNumber,
      rawRow,
    });

    rows.push({
      sourceRowNumber,
      record,
      issues: [...issues],
      isValid: !issues.some((i) => i.severity === 'error'),
      isDuplicateInFile: false,
      duplicateFields: [],
    });
  }

  // Generic in-file duplicate detection driven by schema.getDuplicateCheckValues
  if (schema.getDuplicateCheckValues) {
    const seenByKey = new Map<string, number[]>();

    rows.forEach((row, idx) => {
      const checks = schema.getDuplicateCheckValues?.(row.record) ?? [];
      for (const item of checks) {
        const cleanVal = item.value.trim().toLowerCase();
        if (!cleanVal) continue;
        const compositeKey = `${item.key}::${cleanVal}`;
        const list = seenByKey.get(compositeKey) ?? [];
        list.push(idx);
        seenByKey.set(compositeKey, list);
      }
    });

    seenByKey.forEach((indices, compositeKey) => {
      if (indices.length < 2) return;
      const [key] = compositeKey.split('::');
      const firstRowNumber = rows[indices[0]].sourceRowNumber;

      for (let i = 0; i < indices.length; i++) {
        const row = rows[indices[i]];
        const dupInfo = schema
          .getDuplicateCheckValues?.(row.record)
          .find((c) => c.key === key);
        const label = dupInfo?.label ?? key;

        row.isDuplicateInFile = true;
        if (!row.duplicateFields.includes(label)) {
          row.duplicateFields.push(label);
        }

        if (i > 0) {
          const dupIssue: ValidationIssue = {
            fieldKey: key,
            fieldLabel: label,
            severity: 'warning',
            code: 'DUPLICATE_IN_FILE',
            message: `Duplicate ${label} also appears at row ${firstRowNumber}`,
          };
          row.issues.push(dupIssue);
        }
      }
    });
  }

  const validRows = rows.filter((row) => row.isValid);
  const errorRowCount = rows.length - validRows.length;
  const warningRowCount = rows.filter((row) =>
    row.issues.some((issue) => issue.severity === 'warning')
  ).length;
  const duplicateInFileCount = rows.filter((row) => row.isDuplicateInFile).length;

  return {
    rows,
    validRows,
    errorRowCount,
    warningRowCount,
    duplicateInFileCount,
    ...(truncatedRowCount > 0 ? { truncatedRowCount } : {}),
  };
}
