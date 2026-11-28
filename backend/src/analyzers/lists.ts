/** Static reference lists used by the rule analyzers. Starter data - extend as needed. */

export const URL_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'ow.ly', 'buff.ly', 'rebrand.ly', 'cutt.ly', 'shorturl.at',
  'rb.gy', 'tiny.cc', 'bl.ink', 'short.io', 'v.gd', 'qrco.de', 'shorte.st', 'adf.ly', 'bitly.com', 's.id', 't.ly',
  'surl.li', 'urlz.fr', 'clck.ru', 'lnkd.in', 'trib.al', 'tinyurl.co',
]);

/** Free hosting / site builders / tunnels commonly abused for phishing (matched against the public suffix or registrable domain). */
export const FREE_HOSTING = new Set([
  'github.io', 'gitlab.io', 'netlify.app', 'vercel.app', 'pages.dev', 'workers.dev', 'web.app', 'firebaseapp.com',
  'herokuapp.com', 'glitch.me', 'repl.co', 'replit.app', 'replit.dev', 'onrender.com', 'fly.dev', 'surge.sh',
  'blogspot.com', 'wordpress.com', 'wixsite.com', 'weebly.com', 'square.site', 'webflow.io', 'framer.app', 'carrd.co',
  '000webhostapp.com', 'weeblysite.com', 'godaddysites.com', 'mystrikingly.com', 'sites.google.com', 'business.site',
  'ngrok.io', 'ngrok-free.app', 'ngrok.app', 'trycloudflare.com', 'loca.lt', 'serveo.net', 'duckdns.org', 'no-ip.org',
  'azurewebsites.net', 'blob.core.windows.net', 'web.core.windows.net', 'appspot.com', 'r2.dev', 'firebasestorage.googleapis.com',
  'lovable.app', 'framer.website', 'framer.ai', 'webflow.app', 'vercel.dev', 'netlify.live', 'canva.site', 'notion.site', 'gitbook.io', 'yolasite.com', 'tilda.ws', 'mystrikingly.site', 'odoo.com', 'pythonanywhere.com', 'ddns.net', 'bolt.new', 'netlify.com', 'myshopify.com', 'jimdosite.com', 'webnode.page', 'ipfs.io', 'dweb.link',
]);

/** TLDs with high abuse rates in public reports (Spamhaus / Interisle). Weak signal on its own. */
export const SUSPICIOUS_TLDS = new Set([
  'zip', 'mov', 'top', 'xyz', 'tk', 'ml', 'ga', 'cf', 'gq', 'buzz', 'cyou', 'icu', 'rest', 'sbs', 'cfd', 'click',
  'link', 'live', 'shop', 'online', 'site', 'store', 'support', 'help', 'quest', 'monster', 'bond', 'lol', 'win', 'vip', 'work', 'info',
]);

export const SUSPICIOUS_PATH_WORDS = [
  'login', 'log-in', 'signin', 'sign-in', 'verify', 'verification', 'update', 'secure', 'account', 'confirm', 'unlock',
  'suspend', 'kyc', 'reactivate', 'banking', 'wallet', 'password', 'otp', 'billing', 'invoice', 'refund', 'reward',
  'claim', 'gift', 'bonus', 'webscr', 'cmd=', 'session', 'auth', 'validate', 'recover', 'pan-card', 'aadhaar', 'aadhar',
];

/** Confusable characters (Cyrillic/Greek etc.) mapped to the Latin letter they imitate. */
export const HOMOGLYPHS: Record<string, string> = {
  'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'һ': 'h', 'ԁ': 'd',
  'ɡ': 'g', 'ӏ': 'l', 'α': 'a', 'ο': 'o', 'ρ': 'p', 'ν': 'v', 'τ': 't', 'κ': 'k', 'ι': 'i', 'ɑ': 'a', 'ⅼ': 'l', 'ı': 'i',
  'ԛ': 'q', 'ԝ': 'w', 'ү': 'y', 'ɩ': 'l', 'ꞵ': 'b', 'ʀ': 'r', 'ꜱ': 's', 'ᴅ': 'd', 'ᴇ': 'e', 'ⅰ': 'i', 'ｍ': 'm', 'ｏ': 'o',
};

/** Digit / multi-char swaps used in typosquats (paypa1, g00gle, rnicrosoft). */
export const DIGIT_SWAPS: Array<[RegExp, string]> = [
  [/0/g, 'o'], [/1/g, 'l'], [/3/g, 'e'], [/4/g, 'a'], [/5/g, 's'], [/7/g, 't'], [/8/g, 'b'], [/9/g, 'g'],
  [/rn/g, 'm'], [/vv/g, 'w'], [/cl/g, 'd'],
];
