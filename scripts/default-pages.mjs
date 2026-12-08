// First-run drafts of the site's standing pages. Edit them any time from Dashboard → Pages.
// These are drafts, not legal advice: review them (ideally with a lawyer) before launch.
const CONTACT = 'contact@thetrogon.com';

export const DEFAULT_PAGES = [
  {
    slug: 'about', title: 'About The Trogon', sort: 1,
    html: `<p>The Trogon is an independent publication covering the Middle East: Israel, its neighbors, the Gulf, Iran and Turkey, and the global powers that shape the region.</p>
<p>We publish analysis, not hot takes. Each piece aims to explain what happened, why it matters, and what is likely to come next, in plain language for readers who want to understand the region rather than just follow it.</p>
<h2>The Middle East Briefs</h2>
<p>Alongside our articles, The Trogon publishes near-daily Middle East Briefs: short summaries of the day's most important developments. They appear on our home page and on our WhatsApp channel.</p>
<h2>Subscribing</h2>
<p>Subscribing is free. Subscribers receive new articles by email and can read our full archive.</p>
<h2>Contact</h2>
<p>Tips, corrections and questions: <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>`,
  },
  {
    slug: 'editorial-standards', title: 'Editorial Standards', sort: 2,
    html: `<p>The Trogon's credibility depends on readers being able to trust what we publish. These are the standards we hold ourselves to.</p>
<h2>Accuracy</h2>
<p>We verify facts before publishing and prefer primary sources: official statements, documents, data and on-the-record reporting. When we rely on another outlet's reporting, we say so and link to it.</p>
<h2>Analysis and opinion</h2>
<p>Most of what we publish is analysis: an argued interpretation of events, grounded in facts. We keep the line between what is known and what we infer clear, and we present the strongest version of views we disagree with.</p>
<h2>Independence</h2>
<p>The Trogon is independent. No government, party, company or donor reviews or approves our work before publication. If that ever changes for a specific piece, we will disclose it in that piece.</p>
<h2>Sources</h2>
<p>We do not invent quotes, composite characters or events. Anonymous sourcing is used only when there is no other way to report something important, and we explain why the source was granted anonymity.</p>
<h2>Images</h2>
<p>Photographs are not altered beyond standard adjustments such as cropping, exposure and color. Illustrations and maps are labeled as such.</p>
<h2>Corrections</h2>
<p>When we get something wrong, we fix it and say so. See our <a href="/p/corrections">Corrections Policy</a>.</p>`,
  },
  {
    slug: 'corrections', title: 'Corrections Policy', sort: 3,
    html: `<p>We correct errors of fact promptly and transparently.</p>
<h2>How corrections work</h2>
<ul><li><p>Factual errors are corrected in the article, with a note at the end explaining what was changed and when.</p></li>
<li><p>Significant errors that change the meaning of a piece are noted at the top of the article.</p></li>
<li><p>Typos, broken links and minor style fixes are corrected without a note.</p></li></ul>
<p>We do not quietly delete articles to hide mistakes. If an article is withdrawn, we leave a note explaining why.</p>
<h2>Reporting an error</h2>
<p>Email <a href="mailto:${CONTACT}">${CONTACT}</a> with the article's title, what you believe is wrong, and a source if you have one. We read every message.</p>`,
  },
  {
    slug: 'privacy', title: 'Privacy Policy', sort: 4,
    html: `<p><em>Last updated: see the date at the bottom of this page.</em></p>
<p>This policy explains what information The Trogon ("we") collects when you use thetrogon.com, and what we do with it. The short version: we collect as little as we can, we never sell your data, and you can delete your account at any time.</p>
<h2>What we collect</h2>
<ul><li><p><strong>Account information.</strong> When you subscribe, we store your email address and, if you provide them, your name and a securely hashed password.</p></li>
<li><p><strong>Your activity on the site, when signed in.</strong> Articles you save, sections you follow, your reading history and comments you post. This powers features you use; it is not shared.</p></li>
<li><p><strong>Anonymous usage statistics.</strong> We count page views and how far articles are read. We do not store IP addresses; visitors are counted using a hash that changes every day and cannot be used to identify you.</p></li>
<li><p><strong>Push notification tokens,</strong> if you turn on notifications in your browser.</p></li></ul>
<h2>Cookies</h2>
<p>We use one essential cookie to keep you signed in, and store display preferences (dark mode, text size) in your browser. We do not use advertising or tracking cookies.</p>
<h2>Who processes your data</h2>
<p>We use a small number of service providers to run the site: our hosting provider, our email delivery provider (to send newsletters and sign-in links), and a privacy-focused analytics service. They process data only on our behalf.</p>
<h2>Emails</h2>
<p>Subscribers receive new articles by email. Every email includes a one-click unsubscribe link, and you can change your email preferences from your account page at any time.</p>
<h2>Your choices</h2>
<p>You can view and change your information, export it, or delete your account from your account page. Deleting your account removes your email address, saved articles, history and comments.</p>
<h2>Contact</h2>
<p>Questions about privacy: <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>`,
  },
  {
    slug: 'terms', title: 'Terms of Use', sort: 5,
    html: `<p>By using thetrogon.com you agree to these terms.</p>
<h2>Our content</h2>
<p>Articles, images, briefs and other material on The Trogon are protected by copyright. You may read them, share links to them and quote short excerpts with attribution and a link. You may not republish full articles, or use them commercially, without written permission.</p>
<h2>Your account</h2>
<p>You are responsible for keeping your sign-in details secure. We may suspend accounts that abuse the site, other readers or these terms.</p>
<h2>Comments</h2>
<p>Comments must be civil and on topic. We remove comments that are abusive, hateful, spam, or that threaten or harass anyone, and may ban accounts that post them. You keep ownership of your comments but give us permission to display them on the site.</p>
<h2>No professional advice</h2>
<p>Our analysis is for general information. It is not legal, financial or security advice.</p>
<h2>Changes</h2>
<p>We may update these terms. Material changes will be announced on the site.</p>
<h2>Contact</h2>
<p><a href="mailto:${CONTACT}">${CONTACT}</a></p>`,
  },
];
