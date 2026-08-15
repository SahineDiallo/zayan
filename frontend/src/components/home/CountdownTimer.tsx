'use client';

import { useEffect, useState } from 'react';

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getTimeLeft(targetDate: string): TimeLeft {
  const diff = Math.max(0, new Date(targetDate).getTime() - Date.now());
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

interface CountdownTimerProps {
  targetDate: string;
  size?: 'sm' | 'lg';
}

const CountdownTimer = ({ targetDate, size = 'sm' }: CountdownTimerProps) => {
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null);

  useEffect(() => {
    // Client-only tick (must match server's placeholder render first to avoid hydration mismatch).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTimeLeft(getTimeLeft(targetDate));
    const interval = setInterval(() => setTimeLeft(getTimeLeft(targetDate)), 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  // Render zeros on first server-rendered paint to avoid hydration mismatch, then tick client-side.
  const t = timeLeft ?? { days: 0, hours: 0, minutes: 0, seconds: 0 };

  const units: Array<[number, string]> = [
    [t.days, 'JOURS'],
    [t.hours, 'HRS'],
    [t.minutes, 'MIN'],
    [t.seconds, 'SEC'],
  ];

  const boxClass =
    size === 'lg'
      ? 'w-14 h-14 text-base'
      : 'w-9 h-9 text-xs';

  return (
    <div className="flex items-center gap-1.5">
      {units.map(([value, label]) => (
        <div key={label} className="flex flex-col items-center">
          <div className={`${boxClass} flex items-center justify-center border border-[#e0e0e0] rounded font-semibold text-foreground bg-white`}>
            {String(value).padStart(2, '0')}
          </div>
          <span className="mt-0.5 text-[9px] tracking-wide text-body">{label}</span>
        </div>
      ))}
    </div>
  );
};

export default CountdownTimer;
