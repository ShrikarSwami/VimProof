import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";
import { BUSINESS, MIN_AGE, RETENTION, HOW_TO_REACH } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy policy · VALON MARQS" };

// Written from what the code actually does (src/app/api, src/lib/store.ts). Change the code, change this page.
export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        This site is run by {BUSINESS.legalName} (&ldquo;we&rdquo;). It has two parts: the roadmap quiz, open to anyone, and VimProof, a
        recording tool for our sales team. We don&rsquo;t sell your data and we don&rsquo;t run ads. We use Vercel Web Analytics for aggregate page-view counts.
      </p>

      <h2>What we collect</h2>
      <p>
        <b>Roadmap quiz:</b> the answers you tap (saved as you go, so a half-finished quiz is still saved), then your name, phone or email,
        Instagram handle if you add one, the time you agreed to our terms, whether you came from a phone or a laptop, and the link
        you came from.
      </p>
      <p>
        <b>VimProof:</b> your name, the amount and time period you type, which questions you answered, how long each clip ran, the
        written transcript of each clip, phone or laptop, and the time you agreed. When you finish, <b>the finished video is uploaded</b>{" "}
        to private storage so you can send it with a link. Anyone who has that link can watch it, so share it only with people you
        trust. Your raw clips stay on your device. When transcription is on, only the sound of each clip is sent to be turned into
        text, and that sound isn&rsquo;t kept.
      </p>
      <p>
        We don&rsquo;t save your IP address, exact location or a device fingerprint with your answers. Vercel Web Analytics is
        cookieless and reports aggregate page views with approximate country, device, browser and referring site. Our host also
        keeps short-lived server logs for security.
      </p>

      <h2>How we use it</h2>
      <p>
        To build and show your roadmap, to contact you about it if you agreed, to make and share your proof video, and to train our
        sales team from the transcripts. Our legal basis is your consent, which you can withdraw at any time.
      </p>

      <h2>Who else handles it</h2>
      <p>
        Only service providers working for us: <b>Vercel</b> (hosting and aggregate analytics), <b>Supabase</b> (database and video storage), and, when transcription is on,{" "}
        <b>OpenAI</b>. OpenAI receives the audio of a clip to turn it into text; under their API terms it isn&rsquo;t used to train
        their models. Speech can also be turned into text on your own device, and then nothing leaves it. We share data if the law
        requires it.
      </p>

      <h2>How long we keep it</h2>
      <p>{RETENTION}.</p>

      <h2>Your rights</h2>
      <p>
        To see, correct or delete what we have, or to stop hearing from us, {HOW_TO_REACH}. Tell us the name and phone or email you
        used so we can find your record. We answer within 30 days. Reply
        STOP to any text to opt out. If you&rsquo;re in California, the EU or the UK, you have these rights by law, and you can also
        complain to your local data protection authority.
      </p>

      <h2>Kids</h2>
      <p>
        This site isn&rsquo;t for anyone under {MIN_AGE}, and we don&rsquo;t knowingly collect their data. If you think a child gave us
        information, contact us (below) and we&rsquo;ll delete it.
      </p>

      <h2>Security</h2>
      <p>
        Data is encrypted in transit and at rest. The database and video storage are private: only our server can reach them, and only
        our admins can read records. A video can be watched only through its link.
      </p>
    </LegalPage>
  );
}
