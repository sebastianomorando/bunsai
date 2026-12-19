import { registerCommunications } from "./server/communications";
import { startCommunicationMailWorker } from "./server/communicationMail";
import app from "./server/app.ts";
import client from "./client/index.html";
import User from "./entities/User.ts";
import Asset from "./entities/Asset.ts";
import Setup from "./server/setup.ts";
import { registerDatabaseAdmin } from "./server/databaseAdmin.ts";
import { registerUserAdmin } from "./server/userAdmin.ts";
import { registerClassRoutes } from "./server/decorators.ts";

registerClassRoutes(app, User);
registerClassRoutes(app, Asset);
registerClassRoutes(app, Setup);
registerDatabaseAdmin(app);
registerUserAdmin(app);
registerCommunications(app);

app.bundle("/*", client);

export function startServer(hostname?: string) {
  app.listen({ hostname });
  startCommunicationMailWorker();
}

if (import.meta.main) startServer();

export default app;
