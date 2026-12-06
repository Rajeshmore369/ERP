import React from 'react';

export interface FilterBarProps {
  search?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  children?: React.ReactNode;
  onClear?: () => void;
  hasActiveFilters?: boolean;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  search,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  children,
  onClear,
  hasActiveFilters,
}) => {
  return (
    <div className="flex flex-wrap items-center gap-3 py-3 px-4 bg-white border border-[#D5DBD7] rounded-md mb-4">
      {onSearchChange && (
        <div className="relative min-w-[220px] flex-1">
          <svg
            className="w-4 h-4 absolute left-3 top-2.5 text-[#5D676E]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            value={search || ''}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full text-sm pl-9 pr-3 py-1.5 border border-[#D5DBD7] rounded bg-[#F4F6F3] text-[#22272B] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E3A5F]"
          />
        </div>
      )}

      {children}

      {hasActiveFilters && onClear && (
        <button
          type="button"
          onClick={onClear}
          className="text-xs text-[#B42318] hover:underline font-medium ml-auto"
        >
          Reset filters
        </button>
      )}
    </div>
  );
};
