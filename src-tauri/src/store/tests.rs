//! Mirrors the EventStore contract (packages/core/src/testing/event-store.contract.test.ts): same
//! case names. The extra cases below the line are host-only (restart, append-only, versions).

use super::*;
use serde_json::json;

fn ev(kind: &str, payload: serde_json::Value) -> NewEvent {
    NewEvent {
        at: "2026-11-13T08:00:00.000Z".to_string(),
        kind: kind.to_string(),
        schema_version: 1,
        payload,
    }
}

#[test]
fn append_assigns_increasing_ids_starting_at_one() {
    let store = EventStore::in_memory().unwrap();
    let a = store.append(&ev("A", json!({}))).unwrap();
    let b = store.append(&ev("B", json!({}))).unwrap();
    assert_eq!((a.id, b.id), (1, 2));
}

#[test]
fn read_returns_events_in_order_with_every_field_intact() {
    let store = EventStore::in_memory().unwrap();
    store.append(&ev("A", json!({"n": 1}))).unwrap();
    store.append(&ev("B", json!({"n": 2}))).unwrap();
    let all = store.read(0).unwrap();
    assert_eq!(all.len(), 2);
    assert_eq!(all[0].kind, "A");
    assert_eq!(all[1].payload, json!({"n": 2}));
    assert_eq!(all[1].at, "2026-11-13T08:00:00.000Z");
    assert_eq!(all[1].schema_version, 1);
}

#[test]
fn read_after_an_id_returns_only_later_events() {
    let store = EventStore::in_memory().unwrap();
    for n in 0..4 {
        store.append(&ev("A", json!({ "n": n }))).unwrap();
    }
    let later = store.read(2).unwrap();
    assert_eq!(later.iter().map(|e| e.id).collect::<Vec<_>>(), vec![3, 4]);
}

#[test]
fn a_nested_payload_round_trips_exactly() {
    let store = EventStore::in_memory().unwrap();
    let payload = json!({"a": [1, 2.5, null, true], "b": {"c": "é \u{1F600} \"q\""}});
    store.append(&ev("A", payload.clone())).unwrap();
    assert_eq!(store.read(0).unwrap()[0].payload, payload);
}

#[test]
fn unknown_types_are_stored_as_they_are() {
    let store = EventStore::in_memory().unwrap();
    store
        .append(&NewEvent {
            schema_version: 9,
            ..ev("FromTheFuture", json!({"x": 1}))
        })
        .unwrap();
    let e = &store.read(0).unwrap()[0];
    assert_eq!((e.kind.as_str(), e.schema_version), ("FromTheFuture", 9));
}

#[test]
fn an_empty_type_or_time_is_refused() {
    let store = EventStore::in_memory().unwrap();
    assert!(store.append(&ev("", json!({}))).is_err());
    let mut e = ev("A", json!({}));
    e.at = String::new();
    assert!(store.append(&e).is_err());
    assert!(store.read(0).unwrap().is_empty());
}

// ---- host only ----

#[test]
fn an_oversized_payload_is_refused() {
    let store = EventStore::in_memory().unwrap();
    let big = "x".repeat(MAX_PAYLOAD_BYTES + 1);
    assert!(store.append(&ev("A", json!({ "big": big }))).is_err());
}

#[test]
fn events_survive_a_restart() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("events.sqlite3");
    {
        let store = EventStore::open(&path).unwrap();
        store.append(&ev("A", json!({"n": 1}))).unwrap();
        store.append(&ev("B", json!({"n": 2}))).unwrap();
    } // dropped: connection closed, as on app exit
    let store = EventStore::open(&path).unwrap();
    let all = store.read(0).unwrap();
    assert_eq!(
        all.iter().map(|e| e.kind.as_str()).collect::<Vec<_>>(),
        ["A", "B"]
    );
    // ids keep counting after a restart, never reused
    assert_eq!(store.append(&ev("C", json!({}))).unwrap().id, 3);
}

#[test]
fn the_database_refuses_update_and_delete() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("events.sqlite3");
    let store = EventStore::open(&path).unwrap();
    store.append(&ev("A", json!({}))).unwrap();
    let conn = store.conn.lock().unwrap();
    let update = conn.execute("UPDATE events SET type = 'X'", []);
    let delete = conn.execute("DELETE FROM events", []);
    assert!(update.unwrap_err().to_string().contains("append-only"));
    assert!(delete.unwrap_err().to_string().contains("append-only"));
}

#[test]
fn a_file_from_a_newer_app_is_refused_with_a_clear_message() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("events.sqlite3");
    {
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch(&format!("PRAGMA user_version = {}", SCHEMA_VERSION + 1))
            .unwrap();
    }
    let message = EventStore::open(&path).err().unwrap();
    assert!(message.contains("newer questify"), "{message}");
}

