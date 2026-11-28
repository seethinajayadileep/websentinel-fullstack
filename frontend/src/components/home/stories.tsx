"use client";

import { useEffect, useRef } from "react";
import { Lock, Server } from "lucide-react";
import { pinsAllowed } from "@/components/motion/pin-mode";
import { usePinAllowed } from "@/components/motion/use-pin-allowed";

type Step = { at: number; text: string };

type Built = {
  kill: () => void;
};

function useStory(build: (stage: HTMLElement, root: HTMLDivElement) => Promise<Built | null>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const allowed = usePinAllowed();

  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage || !allowed || !pinsAllowed()) return;

    let dead = false;
    let cleanup: (() => void) | null = null;

    void (async () => {
      let built: Built | null = null;
      try {
        built = await build(stage, root);
      } catch {
        return;
      }
      if (dead || !built) {
        built?.kill();
        return;
      }
      cleanup = () => built?.kill();
    })();

    return () => {
      dead = true;
      cleanup?.();
    };
  }, [allowed, build]);

  return { rootRef, stageRef };
}

function Shell({
  id,
  eyebrow,
  title,
  lede,
  firstCaption,
  children,
  still,
  build,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lede: string;
  firstCaption: string;
  children: React.ReactNode;
  still: React.ReactNode;
  build: (stage: HTMLElement, root: HTMLDivElement) => Promise<Built | null>;
}) {
  const { rootRef, stageRef } = useStory(build);

  return (
    <section id={id} className="scroll-mt-16 border-t border-line">
      <div ref={rootRef} className="story-motion relative h-dvh max-h-dvh overflow-hidden bg-paper">
        <div className="mx-auto grid h-full w-full max-w-6xl items-center gap-4 overflow-hidden px-5 py-6 sm:gap-8 sm:px-8 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-14">
          <div className="min-h-0">
            <p className="eyebrow">{eyebrow}</p>
            <h2 className="story-title mt-3 max-w-xl text-[clamp(1.7rem,3.4vw,3.1rem)] leading-[1.05] text-ink">{title}</h2>
            <p className="mt-3 hidden max-w-md text-[15px] leading-relaxed text-muted sm:block">{lede}</p>
            <p data-caption className="mt-4 max-w-md text-[clamp(1.15rem,2vw,1.6rem)] leading-snug text-ink sm:mt-8">
              {firstCaption}
            </p>
          </div>
          <div ref={stageRef} className="relative h-[min(42vh,420px)] w-full overflow-hidden sm:h-[min(52vh,480px)] lg:h-[min(62vh,520px)]">
            {children}
          </div>
        </div>
      </div>
      <div className="story-still mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="story-title mt-3 text-[clamp(2.1rem,4vw,3.3rem)] leading-[1.04] text-ink">{title}</h2>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">{lede}</p>
        <div className="mt-8">{still}</div>
      </div>
    </section>
  );
}

const card = "w-full max-w-[520px] border border-line bg-card px-6 py-6 sm:px-8 sm:py-7";

const SHORT_STEPS: Step[] = [
  { at: 0, text: "A message offers a short link." },
  { at: 2.6, text: "It forwards, hop by hop, to another site." },
  { at: 5.4, text: "The page looks like the bank and asks for a password." },
  { at: 7.6, text: "What you type leaves for someone else." },
  { at: 10.2, text: "WebSentinel follows every hop. Nothing is sent." },
];

const HOST_STEPS: Step[] = [
  { at: 0, text: "A prompt asks for a login that looks like a bank." },
  { at: 3.2, text: "A page assembles itself." },
  { at: 6.2, text: "The lock only means the connection is encrypted." },
  { at: 7.4, text: "The domain belongs to the host, not the bank." },
  { at: 9.6, text: "WebSentinel marks it High risk." },
];

