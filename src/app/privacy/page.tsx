import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Privacy notice",
  description:
    "How Proofly collects, uses, stores and protects personal information, and how to exercise your privacy rights.",
};

const SECTIONS = [
  {
    title: "Who we are",
    body: [
      "Proofly is an evidence-first review and discount-code service for South African online shoppers. The site operator is the responsible party for the personal information described here.",
      "This notice explains our intended POPIA-aligned practices. It is not a claim of certification or legal compliance, and it should be reviewed by a qualified adviser before launch.",
    ],
  },
  {
    title: "What we collect",
    body: [
      "Account information: your email address, display name, handle, profile photo, bio and sign-in metadata.",
      "Review content: ratings, outcomes, review text, product links, disclosure flags and any public media links you add.",
      "Private evidence: the category, title, reference, notes and any receipt, order confirmation, delivery document, photo or PDF you choose to attach. Evidence files are stored in a private bucket.",
      "Community activity: helpful or suspicious votes, comments, reports and code votes.",
      "Technical information: the minimum server logs needed to operate and secure the service, such as errors and rate-limit events. We do not run advertising trackers in this build.",
    ],
  },
  {
    title: "Why we use it",
    body: [
      "To create and secure your account, publish the content you choose to publish, calculate the Trust Score, verify evidence, moderate abuse and operate discount codes.",
      "To detect manipulation such as duplicate reviews, coordinated voting or related accounts. Risk signals create an investigation for a human moderator; they never automatically ban a person, remove content or reduce a score.",
      "To meet legal obligations and respond to valid requests from regulators or courts.",
      "Where consent is required, we ask for it separately. You can withdraw consent for future processing, subject to legal exceptions.",
    ],
  },
  {
    title: "What is public and what is private",
    body: [
      "Your display name, handle, bio, avatar, trust score, tier, published reviews, comments and public media links are visible to other visitors.",
      "Your email address, private evidence files, evidence references, investigation details and appeal messages are not shown on public pages. Evidence is visible only to you and to authorised moderators.",
      "Moderators can see evidence while reviewing it. Access is logged and limited to the moderation role.",
    ],
  },
  {
    title: "Retention",
    body: [
      "We keep account and review data while your account is active and for as long as needed to operate the service, resolve disputes and meet legal obligations.",
      "Private evidence is kept only while it is needed for verification, an appeal or a dispute. The detailed retention schedule still has to be finalised and enforced before production launch.",
      "When you ask us to delete your account, we remove or de-identify personal information unless we are required to keep a record. Some content may remain in backups for a limited period.",
    ],
  },
  {
    title: "Who we share it with",
    body: [
      "We use service providers for hosting, database and file storage, and email delivery. They process information on our instructions.",
      "We do not sell personal information. We do not let brands, shops or advertisers edit or remove reviews.",
      "We may disclose information if the law requires it, or to protect the safety and integrity of the service.",
    ],
  },
  {
    title: "Your rights",
    body: [
      "You may ask for access to the personal information we hold about you, ask us to correct it, ask us to delete it, object to processing, or withdraw consent where consent is the basis.",
      "You may also complain to the Information Regulator of South Africa. We would appreciate the chance to resolve the issue first.",
      "To exercise a right, email the address below from the address linked to your account. We may need to verify your identity before acting.",
    ],
  },
  {
    title: "Security",
    body: [
      "We use row-level security, private storage buckets, short-lived signed links, server-side authorisation checks, rate limits and audit records. No service is completely secure, so report suspected problems promptly.",
      "Never upload identity documents, card numbers or unnecessary sensitive information as evidence. A receipt or order confirmation is usually enough.",
    ],
  },
  {
    title: "Children",
    body: [
      "The service is not intended for children under 18. If you believe a child has created an account, contact us so we can remove it.",
    ],
  },
] as const;

export default function PrivacyPage() {
  return (
    <div className="container-page py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <Logo className="mb-8" />
        <p className="eyebrow">Privacy</p>
        <h1 className="mt-2 font-display text-4xl text-ink sm:text-5xl">
          Privacy notice
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/60">
          Last updated 5 December 2026. This notice describes how Proofly handles
          personal information in this build.
        </p>

        <div className="mt-8 space-y-8">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="font-display text-2xl text-ink">{section.title}</h2>
              <div className="mt-2 space-y-3 text-sm leading-relaxed text-ink/65">
                {section.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}

          <section>
            <h2 className="font-display text-2xl text-ink">Contact</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/65">
              Email the Information Officer at{" "}
              <a
                href="mailto:privacy@proofly.co.za"
                className="font-semibold text-forest link-underline"
              >
                privacy@proofly.co.za
              </a>
              . The Information Officer registration is part of the launch
              checklist.
            </p>
          </section>

          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <h2 className="text-sm font-bold text-ink">Plain-language summary</h2>
            <p className="mt-2 text-xs leading-relaxed text-ink/55">
              We collect what an account and a review need. Public reviews are
              public. Receipts and other evidence are private. We do not sell your
              data or let brands edit reviews. You can ask for access, correction
              or deletion.
            </p>
          </section>
        </div>

        <p className="mt-10 text-xs text-ink/45">
          <Link href="/" className="font-semibold text-forest link-underline">
            Back to Proofly
          </Link>
        </p>
      </div>
    </div>
  );
}
