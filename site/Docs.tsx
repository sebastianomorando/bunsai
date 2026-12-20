import { useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { Footer, Header, Icon } from "./Page";
import { repo, text, type Language } from "./content";
import { groups, guides, pathFor, rootFor, sourceFor, type Guide } from "./catalog";

type DocProps = {
  lang: Language;
  guide: Guide;
  html: string;
  headings: { id: string; label: string; level: number }[];
};

function Panel({ title, name, children }: { title: string; name: string; children: ComponentChildren }) {
  const [open, setOpen] = useState(false);
  return <aside class={name}>
    <button aria-controls={name} aria-expanded={open} onClick={() => setOpen(!open)}>
      {title}<Icon name={open ? "close" : "plus"}/>
    </button>
    <div id={name} class={open ? "shown" : ""}>{children}</div>
  </aside>;
}

function GuideList({ lang, guide }: Pick<DocProps, "lang" | "guide">) {
  const [value, setValue] = useState("");
  const query = value.trim().toLowerCase();
  const results = guides.filter(item => [item.file, sourceFor(item, lang).file, ...item[lang]].join(" ").toLowerCase().includes(query));
  const t = text[lang];
  return <Panel title={t.docs} name="guides">
    <input type="search" value={value} aria-label={t.filter} placeholder={t.filter} maxLength={100}
      onInput={e => setValue(e.currentTarget.value)}/>
    {!results.length && <p role="status">{t.none}</p>}
    {Object.entries(groups).map(([key, group]) => {
      const items = results.filter(g => g.group === key);
      if (!items.length) return null;
      return <div key={key}>
        <strong>{group[lang]}</strong>
        {items.map(item => <a key={item.slug} href={rootFor(lang, guide.slug) + pathFor(lang, item.slug)}
          aria-current={item.slug === guide.slug ? "page" : undefined}>{item[lang][0]}</a>)}
      </div>;
    })}
  </Panel>;
}

export function Docs({ lang, guide, html, headings }: DocProps) {
  const t = text[lang];
  const { slug } = guide;
  const { file, language } = sourceFor(guide, lang);
  const index = guides.indexOf(guide);
  const to = (item: Guide) => rootFor(lang, slug) + pathFor(lang, item.slug);
  return <>
    <a class="skip" href="#main">{t.skip}</a>
    <Header lang={lang} slug={slug}/>
    <div class="reader">
      <GuideList lang={lang} guide={guide}/>
      {headings.length > 0 && <Panel title={t.onPage} name="contents">
        <strong>{t.onPage}</strong>
        <div lang={language}>
          {headings.map(h => <a key={h.id} href={"#" + h.id} class={h.level === 3 ? "sub" : ""}>{h.label}</a>)}
        </div>
      </Panel>}
      <main id="main">
        <div class="breadcrumb"><a href={to(guides[0]!)}><Icon name="book"/>{t.docs}</a> / {groups[guide.group][lang]}</div>
        <h1>{guide[lang][0]}</h1>
        <p class="abstract">{guide[lang][1]}</p>
        <div class="source">
          <a href={repo + "/blob/main/" + file}>{file}<Icon name="external"/></a>
          {language !== guide.language && guide.slug
            ? <a href={rootFor(lang, slug) + pathFor(guide.language, slug)} hrefLang="it">Italian original · {guide.file}<Icon name="arrow"/></a>
            : <span>{language === "en" ? "English" : "Italiano"}</span>}
        </div>
        {/* The static build renders the allowlisted Markdown with HTML disabled and filters URLs. */}
        <article class="prose" id="doc-body" lang={language} dangerouslySetInnerHTML={{ __html: html }}/>
        <div class="pager">
          {[guides[index - 1], guides[index + 1]].map((item, i) => item &&
            <a key={item.slug} href={to(item)} rel={i ? "next" : "prev"}>
              <small>{i ? t.next : t.prev}</small>{item[lang][0]}
            </a>)}
        </div>
      </main>
    </div>
    <Footer lang={lang} slug={slug}/>
  </>;
}