export function ShortLinkStory() {
  return (
    <Shell
      id="short-links"
      eyebrow="Short links"
      title="A short link can land somewhere else."
      lede="Short links hide where you're really going. We follow them for you."
      firstCaption={SHORT_STEPS[0].text}
      build={buildShort}
      still={<ShortStill />}
    >
      <Scene name="message">
        <div className={card}>
          <p className="text-[12px] tracking-[0.14em] text-faint">Message</p>
          <p className="mt-3 text-[1.35rem] leading-snug text-ink">Please update your KYC.</p>
          <p data-short="link" className="mt-4 text-lg text-ink underline decoration-line-strong underline-offset-4">
            bit.ly/kyc-update
          </p>
        </div>
      </Scene>
      <Scene name="chain">
        <div className={card}>
          <p className="text-[12px] tracking-[0.14em] text-faint">Where it actually goes</p>
          <div className="relative mt-5 space-y-5 pl-6">
            <div data-short="spine" className="absolute bottom-1 left-[5px] top-1 w-px origin-top bg-ink" />
            <Hop name="hop-a" label="bit.ly/kyc-update" note="The link you tapped" />
            <Hop name="hop-b" label="trk.example/click" note="A tracking forward" />
            <Hop name="hop-c" label="hdfc-secure-verify.top" note="The page that opens" hot />
          </div>
        </div>
      </Scene>
      <Scene name="login">
        <div className={card}>
          <p className="text-2xl text-ink">HDFC Bank</p>
          <p className="mt-1 text-sm text-muted">Sign in to continue</p>
          <Field label="Password" dots="pw" />
          <Field label="One-time code" dots="otp" />
          <div className="mt-4 h-11 bg-ink/90" />
        </div>
      </Scene>
      <Scene name="flight">
        <div className="relative h-full w-full max-w-[520px]">
          <div data-short="secret" className="absolute left-0 top-1/2 border border-line bg-card px-4 py-3 text-base text-ink">
            password · code
          </div>
          <div
            data-short="server"
            className="absolute right-0 top-6 flex items-center gap-2 border border-line bg-card px-4 py-3 text-base text-ink"
          >
            <Server className="h-4 w-4 text-muted" />
            Not the bank
          </div>
          <span data-short="bit" className="absolute left-24 top-1/2 h-2.5 w-2.5 rounded-full bg-orange" />
          <span data-short="bit" className="absolute left-24 top-1/2 h-2.5 w-2.5 rounded-full bg-orange" />
          <span data-short="bit" className="absolute left-24 top-1/2 h-2.5 w-2.5 rounded-full bg-orange" />
        </div>
      </Scene>
      <Scene name="sentinel">
        <div className={card}>
          <div className="flex items-start justify-between gap-4">
            <p className="text-lg text-ink">bit.ly/kyc-update</p>
            <p className="text-right">
              <span data-short="score" className="block text-4xl leading-none tabular-nums text-ink">
                0
              </span>
              <span data-short="pill" className="mt-2 inline-flex rounded-full bg-orange/15 px-2.5 py-1 text-[12px] text-orange-ink">
                High risk
              </span>
            </p>
          </div>
          <ul className="mt-5 space-y-3 border-t border-line pt-4">
            <Flag name="flag" title="Redirects" body="3 forwards. Ends at hdfc-secure-verify.top" />
            <Flag name="flag" title="Domain" body="The final name is newly registered" />
            <Flag name="flag" title="Brand" body="The page says HDFC. The address is not the bank." />
            <Flag name="flag" title="Page" body="It asks for a password and a code" />
          </ul>
          <p data-short="held" className="mt-4 text-base text-ink">
            Nothing was sent. The password stayed put.
          </p>
        </div>
      </Scene>
    </Shell>
  );
}