#[test]
fn opening_twice_does_not_migrate_twice() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("events.sqlite3");
    drop(EventStore::open(&path).unwrap());
    let store = EventStore::open(&path).unwrap();
    assert!(store.append(&ev("A", json!({}))).is_ok());
}

/// Performance budgets (docs/spec/performance.md): one append stays far below the time a person
/// notices, and replaying a long history stays fast. ~10x above the measured baseline;
/// `PERF_FACTOR` scales them for a slow machine.
fn factor() -> f64 {
    std::env::var("PERF_FACTOR")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(1.0)
}

#[test]
#[ignore = "timing test: run by `pnpm perf` (release build, one test at a time)"]
fn perf_append_one_event() {
    let dir = tempfile::tempdir().unwrap();
    let store = EventStore::open(&dir.path().join("events.sqlite3")).unwrap();
    let payload = json!({"courseId": "c", "lessonId": "l", "kind": "submit", "failedCount": 0});
    store
        .append(&ev("TestRunFinished", payload.clone()))
        .unwrap(); // warm-up
    let mut samples: Vec<f64> = (0..25)
        .map(|_| {
            let t0 = std::time::Instant::now();
            store
                .append(&ev("TestRunFinished", payload.clone()))
                .unwrap();
            t0.elapsed().as_secs_f64() * 1000.0
        })
        .collect();
    samples.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let median = samples[samples.len() / 2];
    // A durable append waits for the disk (fsync): about 1 ms on a local SSD but 25 ms or more on a
    // shared CI runner. The budget leaves room for that and still catches a real regression.
    let budget = 20.0 * factor();
    println!("[perf] append one event (rust store): {median:.2} ms (budget {budget:.0} ms)");
    assert!(median < budget, "median {median:.2} ms over {budget} ms");
}

#[test]
#[ignore = "timing test: run by `pnpm perf` (release build, one test at a time)"]
fn perf_open_and_replay_100k_events() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("events.sqlite3");
    {
        let store = EventStore::open(&path).unwrap();
        let conn = store.conn.lock().unwrap();
        // one transaction for the bulk load; the test is about reading, not 100k fsyncs
        conn.execute_batch("BEGIN").unwrap();
        for i in 0..100_000 {
            conn.execute(
                "INSERT INTO events (at, type, schema_version, payload) VALUES (?1, 'TestRunFinished', 1, ?2)",
                params!["2026-11-13T08:00:00.000Z", format!("{{\"n\":{i},\"lessonId\":\"lesson-{}\"}}", i % 50)],
            )
            .unwrap();
        }
        conn.execute_batch("COMMIT").unwrap();
    }
    let t0 = std::time::Instant::now();
    let store = EventStore::open(&path).unwrap();
    let all = store.read(0).unwrap();
    let ms = t0.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(all.len(), 100_000);
    let budget = 1000.0 * factor();
    println!("[perf] open + read 100k events (rust store): {ms:.0} ms (budget {budget:.0} ms)");
    assert!(ms < budget, "{ms:.0} ms over {budget} ms");
}

#[test]
fn an_unreadable_payload_row_does_not_hide_the_rest() {
    let dir = tempfile::tempdir().unwrap();
    let store = EventStore::open(&dir.path().join("events.sqlite3")).unwrap();
    store.append(&ev("A", json!({"n": 1}))).unwrap();
    store
        .conn
        .lock()
        .unwrap()
        .execute(
            "INSERT INTO events (at, type, schema_version, payload) VALUES ('t', 'B', 1, '{not json')",
            [],
        )
        .unwrap();
    store.append(&ev("C", json!({"n": 3}))).unwrap();
    let all = store.read(0).unwrap();
    assert_eq!(all.len(), 3);
    assert_eq!(all[1].payload, serde_json::Value::Null);
    assert_eq!(all[2].payload, json!({"n": 3}));
}

/// The wire shape between the TypeScript adapter (`adapters/tauri-event-store.ts`) and the
/// commands: camelCase keys, `type` for the event type. A rename on either side must fail here.
#[test]
fn the_wire_format_matches_what_the_typescript_adapter_sends_and_expects() {
    let sent = json!({
        "at": "2026-11-13T08:00:00.000Z",
        "type": "LessonCompleted",
        "schemaVersion": 1,
        "payload": {"courseId": "c", "lessonId": "l", "courseVersion": "0.1.0", "awardXp": 24}
    });
    let event: NewEvent = serde_json::from_value(sent).unwrap();
    assert_eq!(event.kind, "LessonCompleted");
    assert_eq!(event.schema_version, 1);

    let store = EventStore::in_memory().unwrap();
    let stored = store.append(&event).unwrap();
    let back = serde_json::to_value(&stored).unwrap();
    assert_eq!(
        back,
        json!({
            "id": 1,
            "at": "2026-11-13T08:00:00.000Z",
            "type": "LessonCompleted",
            "schemaVersion": 1,
            "payload": {"courseId": "c", "lessonId": "l", "courseVersion": "0.1.0", "awardXp": 24}
        })
    );
}
