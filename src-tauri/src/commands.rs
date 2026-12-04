use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager, Runtime, Window};
use tauri_plugin_dialog::DialogExt;

use prompt_bank_core::{
    active_workspace, display_path, find_by_id, load_registry, read_markdown_tree,
    remove_workspace as registry_remove, resolve_global_dir, resolve_prompt_file, save_registry,
    set_active_workspace as registry_set_active, upsert_workspace, FavoriteSource, FavoritesError,
    PromptFile, PromptFileReference, PromptFileSource, PromptFsError, PromptReference, ReadLimits,
    REGISTRY_FILE,
};

use crate::dto::{
    CommandError, FavoriteSnapshot, GlobalPrompts, OpenedWorkspace, WorkspaceSummary,
};
use crate::state::AppState;

const DEFAULT_LABEL: &str = "workspace";

#[tauri::command]
pub async fn read_favorites<R: Runtime>(
    app: AppHandle<R>,
) -> Result<FavoriteSnapshot, CommandError> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let _guard = state
            .favorites_lock
            .lock()
            .map_err(|_| CommandError::new("panic", "Favorites storage stopped unexpectedly."))?;
        Ok(prompt_bank_core::read_favorites(&resolve_global_dir()?)?)
    })
    .await
    .map_err(|_| CommandError::new("panic", "Reading favorites stopped unexpectedly."))?
}

#[tauri::command]
pub async fn set_favorite<R: Runtime>(
    app: AppHandle<R>,
    reference: serde_json::Value,
    favorite: serde_json::Value,
) -> Result<FavoriteSnapshot, CommandError> {
    let reference: PromptReference =
        serde_json::from_value(reference).map_err(|_| FavoritesError::InvalidReference)?;
    reference.validate()?;
    let favorite = favorite.as_bool().ok_or(FavoritesError::InvalidReference)?;
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        if reference.source == FavoriteSource::Folder {
            let _guard = state.registry_lock.lock().map_err(|_| {
                CommandError::new("panic", "The workspace list stopped unexpectedly.")
            })?;
            let registry = load_registry(&registry_file()?)?;
            if !reference
                .workspace_id
                .as_ref()
                .is_some_and(|id| find_by_id(&registry, id).is_some())
            {
                return Err(CommandError::new(
                    "not_found",
                    "That folder is no longer remembered. Reopen it to save favorites.",
                ));
            }
        }
        let _guard = state
            .favorites_lock
            .lock()
            .map_err(|_| CommandError::new("panic", "Favorites storage stopped unexpectedly."))?;
        Ok(prompt_bank_core::set_favorite(
            &resolve_global_dir()?,
            reference,
            favorite,
        )?)
    })
    .await
    .map_err(|_| CommandError::new("panic", "Saving the favorite stopped unexpectedly."))?
}

fn registry_file() -> Result<PathBuf, CommandError> {
    Ok(resolve_global_dir()?.join(REGISTRY_FILE))
}

/// Read the `.prompt-bank` tree inside a workspace root. Only that subtree is
/// read; Markdown elsewhere in the workspace is never touched.
fn read_workspace_prompts(root: &Path) -> Result<Vec<PromptFile>, CommandError> {
    let dir = root.join(".prompt-bank");
    Ok(read_markdown_tree(&dir, &ReadLimits::default())?)
}

fn now_seconds() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_secs())
        .unwrap_or(0)
        .to_string()
}

/// Convert a canonical path to a String, rejecting non-UTF-8 rather than lossily
/// replacing characters, so the registry never stores an ambiguous path that
/// could fail to reopen or deduplicate.
fn path_to_string(path: &Path) -> Result<String, CommandError> {
    path.to_str()
        .map(|value| value.to_string())
        .ok_or_else(|| CommandError::new("non_utf8_path", "The folder path contains unsupported characters."))
}

/// Read the global prompt set from the resolved home. Needs no arguments and no
/// registry access, so it takes no lock. Runs off the main thread.
#[tauri::command]
pub async fn read_global_prompts() -> Result<GlobalPrompts, CommandError> {
    tauri::async_runtime::spawn_blocking(|| {
        let dir = resolve_global_dir()?;
        let files = read_markdown_tree(&dir, &ReadLimits::default())?;
        Ok(GlobalPrompts { files })
    })
    .await
    .map_err(|_| CommandError::new("panic", "Reading the global prompts stopped unexpectedly."))?
}