export function HostingStory() {
  return (
    <Shell
      id="free-hosting"
      eyebrow="Free hosting"
      title="Free hosting, real-looking fakes."
      lede="A convincing login can be published in minutes on a legitimate host such as Vercel, Lovable, Netlify, Cloudflare Pages or GitHub Pages. The platform is not the scam. The copied login is."
      firstCaption={HOST_STEPS[0].text}
      build={buildHost}
      still={<HostStill />}
    >
      <Scene name="prompt">
        <div className={card}>
          <p className="text-[12px] tracking-[0.14em] text-faint">Prompt</p>
          <p className="mt-4 overflow-hidden text-[1.45rem] leading-snug text-ink">
            <span data-host="typed" className="inline-block">
              make a login page like HDFC Bank
            </span>
          </p>
        </div>
      </Scene>
      <Scene name="page">
        <div className={card}>
          <div data-host="bar" className="h-4 w-40 origin-left bg-ink/85" />
          <div data-host="bar" className="mt-6 h-3 w-full origin-left bg-ink/30" />
          <div data-host="bar" className="mt-3 h-12 w-full origin-left border border-line" />
          <div data-host="bar" className="mt-3 h-12 w-full origin-left border border-line" />
          <div data-host="bar" className="mt-5 h-12 w-36 origin-left bg-ink/90" />
        </div>
      </Scene>
      <Scene name="ship">
        <div className="w-full max-w-[520px] space-y-4">
          <div className="flex items-center gap-3 border border-line bg-card px-5 py-4">
            <Lock data-host="lock" className="h-5 w-5 shrink-0 text-sage" />
            <p className="min-w-0 text-lg leading-snug break-all text-ink">hdfc-kyc-verify.vercel.app</p>
          </div>
          <p data-host="note" className="border border-line bg-card px-5 py-4 text-[15px] leading-relaxed text-ink">
            The lock only means the connection is encrypted, not that the site is honest.
          </p>
          <p data-host="note" className="border border-line bg-card px-5 py-4 text-[15px] leading-relaxed text-ink">
            The domain belongs to the hosting platform, not the bank.
          </p>
        </div>
      </Scene>
      <Scene name="sentinel">
        <div className={card}>
          <div className="flex items-start justify-between gap-4">
            <p className="text-lg leading-snug break-all text-ink">hdfc-kyc-verify.vercel.app</p>
            <p className="shrink-0 text-right">
              <span data-host="score" className="block text-4xl leading-none tabular-nums text-ink">
                0
              </span>
              <span className="mt-2 inline-flex rounded-full bg-orange/15 px-2.5 py-1 text-[12px] text-orange-ink">
                High risk
              </span>
            </p>
          </div>
          <ul className="mt-5 space-y-3 border-t border-line pt-4">
            <Flag name="flag" title="Host" body="A bank name on a free-hosting subdomain" />
            <Flag name="flag" title="Age" body="The deployment is brand new" />
            <Flag name="flag" title="Page" body="It asks for a password" />
            <Flag name="flag" title="Brand" body="The brand and the address do not match" />
          </ul>
        </div>
      </Scene>
    </Shell>
  );
}

function Scene({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div data-scene={name} className="absolute inset-0 grid place-items-center">
      {children}
    </div>
  );
}

function Hop({ name, label, note, hot = false }: { name: string; label: string; note: string; hot?: boolean }) {
  return (
    <div data-short={name}>
      <p className={`text-lg leading-snug ${hot ? "text-orange-ink" : "text-ink"}`}>{label}</p>
      <p className="text-sm text-muted">{note}</p>
    </div>
  );
}

function Field({ label, dots }: { label: string; dots: string }) {
  return (
    <div className="mt-4">
      <p className="text-[12px] text-faint">{label}</p>
      <div className="mt-1.5 flex h-12 items-center gap-1.5 border border-line px-3">
        {Array.from({ length: 8 }, (_, index) => (
          <span key={index} data-short={dots} className="h-2 w-2 rounded-full bg-ink" />
        ))}
      </div>
    </div>
  );
}

function Flag({ name, title, body }: { name: string; title: string; body: string }) {
  return (
    <li data-short={name} data-host={name} className="text-[15px] leading-relaxed">
      <span className="text-ink">{title}. </span>
      <span className="text-muted">{body}</span>
    </li>
  );
}

function ShortStill() {
  return (
    <ol className="max-w-xl space-y-4 text-[15px] leading-relaxed text-ink-soft">
      <li>A message shows a made-up short link, bit.ly/kyc-update.</li>
      <li>It forwards through a tracking hop and opens hdfc-secure-verify.top, a page that looks like a bank login.</li>
      <li>A password and a code would leave that page for someone who is not the bank.</li>
      <li>The same link in WebSentinel shows every forward, the final address, the new domain, the brand mismatch and the password form, then High risk. Nothing is sent.</li>
    </ol>
  );
}

function HostStill() {
  return (
    <div className="max-w-xl space-y-4 text-[15px] leading-relaxed text-ink-soft">
      <p>
        Someone can ask a site builder for a login that looks like a bank, then publish it on a legitimate host. The
        example address here is the made-up name hdfc-kyc-verify.vercel.app.
      </p>
      <p>The lock only means the connection is encrypted, not that the site is honest.</p>
      <p>The domain belongs to the hosting platform, not the bank. Vercel and similar hosts are not the scam. The copy of the login is.</p>
      <p>WebSentinel flags a brand on a free-hosting subdomain, a brand-new deployment, a password form and a brand mismatch, then High risk.</p>
    </div>
  );
}

