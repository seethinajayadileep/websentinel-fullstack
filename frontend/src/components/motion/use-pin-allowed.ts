"use client";

import { useEffect, useState } from "react";
import { pinsAllowed } from "./pin-mode";

export function usePinAllowed() {
  const [allowed, setAllowed] = useState(true);

  useEffect(() => {
    const apply = () => {
      const next = pinsAllowed();
      document.documentElement.classList.toggle("pin-fallback", !next);
      setAllowed((current) => (current === next ? current : next));
    };
    apply();
    window.addEventListener("resize", apply);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener("change", apply);
    return () => {
      window.removeEventListener("resize", apply);
      motion.removeEventListener("change", apply);
    };
  }, []);

  return allowed;
}
