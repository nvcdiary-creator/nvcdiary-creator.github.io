import React, { useState } from 'react';

interface NepalEmblemProps {
  className?: string;
}

export const NepalEmblem: React.FC<NepalEmblemProps> = ({ className = 'w-10 h-10' }) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <circle cx="32" cy="32" r="30" fill="#1e3a8a" />
        <circle cx="32" cy="32" r="23" stroke="#dc2626" strokeWidth="2.5" />
        <path d="M15 41L24.5 26L31 35L38 23L49 41H15Z" fill="#ffffff" fillOpacity="0.95" />
      </svg>
    );
  }

  return (
    <img
      src="/assets/aistudio/emblem_3f8b5b98.webp"
      alt="नेपाल सरकारको निशान छाप"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${className} object-contain`}
    />
  );
};