function hold(root: HTMLDivElement, text: string, duration = 1.2) {
  return {
    duration,
    onUpdate: () => {
      const node = root.querySelector<HTMLElement>("[data-caption]");
      if (node && node.textContent !== text) node.textContent = text;
    },
  };
}

async function loadGsap() {
  const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
  gsap.registerPlugin(ScrollTrigger);
  return gsap;
}

async function buildShort(stage: HTMLElement, root: HTMLDivElement): Promise<Built | null> {
  const gsap = await loadGsap();
  const q = (name: string) => stage.querySelector<HTMLElement>(`[data-scene="${name}"]`);
  const many = (name: string) => [...stage.querySelectorAll<HTMLElement>(`[data-short="${name}"]`)];
  const message = q("message");
  const chain = q("chain");
  const login = q("login");
  const flight = q("flight");
  const sentinel = q("sentinel");
  const spine = stage.querySelector<HTMLElement>('[data-short="spine"]');
  const score = stage.querySelector<HTMLElement>('[data-short="score"]');
  const hops = ["hop-a", "hop-b", "hop-c"].map((name) => stage.querySelector<HTMLElement>(`[data-short="${name}"]`));
  const bits = many("bit");
  const flags = stage.querySelectorAll<HTMLElement>('[data-scene="sentinel"] [data-short="flag"]');
  const held = stage.querySelector<HTMLElement>('[data-short="held"]');
  const pill = stage.querySelector<HTMLElement>('[data-short="pill"]');
  if (!message || !chain || !login || !flight || !sentinel || !spine || !score || hops.some((hop) => !hop)) return null;

  const count = { value: 0 };
  gsap.set([chain, login, flight, sentinel], { autoAlpha: 0, y: 18 });
  gsap.set(spine, { scaleY: 0, transformOrigin: "top center" });
  gsap.set(hops, { autoAlpha: 0, y: 12 });
  gsap.set([...many("pw"), ...many("otp"), ...bits], { autoAlpha: 0 });
  gsap.set(flags, { autoAlpha: 0, y: 8 });
  gsap.set([held, pill], { autoAlpha: 0 });

  const tl = gsap.timeline({
    defaults: { ease: "power2.inOut", force3D: true },
    scrollTrigger: {
      trigger: root,
      start: "top top",
      end: () => `+=${Math.round(window.innerHeight * 2.6)}`,
      pin: true,
      pinSpacing: true,
      scrub: 0.7,
      anticipatePin: 0,
      invalidateOnRefresh: true,
    },
  });

  tl.to({}, { duration: 1.1 })
    .to(message, { autoAlpha: 0, y: -16, duration: 0.28, ease: "power2.in" })
    .to(chain, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.08")
    .to(spine, { scaleY: 1, duration: 0.7, ease: "none" }, "<")
    .to(hops, { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.12 }, "<0.04")
    .addLabel("cap-hops")
    .to({}, hold(root, SHORT_STEPS[1].text, 1.3))
    .to(chain, { autoAlpha: 0, y: -16, duration: 0.28, ease: "power2.in" })
    .to(login, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.08")
    .to(many("pw"), { autoAlpha: 1, duration: 0.12, stagger: 0.03 }, "<0.1")
    .to(many("otp"), { autoAlpha: 1, duration: 0.12, stagger: 0.03 }, "<0.15")
    .addLabel("cap-login")
    .to({}, hold(root, SHORT_STEPS[2].text, 1.2))
    .to(login, { autoAlpha: 0, duration: 0.25, ease: "power2.in" })
    .to(flight, { autoAlpha: 1, y: 0, duration: 0.3 }, "<0.06");
  bits.forEach((bit, index) => {
    tl.fromTo(
      bit,
      { x: 0, y: 0, autoAlpha: 0 },
      { x: () => Math.min(280, stage.clientWidth * 0.55), y: -90, autoAlpha: 1, duration: 0.7, ease: "power2.inOut" },
      index === 0 ? "<" : "<0.08",
    );
  });
  tl.addLabel("cap-flight")
    .to({}, hold(root, SHORT_STEPS[3].text, 1))
    .to(flight, { autoAlpha: 0, y: -12, duration: 0.25, ease: "power2.in" })
    .to(sentinel, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.06")
    .to(flags, { autoAlpha: 1, y: 0, duration: 0.35, stagger: 0.08 }, "<0.1")
    .to(
      count,
      {
        value: 86,
        duration: 0.7,
        ease: "power1.out",
        onUpdate: () => {
          score.textContent = String(Math.round(count.value));
        },
      },
      "<",
    )
    .to(pill, { autoAlpha: 1, duration: 0.25 }, "<0.35")
    .to(held, { autoAlpha: 1, duration: 0.3 }, "<0.1")
    .addLabel("cap-done")
    .to({}, hold(root, SHORT_STEPS[4].text, 1.2));

  const { ScrollTrigger } = await import("gsap/ScrollTrigger");
  ScrollTrigger.refresh();

  return {
    kill: () => {
      tl.scrollTrigger?.kill();
      tl.kill();
    },
  };
}

async function buildHost(stage: HTMLElement, root: HTMLDivElement): Promise<Built | null> {
  const gsap = await loadGsap();
  const q = (name: string) => stage.querySelector<HTMLElement>(`[data-scene="${name}"]`);
  const prompt = q("prompt");
  const page = q("page");
  const ship = q("ship");
  const sentinel = q("sentinel");
  const typed = stage.querySelector<HTMLElement>('[data-host="typed"]');
  const bars = [...stage.querySelectorAll<HTMLElement>('[data-host="bar"]')];
  const notes = [...stage.querySelectorAll<HTMLElement>('[data-host="note"]')];
  const lock = stage.querySelector<HTMLElement>('[data-host="lock"]');
  const score = stage.querySelector<HTMLElement>('[data-host="score"]');
  const flags = [...stage.querySelectorAll<HTMLElement>('[data-scene="sentinel"] [data-host="flag"]')];
  if (!prompt || !page || !ship || !sentinel || !typed || !score || bars.length === 0) return null;

  const count = { value: 0 };
  gsap.set([page, ship, sentinel], { autoAlpha: 0, y: 18 });
  gsap.set(typed, { clipPath: "inset(0 100% 0 0)" });
  gsap.set(bars, { scaleX: 0, autoAlpha: 0 });
  gsap.set(notes, { autoAlpha: 0, y: 12 });
  gsap.set(lock, { scale: 0.7, autoAlpha: 0 });
  gsap.set(flags, { autoAlpha: 0, y: 8 });

  const tl = gsap.timeline({
    defaults: { ease: "power2.inOut", force3D: true },
    scrollTrigger: {
      trigger: root,
      start: "top top",
      end: () => `+=${Math.round(window.innerHeight * 2.4)}`,
      pin: true,
      pinSpacing: true,
      scrub: 0.7,
      anticipatePin: 0,
      invalidateOnRefresh: true,
    },
  });

  tl.to(typed, { clipPath: "inset(0 0% 0 0)", duration: 1.1, ease: "none" })
    .to({}, { duration: 0.9 })
    .to(prompt, { autoAlpha: 0, y: -16, duration: 0.28, ease: "power2.in" })
    .to(page, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.06")
    .to(bars, { scaleX: 1, autoAlpha: 1, duration: 0.35, stagger: 0.07, transformOrigin: "left center" }, "<0.04")
    .addLabel("cap-page")
    .to({}, hold(root, HOST_STEPS[1].text, 1.2))
    .to(page, { autoAlpha: 0, y: -14, duration: 0.28, ease: "power2.in" })
    .to(ship, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.06")
    .to(lock, { autoAlpha: 1, scale: 1, duration: 0.3 }, "<0.04")
    .to(notes, { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.1 }, "<0.08")
    .addLabel("cap-lock")
    .to({}, hold(root, HOST_STEPS[2].text, 1.2))
    .to(ship, { autoAlpha: 0, y: -14, duration: 0.28, ease: "power2.in" })
    .to(sentinel, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.06")
    .to(flags, { autoAlpha: 1, y: 0, duration: 0.35, stagger: 0.08 }, "<0.08")
    .to(
      count,
      {
        value: 84,
        duration: 0.7,
        ease: "power1.out",
        onUpdate: () => {
          score.textContent = String(Math.round(count.value));
        },
      },
      "<",
    )
    .addLabel("cap-risk")
    .to({}, hold(root, HOST_STEPS[4].text, 1.1));

  const { ScrollTrigger } = await import("gsap/ScrollTrigger");
  ScrollTrigger.refresh();

  return {
    kill: () => {
      tl.scrollTrigger?.kill();
      tl.kill();
    },
  };
}
