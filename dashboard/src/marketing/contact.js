// How people reach us — used by the footer, /contact, /terms and /refund.
// PLACEHOLDERS: the owner has not given the real support address or social links yet. Until they are filled in,
// the site says "coming soon" for the email and shows no social icons. Put the real values here (one place).
export const SUPPORT_EMAIL = null; // e.g. 'support@specter.monster'

// [name, url] — a null url is not shown
export const SOCIALS = [
  ['Facebook', null],
  ['LinkedIn', null],
  ['X', null],
  ['YouTube', null],
];

export const liveSocials = () => SOCIALS.filter(([, url]) => url);
