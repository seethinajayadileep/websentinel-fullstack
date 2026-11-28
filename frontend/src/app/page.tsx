import { Audience } from "@/components/home/audience";
import { Closing, Film } from "@/components/home/film";
import { Faq } from "@/components/home/faq";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { Safety } from "@/components/home/safety";
import { HostingStory, ShortLinkStory } from "@/components/home/stories";
import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";

export default function HomePage() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <HowItWorks />
        <Safety />
        <ShortLinkStory />
        <HostingStory />
        <Audience />
        <Faq />
        <Film />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
