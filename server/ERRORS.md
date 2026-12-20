# Gestione degli errori HTTP

Gli handler creati da `registerClassRoutes` e `registerMethodRoutes` passano a `errorToResponse` gli errori sollevati da guardie, binder, metodo e serializzatore. I middleware, compresi quelli aggiunti con `@Use`, vengono eseguiti all'esterno di questo blocco. Per le route scritte a mano, richiama la funzione esplicitamente se vuoi lo stesso formato.

La conversione è in `server/errors.ts`. Per l'ordine di esecuzione vedi la [guida ai decorator](./DECORATORS.md).

## Errori applicativi

Le classi seguenti estendono `HttpError`. La tabella riporta i codici predefiniti, che puoi personalizzare tramite `options.code`.

| Classe | HTTP | Codice | Quando usarla |
| --- | --- | --- | --- |
| `BadRequestError` | 400 | `BAD_REQUEST` | Richiesta malformata |
| `NotAuthenticatedError` | 401 | `NOT_AUTHENTICATED` | Sessione assente o credenziali non valide |
| `NotAuthorizedError` | 403 | `NOT_AUTHORIZED` | Permessi insufficienti |
| `NotFoundError` | 404 | `NOT_FOUND` | Risorsa assente |
| `ConflictError` | 409 | `CONFLICT` | Stato incompatibile o vincolo di unicità |
| `ValidationError` | 422 | `VALIDATION_ERROR` | Valore non ammesso |
| `RateLimitError` | 429 | `RATE_LIMITED` | Troppe richieste |
| `StorageQuotaError` | 507 | `STORAGE_QUOTA_EXCEEDED` | Quota esaurita, ad esempio per la cache delle immagini |

`errorToResponse` conserva lo stato HTTP e gli eventuali header di `HttpError`. Il corpo JSON contiene `error` e `code`, più `details` se presenti. Quando il numero di richieste supera la soglia, `enforceRateLimit` solleva un `RateLimitError`. La risposta include l'header `Retry-After` in secondi e un corpo come questo.

```json
{
  "error": "Troppe richieste, riprova più tardi",
  "code": "RATE_LIMITED",
  "details": { "retryAfterSeconds": 30 }
}
```

## Errori tecnici e database occupato

- Un `SyntaxError` produce `400 BAD_REQUEST` con il messaggio `Invalid JSON body`. La conversione vale anche se l'eccezione proviene da un'altra operazione.
- Se arriva direttamente un `SQL.SQLiteError` con codice che inizia per `SQLITE_BUSY` o `SQLITE_LOCKED`, la risposta è `503 DATABASE_BUSY` con `Retry-After: 2`.
- Gli altri `SQL.SQLError` producono `500 INTERNAL_SERVER_ERROR`. Il messaggio originale del driver viene sostituito prima di scrivere il log e di creare la risposta.
- Gli altri errori non tipizzati producono `500 INTERNAL_SERVER_ERROR` con un messaggio generico per il client.

Alcuni handler traducono l'errore prima di passarlo a `errorToResponse`. Ad esempio, il pannello database in `server/databaseAdmin.ts` usa `409 DATABASE_BUSY` per alcuni conflitti e timeout e `503 DATABASE_BUSY` se ci sono già quattro operazioni attive. Il client deve controllare anche lo stato HTTP e la presenza di `Retry-After`.

## Dati visibili al client e nei log

**Tratta ogni campo di `HttpError` inviato al client come pubblico.** La conversione restituisce il messaggio e gli eventuali `details` anche per gli errori 5xx e con `expose: false`. Usa testi controllati e limita i dettagli ai campi necessari. Evita di inoltrare eccezioni interne o valori ricevuti dall'utente.

```ts
import { ValidationError } from "./errors";

throw new ValidationError("Nome utente non valido", {
  details: { field: "username" },
});
```

Il logger di `errorToResponse` salta gli `HttpError` con stato 429. Per gli altri `HttpError` registra codice, stato e messaggio. Gli handler dei decorator aggiungono metodo, **URL completo con query string**, percorso della route e nome del metodo. Evita token e segreti negli URL e nei messaggi. Per i rischi delle route esistenti consulta l'[audit di sicurezza](../SECURITY_AUDIT.md).

Le eccezioni non tipizzate possono finire integralmente nel log, anche quando il client vede solo il messaggio generico. Il logger le etichetta come 500 prima della conversione di `SyntaxError` in 400. La sostituzione dei messaggi SQL riguarda le istanze di `SQL.SQLError` passate direttamente alla funzione.

## Verifiche

`bun test server/decorators.test.ts server/rateLimit.test.ts` verifica la conversione degli errori e il comportamento del limite di richieste. `bun run test:sqlite` include un controllo che i dettagli diagnostici del driver SQLite non compaiano nella risposta o nei log della route.
