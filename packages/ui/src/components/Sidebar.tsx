import React from 'react';

export interface NavItem {
  code: string;
  name: string;
  path: string;
  icon?: React.ReactNode;
}

export interface NavSuite {
  suite: string;
  label: string;
  modules: NavItem[];
}

export interface SidebarProps {
  suites: NavSuite[];
  currentPath?: string;
  onNavigate?: (path: string) => void;
  collegeName?: string;
  logoUrl?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  suites,
  currentPath,
  onNavigate,
  collegeName = 'Campus ERP',
  logoUrl,
}) => {
  return (
    <aside className="w-64 bg-[#23362F] text-[#E9EFEA] flex flex-col h-screen shrink-0 select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center gap-3 border-b border-[#34503F]">
        {logoUrl ? (
          <img src={logoUrl} alt={collegeName} className="h-8 w-8 object-contain rounded" />
        ) : (
          <div className="h-8 w-8 rounded bg-[#E3A21A] text-[#23362F] flex items-center justify-center font-bold text-sm">
            C
          </div>
        )}
        <div className="overflow-hidden">
          <div className="text-sm font-semibold text-white truncate">{collegeName}</div>
          <div className="text-[11px] text-[#9DB3A7] uppercase tracking-wider">Campus ERP</div>
        </div>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-6">
        {suites.map((suite) => (
          <div key={suite.suite} className="space-y-1">
            <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#9DB3A7]">
              {suite.label}
            </div>
            {suite.modules.map((item) => {
              const isActive = currentPath === item.path || (currentPath && currentPath.startsWith(item.path + '/'));
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => onNavigate && onNavigate(item.path)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded text-[13px] font-medium transition-colors text-left relative ${
                    isActive
                      ? 'bg-[#34503F] text-white font-semibold'
                      : 'text-[#E9EFEA] hover:bg-[#34503F]/60'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#E3A21A] rounded-r" />
                  )}
                  {item.icon && <span className="text-[#9DB3A7] shrink-0">{item.icon}</span>}
                  <span className="truncate">{item.name}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
};
