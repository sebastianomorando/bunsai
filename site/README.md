# Pubblicare il sito di Bunsai

Il sito di presentazione e la documentazione sono statici. La lingua principale è l’inglese. La versione italiana è in `it/`. I vecchi collegamenti a `en/` riportano alla home inglese. L’applicazione con autenticazione, API e database richiede un server Bun separato.

## Anteprima

Dalla radice del repository, con Git e Bun 1.5 o successivo, esegui

```sh
bun install --frozen-lockfile
bun run site:dev
```

Apri la [home inglese](http://127.0.0.1:4173/bunsai/) o [italiana](http://127.0.0.1:4173/bunsai/it/). Prova anche la documentazione in [inglese](http://127.0.0.1:4173/bunsai/docs/) e [italiano](http://127.0.0.1:4173/bunsai/it/docs/). Per interrompere l’anteprima premi Ctrl+C. Puoi provare il sito anche senza `.env`, Docker o database.

Per rigenerare i file statici senza avviare il server usa `bun run site:build`. La cartella `dist/site/` viene ricreata a ogni build. Dopo aver modificato un Markdown, riavvia l’anteprima per rileggerlo. Salva i sorgenti nel branch di sviluppo come fai per il resto del progetto.

## Prima pubblicazione

1. Controlla che `git remote get-url --push origin` punti a `sebastianomorando/bunsai`. Servono accesso in scrittura, autenticazione Git e un’identità Git configurata con nome ed email.
2. Dalla radice del progetto esegui `bun run site:publish`. Il comando ricostruisce il sito, crea il branch remoto `gh-pages` se manca e vi pubblica il contenuto di `dist/site/`. Il branch locale e i file in staging restano invariati. Il comando usa i sorgenti presenti sul disco, incluse le modifiche non ancora salvate in un commit.
3. Apri [Settings → Pages](https://github.com/sebastianomorando/bunsai/settings/pages). In **Build and deployment** scegli **Deploy from a branch** come **Source**.
4. Seleziona **gh-pages** e **/(root)**, quindi premi **Save**. Se il branch non appare, aggiorna la pagina dopo il primo push.
5. Segui la pubblicazione nella [scheda Actions](https://github.com/sebastianomorando/bunsai/actions). Al termine apri [sebastianomorando.github.io/bunsai/](https://sebastianomorando.github.io/bunsai/).

## Aggiornamenti

Le guide rimandano ai sorgenti su GitHub nel branch `main`. Per rendere accessibili questi link, pubblica su `main` anche i nuovi file Markdown e le traduzioni. Il comando di pubblicazione del sito aggiorna solo `gh-pages`.

Dopo aver modificato il sito, dalla radice del progetto esegui

```sh
bun test site
bun run site:publish
```

Il comando mantiene lo storico di `gh-pages`, conserva un eventuale `CNAME` e salta i commit se il contenuto è identico. Un push su `main` da solo non aggiorna il sito. Il branch `gh-pages` è destinato ai file generati. Se manca il marcatore di Bunsai o `.nojekyll`, oppure una pagina manuale occupa il percorso di una guida, la pubblicazione si interrompe. Verifica prima il contenuto del branch e il remoto di destinazione.

## Documentazione

- `catalog.ts` elenca i file pubblici, gli indirizzi delle guide e le sintesi nelle due lingue. La build legge solo i Markdown selezionati. Controlla che non contengano segreti, percorsi privati o esempi con credenziali reali prima di pubblicare.
- Aggiorna insieme [README.md](../README.md) e [README_IT.md](../README_IT.md). Per le altre guide scritte in italiano, aggiorna anche la traduzione inglese in `site/en/<slug>.md`. I test confrontano la struttura delle sezioni e gli esempi di codice. Verifica a mano la corrispondenza dei testi. I documenti di Bundana sono in inglese in entrambe le versioni. Il selettore della lingua conserva la guida aperta.
- Usa collegamenti relativi ai file Markdown del repository. `markdown.ts` li converte in percorsi del sito. La build disabilita l’HTML incorporato e rimuove le immagini Markdown. I titoli di secondo livello formano l’indice di pagina. L’audit include anche quelli di terzo livello.

## Modifiche al sito

- `content.ts` contiene testi, comandi e collegamenti. `Page.tsx` e `Docs.tsx` contengono i componenti Preact e `style.css` gli stili.
- `build.tsx` genera l’HTML delle pagine e definisce i file pubblici. Aggiungi qui i nuovi asset. Le attribuzioni dei loghi e le licenze dei caratteri si trovano in `assets/`.
- Se cambi repository o dominio, aggiorna `siteURL` in `build.tsx` per gli URL canonici e le anteprime social. I percorsi di navigazione e degli asset sono relativi.

Per le impostazioni del repository consulta [la guida ufficiale di GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
