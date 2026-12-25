import { useCallback, useEffect, useRef, useState } from "react";
import { triggerHaptic } from "@/src/lib/haptics";

export function useRestTimer() {
  const [restRemainingSec, setRestRemainingSec] = useState(0);
  const [restTotalSec, setRestTotalSec] = useState(90);
  const [restRunning, setRestRunning] = useState(false);
  const prevRestRef = useRef(0);

  useEffect(() => {
    if (!restRunning) return;
    const timer = setInterval(() => {
      setRestRemainingSec((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [restRunning]);

  useEffect(() => {
    if (prevRestRef.current > 0 && restRemainingSec === 0) {
      triggerHaptic("success");
    }
    prevRestRef.current = restRemainingSec;
  }, [restRemainingSec]);

  const startRestTimer = useCallback((seconds: number) => {
    const safeSec = Math.max(15, seconds);
    setRestTotalSec(safeSec);
    setRestRemainingSec(safeSec);
    setRestRunning(true);
  }, []);

  const addRestSeconds = useCallback((sec: number) => {
    setRestRemainingSec((prev) => Math.max(0, prev + sec));
  }, []);

  const skipRestTimer = useCallback(() => {
    setRestRunning(false);
    setRestRemainingSec(0);
  }, []);

  return {
    restRemainingSec,
    restTotalSec,
    restRunning,
    setRestRunning,
    startRestTimer,
    addRestSeconds,
    skipRestTimer,
  };
}
