export const privacyPath = '/privacy';

export const privacyPage = {
  path: privacyPath,
  label: 'Privacy Policy',
  description: 'How Muhammad Subhan handles information on his portfolio and in MS Mail Intelligence and MS Research Intelligence.',
  body: `<article class="privacy-policy">
    <header class="privacy-heading">
      <h1>Privacy Policy</h1>
      <p class="meta">Last updated <time datetime="2026-12-16">16 December 2026</time></p>
      <p class="lead">I’m Muhammad Subhan. This policy covers my personal portfolio at msubhan.me, my private correspondence dashboard at mail.msubhan.me and my private research workspace at research.msubhan.me.</p>
    </header>
    <div class="privacy-body">
      <section aria-labelledby="portfolio-data">
        <h2 id="portfolio-data">Personal portfolio</h2>
        <p>The portfolio is public and does not require an account. If you use the contact form, FormSubmit receives your name, email address, message and any other fields you fill in. It emails the submission to my public contact address, where it follows the MS Mail Intelligence process below. I use it to reply and manage the correspondence. If you email me directly, I receive your email address, message and any attachments you send.</p>
        <p>If you request a novel release announcement, Cloudflare D1 stores your email address, subscription date, confirmation and delivery status, and an unsubscribe token. I use that address to confirm your request and send the release announcement. You can unsubscribe through the link in the announcement or ask me to remove you by email. The signup system also uses a short-lived, keyed digest of the originating IP address to limit abuse.</p>
        <p>The portfolio uses Google Analytics for visit measurement. It can set analytics cookies, with advertising storage and personalisation disabled in the site configuration. Microsoft Clarity measures interactions and may produce heatmaps or recordings, with its cookie storage disabled by the site. Simple Analytics measures visits without cookies on msubhan.me. Cloudflare processes traffic and performance information. This may include the page visited, browser or device information and network information. The site’s Google Analytics, Clarity and Simple Analytics scripts honour Global Privacy Control and Do Not Track.</p>
        <p>The portfolio keeps private daily totals for Insights page opens and book download clicks. The counts store only the article path or file format, the date and the total. They honour Global Privacy Control and Do Not Track.</p>
      </section>
      <section aria-labelledby="google-sign-in">
        <h2 id="google-sign-in">Clerk and Google sign-in</h2>
        <p>Clerk manages accounts, sessions and sign-in security for MS Mail Intelligence and MS Research Intelligence. Both services are restricted to my approved account. If Google sign-in is available and you choose it, Google authenticates you and Clerk receives the Google account identifier, email address and verification status, and basic profile information such as name or profile photo where provided. Google shows the requested permissions on its consent screen.</p>
        <p>Clerk keeps the sign-in identity, linked account and session data needed to authenticate the user and protect access. Both services check the resulting Clerk session and account ID on the server. Google sign-in data is used for identity verification, account linking, session management and security. Clerk and Google handle it as part of sign-in. It is not sold, used for advertising or sent to an AI model.</p>
        <p>Google sign-in does not give these services access to Gmail, Drive, Contacts or other Google account content. You can remove a Google sign-in connection from your <a href="https://myaccount.google.com/connections">Google Account settings</a> and contact me to request removal of associated data. Use and transfer of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including its Limited Use requirements.</p>
      </section>
      <section aria-labelledby="mail-data">
        <h2 id="mail-data">MS Mail Intelligence</h2>
        <p>Cloudflare Email Routing and Workers process correspondence sent to my public contact address. The mail processor handles sender details, message headers, subject and body, and routes correspondence to my private Gmail inbox. Original messages and attachments are kept in Gmail. Eligible senders may receive an automated acknowledgement. The dashboard opens Gmail through a link and does not read or change Gmail through an API.</p>
        <p>Cloudflare Workers AI may process selected email text to summarise correspondence, classify its category and priority, and identify possible actions or deadlines. These outputs help me review correspondence and can be inaccurate. They do not make decisions about senders. Google sign-in information and private dashboard notes are outside this AI workflow.</p>
        <p>Cloudflare D1 stores correspondence records, including sender information, subjects, references, dates, available AI summaries and classifications, and delivery status. It also stores dashboard notes, follow-up dates, review and archive status, stars, priority overrides and preferences. Archiving in the dashboard keeps the record and does not delete the original email.</p>
      </section>
      <section aria-labelledby="research-data">
        <h2 id="research-data">MS Research Intelligence</h2>
        <p>This private workspace helps me investigate and monitor publicly available information. Cloudflare Workers AI processes research questions, selected source excerpts and, if I choose to include them for a particular task, research profile preferences. Tavily receives search queries. Zyte Scrapy Cloud receives the selected public URLs and retrieves their contents. Research runs do not access correspondence, Gmail or Google sign-in data.</p>
        <p>A separate Cloudflare D1 database stores my research settings, questions, sources, reports, monitoring records and deadlines. I can set a time limit for keeping finished investigations. Without a time limit, records are kept until removed. The workspace retains the latest baseline needed for an active monitor. Automated findings may be incomplete and should be checked against their sources.</p>
      </section>
      <section aria-labelledby="storage">
        <h2 id="storage">Storage, retention and security</h2>
        <p>Cloudflare hosts the portfolio on Pages and runs the Mail dashboard, email processing and Research workspace through Workers. Its services may process request, connection and security information. FormSubmit retains submissions for 30 days. Earlier submissions sent through SilentForms may still be held in its dashboard until deleted. Google, Microsoft, Simple Analytics, Cloudflare, Clerk, Tavily and Zyte manage their own service records under their respective policies. These providers may process information in countries outside Saudi Arabia.</p>
        <p>I keep correspondence and related dashboard records for as long as needed to respond, follow up, maintain records and meet legal obligations. There is no fixed automatic deletion schedule for correspondence. I remove novel signup records on unsubscribe or request, and remove remaining records within 30 days after the release announcement. Service-provider backup copies may persist until their normal expiry.</p>
        <p>The sites use HTTPS. The Mail dashboard and Research workspace apply server-side access checks, limit write requests and prevent private pages from being publicly cached. Access credentials are stored server-side. I share information with the providers needed to operate these services and where disclosure is required by law.</p>
      </section>
      <section aria-labelledby="privacy-rights">
        <h2 id="privacy-rights">Your rights and privacy contact</h2>
        <p>Depending on the law that applies, you may ask what personal information is held about you, request access or a copy, ask for corrections or deletion, or withdraw consent for processing that relies on consent. You may also raise a concern with the relevant data protection authority. I may need to verify your identity before acting on a request.</p>
        <p>For a question, privacy request or unsubscribe, email <a href="mailto:contact@msubhan.me">contact@msubhan.me</a>. This page will show the date of the latest update.</p>
      </section>
    </div>
  </article>`,
};
