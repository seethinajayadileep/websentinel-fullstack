"use client";

import { useEffect } from "react";
import "lenis/dist/lenis.css";

export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let destroyed = false;
    let lenis: {
      destroy: () => void;
      resize: () => void;
      raf: (time: number) => void;
      on: (event: "scroll", callback: () => void) => void;
      scrollTo: (target: Element, options?: { offset?: number }) => void;
    } | null = null;
    let removeTick: (() => void) | null = null;
    let removeRefresh: (() => void) | null = null;

    const onClick = (event: MouseEvent) => {
      if (!lenis || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest("a");
      if (!link) return;
      const href = link.getAttribute("href");
      if (!href) return;
      const hash = href.startsWith("#") ? href : href.startsWith("/#") ? href.slice(1) : null;
      if (!hash || hash === "#") return;
      const target = document.querySelector(hash);
      if (!target) return;
      event.preventDefault();
      lenis.scrollTo(target, { offset: -72 });
    };

    void (async () => {
      const [{ default: Lenis }, gsapMod, scrollMod] = await Promise.all([
        import("lenis"),
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (destroyed) return;
      const gsap = gsapMod.default;
      gsap.registerPlugin(scrollMod.ScrollTrigger);
      const instance = new Lenis({ autoRaf: false, lerp: 0.11, smoothWheel: true });
      lenis = instance;
      instance.on("scroll", scrollMod.ScrollTrigger.update);
      const tick = (time: number) => instance.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      removeTick = () => gsap.ticker.remove(tick);
      document.addEventListener("click", onClick);

      let refreshTimer = 0;
      const refresh = () => {
        window.clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(() => {
          if (destroyed) return;
          instance.resize();
          scrollMod.ScrollTrigger.refresh();
        }, 120);
      };
      document.fonts?.ready.then(refresh);
      window.addEventListener("resize", refresh);
      window.addEventListener("orientationchange", refresh);
      removeRefresh = () => {
        window.clearTimeout(refreshTimer);
        window.removeEventListener("resize", refresh);
        window.removeEventListener("orientationchange", refresh);
      };
      refresh();
    })();

    return () => {
      destroyed = true;
      document.removeEventListener("click", onClick);
      removeRefresh?.();
      removeTick?.();
      lenis?.destroy();
    };
  }, []);

  return null;
}
