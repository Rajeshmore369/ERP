import React from 'react';
import { clsx } from 'clsx';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'neutral' | 'info' | 'attention' | 'danger' | 'success';
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  className,
  ...props
}) => {
  const variantClasses = {
    neutral: 'bg-[#F4F6F3] text-[#5D676E] border-[#D5DBD7]',
    info: 'bg-[#E6ECF3] text-[#1E3A5F] border-[#C3D4E7]',
    attention: 'bg-[#FBF1DA] text-[#8C6207] border-[#EED7A2]',
    danger: 'bg-[#FCE9E7] text-[#B42318] border-[#F7BCB6]',
    success: 'bg-[#E5F3EB] text-[#1F7A4D] border-[#B7DFC9]',
  }[variant];

  return (
    <span
      className={clsx(
        'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border leading-none gap-1',
        variantClasses,
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
};
