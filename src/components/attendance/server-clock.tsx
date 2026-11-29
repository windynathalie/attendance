"use client";

import { useEffect, useState } from "react";

type Props = {
  initialTime: string;
  timeZone: string;
};

export function ServerClock({ initialTime, timeZone }: Props) {
  const initialTimeMs = new Date(initialTime).getTime();
  const [now, setNow] = useState(initialTimeMs);

  useEffect(() => {
    const startedAt = performance.now();
    const interval = window.setInterval(() => {
      setNow(initialTimeMs + performance.now() - startedAt);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [initialTimeMs]);

  const date = new Date(now);
  const formattedDate = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  const formattedTime = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);

  return (
    <div className="worker-server-clock">
      <span className="worker-server-clock-label">Server time · {timeZone}</span>
      <span className="worker-server-clock-date">{formattedDate}</span>
      <time className="worker-server-clock-time" dateTime={date.toISOString()}>{formattedTime}</time>
    </div>
  );
}
