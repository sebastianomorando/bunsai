import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";

const schema = await Bun.file(import.meta.dir + "/0000_setup.sql").text();

function createDatabase() {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON; PRAGMA recursive_triggers = ON");
  db.transaction(() => db.exec(schema))();
  return db;
}

test.each(["insert", "promote"])("SQLite closes setup permanently on admin %s", (operation) => {
  using db = createDatabase();
  const state = db.query("SELECT completed FROM app_setup");
  expect(state.all()).toEqual([{ completed: 0 }]);
  db.run("INSERT INTO users (id, username, email, password, role) VALUES ('u', 'alice', 'a@example.test', 'unused', ?)",
    [operation === "insert" ? "admin" : "user"]);
  if (operation === "promote") {
    expect(state.get()).toEqual({ completed: 0 });
    db.exec("UPDATE users SET role = 'admin'");
  }
  expect(state.get()).toEqual({ completed: 1 });
  db.exec("UPDATE users SET role = 'user'; DELETE FROM users");
  expect(state.all()).toEqual([{ completed: 1 }]);
});

test("SQLite enforces invitation uniqueness and cleans up private records when deleting an account", () => {
  using db = createDatabase();
  db.exec(`
    INSERT INTO users (id, username, email, password) VALUES ('u', 'alice', 'a@example.test', 'unused');
    INSERT INTO sessions (id, user_id, expires_at) VALUES ('s', 'u', '2030-01-01T00:00:00.000Z');
    INSERT INTO user_invitations (id, email, invited_by, expires_at)
      VALUES ('i', 'bob@example.test', 'u', '2030-01-01T00:00:00.000Z');
  `);
  const session = db.query<{ management_id: string; created_at: string }, []>(
    "SELECT management_id, created_at FROM sessions",
  ).get()!;
  expect(session.management_id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  expect(new Date(session.created_at).toISOString()).toBe(session.created_at);
  const invite = "INSERT INTO user_invitations (id, email, invited_by, expires_at) VALUES ('j', 'BOB@example.test', 'u', '2030-01-01T00:00:00.000Z')";
  expect(() => db.exec(invite)).toThrow(/UNIQUE/);
  db.exec("UPDATE user_invitations SET revoked_at = created_at");
  db.exec(invite);
  db.exec("DELETE FROM users");
  expect(db.query("SELECT id FROM sessions UNION ALL SELECT id FROM user_invitations").all()).toEqual([]);
  expect(() => db.exec(invite)).toThrow(/FOREIGN KEY/);
});

test("SQLite revisions reject stale writes and advance once even on cascades", () => {
  using db = createDatabase();
  db.exec(`
    INSERT INTO users (id, username, email, password) VALUES ('u', 'alice', 'a@example.test', 'unused');
    INSERT INTO assets (id, storage_key, filename, mime_type, size, uploaded_by)
      VALUES ('a', 'key', 'a.png', 'image/png', 1, 'u');
    INSERT INTO communication_groups (name, created_by) VALUES ('staff', 'u');
    UPDATE users SET profile_asset_id = 'a';
    UPDATE assets SET title = 'logo', _version = _version + 1;
    UPDATE communication_groups SET name = 'editors';
  `);
  for (const table of ["users", "assets", "communication_groups"]) {
    expect(db.query(`SELECT _version FROM ${table}`).get()).toEqual({ _version: 2 });
    expect(db.run(`DELETE FROM ${table} WHERE _version = 1`).changes).toBe(0);
  }
  db.exec("DELETE FROM assets");
  expect(db.query("SELECT profile_asset_id, _version FROM users").get()).toEqual({ profile_asset_id: null, _version: 3 });
  db.exec("DELETE FROM users");
  expect(db.query("SELECT created_by, _version FROM communication_groups").get()).toEqual({ created_by: null, _version: 3 });
  expect(db.query("PRAGMA foreign_key_check").all()).toEqual([]);
});
