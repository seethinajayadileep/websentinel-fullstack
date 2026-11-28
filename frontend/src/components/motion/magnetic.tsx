"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function Magnetic({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const onMove = (event: MouseEvent) => {
      const box = element.getBoundingClientRect();
      const x = Math.max(-8, Math.min(8, (event.clientX - (box.left + box.width / 2)) * 0.28));
      const y = Math.max(-6, Math.min(6, (event.clientY - (box.top + box.height / 2)) * 0.28));
      element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };
    const onLeave = () => {
      element.style.transform = "";
    };

    element.addEventListener("mousemove", onMove);
    element.addEventListener("mouseleave", onLeave);
    return () => {
      element.removeEventListener("mousemove", onMove);
      element.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <div ref={ref} className={cn("inline-flex transition-transform duration-150 ease-out", className)}>
      {children}
    </div>
  );
}
