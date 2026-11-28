import { Reveal } from "./reveal";

const PEOPLE = [
  {
    title: "You just received a link",
    body: "A text, an email, or a post asks you to open something now. Check it before the page has a chance to ask for anything.",
  },
  {
    title: "You are about to sign in or pay",
    body: "The address looks almost right. WebSentinel is the pause between the link and your password.",
  },
  {
    title: "You are about to forward it",
    body: "If you send a link on, other people will trust it because it came from you. A score gives you a reason to stop.",
  },
];

export function Audience() {
  return (
    <section id="who" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <p className="eyebrow">Who it’s for</p>
          <h2 className="mt-4 max-w-xl font-sans tracking-tight text-[clamp(2.5rem,4.6vw,3.8rem)] leading-[0.98] text-ink">
            Anyone one click away from a page they do not know.
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-px bg-line sm:grid-cols-3">
          {PEOPLE.map((person, index) => (
            <Reveal key={person.title} delay={index * 70} className="bg-paper">
              <article className="h-full px-0 py-8 transition-transform duration-300 hover:-translate-y-1 sm:px-6 sm:first:pl-0 sm:last:pr-0">
                <h3 className="font-sans tracking-tight text-2xl leading-tight text-ink">{person.title}</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{person.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
