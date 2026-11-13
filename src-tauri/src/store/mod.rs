//! SQLite append-only event log (M3.1, ADR 0004). The host only stores and returns envelopes
//! (id, time, type, schema version, JSON payload); it knows no event types and no rules, so
//! `core` owns what an event means. Append-only is enforced by the database itself: triggers abort
//! any UPDATE or DELETE.

use std::path::Path;
use std::sync::Mutex;

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

/// Bump with a numbered migration in `MIGRATIONS`. A file with a higher number than this was
/// written by a newer app and is refused rather than guessed at.
pub const SCHEMA_VERSION: u32 = 1;
/// A payload larger than this is a bug or abuse, not progress.
pub const MAX_PAYLOAD_BYTES: usize = 64 * 1024;
const MAX_TYPE_LEN: usize = 64;
const MAX_AT_LEN: usize = 40;

const MIGRATIONS: [&str; 1] = ["
CREATE TABLE events (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    at             TEXT    NOT NULL,
    type           TEXT    NOT NULL,
    schema_version INTEGER NOT NULL,
    payload        TEXT    NOT NULL
);
CREATE TRIGGER events_no_update BEFORE UPDATE ON events
BEGIN SELECT RAISE(ABORT, 'the event log is append-only'); END;
CREATE TRIGGER events_no_delete BEFORE DELETE ON events
BEGIN SELECT RAISE(ABORT, 'the event log is append-only'); END;
"];

/// An event as `core` hands it over. The host assigns the id and never looks inside `payload`.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewEvent {
    /// UTC instant, ISO 8601, chosen by `core` through its injected Clock.
    pub at: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub schema_version: u32,
    pub payload: serde_json::Value,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredEvent {
    pub id: i64,
    pub at: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub schema_version: u32,
    pub payload: serde_json::Value,
}

pub struct EventStore {
    conn: Mutex<Connection>,
}

fn err(e: impl std::fmt::Display) -> String {
    format!("event log: {e}")
}

impl EventStore {
    /// Opens (creating and migrating if needed) the event log at `path`.
    pub fn open(path: &Path) -> Result<Self, String> {
        let conn = Connection::open(path).map_err(err)?;
        Self::init(conn)
    }

    #[cfg(test)]
    fn in_memory() -> Result<Self, String> {
        Self::init(Connection::open_in_memory().map_err(err)?)
    }

    fn init(mut conn: Connection) -> Result<Self, String> {
        // WAL keeps appends fast and readers unblocked; the default synchronous=FULL keeps every
        // acknowledged event durable across a crash.
        let _mode: String = conn
            .query_row("PRAGMA journal_mode = WAL", [], |r| r.get(0))
            .map_err(err)?;
        let found: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .map_err(err)?;
        if found > SCHEMA_VERSION {
            return Err(format!(
                "this progress file was written by a newer questify (format {found}, this app reads up to {SCHEMA_VERSION}); update the app"
            ));
        }
        for (index, sql) in MIGRATIONS.iter().enumerate().skip(found as usize) {
            let tx = conn.transaction().map_err(err)?;
            tx.execute_batch(sql).map_err(err)?;
            // user_version cannot be bound as a parameter; the number is ours, not input.
            tx.execute_batch(&format!("PRAGMA user_version = {}", index + 1))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    /// Appends one event and returns it with its id.
    pub fn append(&self, event: &NewEvent) -> Result<StoredEvent, String> {
        if event.kind.is_empty() || event.kind.len() > MAX_TYPE_LEN {
            return Err(err("event type must be 1 to 64 characters"));
        }
        if event.at.is_empty() || event.at.len() > MAX_AT_LEN {
            return Err(err("event time must be an ISO 8601 UTC string"));
        }
        let payload = serde_json::to_string(&event.payload).map_err(err)?;
        if payload.len() > MAX_PAYLOAD_BYTES {
            return Err(err("event payload is too large"));
        }
        let conn = self.conn.lock().map_err(err)?;
        conn.execute(
            "INSERT INTO events (at, type, schema_version, payload) VALUES (?1, ?2, ?3, ?4)",
            params![event.at, event.kind, event.schema_version, payload],
        )
        .map_err(err)?;
        Ok(StoredEvent {
            id: conn.last_insert_rowid(),
            at: event.at.clone(),
            kind: event.kind.clone(),
            schema_version: event.schema_version,
            payload: event.payload.clone(),
        })
    }

    /// Every event with an id greater than `after_id`, oldest first.
    pub fn read(&self, after_id: i64) -> Result<Vec<StoredEvent>, String> {
        let conn = self.conn.lock().map_err(err)?;
        let mut stmt = conn
            .prepare_cached(
                "SELECT id, at, type, schema_version, payload FROM events WHERE id > ?1 ORDER BY id",
            )
            .map_err(err)?;
        let rows = stmt
            .query_map([after_id], |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, u32>(3)?,
                    r.get::<_, String>(4)?,
                ))
            })
            .map_err(err)?;
        let mut out = Vec::new();
        for row in rows {
            let (id, at, kind, schema_version, payload) = row.map_err(err)?;
            out.push(StoredEvent {
                id,
                at,
                kind,
                schema_version,
                // One unreadable row must not hide all progress: `core` skips a null payload as invalid.
                payload: serde_json::from_str(&payload).unwrap_or(serde_json::Value::Null),
            });
        }
        Ok(out)
    }
}

#[cfg(test)]
mod tests;
