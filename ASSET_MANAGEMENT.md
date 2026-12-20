# Libreria asset

Il frontend di `/assets` è adattato da [AssetsPage di Fabulab CMS](https://github.com/Fabulab/fabulab-cms/blob/main/client/pages/AssetsPage.tsx), consultato tramite il plugin GitHub. Il sorgente usa MIT, copyright 2026 Sebastiano Morando, come il [LICENSE](LICENSE) di Bunsai. Layout e testi seguono il tema e le traduzioni italiano/inglese di Bunsai; stato condiviso con signals, componenti Preact e routing preact-iso.

## Funzioni

- Puoi selezionare o trascinare fino a 20 file. Il client li invia uno alla volta e indica il numero del file in corso sul totale. Il server comunica il limite per file (`MAX_ASSET_BYTES`, predefinito 25 MiB).
- Al primo errore il client si ferma e mantiene in coda il file senza conferma e quelli successivi. Se la risposta è andata persa, verifica la libreria prima di riprovare per evitare duplicati. Con S3, Bunsai consente per impostazione predefinita 10 caricamenti al minuto per IP, configurabili con `RATE_LIMIT_S3_ASSET_UPLOAD_MAX` e `RATE_LIMIT_S3_ASSET_UPLOAD_WINDOW_SECONDS`.
- Griglia ed elenco, ricerca letterale per titolo/nome, filtri immagini/video/audio/documenti/altri file, ordinamento per data/titolo/nome/dimensione, paginazione da 12/24/48/96 elementi.
- Selezione della pagina o di singoli file e cancellazione multipla con conferma. La cancellazione è sequenziale: un errore conserva in libreria gli elementi non eliminati.
- Pannello dettagli con anteprima, modifica di titolo/nome, MIME type, dimensioni, data, ID, apertura originale e copia del collegamento. Per immagini riconosciute dal server: copia di varianti miniatura/grande WebP generate e messe in cache alla prima richiesta.
- Il pannello usa un dialog nativo con focus confinato, chiusura da tastiera e pulsante esplicito. SVG e altri file non riconosciuti dal decoder immagini sono mostrati come icone, senza incorporare HTML/documenti caricati.

La libreria mostra soltanto i file del proprietario corrente. Rinominare modifica il nome visualizzato e quello suggerito al download, senza spostare file o oggetti S3. Le revisioni dei metadati impediscono di sovrascrivere una modifica concorrente: in caso di conflitto ricaricare la pagina. I link `/assets/:id` continuano ad avere la semantica pubblica già prevista da Bunsai: chi conosce il link può scaricare il file. La cancellazione può interrompere collegamenti o immagini profilo che utilizzano quell'asset.

## API e compatibilità

`GET /api/assets` restituisce `items`, `total`, `limit`, `offset`, `sortBy`, `sortDir`, `maxFileBytes`. Parametri: `q` (massimo 100 caratteri), `type`, `sortBy`, `sortDir`, `limit` (1–100) e `offset` (0–100000). Senza parametri il limite è 24; l'helper chiamato senza opzioni conserva 100 elementi per il selettore del profilo. Le API di libreria e metadati non espongono chiavi storage, bucket o credenziali.

`PATCH /api/assets/:id` richiede sessione attiva del proprietario, Origin consentita e JSON con `title` (stringa/null), `filename` e `version` restituita dal server. Il server elimina gli spazi alle estremità di titolo e nome, limita ciascuno a 255 caratteri e rifiuta i caratteri di controllo. Il nome è obbligatorio e non può contenere `/` o `\`. Il server rifiuta anche i campi extra, compresi quelli dello storage. Payload fino a 8 KiB verificati anche in streaming. Identità, stato account e sessione sono ricontrollati nella transazione. PostgreSQL usa un blocco condiviso e SQLite acquisisce il blocco di scrittura. In entrambi i casi il ruolo admin non consente modifiche dei metadati altrui attraverso questa API. Le autorizzazioni preesistenti della cancellazione, compreso il bypass admin, restano invariate.

Anche il caricamento e la cancellazione richiedono un’intestazione `Origin` valida secondo `APP_URL`. Per IP e account sono consentite 120 letture della libreria e 30 modifiche dei metadati al minuto. Le risposte di lista e modifica hanno `Cache-Control: no-store`.

Con `bun run dev:sqlite` i nuovi file vengono salvati in locale. Per usare S3, configura `ASSET_STORAGE=s3`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` e `S3_SECRET_ACCESS_KEY` in `.env`. Per MinIO specifica anche `S3_ENDPOINT`. Applica le migrazioni con `bun run migrate` e usa `bun run dev` o `bun run start`. Ogni asset conserva il backend scelto al caricamento.

## Verifica

Con `bun run test:sqlite` puoi verificare gli asset locali, la separazione tra utenti e le revisioni dei metadati senza configurare S3 o PostgreSQL.

Test di validazione e isolamento delle risposte asincrone in `server/assetManagement.test.ts` e `client/assetApi.test.ts`. La suite `server/assets.integration.test.ts` verifica paginazione, ricerca, metadati, concorrenza e CSRF. Con PostgreSQL verifica anche S3. In questo caso servono il database temporaneo `bunsai_asset_tests` già migrato, directory temporanee per `ASSETS_DIR` e `ASSET_CACHE_DIR` e un bucket S3 privato dedicato ai test, per esempio su MinIO. Non usare dati o bucket applicativi. I controlli di sicurezza sono descritti in [SECURITY_AUDIT.md](SECURITY_AUDIT.md).
