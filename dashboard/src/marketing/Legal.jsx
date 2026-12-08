// The pages payment providers ask for: /terms, /refund and /contact. Plain, short, and true to how the product
// works (credits, 30-day plans, packs that never expire). The support address comes from ./contact.js.
import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, CreditCard, HelpCircle, Mail, ShieldCheck } from 'lucide-react';
import { Backdrop, Eyebrow, Reveal, SiteShell } from './parts';
import { SUPPORT_EMAIL, liveSocials } from './contact';

const UPDATED = '6 December 2026';

export function SupportEmail({ className }) {
  return SUPPORT_EMAIL ? (
    <a href={`mailto:${SUPPORT_EMAIL}`} className={className || 'font-semibold text-indigo-600 hover:underline dark:text-indigo-300'}>{SUPPORT_EMAIL}</a>
  ) : (
    <span className="text-slate-500">support email coming soon</span>
  );
}

function Page({ eyebrow, title, intro, children }) {
  return (
    <SiteShell>
      <div className="relative pt-28 sm:pt-36">
        <Backdrop />
        <article className="relative mx-auto max-w-3xl px-4 pb-20 sm:px-6">
          <Reveal>
            <Eyebrow>{eyebrow}</Eyebrow>
            <h1 className="mt-5 font-display text-[2.4rem] font-extrabold leading-[1.08] tracking-tight text-slate-900 dark:text-white sm:text-5xl">{title}</h1>
            {intro && <p className="mt-5 text-lg leading-relaxed text-slate-600 dark:text-slate-400">{intro}</p>}
            <p className="mt-3 text-sm text-slate-500">Last updated {UPDATED}</p>
          </Reveal>
          <div className="mt-10 space-y-8 rounded-[28px] border border-slate-200/80 bg-white p-6 text-[15px] leading-relaxed text-slate-700 shadow-card dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 sm:p-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-900 dark:[&_h2]:text-white [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
            {children}
          </div>
        </article>
      </div>
    </SiteShell>
  );
}

export function TermsPage() {
  return (
    <Page eyebrow="Legal" title="Terms of service" intro="The rules for using FB Lead Finder (specter.monster). By creating an account you agree to them.">
      <section>
        <h2>1. The service</h2>
        <p>FB Lead Finder finds businesses that run ads in the public Meta Ad Library and shows the contact details (phone, WhatsApp, email, website) those businesses publish on their own public Facebook Pages. We do not guess, buy or sell personal data.</p>
        <p>FB Lead Finder is independent and is not affiliated with, endorsed or sponsored by Meta Platforms, Inc.</p>
      </section>
      <section>
        <h2>2. Your account</h2>
        <ul>
          <li>Give a real email address and keep your password safe. You are responsible for what happens in your account.</li>
          <li>One person per seat. Team plans include the number of seats shown on the pricing page.</li>
          <li>Your searches, leads and notes are private to your account.</li>
        </ul>
      </section>
      <section>
        <h2>3. Credits and plans</h2>
        <ul>
          <li>The app works with credits (1 credit = 1 page read). A Page that cannot be read costs nothing, and collecting ads is free.</li>
          <li>Paid plans renew every 30 days (shown as "/ month") and add the plan's credits each period. Plan credits that are not used do not carry over.</li>
          <li>Credit packs are one-off purchases; their credits stay on your account and do not expire.</li>
          <li>You can cancel at any time: the plan simply does not renew, and your leads stay in your account.</li>
          <li>Refunds follow our <Link to="/refund" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300">refund policy</Link>.</li>
        </ul>
      </section>
      <section>
        <h2>4. Fair use</h2>
        <ul>
          <li>Contact businesses in a way that respects the law where you and they are — including anti-spam, telemarketing and data-protection rules.</li>
          <li>Do not use the service to harass anyone, send spam, or resell the raw data as a database.</li>
          <li>Do not try to break, overload or get around the limits of the service.</li>
        </ul>
        <p>We may suspend accounts that break these rules.</p>
      </section>
      <section>
        <h2>5. Availability and liability</h2>
        <p>We work to keep the service running and the data accurate, but it is provided "as is": Pages change, ads stop, and some contact details may be out of date. To the extent the law allows, our liability is limited to the amount you paid us in the last 30 days.</p>
      </section>
      <section>
        <h2>6. Changes</h2>
        <p>We may update these terms. When the change matters, we will tell you by email or in the app before it takes effect.</p>
      </section>
      <section>
        <h2>7. Contact</h2>
        <p>Questions about these terms: <SupportEmail />, or see the <Link to="/contact" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300">contact page</Link>. Our <a href="/privacy.html" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300">privacy policy</a> explains what we keep about you.</p>
      </section>
    </Page>
  );
}

