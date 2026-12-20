import { signal } from "@preact/signals";
import { useEffect, useRef, useState } from "preact/hooks";
import { modules, repo, setups, text, workflow, type Language } from "./content";
import { pathFor, rootFor } from "./catalog";

const icons = {
  arrow: "M5 12h14m-6-6 6 6-6 6",
  up: "M12 19V5m-6 6 6-6 6 6",
  external: "M6 18 18 6M7 6h11v11",
  globe: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM2.5 12h19M12 2.5q-8 9.5 0 19 8-9.5 0-19Z",
  book: "M12 6v14q-4-3-10-1V5q6-2 10 1 4-3 10-1v14q-6-2-10 1",
  copy: "M8 8h12v13H8zM15 5V3H4v13h1",
  tick: "m4 12 5 5L20 6",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "m5 5 14 14M5 19 19 5",
  plus: "M5 12h14M12 5v14",
};
export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round"><path d={icons[name]} /></svg>;
}
const stack = ["Bun", "TypeScript", "Preact", "SQLite", "PostgreSQL", "Docker"];
type Option = keyof typeof setups;
const selection = signal<Option>("SQLite");
const asset = (lang: Language) => rootFor(lang) + "assets/";
type Location = { lang: Language; slug?: string };

function Brand({ lang, slug }: Location) {
  const root = rootFor(lang, slug);
  return <a class="brand" href={slug === undefined ? "#home" : root + pathFor(lang)}>
    <img alt="" class="pixel" width="46" height="43" src={root + "assets/bunsai.png"} />Bunsai
  </a>;
}

export function Header({ lang, slug }: Location) {
  const t = text[lang];
  const root = rootFor(lang, slug);
  const home = slug === undefined ? "" : root + pathFor(lang);
  const other = lang === "it" ? "en" : "it";
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const links = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) links.current?.querySelector("a")?.focus({ preventScroll: true });
  }, [open]);
  return <header onKeyDown={e => {
    if (open && e.key === "Escape") { setOpen(false); menu.current?.focus(); }
  }} onFocusOut={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false); }}>
    <div class="wrap head">
      <Brand lang={lang} slug={slug} />
      <nav ref={links} id="links" class={open ? "open" : ""} onClick={() => setOpen(false)}>
        <a href={home + "#features"}>{t.features}</a>
        <a href={home + "#start"}>{t.quick}</a>
        <a href={root + pathFor(lang, "")} aria-current={slug !== undefined ? "location" : undefined}>Docs</a>
        <a href={home + "#faq"}>FAQ</a>
      </nav>
      <div class="actions">
        <a class="language" href={root + pathFor(other, slug)} aria-label={t.lang} title={t.lang} hrefLang={other}>
          <Icon name="globe" />{other.toUpperCase()}
        </a>
        <a class="git" href={repo} aria-label="GitHub">
          <img alt="" src={root + "assets/github.svg"} width="21" height="21" />
          <span>GitHub</span><Icon name="external" />
        </a>
        <button ref={menu} class="menu" aria-label={t.menu} aria-expanded={open} aria-controls="links" onClick={() => setOpen(!open)}>
          <Icon name={open ? "close" : "menu"} />
        </button>
      </div>
    </div>
  </header>;
}

export function Footer({ lang, slug }: Location) {
  const t = text[lang];
  return <footer><div class="wrap">
    <Brand lang={lang} slug={slug}/>
    <span>{t.about} <a href="https://github.com/sebastianomorando">Sebastiano Morando</a></span>
    <a href={rootFor(lang, slug) + pathFor(lang, "")}>{t.docs}</a>
    <a href={repo + "/blob/main/LICENSE"}>{t.license}</a>
    <a class="top" href="#home" aria-label={t.top}><Icon name="up"/></a>
  </div></footer>;
}

function Landscape({ lang }: { lang: Language }) {
  const [burst, setBurst] = useState(0);
  return <div class="landscape">
    <i class="cloud cloud-a"/><i class="cloud cloud-b"/><i class="cloud cloud-c"/>
    <i class="cloud cloud-d"/><i class="sun"/><i class="meadow"/>
    <div class="scene">
      <i class="shade"/><i class="star s1"/><i class="star s2"/><i class="star s3"/>
      <i class="heart"/>
      <button class="tree" onClick={() => setBurst(b => b + 1)} aria-label={text[lang].tree}>
        <img class="pixel" alt="" src={asset(lang) + "bunsai.png"} width="164" height="152" />
        {burst > 0 && <span class="burst" key={burst}><i/><i/><i/></span>}
      </button>
    </div>
  </div>;
}

