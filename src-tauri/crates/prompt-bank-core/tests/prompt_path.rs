use std::fs;

use prompt_bank_core::{
    resolve_prompt_file, strip_verbatim_prefix, PromptFileReference, PromptFsError, ReadLimits,
};
use serde_json::json;
use tempfile::tempdir;

fn reference(value: serde_json::Value) -> Result<PromptFileReference, serde_json::Error> {
    serde_json::from_value(value)
}

#[test]
fn resolves_an_existing_prompt_inside_the_root() {
    let dir = tempdir().unwrap();
    fs::create_dir_all(dir.path().join("review")).unwrap();
    fs::write(dir.path().join("review/a.md"), "x").unwrap();

    let path = resolve_prompt_file(dir.path(), "review/a.md", &ReadLimits::default()).unwrap();
    assert_eq!(path, fs::canonicalize(dir.path().join("review/a.md")).unwrap());
}

#[test]
fn rejects_unsafe_relative_paths_before_touching_disk() {
    let dir = tempdir().unwrap();
    let limits = ReadLimits::default();
    for bad in ["", "../a.md", "a/../b.md", "/a.md", "a\\b.md", "C:/a.md", "a//b.md", "./a.md", "a.txt"] {
        let result = resolve_prompt_file(dir.path(), bad, &limits);
        assert!(matches!(result, Err(PromptFsError::InvalidPromptPath)), "{bad} was accepted");
    }
}

#[test]
fn reports_missing_files_and_directories() {
    let dir = tempdir().unwrap();
    fs::create_dir_all(dir.path().join("dir.md")).unwrap();
    let limits = ReadLimits::default();
    assert!(matches!(resolve_prompt_file(dir.path(), "gone.md", &limits), Err(PromptFsError::PromptNotFound)));
    assert!(matches!(resolve_prompt_file(dir.path(), "dir.md", &limits), Err(PromptFsError::PromptNotFound)));
    assert!(matches!(
        resolve_prompt_file(&dir.path().join("missing-root"), "a.md", &limits),
        Err(PromptFsError::PromptNotFound)
    ));
}

#[cfg(unix)]
#[test]
fn rejects_symlinks_on_the_way_to_the_file() {
    let dir = tempdir().unwrap();
    let outside = tempdir().unwrap();
    fs::write(outside.path().join("secret.md"), "x").unwrap();
    std::os::unix::fs::symlink(outside.path(), dir.path().join("link")).unwrap();
    std::os::unix::fs::symlink(outside.path().join("secret.md"), dir.path().join("file.md")).unwrap();
    let limits = ReadLimits::default();
    assert!(matches!(resolve_prompt_file(dir.path(), "link/secret.md", &limits), Err(PromptFsError::Symlink(_))));
    assert!(matches!(resolve_prompt_file(dir.path(), "file.md", &limits), Err(PromptFsError::Symlink(_))));
}

#[test]
fn reference_validation_matches_source_scope() {
    let limits = ReadLimits::default();
    let folder = reference(json!({ "source": "folder", "workspaceId": "ws-1", "relativePath": "a.md" })).unwrap();
    assert!(folder.validate(&limits).is_ok());
    let global = reference(json!({ "source": "global", "workspaceId": null, "relativePath": "a/b.md" })).unwrap();
    assert!(global.validate(&limits).is_ok());

    let folder_without_id = reference(json!({ "source": "folder", "workspaceId": null, "relativePath": "a.md" })).unwrap();
    assert!(folder_without_id.validate(&limits).is_err());
    let global_with_id = reference(json!({ "source": "global", "workspaceId": "ws", "relativePath": "a.md" })).unwrap();
    assert!(global_with_id.validate(&limits).is_err());
    let escaping = reference(json!({ "source": "global", "workspaceId": null, "relativePath": "../a.md" })).unwrap();
    assert!(escaping.validate(&limits).is_err());

    assert!(reference(json!({ "source": "builtin", "workspaceId": null, "relativePath": "a.md" })).is_err());
    assert!(reference(json!({ "source": "global", "relativePath": "a.md" })).is_err());
    assert!(reference(json!({ "source": "global", "workspaceId": null, "relativePath": "a.md", "extra": 1 })).is_err());
}

#[test]
fn strips_windows_extended_length_prefixes_only() {
    assert_eq!(strip_verbatim_prefix(r"\\?\C:\Users\you\a.md"), r"C:\Users\you\a.md");
    assert_eq!(strip_verbatim_prefix(r"\\?\UNC\server\share\a.md"), r"\\server\share\a.md");
    assert_eq!(strip_verbatim_prefix(r"\\?\Volume{1234}\a.md"), r"\\?\Volume{1234}\a.md");
    assert_eq!(strip_verbatim_prefix("/home/you/a.md"), "/home/you/a.md");
}

#[cfg(windows)]
#[test]
fn display_path_has_no_extended_prefix_on_windows() {
    let dir = tempdir().unwrap();
    fs::write(dir.path().join("a.md"), "x").unwrap();
    let path = resolve_prompt_file(dir.path(), "a.md", &ReadLimits::default()).unwrap();
    let shown = prompt_bank_core::display_path(&path).unwrap();
    assert!(!shown.starts_with(r"\\?\"));
    assert!(shown.ends_with(r"\a.md"));
}