/// List the remembered workspaces from the registry.
#[tauri::command]
pub async fn list_workspaces<R: Runtime>(app: AppHandle<R>) -> Result<Vec<WorkspaceSummary>, CommandError> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let _guard = state.registry_lock.lock().unwrap();
        let registry = load_registry(&registry_file()?)?;
        Ok(registry.workspaces.iter().map(WorkspaceSummary::from).collect())
    })
    .await
    .map_err(|_| CommandError::new("panic", "Reading the workspace list stopped unexpectedly."))?
}

/// Open the native folder picker from Rust, read the chosen folder's prompts, and
/// only then register it. This is the only command that adds a workspace. Returns
/// `None` when the user cancels. The blocking dialog and traversal run off the
/// main thread.
#[tauri::command]
pub async fn pick_workspace<R: Runtime>(app: AppHandle<R>) -> Result<Option<OpenedWorkspace>, CommandError> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(picked) = app.dialog().file().blocking_pick_folder() else {
            return Ok(None);
        };
        let path = picked
            .into_path()
            .map_err(|_| CommandError::new("io", "The selected folder path is not valid."))?;
        let canonical =
            std::fs::canonicalize(&path).map_err(|err| CommandError::from(PromptFsError::Io(err)))?;
        let canonical_str = path_to_string(&canonical)?;
        let label = canonical
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or(DEFAULT_LABEL)
            .to_string();

        // Read first, so a rejected or unreadable folder is never added to recents.
        let files = read_workspace_prompts(&canonical)?;

        let state = app.state::<AppState>();
        let _guard = state.registry_lock.lock().unwrap();
        let file = registry_file()?;
        let mut registry = load_registry(&file)?;
        let id = upsert_workspace(&mut registry, &canonical_str, &label, Some(now_seconds()));
        save_registry(&file, &registry)?;

        Ok(Some(OpenedWorkspace { workspace_id: id, label, files }))
    })
    .await
    .map_err(|_| CommandError::new("panic", "Opening the folder stopped unexpectedly."))?
}

/// Open a workspace already in the registry, addressed by its opaque id. The
/// registered target is re-verified on every open, and the prompts are read
/// before `last_opened` is updated, so a moved or unreadable folder is refused
/// and does not appear freshly opened. The registry lock is released before the
/// traversal.
#[tauri::command]
pub async fn open_workspace<R: Runtime>(app: AppHandle<R>, id: String) -> Result<OpenedWorkspace, CommandError> {
    tauri::async_runtime::spawn_blocking(move || {
        let record = {
            let state = app.state::<AppState>();
            let _guard = state.registry_lock.lock().unwrap();
            let registry = load_registry(&registry_file()?)?;
            find_by_id(&registry, &id)
                .ok_or_else(|| CommandError::new("not_found", "That workspace is not in the recents list."))?
                .clone()
        };

        let current = std::fs::canonicalize(&record.path)
            .map_err(|err| CommandError::from(PromptFsError::Io(err)))?;
        if path_to_string(&current)? != record.path {
            return Err(CommandError::new("moved", "The workspace folder has moved or changed."));
        }

        let files = read_workspace_prompts(Path::new(&record.path))?;

        {
            let state = app.state::<AppState>();
            let _guard = state.registry_lock.lock().unwrap();
            let file = registry_file()?;
            let mut registry = load_registry(&file)?;
            // Update last opened in place, matching the original id. If the
            // workspace was removed meanwhile, do not recreate it; report it gone.
            match registry.workspaces.iter_mut().find(|workspace| workspace.id == record.id) {
                Some(existing) => {
                    existing.last_opened = Some(now_seconds());
                    save_registry(&file, &registry)?;
                }
                None => {
                    return Err(CommandError::new("not_found", "That workspace was removed."));
                }
            }
        }

        Ok(OpenedWorkspace { workspace_id: record.id, label: record.label, files })
    })
    .await
    .map_err(|_| CommandError::new("panic", "Opening the workspace stopped unexpectedly."))?
}

