// Set local defaults before any app module reads configuration. A developer
// may already have a PostgreSQL/S3 setup in .env or Compose running on 3030.
if (process.env.NODE_ENV === "production")
  throw new Error("Per la produzione configura DATABASE_URL e usa bun run start.");

Object.assign(process.env, {
  DATABASE_URL: "sqlite://./data/bunsai.sqlite",
  PORT: "3031",
  APP_URL: "http://127.0.0.1:3031",
  SESSION_COOKIE_SECURE: "false",
  TRUSTED_PROXY_IPS: "",
  ASSET_STORAGE: "local",
  ASSETS_DIR: "./data/assets",
  ASSET_CACHE_DIR: "./data/assets-cache",
  MAIL_SERVER: "",
});

const { migrate } = await import("../migrate");
await migrate();
const { startServer } = await import("../index");
startServer("127.0.0.1");
console.log(`Bunsai SQLite · ${process.env.APP_URL}`);
