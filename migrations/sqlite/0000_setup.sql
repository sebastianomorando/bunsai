-- SQLite baseline corresponding to PostgreSQL migrations 0000 through 0009.
-- Use fixed-width UTC timestamps so chronological comparisons work as TEXT.
CREATE TABLE migrations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (length(name) <= 255),
  applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  date_created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  date_updated TEXT,
  email TEXT NOT NULL UNIQUE CHECK (length(email) <= 255),
  password TEXT NOT NULL CHECK (length(password) <= 255),
  username TEXT NOT NULL UNIQUE CHECK (length(username) <= 255),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  activation_token TEXT CHECK (length(activation_token) <= 255),
  api_token TEXT UNIQUE CHECK (length(api_token) <= 64),
  profile_asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL,
  activation_token_expires_at TEXT,
  _version INTEGER NOT NULL DEFAULT 1
) STRICT;
CREATE INDEX users_profile_asset_idx ON users(profile_asset_id);
CREATE UNIQUE INDEX users_activation_token_idx ON users(activation_token)
  WHERE activation_token IS NOT NULL;
CREATE INDEX users_activation_token_expires_at_idx ON users(activation_token_expires_at)
  WHERE activation_token_expires_at IS NOT NULL;
CREATE INDEX users_admin_exists_idx ON users(id) WHERE role = 'admin';

CREATE TABLE assets (
  id TEXT PRIMARY KEY,
  storage_key TEXT NOT NULL UNIQUE CHECK (length(storage_key) <= 255),
  filename TEXT NOT NULL CHECK (length(filename) <= 255),
  title TEXT CHECK (length(title) <= 255),
  mime_type TEXT NOT NULL CHECK (length(mime_type) <= 255),
  size INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  image_format TEXT CHECK (length(image_format) <= 32),
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date_created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  date_updated TEXT,
  storage_backend TEXT NOT NULL DEFAULT 'local' CHECK (storage_backend IN ('local', 's3')),
  _version INTEGER NOT NULL DEFAULT 1
) STRICT;
CREATE INDEX assets_uploaded_by_idx ON assets(uploaded_by);
CREATE INDEX assets_date_created_idx ON assets(date_created DESC);

CREATE TABLE app_setup (
  singleton INTEGER PRIMARY KEY DEFAULT 1 CHECK (singleton = 1),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1))
) STRICT;
INSERT INTO app_setup (singleton, completed) VALUES (1, 0);

-- Demoting or deleting the last admin must never reopen the public installer.
CREATE TRIGGER users_complete_initial_setup
AFTER INSERT ON users WHEN NEW.role = 'admin'
BEGIN
  UPDATE app_setup SET completed = 1 WHERE singleton = 1;
END;
CREATE TRIGGER users_complete_initial_setup_on_promotion
AFTER UPDATE OF role ON users WHEN NEW.role = 'admin'
BEGIN
  UPDATE app_setup SET completed = 1 WHERE singleton = 1;
END;

-- UUID v4 defaults set the version and variant bits in the third and fourth groups.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  user_agent TEXT CHECK (length(user_agent) <= 255),
  ip_address TEXT CHECK (length(ip_address) <= 255),
  management_id TEXT NOT NULL DEFAULT (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2)
      || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))
  )
) STRICT;
CREATE INDEX sessions_user_id_idx ON sessions(user_id);
CREATE INDEX sessions_expires_at_idx ON sessions(expires_at);
CREATE UNIQUE INDEX sessions_management_id_idx ON sessions(management_id);
CREATE INDEX sessions_user_created_idx ON sessions(user_id, created_at DESC);

CREATE TABLE password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE CHECK (length(token) <= 255),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX password_resets_user_id_idx ON password_resets(user_id);
CREATE INDEX password_resets_expires_at_idx ON password_resets(expires_at);

CREATE TABLE rate_limits (
  scope TEXT NOT NULL CHECK (length(scope) <= 96),
  key_hash TEXT NOT NULL CHECK (length(key_hash) <= 64),
  window_started_at TEXT NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0),
  expires_at TEXT NOT NULL,
  PRIMARY KEY (scope, key_hash)
) STRICT;
CREATE INDEX rate_limits_expires_at_idx ON rate_limits(expires_at);

