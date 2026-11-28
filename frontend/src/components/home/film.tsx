"use client";

import { useEffect, useRef } from "react";
import { pinsAllowed } from "@/components/motion/pin-mode";
import { usePinAllowed } from "@/components/motion/use-pin-allowed";

const SCENES = [
  { at: 0, caption: "A message asks you to sign in." },
  { at: 3.5, caption: "The link comes here first." },
  { at: 6.4, caption: "Six checks, in the open." },
  { at: 13.6, caption: "One score. High risk." },
  { at: 17.4, caption: "WebSentinel blocked it." },
  { at: 20.8, caption: "Check any link before you trust it." },
] as const;

const CHECKS = [
  { label: "Certificate", note: "Issued yesterday", warn: true },
  { label: "DNS and hosting", note: "The name resolves", warn: false },
  { label: "Domain age", note: "Registered 3 days ago", warn: true },
  { label: "Redirects", note: "Leaves this address", warn: true },
  { label: "Page read", note: "Asks for your password", warn: true },
  { label: "Brand", note: "Not the bank’s domain", warn: true },
] as const;

export function Film() {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLParagraphElement>(null);
  const allowed = usePinAllowed();

  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage || !allowed || !pinsAllowed()) return;

    let dead = false;
    let cleanup: (() => void) | null = null;

    void (async () => {
      const [{ default: gsap }, { MotionPathPlugin }, { ScrollTrigger }] = await Promise.all([
        import("gsap"),
        import("gsap/MotionPathPlugin"),
        import("gsap/ScrollTrigger"),
      ]);
      if (dead || !stageRef.current || !rootRef.current) return;
      gsap.registerPlugin(MotionPathPlugin, ScrollTrigger);

      const scope = stageRef.current;
      const pick = <T extends Element>(name: string) => scope.querySelector<T>(`[data-film="${name}"]`);
      const inbox = pick<HTMLElement>("inbox");
      const phoneLink = pick<HTMLElement>("phone-link");
      const cursor = pick<HTMLElement>("cursor");
      const app = pick<HTMLElement>("app");
      const inputText = pick<HTMLElement>("input-text");
      const flyer = pick<HTMLElement>("flyer");
      const rows = [...scope.querySelectorAll<HTMLElement>('[data-film="row"]')];
      const gauge = pick<HTMLElement>("gauge");
      const arc = pick<SVGPathElement>("arc");
      const number = pick<HTMLElement>("number");
      const stamp = pick<HTMLElement>("stamp");
      const login = pick<HTMLElement>("login");
      const cover = pick<HTMLElement>("cover");
      const end = pick<HTMLElement>("end");
      const caption = captionRef.current;
      if (
        !inbox ||
        !phoneLink ||
        !cursor ||
        !app ||
        !inputText ||
        !flyer ||
        rows.length !== 6 ||
        !gauge ||
        !arc ||
        !number ||
        !stamp ||
        !login ||
        !cover ||
        !end ||
        !caption
      ) {
        return;
      }

      const count = { value: 0 };
      let scene = 0;
      const paint = (time: number) => {
        let next = 0;
        for (let index = 0; index < SCENES.length; index += 1) {
          if (time >= SCENES[index].at) next = index;
        }
        if (next !== scene) {
          scene = next;
          caption.textContent = SCENES[next].caption;
        }
      };

      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: rootRef.current,
          start: "top top",
          end: () => `+=${Math.round(window.innerHeight * 2.8)}`,
          pin: true,
          pinSpacing: true,
          scrub: 0.7,
          anticipatePin: 0,
          invalidateOnRefresh: true,
        },
        onUpdate() {
          paint(timeline.time());
        },
      });

      const rowStep = scope.clientWidth < 640 ? 44 : 48;
      gsap.set(app, { autoAlpha: 0, y: 10 });
      gsap.set(inputText, { autoAlpha: 0 });
      gsap.set([gauge, login, cover, end], { autoAlpha: 0 });
      gsap.set(stamp, { scale: 1.2, autoAlpha: 0 });
      gsap.set(cursor, { x: 64, y: 28, autoAlpha: 0 });
      gsap.set(arc, { strokeDasharray: 245, strokeDashoffset: 245 });
      gsap.set(rows, { y: 8, autoAlpha: 0 });
      rows.forEach((row) => {
        gsap.set(row.querySelector('[data-film="detail"]'), { autoAlpha: 0 });
        gsap.set(row.querySelector('[data-film="plus"]'), { rotation: 0, transformOrigin: "50% 50%" });
      });

      const stageBox = () => scope.getBoundingClientRect();
      const from = phoneLink.getBoundingClientRect();
      const origin = stageBox();
      gsap.set(flyer, {
        autoAlpha: 0,
        left: from.left - origin.left,
        top: from.top - origin.top,
      });

      timeline
        .from(inbox, { y: 22, autoAlpha: 0, duration: 0.65, ease: "power3.out" })
        .to(cursor, { autoAlpha: 1, duration: 0.2 }, 0.75)
        .to(cursor, { x: 6, y: 2, duration: 1.05, ease: "power2.inOut" }, 1.05)
        .to(cursor, { scale: 0.82, duration: 0.1, yoyo: true, repeat: 1 }, 2.3)
        .addLabel("input", 3.5)
        .to(inbox, { autoAlpha: 0, y: -10, duration: 0.35 }, 3.5)
        .set(flyer, { autoAlpha: 1 }, 3.5)
        .to(app, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power2.out" }, 3.55)
        .to(
          flyer,
          {
            left: () => inputText.getBoundingClientRect().left - stageBox().left,
            top: () => inputText.getBoundingClientRect().top - stageBox().top,
            duration: 0.75,
            ease: "power3.inOut",
          },
          3.6,
        )
        .to(flyer, { autoAlpha: 0, duration: 0.15 }, 4.3)
        .to(inputText, { autoAlpha: 1, duration: 0.2 }, 4.3)
        .addLabel("checks", 6.4);

      rows.forEach((row, index) => {
        const at = 6.4 + index * 1.05;
        const y = index * rowStep;
        const sway = index % 2 === 0 ? -36 : 36;
        timeline.to(
          row,
          {
            autoAlpha: 1,
            duration: 0.7,
            ease: "power2.out",
            motionPath: {
              path: [
                { x: 0, y: 8 },
                { x: sway, y: y * 0.45 },
                { x: 0, y },
              ],
              curviness: 1.2,
            },
          },
          at,
        );
        timeline.to(row.querySelector('[data-film="detail"]'), { autoAlpha: 1, duration: 0.28 }, at + 0.42);
        timeline.to(row.querySelector('[data-film="plus"]'), { rotation: 45, duration: 0.28 }, at + 0.42);
      });

      timeline
        .addLabel("score", 13.6)
        .to(rows, { autoAlpha: 0, y: "-=12", duration: 0.35, stagger: 0.03 }, 13.35)
        .fromTo(gauge, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power2.out" }, 13.6)
        .to(
          count,
          {
            value: 81,
            duration: 1.3,
            ease: "power2.out",
            onUpdate: () => {
              number.textContent = String(Math.round(count.value));
            },
          },
          13.75,
        )
        .to(arc, { strokeDashoffset: 245 * 0.19, duration: 1.3, ease: "power2.out" }, 13.75)
        .to(stamp, { autoAlpha: 1, scale: 1, duration: 0.36, ease: "back.out(1.7)" }, 15.25)
        .addLabel("shield", 17.4)
        .to(app, { autoAlpha: 0, y: -12, duration: 0.3 }, 17.2)
        .fromTo(login, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.35 }, 17.4)
        .to(login, { autoAlpha: 0, duration: 0.2 }, 18.05)
        .fromTo(cover, { autoAlpha: 0, y: -28 }, { autoAlpha: 1, y: 0, duration: 0.55, ease: "power3.out" }, 18.15)
        .addLabel("end", 20.8)
        .to([login, cover], { autoAlpha: 0, duration: 0.3 }, 20.6)
        .fromTo(end, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "power3.out" }, 20.8)
        .to({}, { duration: 1.2 }, 21.4);

      ScrollTrigger.refresh();
      cleanup = () => {
        timeline.scrollTrigger?.kill();
        timeline.kill();
      };
    })();

    return () => {
      dead = true;
      cleanup?.();
    };
  }, [allowed]);

  return (
    <section id="film" className="scroll-mt-16 border-t border-line">
      <div ref={rootRef} className="film-motion relative h-dvh max-h-dvh overflow-hidden bg-paper">
        <div className="mx-auto grid h-full w-full max-w-6xl items-center gap-4 overflow-hidden px-5 py-6 sm:px-8 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] lg:gap-12">
          <div>
            <p className="eyebrow">A minute at the link</p>
            <h2 className="mt-3 max-w-md font-sans text-[clamp(2.2rem,4vw,3.4rem)] leading-[1.02] tracking-tight text-ink">
              Watch one link get stopped.
            </h2>
            <p className="sr-only">
              A message contains secure-hdfc-login.top. The address is placed in the WebSentinel field. Certificate, DNS,
              domain age, redirects, the page read and the brand check assemble into detail rows. The score reaches 81,
              high risk, like a fake bank login. WebSentinel stops the page before a password is typed.
            </p>
            <p ref={captionRef} className="mt-8 max-w-md text-[clamp(1.25rem,2vw,1.7rem)] leading-snug text-ink">
              A message asks you to sign in.
            </p>
          </div>
          <div ref={stageRef} className="relative h-[min(46vh,520px)] w-full overflow-hidden lg:h-[min(64vh,560px)]">
            <div className="absolute inset-0 grid place-items-center">
            <div data-film="inbox" className="relative w-full max-w-[480px]">
              <div className="border border-line bg-card">
                <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                  <p className="text-[11px] tracking-[0.16em] text-muted">INBOX</p>
                  <p className="text-[11px] text-faint">now</p>
                </div>
                <div className="px-4 py-4">
                  <p className="font-sans tracking-tight text-[1.35rem] leading-none text-ink">HDFC Bank</p>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
                    Your account will be locked. Confirm your login.
                  </p>
                  <p
                    data-film="phone-link"
                    className="mt-3 inline-block text-[13px] text-ink-soft underline decoration-[#3A3A3E] underline-offset-2"
                  >
                    secure-hdfc-login.top
                  </p>
                </div>
              </div>
              <svg data-film="cursor" viewBox="0 0 24 24" className="invisible absolute right-3 bottom-3 h-5 w-5 text-ink" aria-hidden>
                <path d="M5 3 L19 12 L12 13 L9 20 Z" fill="currentColor" />
              </svg>
            </div>
            </div>

            <p data-film="flyer" className="pointer-events-none absolute z-10 text-[13px] text-ink opacity-0">
              secure-hdfc-login.top
            </p>

            <div className="absolute inset-0 grid place-items-center">
            <div data-film="app" className="w-full opacity-0">
              <div className="flex gap-2">
                <div className="flex h-[52px] min-w-0 flex-1 items-center rounded-lg border border-line-strong bg-card px-4">
                  <span data-film="input-text" className="truncate text-[14px] text-ink">
                    secure-hdfc-login.top
                  </span>
                </div>
                <div className="grid h-[52px] shrink-0 place-items-center rounded-lg bg-ink px-4 text-[15px] text-paper">
                  Check
                </div>
              </div>
              <div className="relative mt-4 h-[min(46vh,380px)]">
                {CHECKS.map((check) => (
                  <div
                    key={check.label}
                    data-film="row"
                    className="invisible absolute inset-x-0 top-0 flex items-center gap-3 border-b border-line bg-card px-1 py-2.5"
                  >
                    <span className="w-[7.5rem] shrink-0 text-[14px] text-ink">{check.label}</span>
                    <span data-film="detail" className="min-w-0 flex-1 truncate text-[12px] text-ink-soft">
                      {check.note}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${
                        check.warn ? "border-orange/40 text-orange-ink" : "border-line text-muted"
                      }`}
                    >
                        {check.warn ? "Warning" : "Noted"}
                    </span>
                    <span data-film="plus" className="w-3 text-center text-lg leading-none text-muted">
                      +
                    </span>
                  </div>
                ))}
                <div data-film="gauge" className="invisible absolute inset-0 grid place-items-center bg-paper">
                  <div className="text-center">
                    <svg viewBox="0 0 200 118" className="mx-auto h-[108px] w-[200px]">
                      <path d="M22 104 A78 78 0 0 1 178 104" fill="none" stroke="#3A3A42" strokeWidth="12" />
                      <path
                        data-film="arc"
                        d="M22 104 A78 78 0 0 1 178 104"
                        fill="none"
                        stroke="#E5484D"
                        strokeWidth="12"
                        pathLength={245}
                      />
                    </svg>
                    <p data-film="number" className="-mt-8 font-sans text-[4.5rem] leading-none tracking-tight text-ink tabular-nums">
                      0
                    </p>
                    <p className="text-[11px] tracking-[0.14em] text-muted">OUT OF 100</p>
                    <p
                      data-film="stamp"
                      className="mx-auto mt-3 inline-flex rounded-full bg-orange/15 px-3 py-1 font-sans tracking-tight text-[1.15rem] text-orange-ink"
                    >
                      Looks like a fake bank login
                    </p>
                  </div>
                </div>
              </div>
            </div>
            </div>

            <div className="absolute inset-0 grid place-items-center">
            <div data-film="login" className="invisible w-full max-w-[420px] border border-line bg-card px-6 py-6">
              <p className="text-center font-sans tracking-tight text-2xl text-ink">HDFC</p>
              <p className="mt-1 text-center text-[12px] text-muted">Sign in to continue</p>
              <div className="mt-4 h-10 rounded-lg border border-line bg-paper" />
              <div className="mt-2 h-10 rounded-lg border border-line bg-paper" />
              <div className="mt-3 grid h-10 place-items-center rounded-lg bg-ink text-[13px] text-paper">Sign in</div>
            </div>
            </div>

            <div className="absolute inset-0 z-10 grid place-items-center">
            <div data-film="cover" className="invisible w-full max-w-[520px] border border-line bg-card p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] tracking-[0.16em] text-muted">CHECKED ADDRESS</p>
                  <p className="mt-1 text-[13px] text-ink">secure-hdfc-login.top</p>
                </div>
                <span className="rounded-full bg-orange/15 px-2.5 py-1 text-[12px] text-orange-ink">High risk</span>
              </div>
              <p className="mt-4 font-sans text-[1.65rem] leading-tight tracking-tight text-ink">
                Looks like a fake bank login
              </p>
              <p className="mt-2 font-sans text-5xl leading-none tracking-tight text-ink">
                81<span className="ml-1 align-middle text-lg tracking-[0.08em] text-muted">/100</span>
              </p>
              <div className="mt-4 border-t border-line">
                <div className="flex items-center justify-between border-b border-line py-2.5 text-[14px] text-ink">
                  Certificate <span className="text-muted">+</span>
                </div>
                <div className="flex items-center justify-between border-b border-line py-2.5 text-[14px] text-ink">
                  Brand <span className="text-muted">+</span>
                </div>
              </div>
              <p className="mt-4 text-[15px] leading-relaxed text-ink">Stopped before you typed a password.</p>
            </div>
            </div>

            <div data-film="end" className="invisible absolute inset-0 grid place-items-center bg-paper px-6 text-center">
              <div>
                <p className="font-sans tracking-tight text-[clamp(2rem,4vw,3.15rem)] leading-[1.02] text-ink">
                  Check any link before you trust it.
                </p>
                <a href="#check" className="mt-6 inline-flex h-11 items-center bg-ink px-5 text-sm text-paper">
                  Check a site
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="film-still mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <p className="eyebrow">A minute at the link</p>
        <h2 className="mt-3 font-sans text-[clamp(2.2rem,4vw,3.4rem)] leading-[1.02] tracking-tight text-ink">
          Watch one link get stopped.
        </h2>
        <ol className="mt-8 divide-y divide-line border-y border-line">
          {SCENES.map((scene, index) => (
            <li key={scene.caption} className="grid gap-2 py-5 sm:grid-cols-[4rem_minmax(0,1fr)] sm:items-baseline">
              <span className="font-sans tracking-tight text-faint">{String(index + 1).padStart(2, "0")}</span>
              <p className="font-sans tracking-tight text-2xl text-ink">{scene.caption}</p>
            </li>
          ))}
          <li className="py-5">
            <a href="#check" className="inline-flex h-11 items-center bg-ink px-5 text-sm text-paper">
              Check a site
            </a>
          </li>
        </ol>
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-3xl px-5 py-20 text-center sm:px-8 sm:py-24">
        <h2 className="font-sans tracking-tight text-[clamp(2.2rem,4vw,3.4rem)] leading-[1.02] text-ink">
          Paste the link. Read the answer.
        </h2>
        <p className="mx-auto mt-4 max-w-md text-[15px] leading-relaxed text-ink-soft">
          One score, in plain words, before a password or a card number.
        </p>
        <a href="#check" className="mt-8 inline-flex h-12 items-center bg-ink px-6 text-[15px] text-paper">
          Check a site
        </a>
      </div>
    </section>
  );
}
