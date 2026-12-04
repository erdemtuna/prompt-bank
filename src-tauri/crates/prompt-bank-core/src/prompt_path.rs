use std::fs;
use std::path::{Component, Path, PathBuf};

use serde::{Deserialize, Deserializer};

use crate::errors::PromptFsError;
use crate::prompt_fs::ReadLimits;

/// Where a prompt file lives. Built in prompts are bundled into the app and have
/// no file on disk, so they cannot be addressed here.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PromptFileSource {
    Global,
    Folder,
}

fn nullable_string<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<String>, D::Error> {
    Option::<String>::deserialize(deserializer)
}

/// A request for one prompt's absolute file path. The frontend sends the opaque
/// workspace id and the relative path the reader returned, never an absolute
/// path, so Rust stays the only layer that knows where files live.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PromptFileReference {
    pub source: PromptFileSource,
    #[serde(deserialize_with = "nullable_string")]
    pub workspace_id: Option<String>,
    pub relative_path: String,
}

impl PromptFileReference {
    /// Check the shape of the reference before any filesystem access: folder
    /// prompts need a workspace id, global prompts must not have one, and the
    /// relative path must be a plain forward slash `.md` path inside the root.
    pub fn validate(&self, limits: &ReadLimits) -> Result<(), PromptFsError> {
        let scope = match self.source {
            PromptFileSource::Global => self.workspace_id.is_none(),
            PromptFileSource::Folder => self.workspace_id.as_ref().is_some_and(|id| {
                !id.is_empty()
                    && id
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
            }),
        };
        if !scope || !is_safe_relative_path(&self.relative_path, limits) {
            return Err(PromptFsError::InvalidPromptPath);
        }
        Ok(())
    }
}

fn is_safe_relative_path(path: &str, limits: &ReadLimits) -> bool {
    if path.is_empty() || path.len() > limits.max_path_len || !path.ends_with(".md") {
        return false;
    }
    if path.contains('\\') || path.contains(':') || path.contains('\0') || path.starts_with('/') {
        return false;
    }
    path.split('/').all(|part| !part.is_empty() && part != "." && part != "..")
}

/// Resolve `relative_path` under `root` to the canonical path of an existing,
/// regular prompt file. Every component is checked with `symlink_metadata`, so a
/// symlink anywhere on the way is rejected rather than followed, matching the
/// reader, and the result must stay inside the canonical root.
pub fn resolve_prompt_file(root: &Path, relative_path: &str, limits: &ReadLimits) -> Result<PathBuf, PromptFsError> {
    if !is_safe_relative_path(relative_path, limits) {
        return Err(PromptFsError::InvalidPromptPath);
    }
    let root_meta = match fs::symlink_metadata(root) {
        Ok(meta) => meta,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Err(PromptFsError::PromptNotFound),
        Err(err) => return Err(PromptFsError::Io(err)),
    };
    if root_meta.file_type().is_symlink() {
        return Err(PromptFsError::Symlink(root.to_path_buf()));
    }
    if !root_meta.is_dir() {
        return Err(PromptFsError::NotADirectory(root.to_path_buf()));
    }
    let canonical_root = fs::canonicalize(root).map_err(PromptFsError::Io)?;

    let mut current = canonical_root.clone();
    let parts: Vec<&str> = relative_path.split('/').collect();
    for (index, part) in parts.iter().enumerate() {
        current.push(part);
        let meta = match fs::symlink_metadata(&current) {
            Ok(meta) => meta,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Err(PromptFsError::PromptNotFound),
            Err(err) => return Err(PromptFsError::Io(err)),
        };
        if meta.file_type().is_symlink() {
            return Err(PromptFsError::Symlink(current));
        }
        let last = index + 1 == parts.len();
        if (last && !meta.is_file()) || (!last && !meta.is_dir()) {
            return Err(PromptFsError::PromptNotFound);
        }
    }

    let canonical = fs::canonicalize(&current).map_err(PromptFsError::Io)?;
    if !canonical.starts_with(&canonical_root) || canonical.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err(PromptFsError::Escapes(canonical));
    }
    Ok(canonical)
}

/// Format a canonical path for people to paste elsewhere. On Windows,
/// `canonicalize` returns extended-length paths (`\\?\C:\...` and
/// `\\?\UNC\server\share\...`), which many tools do not accept, so the prefix is
/// removed. Returns `None` for paths that are not valid UTF-8.
pub fn display_path(path: &Path) -> Option<String> {
    path.to_str().map(strip_verbatim_prefix)
}

/// The pure string form of [`display_path`], tested on every platform.
pub fn strip_verbatim_prefix(path: &str) -> String {
    if let Some(rest) = path.strip_prefix(r"\\?\UNC\") {
        return format!(r"\\{rest}");
    }
    if let Some(rest) = path.strip_prefix(r"\\?\") {
        let bytes = rest.as_bytes();
        if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
            return rest.to_string();
        }
    }
    path.to_string()
}
