import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import HeroDemo from "@/components/home/HeroDemo";
import { IArrow, ICloud, ICode, ILock, IRepeat, ITone, IWave } from "@/components/Icons";
import { GITHUB_URL } from "@/lib/site";
import "./home.css";

const STEPS = [
  { n: "一", title: "See it", body: "A word in characters only, with no pinyin to lean on. The first ten are the words that come up in every phone call with family." },
  { n: "二", title: "Say it", body: "Say it out loud. The app hears when you start and when you stop, so there is nothing to press." },
  { n: "三", title: "Hear back", body: "Right sounds and right tones turn the card green. Right sounds with a tone off turn it amber, so you know exactly what to fix." },
];

const FEATURES = [
  { icon: ITone, title: "It listens for tones", body: "It hears which characters you said and compares their tones with the card. 鬼 guǐ is not 贵 guì." },
  { icon: IRepeat, title: "Spaced repetition", body: "Words you get right come back after 1, 3, 7, 14 and 30 days. Miss one and it is back tomorrow." },
  { icon: ILock, title: "Your voice stays private", body: "Speech is turned into text by a model on our own server, then thrown away. Never stored, never sent to a cloud speech service." },
  { icon: ICloud, title: "Your schedule follows you", body: "Sign in with Google and pick up on your phone where you left off on your laptop." },
  { icon: IWave, title: "Answers in a blink", body: "About a fifth of a second from the end of your word to the verdict." },
  { icon: ICode, title: "Open source", body: "MIT licensed. Read the code, or run the whole thing on your own computer." },
];

const WORDS = [
  ["贵", "guì"], ["吗", "ma"], ["也", "yě"], ["多", "duō"], ["能", "néng"], ["想", "xiǎng"],
  ["知道", "zhī dao"], ["懂", "dǒng"], ["没关系", "méi guān xi"], ["谢谢", "xiè xie"], ["喜欢", "xǐ huan"], ["朋友", "péng you"],
];

const FAQ = [
  { q: "Do I need to know pinyin first?", a: "No. You will meet each word's pinyin and meaning the first time you see it, and the second time you will know it. If you already read pinyin, that helps you fix tones faster." },
  { q: "Does it really hear tones?", a: "Mostly, yes. The speech model writes down the characters it heard, and their tones are compared with the card. A lone syllable is the hardest case: if it ever marks you wrong when you were right, press 1 to count it, and the schedule follows your call." },
  { q: "What happens to my recordings?", a: "Each answer is sent to our speech server, turned into text, and discarded. Audio is never written to disk or kept in a log. What we keep is your schedule: which words you have seen, how you did, and what the model heard as text." },
  { q: "Which browsers work?", a: "Any recent Chrome, Edge, Firefox or Safari, on a laptop or a phone, with a microphone and permission to use it. Headphones with a mic work best in noisy rooms." },
  { q: "Can I do more or fewer than ten?", a: "Yes. Pick anywhere from 5 to 30 cards a day in the settings, and start another round whenever you finish one." },
  { q: "Is it free?", a: "Yes. There are no ads, no trackers and nothing to buy. The code is on GitHub under the MIT license." },
];

export default function Home() {
  return (
    <div className="site">
      <SiteHeader />
      <main>
        <section className="hero wrap">
          <div className="hero-copy">
            <span className="chip hero-chip"><span className="hz">每天十个</span> a free daily habit</span>
            <h1>
              Ten Mandarin words a day. <span className="accent">Said out loud.</span>
            </h1>
            <p className="lead">
              Each card shows a word in hanzi. Say it, and a speech model checks your syllables and tones in a fraction of a
              second. Then the card flips, and the words you miss come back tomorrow.
            </p>
            <div className="hero-cta">
              <Link className="btn btn-seal" href="/app">
                Start today&apos;s ten <IArrow />
              </Link>
              <Link className="btn btn-ghost" href="#how">How it works</Link>
            </div>
            <p className="hero-note">Sign in with Google. About five minutes a day.</p>
          </div>
          <HeroDemo />
        </section>

        <section className="how wrap" id="how" aria-labelledby="how-title">
          <h2 id="how-title" className="section-title">How it works</h2>
          <ol className="steps">
            {STEPS.map((s) => (
              <li key={s.n} className="step">
                <span className="step-n hz" aria-hidden>{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="words wrap" aria-labelledby="words-title">
          <div className="words-copy">
            <h2 id="words-title" className="section-title">204 everyday words to start</h2>
            <p>
              The deck starts with the words you hear in every conversation with family, then works through the HSK 1 and 2
              basics: people, food, time, places and the little words that hold sentences together.
            </p>
          </div>
          <ul className="word-strip">
            {WORDS.map(([hz, py]) => (
              <li key={hz}>
                <span className="hz">{hz}</span>
                <small>{py}</small>
              </li>
            ))}
          </ul>
        </section>

        <section className="features wrap" aria-labelledby="features-title">
          <h2 id="features-title" className="section-title">Made for speaking, not tapping</h2>
          <div className="feature-grid">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <article key={title} className="feature">
                <span className="feature-icon"><Icon /></span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="faq wrap" id="faq" aria-labelledby="faq-title">
          <h2 id="faq-title" className="section-title">Questions</h2>
          <div className="faq-list">
            {FAQ.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="cta wrap">
          <div className="cta-card">
            <div>
              <h2>Your first ten take five minutes.</h2>
              <p>Free, private, and open source. <a href={GITHUB_URL} target="_blank" rel="noreferrer">Read the code</a>.</p>
            </div>
            <Link className="btn btn-seal" href="/app">
              Start now <IArrow />
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