function QuickStart({ lang }: { lang: Language }) {
  const t = text[lang];
  const [notice, setNotice] = useState("");
  const timer = useRef<number>(0);
  const block = useRef<HTMLElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const current = selection.value;
  const setup = setups[current];
  async function copy() {
    try {
      await navigator.clipboard.writeText(setup.commands);
      if (current === selection.value) setNotice(t.copied);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(block.current!);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      setNotice(t.manual);
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(""), 3000);
  }
  return <section id="start" class="quick">
    <div class="wrap instructions">
      <div>
        <h2>{t.first}</h2><p>{t.pick}</p>
        <div class="options" role="group" aria-label={t.setup}>
          {(Object.keys(setups) as Option[]).map(name =>
            <button key={name} aria-pressed={name === current} onClick={() => { selection.value = name; setNotice(""); }}>{name}</button>
          )}
        </div>
        <p class="hint">{setup[lang]}</p>
      </div>
      <div class="shell">
        <div class="bar"><span class="lights" aria-hidden="true"><i/><i/><i/></span>
          <button onClick={copy} aria-live="polite">
            <Icon name={notice === t.copied ? "tick" : "copy"} />{notice || t.copy}
          </button>
        </div>
        <pre tabIndex={0}><code ref={block}>{setup.commands}</code></pre>
        <p>{t.after} <strong>{setup.url}</strong> {t.admin}</p>
      </div>
    </div>
  </section>;
}

export function Page({ lang }: { lang: Language }) {
  const t = text[lang];
  const base = asset(lang);
  const docs = rootFor(lang) + pathFor(lang, "");
  return <>
    <a class="skip" href="#main">{t.skip}</a>
    <Header lang={lang}/>
    <main id="main">
      <section class="hero">
        <div class="wrap hero-frame">
          <div class="intro">
            <a class="label" href={repo + "/blob/main/LICENSE"}><img alt="" class="pixel" src={base+"sprout.png"}/>Open source · {t.license}</a>
            <h1>Bunsai</h1>
            <p class="tagline">{t.title}</p>
            <p class="lead">{t.description}</p>
            <div class="cta">
              <a class="btn primary" href="#start">{t.start}<Icon name="arrow" /></a>
              <a class="btn" href={docs}><Icon name="book" />{t.docs}</a>
            </div>
          </div>
          <Landscape lang={lang} />
        </div>
      </section>
      <div class="stack">
        <ul class="wrap">{stack.map(tech => <li key={tech}><img alt="" src={base + tech.toLowerCase() + ".svg"} />{tech}</li>)}</ul>
      </div>
      <section class="wrap workflow" id="features">
        <div>
          <h2>{t.workflow}</h2>
          <p>{t.review}</p>
          <p>{t.example}</p>
          <a class="test-link" href={repo + "/blob/main/server/setup.integration.test.ts"}>
            <code>bun run test:sqlite</code><span>{t.checks}</span><Icon name="external"/>
          </a>
        </div>
        <div class="references">
          {workflow.map(item => <a key={item.file} href={docs + item.slug + "/"}>
            <strong><Icon name="book"/><code>{item.file}</code><Icon name="arrow"/></strong>
            <p>{item[lang]}</p>
          </a>)}
        </div>
      </section>
      <section class="wrap features">
        <h2>{t.inside}</h2>
        <p>{t.intro}</p>
        <div class="grid">
          {modules.map(mod => <a key={mod.icon} class="feature" href={"slug" in mod ? docs + mod.slug + "/" : repo + (mod.path.includes(".") ? "/blob/main/" : "/tree/main/") + mod.path}>
            <img class="pixel" src={base+mod.icon+".png"} width="48" height="44" alt="" loading="lazy" />
            <h3>{mod[lang][0]}<Icon name={"slug" in mod ? "arrow" : "external"} /></h3>
            <p>{mod[lang][1]}</p>
          </a>)}
        </div>
      </section>
      <QuickStart lang={lang} />
      <section class="wrap faq" id="faq">
        <h2>{t.questions}</h2>
        {t.faqs.map(([q,a]) => <details key={q}><summary>{q}<Icon name="plus"/></summary><p>{a}</p></details>)}
      </section>
    </main>
    <Footer lang={lang}/>
  </>;
}
