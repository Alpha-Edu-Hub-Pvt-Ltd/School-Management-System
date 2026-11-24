import React from 'react';

/**
 * RootTemplate wraps route pages cleanly without opacity-0 flash or layout shifts.
 * Rendered synchronously to prevent blank white screens during page transitions.
 */
export default function RootTemplate({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 flex flex-col w-full min-h-screen">
      {children}
    </div>
  );
}
