export type Language = "it" | "en";
export const repo = "https://github.com/sebastianomorando/bunsai";

export const text = {
  it: {
    title: "Per le persone e gli agenti AI.",
    description: "Uno starter full-stack per Bun con TypeScript, Preact e autenticazione. Include istruzioni per gli agenti e test che puoi eseguire con SQLite.",
    workflow: "Come si lavora su Bunsai",
    review: "Prima di chiudere ogni funzionalità nuova o modificata, le istruzioni chiedono all’agente di verificarne la sicurezza e di aggiungere test per le nuove protezioni.",
    example: "Cosa succede se due persone provano a creare il primo amministratore nello stesso momento? Un test invia entrambe le richieste e verifica che solo una riesca. Puoi eseguirlo senza Docker. La suite crea e rimuove i database SQLite temporanei.",
    checks: "Vedi il test",
    onPage: "In questa pagina", filter: "Cerca una guida", none: "Nessuna guida trovata", next: "Successiva", prev: "Precedente",
    start: "Inizia subito", docs: "Documentazione", quick: "Avvio rapido", features: "Funzionalità",
    skip: "Vai al contenuto", menu: "Menu", lang: "English", questions: "Domande frequenti",
    inside: "Cosa c’è dentro", intro: "Ogni parte è nel tuo repository. Tieni quello che ti serve e modifica il resto.",
    first: "Avvia Bunsai", pick: "Scegli come lavorare. Con SQLite bastano Git e Bun 1.5 o successivo.",
    copy: "Copia comandi", copied: "Copiato!", manual: "Seleziona e copia il testo",
    after: "Apri", admin: "e crea il primo amministratore.",
    tree: "Fai sorridere Bunsai", top: "Torna su",
    license: "Licenza MIT", about: "Un progetto di", setup: "Configurazione",
    faqs: [
      ["La revisione di sicurezza parte automaticamente?", "È una regola di lavoro in AGENTS.md. L’agente deve valutare i rischi della modifica, eseguire bun audit se cambia package.json o bun.lock e documentare i rischi residui. SECURITY_AUDIT.md raccoglie i risultati. Nessun hook Git impone questi passaggi a ogni commit."],
      ["Devo installare Docker o PostgreSQL?", "No. Con bun run dev:sqlite il database viene creato in data/bunsai.sqlite e resta disponibile dopo il riavvio. La modalità rapida ascolta solo in locale e disabilita l’invio di email."],
      ["Come passo da SQLite a PostgreSQL?", "Imposta DATABASE_URL nel file .env e lancia bun run migrate sul database di destinazione. Avvia poi il progetto con bun run dev. I due database sono indipendenti, quindi i record esistenti vanno trasferiti separatamente."],
      ["Posso usarlo per un progetto commerciale?", "Sì. La licenza MIT permette di modificare e distribuire Bunsai anche per uso commerciale. Conserva la nota di copyright e il testo della licenza nelle copie del software."],
      ["Dove posso pubblicare la mia applicazione?", "Scegli un server che esegua Bun, configura HTTPS, APP_URL, RATE_LIMIT_SECRET e un database persistente. Esegui le migrazioni e avvia il server con NODE_ENV=production bun run start. GitHub Pages ospita solo questo sito statico."],
    ],
  },
  en: {
    title: "For humans and coding agents.",
    description: "A full-stack Bun starter with TypeScript, Preact and authentication. The repo includes agent instructions and tests you can run with SQLite.",
    workflow: "How a change gets reviewed",
    review: "Before an agent finishes a new or changed feature, the project instructions require a security review and regression tests for any new safeguards.",
    example: "What if two people try to create the first administrator at the same time? A test sends both requests and checks that only one succeeds. You can run it without Docker. The suite creates temporary SQLite databases and cleans them up afterwards.",
    checks: "View the test",
    onPage: "On this page", filter: "Find a guide", none: "No guides found", next: "Next", prev: "Previous",
    start: "Get started", docs: "Documentation", quick: "Quick start", features: "Features",
    skip: "Skip to content", menu: "Menu", lang: "Italiano", questions: "Frequently asked questions",
    inside: "What’s included", intro: "Every part lives in your repository. Keep what you need and change the rest.",
    first: "Run Bunsai", pick: "Choose your setup. With SQLite, all you need is Git and Bun 1.5 or later.",
    copy: "Copy commands", copied: "Copied!", manual: "Select and copy the text",
    after: "Open", admin: "and create your first administrator.",
    tree: "Make Bunsai smile", top: "Back to top",
    license: "MIT license", about: "A project by", setup: "Setup",
    faqs: [
      ["Does the security review run automatically?", "AGENTS.md defines a workflow. The agent must assess the risks of the change, run bun audit if package.json or bun.lock changes and document remaining risks. SECURITY_AUDIT.md records findings. No Git hook enforces these steps on every commit."],
      ["Do I need Docker or PostgreSQL?", "No. Running bun run dev:sqlite creates data/bunsai.sqlite and keeps your data across restarts. This quick start runs on loopback only and disables outbound email."],
      ["How do I switch from SQLite to PostgreSQL?", "Set DATABASE_URL in .env and run bun run migrate on your target database. Then start the project with bun run dev. Each database is independent, so transfer existing records separately."],
      ["Can I use Bunsai for a commercial project?", "Yes. The MIT license allows you to modify and distribute Bunsai for commercial use. Keep the copyright notice and the license text in copies of the software."],
      ["Where can I deploy my application?", "Use a server that can run Bun, configure HTTPS, APP_URL, RATE_LIMIT_SECRET and a persistent database. Apply migrations and start the server with NODE_ENV=production bun run start. GitHub Pages hosts only this static site."],
    ],
  },
};

export const workflow = [
  { file: "AGENTS.md", slug: "agents",
    en: "Follow the frontend conventions and check permissions, input limits, secrets and failure cases.",
    it: "Segui le convenzioni del frontend e verifica permessi, limiti degli input, segreti e gestione degli errori." },
  { file: "SECURITY_AUDIT.md", slug: "security",
    en: "See what was fixed, what’s still open and what depends on how you deploy.",
    it: "Consulta le correzioni, i problemi aperti e i rischi che dipendono dal deployment." },
  { file: "lib/CONTEXT.md", slug: "context",
    en: "Find out why registration order matters and which routes skip global middleware.",
    it: "Scopri perché conta l’ordine di registrazione e su quali rotte non intervengono i middleware globali." },
  { file: "lib/AGENTS.md", slug: "bundana-agents",
    en: "Use the Bundana checklist to review API compatibility and update tests, examples and design notes.",
    it: "Usa la checklist di Bundana per verificare la compatibilità delle API e aggiornare test, esempi e note di progettazione." },
] as const;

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
  { icon: "chat", slug: "communications",
    it: ["Chat e notifiche", "Chat private e di gruppo, aggiornamenti via WebSocket e una coda SMTP per le campagne degli amministratori."],
    en: ["Chat and notifications", "Private and group chats, live WebSocket updates and an email queue for admin campaigns with SMTP."] },
  { icon: "media", slug: "assets",
    it: ["Libreria media", "Carica file in locale o su S3 e genera varianti delle immagini al primo utilizzo."],
    en: ["Media library", "Upload files locally or to S3 and create image variants on the first request."] },
  { icon: "terminal", slug: "decorators",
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
    it: "Crea il database e applica le migrazioni. Usa file locali e disabilita SMTP anche in presenza di un file .env.",
    en: "Creates a local database and runs migrations. Uses local files and disables SMTP even if you have an .env file.",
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
