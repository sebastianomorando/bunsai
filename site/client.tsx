import { hydrate } from "preact";
import { LocationProvider, Route, Router } from "preact-iso";
import { guides, pathFor, rootFor } from "./catalog";
import { Docs } from "./Docs";
import { Page } from "./Page";

// Each route is a static document. Relative links load its own article,
// language and metadata, even on a direct visit under a project subdirectory.
const mount = document.getElementById("home")!;
const lang = document.documentElement.lang === "it" ? "it" : "en";
const slug = mount.dataset.doc;
const root = new URL(rootFor(lang, slug), location.href).pathname;
const guide = guides.find(item => item.slug === slug);
const html = document.getElementById("doc-body")?.innerHTML ?? "";
const headings = Array.from(document.querySelectorAll<HTMLAnchorElement>("#contents a"), a => ({
  id: a.hash.slice(1), label: a.textContent ?? "", level: a.classList.contains("sub") ? 3 : 2,
}));
hydrate(
  <LocationProvider scope={root}>
    <Router>
      {guide ? [
        <Route component={Docs} path={root + pathFor(lang, guide.slug)} lang={lang} guide={guide} html={html} headings={headings}/>,
        <Route component={Docs} default lang={lang} guide={guide} html={html} headings={headings}/>,
      ] : [
        <Route component={Page} path={root} lang="en" />,
        <Route component={Page} path={root + "it"} lang="it" />,
        <Route component={Page} default lang={lang} />,
      ]}
    </Router>
  </LocationProvider>,
  mount,
);
