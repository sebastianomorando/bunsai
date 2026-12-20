# Decorator per le route HTTP

I decorator in `server/decorators.ts` descrivono come esporre un metodo di classe tramite Bundana. `@Route` definisce metodo HTTP e percorso. Per ogni route scegli esplicitamente le guardie, i limiti di richiesta e i campi da restituire.

## Registrazione ed esecuzione

In `index.ts`, `registerClassRoutes(app, User)` registra le route definite su `User`. Il terzo argomento facoltativo aggiunge un prefisso ai percorsi. I metodi privi di `@Route` vengono ignorati. Per i metodi di istanza viene creata e riutilizzata un'istanza della classe durante la gestione delle richieste. Evita di memorizzarvi dati della singola sessione.

Durante una richiesta, l'esecuzione segue questo ordine.

1. Bundana esegue i middleware globali e quelli della route aggiunti con `@Use(...middlewares)`.
2. L'handler esegue una alla volta le guardie, tra cui `@RequireAuth`, `@RequireRole`, `@RequireOwner` e `@RateLimit`. Una guardia personalizzata `@Guard(...guards)` deve sollevare un errore per bloccare la richiesta.
3. I binder di `@Args` preparano gli argomenti in parallelo. In assenza di binder il metodo riceve la richiesta e il server Bun.
4. L'handler chiama il metodo, applica l'eventuale `@Serialize` ai risultati diversi da `Response` e crea la risposta HTTP.

Puoi spostare `@Route` sopra o sotto gli altri decorator. **L'ordine tra più decorator di guardia conta.** Vengono applicati dal basso verso l'alto, quindi la guardia più vicina al metodo viene eseguita per prima. All'interno di un singolo `@Guard(a, b)` le guardie seguono l'ordine degli argomenti.

Una chiamata diretta a un metodo come `User.getById(id)` esegue solo il metodo. Le guardie e la serializzazione appartengono all'handler HTTP registrato.

## Argomenti con `@Args`

| Binder | Valore passato al metodo |
| --- | --- |
| `Param("id")` | Parametro del percorso `req.params.id` |
| `Query("q")` | Primo valore di `q` nella query string o `null` |
| `Body()` | Corpo JSON, letto una volta per richiesta e condiviso tra i binder |
| `BodyField("name")` | Campo del corpo JSON o `undefined` |
| `Req()` | Richiesta Bun |
| `Server()` | Server Bun |

I binder estraggono i valori. Controlla tipo, formato, dimensioni e permessi prima di usare i dati del client. Un'annotazione TypeScript non convalida l'input a runtime.

## Sessione, ruolo e proprietà

- `@RequireAuth()` richiede una sessione e restituisce 401 se manca. La guardia usa `req.session` se già presente oppure chiama `Session.getFromRequest`.
- `@RequireRole("admin")` richiede la sessione e verifica il ruolo dell'utente corrente. Accetta più ruoli e restituisce 403 se nessuno corrisponde.
- `@RequireOwner("id")` richiede la sessione e confronta `req.params.id` con `session.userId`. Se il proprietario non è risolvibile o non coincide, la guardia restituisce 403. **Per impostazione predefinita gli amministratori saltano il controllo di proprietà.** Usa `bypassRoles: []` per applicarlo anche a loro.

`@RequireOwner()` usa il parametro `id`. Con un oggetto di configurazione indica esplicitamente la fonte dell'identificativo. La prima opzione presente tra `resolve`, `param`, `query` e `bodyField` ha la precedenza.

Un parametro di percorso come `/users/:id` può identificare l'utente. Per una risorsa come `/api/assets/:id` devi invece ricavare il proprietario dalla risorsa stessa. In `entities/Asset.ts`, la route dei metadati usa `resolve` per leggere `uploaded_by` dal database e disabilita il bypass degli amministratori. Un identificativo inviato nel corpo o nella query, da solo, non dimostra a chi appartiene una risorsa.

## Limiti di richiesta con `@RateLimit`

La limitazione è facoltativa e va attivata sulle singole route. Scegli una politica definita in `RATE_LIMIT_POLICIES` in `server/rateLimit.ts`. Le route che usano la stessa politica condividono i contatori per ciascuna chiave.

Ad esempio, in `entities/User.ts` il login usa `@RateLimit("login", "username")`. La guardia verifica prima il limite per indirizzo IP. Se il campo JSON `username` contiene una stringa non vuota dopo la rimozione degli spazi esterni, verifica un secondo limite sul valore in minuscolo. Senza il secondo argomento verifica solo l'IP. Al superamento della soglia la risposta è `429 RATE_LIMITED` con `Retry-After`.

I limiti dipendono anche dalla configurazione del proxy e di `RATE_LIMIT_SECRET`. Vedi l'[audit di sicurezza](../SECURITY_AUDIT.md).

## Campi pubblici con `@Serialize`

Il serializzatore riceve il risultato del metodo come `unknown`, la richiesta e il server. Controlla la forma del risultato e restituisci soltanto i campi necessari. Senza serializzatore, un oggetto viene convertito direttamente in JSON, compresi eventuali hash o token.

**Se il metodo restituisce una `Response`, l'handler la inoltra senza applicare `@Serialize`.** In questo caso seleziona i campi pubblici prima di creare la risposta.

## Esempio completo

Questa route di esempio permette a un amministratore di leggere solo il proprio identificativo e nome utente. Gli import sono relativi alla radice del progetto. Puoi registrare la classe in `index.ts` prima dell'avvio del server, riutilizzando gli import già presenti.

```ts
import app from "./server/app";
import User from "./entities/User";
import {
  Args, Param, RateLimit, RequireOwner, RequireRole,
  Route, Serialize, registerClassRoutes,
} from "./server/decorators";
import { NotFoundError } from "./server/errors";

class AdminProfile {
  @Route("GET", "/api/admin/self/:id")
  @RequireRole("admin")
  @RequireOwner({ param: "id", bypassRoles: [] })
  @RateLimit("adminUsersRead")
  @Serialize((value) => {
    if (!(value instanceof User)) {
      throw new NotFoundError("Utente non trovato");
    }
    return { id: value.id, username: value.username };
  })
  @Args(Param("id"))
  static getSelf(id: string) {
    return User.getById(id);
  }
}

registerClassRoutes(app, AdminProfile);
```

La guardia sul limite IP viene eseguita per prima. Seguono il controllo di proprietà e quello sul ruolo. Il metodo usa `User.getById` e il serializzatore seleziona due campi della risposta.

## Registrazione senza decorator

`registerMethodRoutes(app, Klass, bindings, basePath?)` permette di associare route a metodi esistenti. Specifica `method`, `path` e `call` per ciascuna associazione. Le opzioni `middlewares`, `guards`, `args` e `serializer` vanno fornite esplicitamente, anche se il metodo ha già decorator. Per una classe con metodi statici e di istanza puoi indicare `isStatic`.

## Errori e verifiche

Entrambe le funzioni di registrazione convertono le eccezioni dell'handler come descritto nella [guida agli errori HTTP](./ERRORS.md). I middleware vengono eseguiti fuori dal blocco di conversione.

Esegui `bun run test:decorators` per verificare la registrazione, le guardie e la serializzazione. Per una nuova route protetta, verifica anche il comportamento con una sessione assente, un altro utente, un amministratore e una richiesta valida. Controlla i campi effettivamente restituiti al client.
