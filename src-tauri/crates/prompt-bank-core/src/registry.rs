use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::atomic_file::write_atomic_bytes;
use crate::errors::PromptFsError;

pub const REGISTRY_VERSION: u32 = 1;
pub const REGISTRY_FILE: &str = "workspaces.json";

/// One remembered folder workspace. `path` is the canonical filesystem path and
/// `id` is an opaque, stable identifier derived from it, so the frontend never
/// holds or sends a raw path.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WorkspaceRecord {
    pub id: String,
    pub path: String,
    pub label: String,
    #[serde(default)]
    pub last_opened: Option<String>,
}

/// The on-disk recents registry, versioned so an unknown future format fails
/// closed instead of being overwritten.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Registry {
    pub version: u32,
    #[serde(default)]
    pub workspaces: Vec<WorkspaceRecord>,
    /// The workspace tab that was active when the app last closed. `None` means
    /// the Library tab, so nothing is restored at startup. Optional on disk, so
    /// registries written before this field existed still load.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_workspace_id: Option<String>,
}

impl Default for Registry {
    fn default() -> Self {
        Self {
            version: REGISTRY_VERSION,
            workspaces: Vec::new(),
            active_workspace_id: None,
        }
    }
}

/// Generate a fresh opaque id for a new workspace record. Ids are random and
/// persisted, so they are stable once assigned and collision-free, without
/// depending on any hash algorithm remaining stable across toolchains.
fn new_id() -> String {
    Uuid::new_v4().to_string()
}

/// Load the registry, returning an empty one when the file does not exist. A
/// symlinked registry file is rejected, and an unknown version fails closed
/// without touching the file.
pub fn load_registry(path: &Path) -> Result<Registry, PromptFsError> {
    let meta = match fs::symlink_metadata(path) {
        Ok(meta) => meta,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Registry::default()),
        Err(err) => return Err(PromptFsError::Io(err)),
    };
    if meta.file_type().is_symlink() {
        return Err(PromptFsError::Symlink(path.to_path_buf()));
    }

    let raw = fs::read_to_string(path).map_err(PromptFsError::Io)?;
    let registry: Registry = serde_json::from_str(&raw).map_err(PromptFsError::Json)?;
    if registry.version != REGISTRY_VERSION {
        return Err(PromptFsError::UnknownRegistryVersion(registry.version));
    }
    Ok(registry)
}

/// Persist the registry atomically through a temp file in the same directory,
/// rejecting a symlinked target.
pub fn save_registry(path: &Path, registry: &Registry) -> Result<(), PromptFsError> {
    let mut json = serde_json::to_string_pretty(registry).map_err(PromptFsError::Json)?;
    json.push('\n');
    write_atomic_bytes(path, json.as_bytes())
}

/// Insert or update a workspace, deduplicating by canonical path, and return its
/// stable id.
pub fn upsert_workspace(
    registry: &mut Registry,
    canonical_path: &str,
    label: &str,
    last_opened: Option<String>,
) -> String {
    if let Some(existing) = registry
        .workspaces
        .iter_mut()
        .find(|workspace| workspace.path == canonical_path)
    {
        existing.label = label.to_string();
        existing.last_opened = last_opened;
        return existing.id.clone();
    }

    let id = new_id();
    registry.workspaces.push(WorkspaceRecord {
        id: id.clone(),
        path: canonical_path.to_string(),
        label: label.to_string(),
        last_opened,
    });
    id
}

/// Remove a workspace by id, returning whether anything was removed. A removed
/// workspace can no longer be restored, so it also stops being the active one.
pub fn remove_workspace(registry: &mut Registry, id: &str) -> bool {
    let before = registry.workspaces.len();
    registry.workspaces.retain(|workspace| workspace.id != id);
    if registry.active_workspace_id.as_deref() == Some(id) {
        registry.active_workspace_id = None;
    }
    registry.workspaces.len() != before
}

/// The remembered active workspace id, only while that workspace is still in the
/// registry.
pub fn active_workspace(registry: &Registry) -> Option<&str> {
    registry
        .active_workspace_id
        .as_deref()
        .filter(|id| find_by_id(registry, id).is_some())
}

/// The id passed to [`set_active_workspace`] is not a remembered workspace.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UnknownWorkspace;

/// Remember which workspace is active, or `None` for the Library. Returns
/// `Ok(true)` when the value changed, so callers can skip a redundant write.
pub fn set_active_workspace(registry: &mut Registry, id: Option<&str>) -> Result<bool, UnknownWorkspace> {
    if let Some(id) = id {
        if find_by_id(registry, id).is_none() {
            return Err(UnknownWorkspace);
        }
    }
    let next = id.map(str::to_string);
    if registry.active_workspace_id == next {
        return Ok(false);
    }
    registry.active_workspace_id = next;
    Ok(true)
}

/// Look up a workspace record by opaque id.
pub fn find_by_id<'a>(registry: &'a Registry, id: &str) -> Option<&'a WorkspaceRecord> {
    registry
        .workspaces
        .iter()
        .find(|workspace| workspace.id == id)
}
