'use client';

import React from 'react';
import Link from 'next/link';

interface GetStartedButtonProps {
  children?: React.ReactNode;
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

export default function GetStartedButton({
  children = 'Get Started',
  className = '',
  onClick,
  ariaLabel = 'Get Started',
}: GetStartedButtonProps) {
  return (
    <Link
      href="/register/institution"
      prefetch={true}
      onClick={onClick}
      className={className}
      aria-label={ariaLabel}
    >
      {children}
    </Link>
  );
}