export function RefundPage() {
  return (
    <Page eyebrow="Billing" title="Refund policy" intro="Simple: if FB Lead Finder is not right for you, tell us and we will make it right.">
      <section>
        <h2>Plans</h2>
        <ul>
          <li>Start with the free credits first — no card needed — so you can see the leads before you pay.</li>
          <li>If you are not happy with a paid plan, ask for a refund within 14 days of the payment and we will refund that payment in full.</li>
          <li>You can cancel at any time. Cancelling stops the next renewal; the current period stays active until it ends.</li>
        </ul>
      </section>
      <section>
        <h2>Credit packs</h2>
        <p>Credit packs can be refunded within 14 days of purchase if their credits have not been used.</p>
      </section>
      <section>
        <h2>How to ask</h2>
        <p>Write to <SupportEmail /> from the email address of your account, with the date of the payment. Refunds go back to the original payment method, usually within 5–10 working days depending on your bank.</p>
      </section>
      <section>
        <h2>Payment problems</h2>
        <p>Charged twice, or charged after cancelling? Tell us and we will refund the extra payment straight away.</p>
      </section>
    </Page>
  );
}

export function ContactPage() {
  const socials = liveSocials();
  const cards = [
    [Mail, 'Support', <SupportEmail key="e" />, 'Questions, problems, feedback.'],
    [CreditCard, 'Billing & refunds', <Link key="r" to="/refund" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300">Refund policy</Link>, 'Write from your account email and include the payment date.'],
    [HelpCircle, 'Quick answers', <a key="f" href="/#faq" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300">Read the FAQ</a>, 'Credits, countries, exports and more.'],
    [Clock3, 'Reply time', <b key="t" className="text-slate-900 dark:text-white">Within 1–2 working days</b>, 'Usually much faster.'],
  ];
  return (
    <SiteShell>
      <div className="relative pt-28 sm:pt-36">
        <Backdrop />
        <div className="relative mx-auto max-w-4xl px-4 pb-20 sm:px-6">
          <Reveal className="text-center">
            <Eyebrow>Contact</Eyebrow>
            <h1 className="mt-5 font-display text-[2.4rem] font-extrabold leading-[1.08] tracking-tight text-slate-900 dark:text-white sm:text-5xl">Talk to a human</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-slate-600 dark:text-slate-400">We build FB Lead Finder ourselves and read every message.</p>
          </Reveal>
          <div className="mt-12 grid gap-4 sm:grid-cols-2">
            {cards.map(([I, title, main, sub], i) => (
              <Reveal key={title} delay={i * 0.05} className="card flex gap-4 p-6">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-glow">
                  <I className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-500">{title}</p>
                  <p className="mt-1 break-words text-[15px]">{main}</p>
                  <p className="mt-1 text-sm text-slate-500">{sub}</p>
                </div>
              </Reveal>
            ))}
          </div>
          {socials.length > 0 && (
            <p className="mt-8 flex flex-wrap justify-center gap-3 text-sm">
              {socials.map(([name, url]) => (
                <a key={name} href={url} target="_blank" rel="noopener noreferrer" className="rounded-full border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:border-indigo-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-200">{name}</a>
              ))}
            </p>
          )}
          <Reveal className="mt-12 flex flex-col items-center gap-3 rounded-[28px] border border-slate-200/80 bg-white/70 p-6 text-center dark:border-white/10 dark:bg-white/[0.03] sm:flex-row sm:justify-between sm:text-left">
            <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> Independent — not affiliated with Meta Platforms, Inc.
            </p>
            <Link to="/signup" className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-300 dark:hover:text-white">
              Try it with free credits <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Reveal>
        </div>
      </div>
    </SiteShell>
  );
}
