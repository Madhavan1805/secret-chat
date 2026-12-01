import React from 'react';

// A padlock whose shackle lifts open (shown for a moment after the right PIN).
export default function LockOpen({ size = 84 }) {
  return (
    <div className="lk-open" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <path className="lk-shackle" d="M20 30V21a12 12 0 0 1 24 0v9" />
        <rect className="lk-body" x="12" y="28" width="40" height="30" rx="9" />
        <circle className="lk-hole" cx="32" cy="42" r="4.2" />
        <rect className="lk-hole" x="30.4" y="44" width="3.2" height="8" rx="1.6" />
      </svg>
    </div>
  );
}
