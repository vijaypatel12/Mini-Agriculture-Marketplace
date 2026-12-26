import { useEffect, useRef, useState } from "react";
import { formatTimeLeft } from "../utils/offers";

/** Milliseconds until `endDate`, updated every second; null when there is no date. */
export function useTimeLeft(endDate) {
  const end = endDate ? new Date(endDate).getTime() : null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (end == null || end <= Date.now()) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= end) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [end]);

  return end == null ? null : Math.max(end - now, 0);
}

/** Live "02:03:04" until `endDate`. `onExpire` runs once, when the time runs out on screen. */
export default function Countdown({ endDate, onExpire, className = "" }) {
  const timeLeft = useTimeLeft(endDate);
  const wasRunning = useRef(false);

  useEffect(() => {
    if (timeLeft > 0) wasRunning.current = true;
    else if (wasRunning.current) {
      wasRunning.current = false;
      onExpire?.();
    }
  }, [timeLeft, onExpire]);

  return (
    <time dateTime={endDate} className={`tabular-nums ${className}`}>
      {timeLeft > 0 ? formatTimeLeft(timeLeft) : "Ended"}
    </time>
  );
}
