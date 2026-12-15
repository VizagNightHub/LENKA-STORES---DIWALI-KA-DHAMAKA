/*
From Uiverse.io by vnuny - https://uiverse.io/vnuny/moody-swan-60
MIT License, Copyright (c) vnuny (Diaa)
*/
"use client";

import { useRef } from "react";

interface AnimatedSearchInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  collapsed: boolean;
  onToggle: (nextCollapsed: boolean) => void;
}

export function AnimatedSearchInput({
  value,
  onChange,
  placeholder = "search",
  collapsed,
  onToggle,
}: AnimatedSearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleToggle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextCollapsed = e.target.checked;
    onToggle(nextCollapsed);
    if (!nextCollapsed) {
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  };

  return (
    <div className="lenka-search-container">
      <input
        type="checkbox"
        aria-label="Toggle search"
        checked={collapsed}
        onChange={handleToggle}
        className="lenka-search-checkbox"
      />
      <div className="lenka-search-mainbox">
        <div className="lenka-search-icon-container" aria-hidden="true">
          <svg
            viewBox="0 0 512 512"
            height="1em"
            xmlns="http://www.w3.org/2000/svg"
            className="lenka-search-icon"
          >
            <path d="M416 208c0 45.9-14.9 88.3-40 122.7L502.6 457.4c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L330.7 376c-34.4 25.2-76.8 40-122.7 40C93.1 416 0 322.9 0 208S93.1 0 208 0S416 93.1 416 208zM208 352a144 144 0 1 0 0-288 144 144 0 1 0 0 288z" />
          </svg>
        </div>
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="lenka-search-input"
        />
      </div>
    </div>
  );
}
