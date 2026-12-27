import React from 'react';
import { cn } from './utils';

export const PageHeader: React.FC<{
  moduleCode?: string;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}> = ({ moduleCode, title, subtitle, actions }) => (
  <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
    <div>
      {moduleCode && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E4F2E8] px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-[#14532D] uppercase mb-2">
          {moduleCode}
        </span>
      )}
      <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#14231B]">
        {title}
      </h1>
      <p className="mt-1 text-sm md:text-[15px] text-[#4A5A50] max-w-2xl">
        {subtitle}
      </p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </div>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'green' | 'amber' | 'red' | 'sky';
}> = ({ label, value, hint, icon, tone = 'default' }) => {
  const toneStyles: Record<string, string> = {
    default: 'bg-[#F6F4EE] text-[#14231B]',
    green: 'bg-[#E4F2E8] text-[#14532D]',
    amber: 'bg-[#FEF3C7] text-[#B45309]',
    red: 'bg-[#FEE2E2] text-[#B91C1C]',
    sky: 'bg-[#E0F2FE] text-[#0369A1]',
  };
  return (
    <div className="card-surface p-4 md:p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#5B6B60]">
          {label}
        </span>
        {icon && (
          <div className={cn('h-8 w-8 rounded-lg flex items-center justify-center shrink-0', toneStyles[tone])}>
            {icon}
          </div>
        )}
      </div>
      <div>
        <div className="text-2xl md:text-[26px] font-extrabold tracking-tight text-[#14231B] tabular-nums">
          {value}
        </div>
        {hint && <p className="mt-1 text-xs text-[#647369]">{hint}</p>}
      </div>
    </div>
  );
};

export const StatusBadge: React.FC<{
  variant: 'good' | 'warn' | 'risk' | 'info' | 'neutral';
  children: React.ReactNode;
}> = ({ variant, children }) => {
  const map = {
    good: 'bg-[#E4F2E8] text-[#14532D] border border-[#C6E6CE]',
    warn: 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]',
    risk: 'bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA]',
    info: 'bg-[#E0F2FE] text-[#075985] border border-[#BAE6FD]',
    neutral: 'bg-[#EFECE3] text-[#3F4D44] border border-[#DDD7C8]',
  };
  return <span className={cn('badge-pill', map[variant])}>{children}</span>;
};

export const SectionCard: React.FC<{
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, right, className, children }) => (
  <div className={cn('card-surface p-5 md:p-6', className)}>
    {(title || right) && (
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          {title && <h2 className="text-base md:text-lg font-bold text-[#14231B]">{title}</h2>}
          {subtitle && <p className="text-xs md:text-sm text-[#5B6B60] mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </div>
    )}
    {children}
  </div>
);

export const formatInr = (val: number) => `₹${Math.round(val).toLocaleString('en-IN')}`;
