# Notifiche, toast, chat e comunicazioni admin

Il modulo riprende i flussi di [Fabulab CMS](https://github.com/Fabulab/fabulab-cms/blob/5ac6935905c1474a5e15e57ec877f5ffd06bc9b6/COMMUNICATIONS.md), consultati tramite il plugin GitHub. Include notifiche persistenti, toast con signals, chat e aggiornamenti WebSocket con fallback HTTP. L'implementazione usa Preact e preact-iso e funziona sia con SQLite sia con PostgreSQL. Non include chat pubbliche, visitatori o conversazioni legate ai progetti. Il progetto sorgente usa la licenza MIT, copyright 2026 Sebastiano Morando, come il [LICENSE](LICENSE) di questo repository.

## Uso

- La campanella mostra notifiche paginate, contatore delle non lette, lettura individuale/globale, rimozione e collegamenti interni opzionali. Durante gli aggiornamenti automatici della prima pagina, il client può mostrare come toast i titoli di un massimo di tre nuove notifiche non lette per aggiornamento.
- I toast sono accessibili e chiudibili. Le conferme scadono dopo 5 secondi, le informazioni e gli avvisi ordinari dopo 8. Errori e avvisi critici non hanno una scadenza automatica. La coda accorpa i duplicati con lo stesso testo e tipo. Quando arriva il nono toast, il più vecchio viene rimosso.
- **Chat** (`/chat`) permette conversazioni dirette o di gruppo tra utenti attivi iscritti, fino a 20 partecipanti. Include storico paginato, conteggio non letti, stato aperta/chiusa e aggiornamenti automatici. I messaggi sono testo semplice. Solo i partecipanti possono accedere: il ruolo admin non conferisce accesso alle chat altrui.
- **Comunicazioni** (`/communications`), riservato agli amministratori attivi, permette notifiche, email o entrambe. Destinatari: tutti gli utenti attivi, uno o più utenti selezionati, oppure un gruppo salvato. Sono disponibili titolo, testo, gravità e collegamento interno della notifica.
- Prima dell'invio viene mostrato un riepilogo con il numero di destinatari idonei. Il backend rivaluta i destinatari nella transazione di creazione: cambiamenti intervenuti dopo l'anteprima possono cambiare il numero finale. La cronologia mostra il risultato effettivo, gli stati email e il dettaglio delle consegne.
- I gruppi di destinatari hanno nome e membri modificabili. Gli utenti inattivi possono restare nel gruppo, ma vengono esclusi dagli invii. Modifiche concorrenti richiedono di ricaricare il gruppo.

## Avvio e configurazione

Impostare `DATABASE_URL` in `.env` ed eseguire `bun run migrate`. Per una prova locale senza Docker si può usare `DATABASE_URL=sqlite://./data/bunsai.sqlite`. Con PostgreSQL le tabelle sono definite in `migrations/0009_communications.sql`. Con SQLite fanno parte di `migrations/sqlite/0000_setup.sql`. Docker Compose applica le migrazioni all'avvio del servizio Bun.

Le email usano la configurazione `MAIL_*` esistente. Il comando rapido `bun run dev:sqlite` disabilita SMTP anche se configurato in `.env`. Il worker resta attivo e registra come falliti i tentativi di invio. Per provare le email con SQLite, configura `DATABASE_URL` e SMTP in `.env` e avvia l’app con `bun run dev`. In Compose le email di sviluppo sono visibili in Mailpit su `http://127.0.0.1:8025` per impostazione predefinita.

Il worker delle campagne parte con `bun run start` o `bun run dev` e controlla la coda ogni secondo, elaborando al massimo due consegne contemporaneamente per processo. Gli inviti, le conferme email e i reset della password usano SMTP direttamente. La funzione `startServer()` di `index.ts` avvia anche il worker. Se avvii il server chiamando direttamente `app.listen()`, chiama anche `startCommunicationMailWorker()` da `server/communicationMail.ts`.

`APP_URL` deve corrispondere all’origine pubblica dell’app, con HTTPS in produzione. Per gli aggiornamenti immediati il proxy deve supportare l’upgrade WebSocket. I WebSocket pubblicano soltanto segnali di aggiornamento, senza contenuti privati. Il client recupera i dati attraverso le API autenticate.

Quando la pagina è visibile, il client controlla chat e notifiche ogni 15 secondi. Mentre consulti i messaggi precedenti, l’aggiornamento automatico dei messaggi resta sospeso finché non torni ai più recenti. La scheda della cronologia delle campagne aggiorna l’elenco e l’eventuale dettaglio delle consegne ogni 5 secondi. Con più istanze i segnali WebSocket restano locali al singolo processo e il polling sincronizza gli altri client. I cursori dei messaggi usano UUIDv7 generati dall’app. Mantieni sincronizzati gli orologi delle istanze.

## Consegne email

La coda delle consegne è salvata nel database configurato. Per assegnare i lavori ai processi, PostgreSQL blocca le righe con `FOR UPDATE SKIP LOCKED` e SQLite usa una transazione `BEGIN IMMEDIATE`. L'invio SMTP avviene dopo il commit. Ogni email è inviata a un solo indirizzo. Il testo viene convertito in HTML con escaping. L'indirizzo viene fissato alla creazione e ricontrollato prima dell'invio. Il worker annulla la consegna se l'account è inattivo, è stato eliminato o ha cambiato email.

Gli errori SMTP sono mostrati con codici generici. Un'elaborazione rimasta sospesa per oltre cinque minuti diventa `DELIVERY_UNCERTAIN`: potrebbe essere stata consegnata prima dell'interruzione. Non esiste un reinvio automatico. L'admin può richiedere esplicitamente un nuovo tentativo delle consegne fallite, fino a tre tentativi totali, oppure annullare quelle ancora in attesa. Una consegna già in corso non può essere richiamata. L'accettazione da parte del server SMTP non certifica la ricezione nella casella finale.

Il server verifica il `clientId` per autore nelle campagne e per autore e conversazione nei messaggi. Finché il record è conservato, ripetere una richiesta identica non crea duplicati. Riutilizzare lo stesso ID nello stesso ambito con un contenuto differente restituisce un conflitto.

## Limiti e conservazione

Titoli fino a 200 caratteri, testi fino a 4000, richieste JSON fino a 32 KiB. Selezioni e gruppi salvati fino a 500 utenti; broadcast fino a 5000 utenti attivi; coda globale fino a 10000 consegne in attesa/in corso. Liste da 30 elementi, storico chat da 50 messaggi.

Il database conserva i contatori per IP e account. I limiti generali sono 240 letture e 60 modifiche al minuto. Le operazioni con limiti specifici consentono 30 connessioni realtime al minuto, 20 richieste di creazione chat all’ora, 30 messaggi al minuto e 6 richieste di invio o nuovo tentativo di una campagna all’ora. Per i messaggi si applica anche un limite di 1000 al giorno per account. I controlli di sessione, ruolo e origine precedono il conteggio. Le ripetizioni e le richieste che falliscono la successiva validazione dei dati consumano il limite pertinente. Ogni processo accetta al massimo 500 connessioni WebSocket, di cui fino a cinque per utente.

`bun run maintenance` elimina notifiche e campagne vecchie di `NOTIFICATION_RETENTION_DAYS` (default 365) e messaggi di `CHAT_RETENTION_DAYS` (default 730), con un massimo di 10000 record per categoria a ogni esecuzione. Entrambe le variabili accettano da 30 a 3650 giorni. Campagne con consegne ancora pendenti/in corso sono conservate; conversazioni vuote e inattive oltre il periodo vengono eliminate. Programmare la manutenzione con `bun run maintenance:install`; la sola configurazione delle variabili non esegue la pulizia.

Le tabelle delle comunicazioni sono escluse dalla console database generica, anche per gli admin, per preservare l'isolamento delle conversazioni e impedire modifiche fuori dalle API dedicate. Le persone con accesso diretto al database o ai backup possono leggere le conversazioni. Con SQLite proteggere anche la directory contenente il file, i file ausiliari `-wal` e `-shm` e le copie di backup.

## Verifica

I test unitari e di sicurezza fanno parte di `bun test`. Con `bun run test:sqlite` la suite crea database temporanei, intercetta le email in memoria e verifica i singoli destinatari senza avviare Mailpit. Al termine rimuove i dati di prova.

Con PostgreSQL preparare un database chiamato esattamente `bunsai_communication_tests` con tutte le migrazioni e avviare Mailpit locale (SMTP `127.0.0.1:1025`, API `127.0.0.1:8025`). La suite svuota gli utenti e i contatori del database PostgreSQL temporaneo.

```sh
COMMUNICATION_INTEGRATION=1 DATABASE_URL=postgres://…/bunsai_communication_tests bun test server/communications.integration.test.ts --timeout 30000
```

Le email dei fixture usano esclusivamente indirizzi `example.test`. I rischi e i controlli di sicurezza sono documentati in [SECURITY_AUDIT.md](SECURITY_AUDIT.md).