/// Forget a workspace by id and return the updated recents list.
#[tauri::command]
pub async fn remove_workspace<R: Runtime>(app: AppHandle<R>, id: String) -> Result<Vec<WorkspaceSummary>, CommandError> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let _guard = state.registry_lock.lock().unwrap();
        let file = registry_file()?;
        let mut registry = load_registry(&file)?;
        registry_remove(&mut registry, &id);
        save_registry(&file, &registry)?;
        Ok(registry.workspaces.iter().map(WorkspaceSummary::from).collect())
    })
    .await
    .map_err(|_| CommandError::new("panic", "Updating the workspace list stopped unexpectedly."))?
}

/// Resolve one global or folder prompt's absolute file path for the user to
/// copy. The frontend sends only the opaque workspace id and the relative path
/// the reader returned; the root is re-resolved and re-verified here, and the
/// file must still exist inside it without symlinks.
#[tauri::command]
pub async fn prompt_file_path<R: Runtime>(
    app: AppHandle<R>,
    reference: serde_json::Value,
) -> Result<String, CommandError> {
    let reference: PromptFileReference =
        serde_json::from_value(reference).map_err(|_| PromptFsError::InvalidPromptPath)?;
    let limits = ReadLimits::default();
    reference.validate(&limits)?;
    tauri::async_runtime::spawn_blocking(move || {
        let root = match reference.source {
            PromptFileSource::Global => resolve_global_dir()?,
            PromptFileSource::Folder => {
                let record = {
                    let state = app.state::<AppState>();
                    let _guard = state.registry_lock.lock().map_err(|_| {
                        CommandError::new("panic", "The workspace list stopped unexpectedly.")
                    })?;
                    let registry = load_registry(&registry_file()?)?;
                    let id = reference.workspace_id.as_deref().unwrap_or_default();
                    find_by_id(&registry, id)
                        .ok_or_else(|| {
                            CommandError::new("not_found", "That folder is no longer remembered.")
                        })?
                        .clone()
                };
                let current = std::fs::canonicalize(&record.path)
                    .map_err(|err| CommandError::from(PromptFsError::Io(err)))?;
                if path_to_string(&current)? != record.path {
                    return Err(CommandError::new("moved", "The workspace folder has moved or changed."));
                }
                Path::new(&record.path).join(".prompt-bank")
            }
        };
        let file = resolve_prompt_file(&root, &reference.relative_path, &limits)?;
        display_path(&file).ok_or_else(|| {
            CommandError::new("non_utf8_path", "The prompt file path contains unsupported characters.")
        })
    })
    .await
    .map_err(|_| CommandError::new("panic", "Resolving the prompt file stopped unexpectedly."))?
}

/// The workspace that was active when the app last closed, or `None` for the
/// Library. A remembered id whose workspace was removed reads as `None`.
#[tauri::command]
pub async fn read_active_workspace<R: Runtime>(app: AppHandle<R>) -> Result<Option<String>, CommandError> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let _guard = state
            .registry_lock
            .lock()
            .map_err(|_| CommandError::new("panic", "The workspace list stopped unexpectedly."))?;
        let registry = load_registry(&registry_file()?)?;
        Ok(active_workspace(&registry).map(str::to_string))
    })
    .await
    .map_err(|_| CommandError::new("panic", "Reading the active workspace stopped unexpectedly."))?
}

/// Remember the active workspace tab, or `None` for the Library, so the next
/// launch can restore it. The registry is written only when the value changes.
#[tauri::command]
pub async fn set_active_workspace<R: Runtime>(app: AppHandle<R>, id: Option<String>) -> Result<(), CommandError> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let _guard = state
            .registry_lock
            .lock()
            .map_err(|_| CommandError::new("panic", "The workspace list stopped unexpectedly."))?;
        let file = registry_file()?;
        let mut registry = load_registry(&file)?;
        let changed = registry_set_active(&mut registry, id.as_deref())
            .map_err(|_| CommandError::new("not_found", "That workspace is not in the recents list."))?;
        if changed {
            save_registry(&file, &registry)?;
        }
        Ok(())
    })
    .await
    .map_err(|_| CommandError::new("panic", "Saving the active workspace stopped unexpectedly."))?
}

/// Set the window title from Rust, so no window permission is exposed to the
/// frontend. The frontend passes the desired title (for example the active tab's
/// folder name).
#[tauri::command]
pub fn set_window_title<R: Runtime>(window: Window<R>, title: String) {
    let _ = window.set_title(&title);
}
