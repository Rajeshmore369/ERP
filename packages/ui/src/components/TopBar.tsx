import React from 'react';

export interface TopBarProps {
  userName?: string;
  userRole?: string;
  collegeName?: string;
  platformColleges?: { id: string; name: string }[];
  currentCollegeId?: string;
  onSwitchCollege?: (collegeId: string) => void;
  onLogout?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  userName = 'Staff User',
  userRole,
  collegeName,
  platformColleges,
  currentCollegeId,
  onSwitchCollege,
  onLogout,
}) => {
  return (
    <header className="h-16 bg-white border-b border-[#D5DBD7] px-6 flex items-center justify-between">
      {/* Left: College Switcher or Name */}
      <div className="flex items-center gap-3">
        {platformColleges && platformColleges.length > 0 ? (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5D676E]">College:</span>
            <select
              value={currentCollegeId}
              onChange={(e) => onSwitchCollege && onSwitchCollege(e.target.value)}
              className="text-xs font-medium border border-[#D5DBD7] rounded px-2 py-1 bg-[#F4F6F3] text-[#22272B] focus:outline-none focus:ring-1 focus:ring-[#1E3A5F]"
            >
              {platformColleges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        ) : collegeName ? (
          <span className="text-sm font-semibold text-[#22272B]">{collegeName}</span>
        ) : null}
      </div>

      {/* Right: User Profile & Actions */}
      <div className="flex items-center gap-4">
        <div className="text-right">
          <div className="text-sm font-medium text-[#22272B] leading-none">{userName}</div>
          {userRole && <div className="text-[11px] text-[#5D676E] mt-0.5">{userRole}</div>}
        </div>

        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="text-xs text-[#B42318] hover:text-[#911C13] font-medium border border-[#D5DBD7] px-2.5 py-1 rounded bg-white hover:bg-[#FCE9E7] transition-colors"
          >
            Sign out
          </button>
        )}
      </div>
    </header>
  );
};
