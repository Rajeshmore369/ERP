import React, { useEffect } from 'react';
import { Button } from './Button.js';

export interface SideSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const SideSheet: React.FC<SideSheetProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 overflow-hidden bg-black/40 flex justify-end"
    >
      <div className="w-full max-w-md sm:max-w-lg bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#D5DBD7] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#22272B]">{title}</h2>
            {subtitle && <p className="text-xs text-[#5D676E] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#5D676E] hover:text-[#22272B] p-1.5 rounded hover:bg-[#F4F6F3] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          >
            <span className="sr-only">Close</span>
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">{children}</div>

        {/* Footer */}
        {footer && <div className="px-6 py-4 border-t border-[#D5DBD7] bg-[#F4F6F3]">{footer}</div>}
      </div>
    </div>
  );
};
