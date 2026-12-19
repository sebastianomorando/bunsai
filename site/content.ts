export type Language = "it" | "en";
export const repo = "https://github.com/sebastianomorando/bunsai";
export const guide = (lang: Language) =>
  lang === "it" ? `${repo}/blob/main/README_IT.md` : `${repo}#readme`;

export const text = {
  it: {
    title: "Lo starter full-stack per Bun.",
    description: "Clona il progetto e parti con TypeScript, Preact, autenticazione e pannello admin. Scegli tra SQLite e PostgreSQL.",
    start: "Inizia subito", docs: "Documentazione", quick: "Avvio rapido", features: "Funzionalità",
    skip: "Vai al contenuto", menu: "Menu", lang: "English", questions: "Domande frequenti",
    inside: "Cosa c’è dentro", intro: "Ogni parte è nel tuo repository. Tieni quello che ti serve e modifica il resto.",
    first: "Avvia Bunsai", pick: "Scegli come lavorare. Con SQLite bastano Git e Bun 1.5 o successivo.",
    copy: "Copia comandi", copied: "Copiato!", manual: "Seleziona e copia il testo",
    after: "Apri", admin: "e crea il primo amministratore.",
    tree: "Fai sorridere Bunsai", top: "Torna su",
    license: "Licenza MIT", about: "Un progetto di", setup: "Configurazione",
    faqs: [
      ["Devo installare Docker o PostgreSQL?", "No. Con bun run dev:sqlite il database viene creato in data/bunsai.sqlite e resta disponibile dopo il riavvio. La modalità rapida ascolta solo in locale e disabilita l’invio di email."],
      ["Come passo da SQLite a PostgreSQL?", "Imposta DATABASE_URL nel file .env e lancia bun run migrate sul database di destinazione. Avvia poi il progetto con bun run dev. I due database sono indipendenti, quindi i record esistenti vanno trasferiti separatamente."],
      ["Posso usarlo per un progetto commerciale?", "Sì. La licenza MIT permette di modificare e distribuire Bunsai anche per uso commerciale. Conserva la nota di copyright e il testo della licenza nelle copie del software."],
      ["Dove posso pubblicare la mia applicazione?", "Scegli un server che esegua Bun, configura HTTPS, APP_URL, RATE_LIMIT_SECRET e un database persistente. Esegui le migrazioni e avvia il server con NODE_ENV=production bun run start. GitHub Pages ospita solo questo sito statico."],
    ],
  },
  en: {
    title: "The full-stack starter for Bun.",
    description: "Clone the repo and start with TypeScript, Preact, authentication and an admin panel. Choose SQLite or PostgreSQL.",
    start: "Get started", docs: "Documentation", quick: "Quick start", features: "Features",
    skip: "Skip to content", menu: "Menu", lang: "Italiano", questions: "Frequently asked questions",
    inside: "What’s included", intro: "Every part lives in your repository. Keep what you need and change the rest.",
    first: "Run Bunsai", pick: "Choose your setup. With SQLite, all you need is Git and Bun 1.5 or later.",
    copy: "Copy commands", copied: "Copied!", manual: "Select and copy the text",
    after: "Open", admin: "and create your first administrator.",
    tree: "Make Bunsai smile", top: "Back to top",
    license: "MIT license", about: "A project by", setup: "Setup",
    faqs: [
      ["Do I need Docker or PostgreSQL?", "No. Running bun run dev:sqlite creates data/bunsai.sqlite and keeps your data across restarts. This quick start runs on loopback only and disables outbound email."],
      ["How do I switch from SQLite to PostgreSQL?", "Set DATABASE_URL in .env and run bun run migrate on your target database. Then start the project with bun run dev. Each database is independent, so transfer existing records separately."],
      ["Can I use Bunsai for a commercial project?", "Yes. The MIT license allows you to modify and distribute Bunsai for commercial use. Keep the copyright notice and the license text in copies of the software."],
      ["Where can I deploy my application?", "Use a server that can run Bun, configure HTTPS, APP_URL, RATE_LIMIT_SECRET and a persistent database. Apply migrations and start the server with NODE_ENV=production bun run start. GitHub Pages hosts only this static site."],
    ],
  },
};

export const modules = [
  { icon: "key", path: "entities/User.ts",
    it: ["Autenticazione", "Sessioni con cookie, conferma email e recupero password. I ruoli controllano l’accesso alle API."],
    en: ["Authentication", "Cookie sessions, email confirmation and password resets. Roles control access to your API."] },
  { icon: "panel", path: "client/pages",
    it: ["Pannello admin", "Gestisci utenti, inviti e sessioni da un’interfaccia Preact con Signals e preact-iso."],
    en: ["Admin panel", "Manage users, invitations and sessions from a Preact interface with Signals and preact-iso."] },
  { icon: "database", path: "migrations",
    it: ["Due database", "Usa un file SQLite o un server PostgreSQL. Applica le migrazioni SQL con lo stesso comando."],
    en: ["Two databases", "Use a SQLite file or a PostgreSQL server. Apply SQL migrations with the same command."] },
  { icon: "chat", path: "COMMUNICATIONS.md",
    it: ["Chat e notifiche", "Conversazioni private e di gruppo, aggiornamenti via WebSocket e una coda per le email."],
    en: ["Chat and notifications", "Private and group conversations, live updates over WebSockets and an email delivery queue."] },
  { icon: "media", path: "ASSET_MANAGEMENT.md",
    it: ["Libreria media", "Carica file in locale o su S3 e genera varianti delle immagini al primo utilizzo."],
    en: ["Media library", "Upload files locally or to S3 and create image variants on the first request."] },
  { icon: "terminal", path: "server/decorators.ts",
    it: ["API in TypeScript", "Scrivi le route con funzioni o decoratori. Controlla permessi, limiti di richiesta e risposte."],
    en: ["TypeScript APIs", "Write routes with functions or decorators. Set permissions, request limits and response formats."] },
] as const;

const clone = `git clone ${repo}.git &&
cd bunsai &&`;
export const setups = {
  SQLite: {
    commands: `${clone}
bun install &&
bun run dev:sqlite`,
    url: "http://127.0.0.1:3031",
    it: "Il comando crea il database locale e applica le migrazioni. Non serve un file .env.",
    en: "The command creates a local database and runs migrations. No .env file needed.",
  },
  PostgreSQL: {
    commands: `${clone}
bun install &&
cp .env.example .env &&
\${EDITOR:-vi} .env &&
bun run migrate &&
bun run dev`,
    url: "http://localhost:3030",
    it: "Prepara un database vuoto. Quando si apre l’editor, imposta DATABASE_URL in .env, salva e chiudi. I comandi usano una shell POSIX.",
    en: "Create an empty database. When the editor opens, set DATABASE_URL in .env, save and exit. These commands use a POSIX shell.",
  },
  Docker: {
    commands: `${clone}
docker compose up -d &&
docker compose logs -f bun`,
    url: "http://localhost:3030",
    it: "Con Docker e Compose 2.24 o successivo avvii Bun, PostgreSQL, Mailpit e MinIO. La prima build può richiedere qualche minuto.",
    en: "Docker and Compose 2.24 or later start Bun, PostgreSQL, Mailpit and MinIO. The first build may take a few minutes.",
  },
};
