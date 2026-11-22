'use client';

import React from 'react';
import { Check, Copy } from 'lucide-react';

interface FormattedMessageProps {
  content: string;
}

/**
 * FormattedMessage parses standard markdown formatting into clean,
 * professional enterprise typography matching the platform design system.
 */
export const FormattedMessage: React.FC<FormattedMessageProps> = ({ content }) => {
  const [copiedIndex, setCopiedIndex] = React.useState<number | null>(null);

  const handleCopyCode = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  // Helper to render inline elements (bold, italic, inline code)
  const renderInline = (text: string): React.ReactNode => {
    // Regex splits by: `code`, **bold**, *italic*
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);

    return parts.map((part, i) => {
      if (!part) return null;

      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return (
          <code
            key={i}
            className="px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-800 font-mono text-[11px] font-medium border border-slate-300/40"
          >
            {part.slice(1, -1)}
          </code>
        );
      }

      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        return (
          <strong key={i} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }

      if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
        return (
          <em key={i} className="italic text-slate-700">
            {part.slice(1, -1)}
          </em>
        );
      }

      return <span key={i}>{part}</span>;
    });
  };

  // Split lines and group into structural blocks (paragraphs, lists, tables, code blocks, headers)
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let index = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 1. Code blocks (```)
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      const lang = line.trim().slice(3).trim();
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      const codeText = codeLines.join('\n');
      const blockIndex = index++;
      elements.push(
        <div
          key={`code-${blockIndex}`}
          className="my-2.5 rounded-xl overflow-hidden border border-slate-200 bg-slate-900 text-slate-100 font-mono text-[11px]"
        >
          <div className="px-3 py-1.5 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between text-[10px] text-slate-400">
            <span>{lang || 'code'}</span>
            <button
              onClick={() => handleCopyCode(codeText, blockIndex)}
              className="flex items-center gap-1 hover:text-white transition-colors"
            >
              {copiedIndex === blockIndex ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <pre className="p-3 overflow-x-auto leading-relaxed">{codeText}</pre>
        </div>
      );
      continue;
    }

    // 2. Markdown Tables (| Col1 | Col2 |)
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      const tableLines: string[] = [line];
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith('|') && lines[i + 1].trim().endsWith('|')) {
        i++;
        tableLines.push(lines[i]);
      }

      const parseCells = (rowStr: string) =>
        rowStr
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim());

      const headerCells = parseCells(tableLines[0]);
      const dataRows = tableLines
        .slice(1)
        .filter((r) => !r.replace(/[-| :]/g, '').trim().length === false) // skip divider row
        .map((r) => parseCells(r));

      elements.push(
        <div key={`table-${index++}`} className="my-2.5 overflow-x-auto rounded-xl border border-slate-200 shadow-2xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100/90 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                {headerCells.map((h, hi) => (
                  <th key={hi} className="px-3 py-2 text-[11px] font-semibold text-slate-800">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {dataRows.map((row, ri) => (
                <tr key={ri} className="hover:bg-slate-50/70 transition-colors">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 text-[11px] text-slate-700">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // 3. Headings
    if (line.startsWith('### ')) {
      elements.push(
        <h4 key={`h4-${index++}`} className="text-xs font-bold text-slate-900 mt-2.5 mb-1 tracking-tight">
          {renderInline(line.slice(4))}
        </h4>
      );
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h3 key={`h3-${index++}`} className="text-[13px] font-bold text-slate-900 mt-3 mb-1.5 tracking-tight border-b border-slate-200/60 pb-1">
          {renderInline(line.slice(3))}
        </h3>
      );
      continue;
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h2 key={`h2-${index++}`} className="text-sm font-bold text-slate-900 mt-3 mb-1.5 tracking-tight">
          {renderInline(line.slice(2))}
        </h2>
      );
      continue;
    }

    // 4. Blockquotes / Callout
    if (line.startsWith('> ')) {
      elements.push(
        <div key={`quote-${index++}`} className="my-2 pl-3 py-1 border-l-2 border-indigo-500 bg-indigo-50/40 rounded-r-lg text-xs text-slate-700 italic">
          {renderInline(line.slice(2))}
        </div>
      );
      continue;
    }

    // 5. Unordered List Items (- or *)
    if (/^(\s*)[-*]\s+/.test(line)) {
      const match = line.match(/^(\s*)[-*]\s+(.*)/);
      if (match) {
        const indentLevel = match[1].length >= 2;
        elements.push(
          <div
            key={`li-${index++}`}
            className={`flex items-start gap-2 text-xs leading-relaxed ${indentLevel ? 'ml-4 my-0.5' : 'my-1'}`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 flex-shrink-0" />
            <div className="flex-1 text-slate-700">{renderInline(match[2])}</div>
          </div>
        );
        continue;
      }
    }

    // 6. Ordered List Items (1. , 2. )
    if (/^\s*\d+\.\s+/.test(line)) {
      const match = line.match(/^\s*(\d+)\.\s+(.*)/);
      if (match) {
        elements.push(
          <div key={`oli-${index++}`} className="flex items-start gap-2 my-1 text-xs leading-relaxed">
            <span className="w-4 h-4 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
              {match[1]}
            </span>
            <div className="flex-1 text-slate-700">{renderInline(match[2])}</div>
          </div>
        );
        continue;
      }
    }

    // 7. Divider (--- or ***)
    if (line.trim() === '---' || line.trim() === '***') {
      elements.push(<hr key={`hr-${index++}`} className="my-2.5 border-slate-200" />);
      continue;
    }

    // 8. Empty lines
    if (!line.trim()) {
      elements.push(<div key={`sp-${index++}`} className="h-1.5" />);
      continue;
    }

    // 9. Standard paragraph
    elements.push(
      <p key={`p-${index++}`} className="text-xs leading-relaxed text-slate-700 my-1">
        {renderInline(line)}
      </p>
    );
  }

  return <div className="space-y-0.5">{elements}</div>;
};
