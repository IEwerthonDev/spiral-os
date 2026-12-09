import { animate } from "motion/react";
import { useEffect, useState } from "react";

/** Contador com count-up curto; respeita prefers-reduced-motion. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(value);
      return;
    }
    const controls = animate(0, value, { duration: 0.6, ease: "easeOut", onUpdate: (v) => setShown(Math.round(v)) });
    return () => controls.stop();
  }, [value]);
  return <span className="tabular-nums">{shown}</span>;
}