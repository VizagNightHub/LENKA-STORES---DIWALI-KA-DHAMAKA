/*
From Uiverse.io by fthisilak - https://uiverse.io/fthisilak/bitter-termite-36
MIT License, Copyright (c) fthisilak (Apollo Palette)
*/
"use client";

import React from "react";

interface PayNowButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label?: string;
}

export function PayNowButton({
  label = "Pay Now",
  className = "",
  type = "button",
  ...props
}: PayNowButtonProps) {
  return (
    <button
      type={type}
      className={`lenka-pay-btn ${className}`.trim()}
      {...props}
    >
      <span className="lenka-pay-btn-text">{label}</span>
      <div className="lenka-pay-icon-container" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="lenka-pay-icon lenka-pay-card-icon">
          <path
            d="M20,8H4V6H20M20,18H4V12H20M20,4H4C2.89,4 2,4.89 2,6V18C2,19.11 2.89,20 4,20H20C21.11,20 22,19.11 22,18V6C22,4.89 21.11,4 20,4Z"
            fill="currentColor"
          />
        </svg>
        <svg viewBox="0 0 24 24" className="lenka-pay-icon lenka-pay-payment-icon">
          <path
            d="M2,17H22V21H2V17M6.25,7H9V6H6V3H18V6H15V7H17.75L19,17H5L6.25,7M9,10H15V8H9V10M9,13H15V11H9V13Z"
            fill="currentColor"
          />
        </svg>
        <svg viewBox="0 0 24 24" className="lenka-pay-icon lenka-pay-dollar-icon">
          <path
            d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z"
            fill="currentColor"
          />
        </svg>
        <svg
          viewBox="0 0 24 24"
          className="lenka-pay-icon lenka-pay-wallet-icon lenka-pay-default-icon"
        >
          <path
            d="M21,18V19A2,2 0 0,1 19,21H5C3.89,21 3,20.1 3,19V5A2,2 0 0,1 5,3H19A2,2 0 0,1 21,5V6H12C10.89,6 10,6.9 10,8V16A2,2 0 0,0 12,18M12,16H22V8H12M16,13.5A1.5,1.5 0 0,1 14.5,12A1.5,1.5 0 0,1 16,10.5A1.5,1.5 0 0,1 17.5,12A1.5,1.5 0 0,1 16,13.5Z"
            fill="currentColor"
          />
        </svg>
        <svg viewBox="0 0 24 24" className="lenka-pay-icon lenka-pay-check-icon">
          <path
            d="M9,16.17L4.83,12L3.41,13.41L9,19L21,7L19.59,5.59L9,16.17Z"
            fill="currentColor"
          />
        </svg>
      </div>
    </button>
  );
}
