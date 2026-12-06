import React, { useState } from 'react';
import { Button } from './Button.js';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  sortable?: boolean;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  emptyMessage?: string;
  keyExtractor: (item: T) => string | number;
  totalCount?: number;
  page?: number;
  pageSize?: number;
  onPageChange?: (newPage: number) => void;
  onExport?: () => void;
}

export function DataTable<T>({
  columns,
  data,
  loading = false,
  emptyMessage = 'No records found.',
  keyExtractor,
  totalCount,
  page = 1,
  pageSize = 20,
  onPageChange,
  onExport,
}: DataTableProps<T>) {
  const [selectedColumns, setSelectedColumns] = useState<Set<string>>(
    new Set(columns.map((c) => c.key))
  );

  const activeCols = columns.filter((c) => selectedColumns.has(c.key));

  return (
    <div className="bg-white border border-[#D5DBD7] rounded-md overflow-hidden">
      {onExport && (
        <div className="px-4 py-2 border-b border-[#D5DBD7] flex justify-end gap-2 bg-[#F4F6F3]">
          <Button variant="secondary" size="sm" onClick={onExport}>
            Export CSV
          </Button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px] leading-[18px]">
          <thead className="bg-[#F4F6F3] border-b border-[#D5DBD7] text-[#5D676E] font-semibold uppercase tracking-wider text-[11px]">
            <tr>
              {activeCols.map((col) => (
                <th key={col.key} className="py-2.5 px-4">
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DBD7]">
            {loading ? (
              <tr>
                <td colSpan={activeCols.length} className="py-12 text-center text-[#5D676E]">
                  Loading data...
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={activeCols.length} className="py-12 text-center text-[#5D676E]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row) => (
                <tr key={keyExtractor(row)} className="hover:bg-[#F4F6F3]/50 transition-colors">
                  {activeCols.map((col) => (
                    <td key={col.key} className="py-2.5 px-4 text-[#22272B]">
                      {col.render ? col.render(row) : (row as any)[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalCount !== undefined && onPageChange && (
        <div className="px-4 py-3 border-t border-[#D5DBD7] flex items-center justify-between text-xs text-[#5D676E]">
          <span>
            Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, totalCount)} of {totalCount} records
          </span>
          <div className="flex gap-1">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page * pageSize >= totalCount}
              onClick={() => onPageChange(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
