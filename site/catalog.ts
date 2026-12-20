import type { Language } from "./content";

export const groups = {
  project: { en: "Project", it: "Progetto" },
  app: { en: "Application", it: "Applicazione" },
  lib: { en: "Bundana", it: "Bundana" },
};

export type Guide = {
  slug: string;
  group: keyof typeof groups;
  file: string;
  language: Language;
  en: [string, string];
  it: [string, string];
};

// Only these repository files become public documentation. The two READMEs
// share a route so that links from either version follow the reader's language.
export const guides: Guide[] = [
  { slug: "", group: "project", file: "README.md", language: "en",
    en: ["Getting started", "Run Bunsai locally, create the first administrator and explore the application, from HTTP routes to the Preact client."],
    it: ["Per iniziare", "Avvia Bunsai in locale, crea il primo amministratore ed esplora l’applicazione, dalle rotte HTTP al client Preact."] },
  { slug: "agents", group: "project", file: "AGENTS.md", language: "it",
    en: ["Coding agents", "The repository instructions define the frontend stack and require a security review before a new or changed feature is considered complete."],
    it: ["Agenti di sviluppo", "Le istruzioni del repository definiscono lo stack frontend e richiedono una verifica di sicurezza prima di chiudere ogni intervento su una funzionalità."] },
  { slug: "security", group: "project", file: "SECURITY_AUDIT.md", language: "it",
    en: ["Security audit", "Review the fixes, open findings and deployment risks before shipping. This record covers application code and tests. Your proxy, database, mail server and host still need their own checks."],
    it: ["Audit di sicurezza", "Consulta gli interventi, i problemi aperti e i rischi che dipendono da come configuri e distribuisci l’applicazione."] },
  { slug: "publishing", group: "project", file: "site/README.md", language: "it",
    en: ["GitHub Pages", "Preview with bun run site:dev and check the files in dist/site. The site:publish script pushes the local build to gh-pages. Select the root of that branch in the repository’s Pages settings."],
    it: ["GitHub Pages", "Prova il sito statico in locale e pubblica il contenuto di dist/site sul branch gh-pages."] },
  { slug: "decorators", group: "app", file: "server/DECORATORS.md", language: "it",
    en: ["Route decorators", "Bind route parameters and opt in to authentication, owner or role checks, rate limits and response serialization. Administrators bypass owner checks by default."],
    it: ["Decoratori delle rotte", "Collega i parametri e applica controlli su autenticazione, proprietà, ruoli, frequenza delle richieste e serializzazione delle risposte."] },
  { slug: "errors", group: "app", file: "server/ERRORS.md", language: "it",
    en: ["HTTP errors", "See which error details reach the client, what the server logs and how database failures map to HTTP responses."],
    it: ["Errori HTTP", "Scopri quali dettagli arrivano al client, cosa finisce nei log e come gli errori del database diventano risposte HTTP."] },
  { slug: "assets", group: "app", file: "ASSET_MANAGEMENT.md", language: "it",
    en: ["Media library", "Check who can access files, manage your assets and request image variants. The guide covers ownership, limits and storage behavior."],
    it: ["Libreria media", "Consulta le regole di accesso ai file, gestisci i tuoi asset e richiedi varianti delle immagini. La guida descrive accesso, limiti e archiviazione."] },
  { slug: "communications", group: "app", file: "COMMUNICATIONS.md", language: "it",
    en: ["Chat and notifications", "Explore WebSocket updates for chats and notifications and the email queue for admin campaigns. Check delivery rules, retries and retention."],
    it: ["Chat e notifiche", "Scopri come funzionano gli aggiornamenti WebSocket per chat e notifiche e la coda email delle campagne amministrative. Verifica consegna, tentativi e conservazione."] },
  { slug: "bundana", group: "lib", file: "lib/README.md", language: "en",
    en: ["HTTP API", "Use Bundana, Bunsai’s thin layer over Bun.serve, to compose middleware, handle requests and serve files."],
    it: ["API HTTP", "Usa Bundana, lo strato di Bunsai sopra Bun.serve, per comporre middleware, gestire le richieste e servire file."] },
  { slug: "context", group: "lib", file: "lib/CONTEXT.md", language: "en",
    en: ["Design decisions", "Read the reasoning behind routing and middleware order, including which routes Bun handles directly."],
    it: ["Scelte progettuali", "Consulta le motivazioni delle scelte su rotte e middleware e scopri quali richieste gestisce Bun direttamente."] },
  { slug: "bundana-agents", group: "lib", file: "lib/AGENTS.md", language: "en",
    en: ["Library guidelines", "Use the library’s conventions, examples and completion checklist when changing Bundana. The repository instructions also apply."],
    it: ["Regole della libreria", "Quando modifichi Bundana, segui convenzioni, esempi e controlli della libreria insieme alle istruzioni del repository."] },
  { slug: "basic-auth", group: "lib", file: "lib/BASICAUTH.md", language: "en",
    en: ["Basic authentication", "Add HTTP Basic authentication to selected Bundana handlers. Bunsai manages application sessions separately."],
    it: ["Autenticazione Basic", "Applica l’autenticazione HTTP Basic agli handler di Bundana. Bunsai gestisce separatamente le sessioni dell’applicazione."] },
  { slug: "tasks", group: "lib", file: "lib/TASKS.md", language: "en",
    en: ["Library backlog", "Check existing design decisions and proposed additions before starting work. Some examples sketch APIs that are still proposals."],
    it: ["Attività della libreria", "Consulta le decisioni già prese e le proposte di sviluppo. Alcuni esempi illustrano API ancora in fase di proposta."] },
];

export function sourceFor(guide: Guide, lang: Language) {
  if (guide.slug === "" && lang === "it") return { file: "README_IT.md", language: lang };
  if (guide.language === "it" && lang === "en") return { file: `site/en/${guide.slug}.md`, language: lang };
  return { file: guide.file, language: guide.language };
}

// An absent slug is the home page. An empty slug is the documentation index.
export function pathFor(lang: Language, slug?: string) {
  const home = lang === "it" ? "it/" : "";
  return slug === undefined ? home : home + "docs/" + (slug ? slug + "/" : "");
}

export function rootFor(lang: Language, slug?: string) {
  return "../".repeat(pathFor(lang, slug).split("/").length - 1) || "./";
}
