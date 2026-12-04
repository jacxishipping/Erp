/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";

interface BrandLogoProps {
  size?: number;
  alt?: string;
  className?: string;
}

export function BrandLogo({
  size = 40,
  alt = "Herat Salt Mine ERP",
  className = "",
}: BrandLogoProps) {
  return (
    <span
      className={`brand-mark ${className}`.trim()}
      style={{ width: size, height: size }}
    >
      <img
        src="/logo.png"
        alt={alt}
        width={size}
        height={size}
        decoding="async"
        className="w-full h-full object-contain rounded-full select-none"
      />
    </span>
  );
}
