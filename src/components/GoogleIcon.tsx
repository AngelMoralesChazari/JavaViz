import React from 'react';

interface GoogleIconProps {
  name: string;
  className?: string;
  filled?: boolean;
}

export const GoogleIcon: React.FC<GoogleIconProps> = ({
  name,
  className = 'text-[18px]',
  filled = false,
}) => {
  return (
    <span
      aria-hidden="true"
      className={`material-symbols-rounded leading-none ${className}`}
      style={
        filled
          ? { fontVariationSettings: "'FILL' 1, 'wght' 500, 'GRAD' 0, 'opsz' 24" }
          : { fontVariationSettings: "'FILL' 0, 'wght' 500, 'GRAD' 0, 'opsz' 24" }
      }
    >
      {name}
    </span>
  );
};
