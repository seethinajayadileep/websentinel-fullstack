export const SCORE_BANDS = [
  { name: "Safe", range: "0–29", tone: "safe" as const },
  { name: "Suspicious", range: "30–64", tone: "suspicious" as const },
  { name: "High risk", range: "65–100", tone: "high" as const },
];

export const EXAMPLES = [
  { label: "example.com", url: "https://example.com" },
  { label: "wikipedia.org", url: "https://www.wikipedia.org" },
];

export const CHECK_NOTES = {
  link: {
    title: "The link",
    means: "We read the address itself: odd spellings, shorteners, and names that mimic a real company.",
    why: "A look-alike name is often the whole trick. You can spot it before the page even loads.",
  },
  dns: {
    title: "DNS",
    means: "DNS is the internet’s phone book. It says which computer answers for this name.",
    why: "If the name points at a network with a poor reputation, the site may not be who it claims to be.",
  },
  certificate: {
    title: "Certificate",
    means: "The padlock. TLS is the lock on the connection, and the certificate is the proof of who holds it.",
    why: "A lock issued for a different name, or one nobody else vouches for, is a common sign of a copy.",
  },
  redirects: {
    title: "Redirects",
    means: "Whether the link quietly sends you to a different address before the page opens.",
    why: "A message can show one name and land you on another. The last stop is the one that matters.",
  },
  age: {
    title: "Domain age",
    means: "How long this name has been registered. We read that from the public registration record.",
    why: "RDAP is that public directory: who registered the name, and when. Brand-new names show up constantly in scam links.",
  },
  lists: {
    title: "Scam lists",
    means: "We compare the address with the scam and phishing lists this service is set up to use.",
    why: "A hit means someone else has already reported this address. No hit does not mean it is safe.",
  },
  brand: {
    title: "Brand",
    means: "Whether the page claims to be a company whose real site lives on a different name.",
    why: "A fake bank page often says the bank’s name while the address belongs to someone else.",
  },
  page: {
    title: "Page content",
    means: "What the public page says, including whether it asks for a password, a code, or a card.",
    why: "The words on the page are often clearer than the technical checks. We only see the page a visitor would see.",
  },
  tech: {
    title: "Technology",
    means: "The software and safety headers the public page sends back.",
    why: "Missing headers are a weakness, not proof of a scam. They sit behind the plain verdict.",
  },
} as const;

export type NoteId = keyof typeof CHECK_NOTES;
