import { hydrate } from "preact";
import { LocationProvider, Route, Router } from "preact-iso";
import { Page } from "./Page";

// Each language has its own static document and metadata. Keep relative
// language links native so reloads also work under a project subdirectory.
const lang = document.documentElement.lang === "en" ? "en" : "it";
const root = new URL(lang === "en" ? "../" : "./", location.href).pathname;
hydrate(
  <LocationProvider scope={root}>
    <Router>
      <Route component={Page} path={root + "en"} lang="en" />
      <Route component={Page} path={root} lang="it" />
      <Route component={Page} default lang={lang} />
    </Router>
  </LocationProvider>,
  document.getElementById("home")!,
);