CREATE TABLE user_invitations (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL CHECK (length(email) <= 255),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  locale TEXT NOT NULL DEFAULT 'it' CHECK (locale IN ('it', 'en')),
  invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE CHECK (length(token_hash) <= 64),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL,
  last_sent_at TEXT,
  accepted_at TEXT,
  revoked_at TEXT
) STRICT;
CREATE UNIQUE INDEX user_invitations_pending_email_idx ON user_invitations(lower(email))
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE INDEX user_invitations_created_idx ON user_invitations(created_at DESC);
CREATE INDEX user_invitations_expiry_idx ON user_invitations(expires_at);

CREATE TABLE communication_groups (
  id TEXT PRIMARY KEY DEFAULT (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2)
      || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))
  ),
  name TEXT NOT NULL UNIQUE CHECK (length(name) <= 100),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  _version INTEGER NOT NULL DEFAULT 1
) STRICT;
CREATE TABLE communication_group_members (
  group_id TEXT NOT NULL REFERENCES communication_groups(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, user_id)
) STRICT;

-- Also advance revisions for writes performed outside the application and FK actions.
-- A write using RETURNING can advance _version explicitly to read it immediately.
CREATE TRIGGER users_increment_version
AFTER UPDATE ON users WHEN NEW._version = OLD._version
BEGIN
  UPDATE users SET _version = OLD._version + 1 WHERE id = NEW.id;
END;
CREATE TRIGGER assets_increment_version
AFTER UPDATE ON assets WHEN NEW._version = OLD._version
BEGIN
  UPDATE assets SET _version = OLD._version + 1 WHERE id = NEW.id;
END;
CREATE TRIGGER communication_groups_increment_version
AFTER UPDATE ON communication_groups WHEN NEW._version = OLD._version
BEGIN
  UPDATE communication_groups SET _version = OLD._version + 1 WHERE id = NEW.id;
END;

CREATE TABLE communication_campaigns (
  id TEXT PRIMARY KEY,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  client_id TEXT NOT NULL,
  request_hash TEXT NOT NULL CHECK (length(request_hash) <= 64),
  title TEXT NOT NULL CHECK (length(title) <= 200),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  channel TEXT NOT NULL CHECK (channel IN ('notification', 'email', 'both')),
  severity TEXT NOT NULL CHECK (severity IN ('info', 'success', 'warning', 'critical')),
  action_url TEXT CHECK (length(action_url) <= 1000),
  recipient_count INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (created_by, client_id)
) STRICT;
CREATE INDEX communication_campaigns_created_idx ON communication_campaigns(created_at DESC, id DESC);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY DEFAULT (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2)
      || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))
  ),
  campaign_id TEXT REFERENCES communication_campaigns(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (length(type) <= 100),
  title TEXT NOT NULL CHECK (length(title) <= 200),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'critical')),
  action_url TEXT CHECK (length(action_url) <= 1000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX notifications_created_idx ON notifications(created_at DESC, id DESC);
CREATE TABLE notification_recipients (
  notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TEXT,
  dismissed_at TEXT,
  PRIMARY KEY (notification_id, user_id)
) STRICT;
CREATE INDEX notification_recipients_unread_idx ON notification_recipients(user_id, notification_id)
  WHERE read_at IS NULL AND dismissed_at IS NULL;

CREATE TABLE communication_email_jobs (
  id TEXT PRIMARY KEY DEFAULT (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2)
      || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))
  ),
  campaign_id TEXT NOT NULL REFERENCES communication_campaigns(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  recipient_email TEXT NOT NULL CHECK (length(recipient_email) <= 255),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed', 'cancelled')),
  attempt_id TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  error_code TEXT CHECK (length(error_code) <= 40),
  started_at TEXT,
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (campaign_id, user_id)
) STRICT;
CREATE INDEX communication_email_jobs_queue_idx ON communication_email_jobs(created_at, id) WHERE status = 'pending';
CREATE INDEX communication_email_jobs_campaign_idx ON communication_email_jobs(campaign_id, status);

CREATE TABLE chat_conversations (
  id TEXT PRIMARY KEY DEFAULT (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2)
      || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))
  ),
  title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 200),
  direct_key TEXT UNIQUE CHECK (length(direct_key) <= 73),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE TABLE chat_participants (
  conversation_id TEXT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_id TEXT,
  PRIMARY KEY (conversation_id, user_id)
) STRICT;
CREATE INDEX chat_participants_user_idx ON chat_participants(user_id, conversation_id);
CREATE TABLE chat_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  sender_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  client_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (conversation_id, sender_id, client_id)
) STRICT;
CREATE INDEX chat_messages_history_idx ON chat_messages(conversation_id, id DESC);
CREATE INDEX chat_messages_created_idx ON chat_messages(created_at);
