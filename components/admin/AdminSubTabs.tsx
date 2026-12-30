"use client";

import React from "react";

export interface SubTabItem<T extends string> {
  id: T;
  label: string;
  badge?: number;
}

interface AdminSubTabsProps<T extends string> {
  items: SubTabItem<T>[];
  active: T;
  onChange: (id: T) => void;
}

export function AdminSubTabs<T extends string>({
  items,
  active,
  onChange,
}: AdminSubTabsProps<T>) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1">
      {items.map((item) => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
              isActive
                ? "bg-[#111111] text-[#FFFFFF] hover:bg-[#27272A]"
                : "text-[#52525B] hover:bg-[var(--admin-surface)] hover:text-[#111111]"
            }`}
          >
            <span>{item.label}</span>
            {typeof item.badge === "number" && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                  isActive
                    ? "bg-white/20 text-[#FFFFFF]"
                    : "border border-[var(--admin-border)] bg-[var(--admin-surface)] text-[#111111]"
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
