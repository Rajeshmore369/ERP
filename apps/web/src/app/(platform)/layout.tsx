'use client';

import React from 'react';

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F4F6F3]">
      <header className="h-16 bg-[#23362F] text-white px-6 flex items-center justify-between border-b border-[#34503F]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-[#E3A21A] text-[#23362F] flex items-center justify-center font-bold text-sm">
            P
          </div>
          <div>
            <div className="text-sm font-bold text-white">Platform Console</div>
            <div className="text-[11px] text-[#9DB3A7]">Campus ERP SaaS Platform Operations</div>
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="text-[#9DB3A7]">Connected as: <strong className="text-white">Operator</strong></span>
        </div>
      </header>
      <main className="max-w-7xl mx-auto p-6 md:p-8">{children}</main>
    </div>
  );
}
