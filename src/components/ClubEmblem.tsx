import React from 'react';

// Клубний знак Black Bear Dojo (ведмідь у колі) для шапок і входу.
export const ClubEmblem = ({ size = 40, className = '' }: { size?: number; className?: string }) => (
  <img
    src="/bbd-emblem.svg"
    width={size}
    height={size}
    alt="Black Bear Dojo"
    draggable={false}
    className={`shrink-0 rounded-full select-none ${className}`}
  />
);

export default ClubEmblem;
