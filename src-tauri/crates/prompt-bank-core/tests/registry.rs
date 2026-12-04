use prompt_bank_core::{
    active_workspace, find_by_id, load_registry, remove_workspace, save_registry,
    set_active_workspace, upsert_workspace, PromptFsError, Registry, UnknownWorkspace,
    REGISTRY_VERSION,
};
use tempfile::tempdir;

#[test]
fn missing_registry_loads_as_empty() {
    let dir = tempdir().unwrap();
    let registry = load_registry(&dir.path().join("workspaces.json")).unwrap();
    assert_eq!(registry.version, REGISTRY_VERSION);
    assert!(registry.workspaces.is_empty());
}

#[test]
fn save_then_load_roundtrips() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("workspaces.json");
    let mut registry = Registry::default();
    let id = upsert_workspace(&mut registry, "/home/u/proj", "proj", Some("2026".into()));

    save_registry(&path, &registry).unwrap();
    let loaded = load_registry(&path).unwrap();

    assert_eq!(loaded, registry);
    assert_eq!(find_by_id(&loaded, &id).unwrap().label, "proj");
}

#[test]
fn upsert_deduplicates_by_path_and_keeps_a_stable_id() {
    let mut registry = Registry::default();
    let first = upsert_workspace(&mut registry, "/home/u/proj", "proj", None);
    let second = upsert_workspace(&mut registry, "/home/u/proj", "renamed", None);

    assert_eq!(first, second);
    assert!(!first.is_empty());
    assert_eq!(registry.workspaces.len(), 1);
    assert_eq!(registry.workspaces[0].label, "renamed");
}

#[test]
fn distinct_paths_get_distinct_ids() {
    let mut registry = Registry::default();
    let a = upsert_workspace(&mut registry, "/a", "a", None);
    let b = upsert_workspace(&mut registry, "/b", "b", None);
    assert_ne!(a, b);
}

#[test]
fn remove_by_id_works() {
    let mut registry = Registry::default();
    let id = upsert_workspace(&mut registry, "/a", "a", None);

    assert!(remove_workspace(&mut registry, &id));
    assert!(registry.workspaces.is_empty());
    assert!(!remove_workspace(&mut registry, &id));
}

#[test]
fn unknown_version_fails_closed_without_overwrite() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("workspaces.json");
    std::fs::write(&path, r#"{"version":999,"workspaces":[]}"#).unwrap();

    let err = load_registry(&path).unwrap_err();
    assert!(matches!(err, PromptFsError::UnknownRegistryVersion(999)), "{err:?}");

    let raw = std::fs::read_to_string(&path).unwrap();
    assert!(raw.contains("999"), "the registry file must be left untouched");
}

#[test]
fn malformed_json_is_rejected() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("workspaces.json");
    std::fs::write(&path, "{not json").unwrap();

    let err = load_registry(&path).unwrap_err();
    assert!(matches!(err, PromptFsError::Json(_)), "{err:?}");
}

#[cfg(unix)]
#[test]
fn symlinked_registry_is_rejected() {
    use std::os::unix::fs::symlink;
    let dir = tempdir().unwrap();
    let real = dir.path().join("real.json");
    std::fs::write(&real, r#"{"version":1,"workspaces":[]}"#).unwrap();
    let link = dir.path().join("workspaces.json");
    symlink(&real, &link).unwrap();

    let err = load_registry(&link).unwrap_err();
    assert!(matches!(err, PromptFsError::Symlink(_)), "{err:?}");
}

#[cfg(unix)]
#[test]
fn save_rejects_a_symlinked_target() {
    use std::os::unix::fs::symlink;
    let dir = tempdir().unwrap();
    let real = dir.path().join("real.json");
    std::fs::write(&real, r#"{"version":1,"workspaces":[]}"#).unwrap();
    let link = dir.path().join("workspaces.json");
    symlink(&real, &link).unwrap();

    let err = save_registry(&link, &Registry::default()).unwrap_err();
    assert!(matches!(err, PromptFsError::Symlink(_)), "{err:?}");
}

#[test]
fn active_workspace_round_trips_and_older_files_still_load() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("workspaces.json");
    std::fs::write(&path, r#"{"version":1,"workspaces":[{"id":"a","path":"/p","label":"p"}]}"#).unwrap();
    let mut registry = load_registry(&path).unwrap();
    assert_eq!(active_workspace(&registry), None);

    assert_eq!(set_active_workspace(&mut registry, Some("a")), Ok(true));
    assert_eq!(set_active_workspace(&mut registry, Some("a")), Ok(false));
    save_registry(&path, &registry).unwrap();
    assert_eq!(active_workspace(&load_registry(&path).unwrap()), Some("a"));

    assert_eq!(set_active_workspace(&mut registry, None), Ok(true));
    save_registry(&path, &registry).unwrap();
    assert!(!std::fs::read_to_string(&path).unwrap().contains("active_workspace_id"));
}

#[test]
fn active_workspace_rejects_unknown_ids_and_clears_on_remove() {
    let mut registry = Registry::default();
    let id = upsert_workspace(&mut registry, "/home/u/proj", "proj", None);
    assert_eq!(set_active_workspace(&mut registry, Some("missing")), Err(UnknownWorkspace));

    set_active_workspace(&mut registry, Some(&id)).unwrap();
    remove_workspace(&mut registry, &id);
    assert_eq!(registry.active_workspace_id, None);
    assert_eq!(active_workspace(&registry), None);
}

#[test]
fn a_stale_active_id_reads_as_none() {
    let registry = Registry { active_workspace_id: Some("gone".into()), ..Registry::default() };
    assert_eq!(active_workspace(&registry), None);
}