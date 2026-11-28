import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Reveal } from "./reveal";

const QUESTIONS = [
  {
    q: "Is it free?",
    a: "Checking a link here does not ask you to pay or to create an account.",
  },
  {
    q: "Do you store my link?",
    a: "The address and the result are saved so you can reopen them and download the report. Recent checks appear on a shared list, not in a private account. Don’t paste a link that already contains a password or a private code.",
  },
  {
    q: "What does the score mean?",
    a: "It is a risk score from 0 to 100. Safe is 0 to 29, Suspicious is 30 to 64, and High risk is 65 to 100. Higher means more risk. It is not a safety grade where 100 is best.",
  },
  {
    q: "How long does a check take?",
    a: "A full check usually finishes in a few seconds. Reading the page is the slow part, often about three seconds on an ordinary site. A rules-only check is often under a second. A site that answers slowly can take longer.",
  },
  {
    q: "What if the score is wrong?",
    a: "It can miss a scam, or flag a site you already trust. Read the reasons. If you typed a password on a page that worried you, change that password from a device you trust. Safe is not a guarantee.",
  },
  {
    q: "Is a site safe if it has a lock?",
    a: "No. The lock means the connection is encrypted, so someone on the same network can’t easily read it. It does not mean the page is the real bank, shop, or agency. Anyone can get a lock, including a page on a free host.",
  },
  {
    q: "Why are free hosting links risky?",
    a: "Vercel, Lovable, Netlify, Cloudflare Pages and GitHub Pages are legitimate hosts. A person can publish a copy of a login page on a subdomain of those hosts in minutes. The lock is real, and the company in the address is the host, not the brand on the page. Treat a brand login on a host subdomain as something to check before you type anything.",
  },
  {
    q: "What do you actually check?",
    a: "The address itself, DNS and hosting, the certificate, every redirect, how old the domain is, scam lists the service is configured to use, brand look-alikes, and a reading of the public page.",
  },
  {
    q: "Is a Safe result a guarantee?",
    a: "No. Safe means the checks that ran did not find strong warning signs. A page can still change, and you should still refuse a password or a card number you were not expecting to enter.",
  },
  {
    q: "What if one check cannot run?",
    a: "That part of the result says it was skipped or could not run, and the score uses the checks that did finish. Open the technical detail to see which one.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.1fr)] lg:py-28">
        <Reveal>
          <p className="eyebrow">FAQ</p>
          <h2 className="mt-4 font-sans tracking-tight text-[clamp(2.5rem,4.5vw,3.8rem)] leading-[0.98] text-ink">
            Before you paste the link.
          </h2>
        </Reveal>
        <Reveal delay={80}>
          <Accordion type="single" collapsible className="border-t border-line">
            {QUESTIONS.map((item) => (
              <AccordionItem key={item.q} value={item.q}>
                <AccordionTrigger>{item.q}</AccordionTrigger>
                <AccordionContent>
                  <p className="max-w-xl text-[15px] leading-relaxed text-ink-soft">{item.a}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </div>
    </section>
  );
}
