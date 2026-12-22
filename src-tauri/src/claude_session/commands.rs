use std::sync::Arc;
use tauri::State;

use super::manager::SessionManager;
use super::orchestrator::{run_full_session, SessionConfig};
use super::process::kill_process;
use super::types::SessionInfo;
use crate::git_ops::cleanup::cleanup_session;

pub struct AppState {
    pub session_manager: Arc<SessionManager>,
}

#[tauri::command]
pub async fn spawn_claude_session(
    state: State<'_, AppState>,
    git_directory: String,
    instructions: String,
    additional_instructions: Option<String>,
    instructions_file_content: Option<String>,
    base_branch: Option<String>,
) -> Result<String, String> {
    let session_id = uuid::Uuid::new_v4().to_string();
    let base_branch = base_branch.unwrap_or_else(|| "main".to_string());

    state
        .session_manager
        .create_session(session_id.clone(), git_directory.clone(), instructions.clone())
        .map_err(|e| e.to_string())?;

    let session_manager = state.session_manager.clone();
    let thread_session_id = session_id.clone();

    std::thread::spawn(move || {
        let config = SessionConfig {
            session_id: thread_session_id.clone(),
            git_directory,
            user_instructions: instructions,
            additional_instructions,
            instructions_file_content,
            base_branch,
        };

        let on_claude_started = |pid| {
            let _ = session_manager.set_working(&thread_session_id, pid);
            let cancelled = session_manager
                .get_process_id(&thread_session_id)
                .map(|stored| stored.is_none())
                .unwrap_or(true);
            if cancelled {
                let _ = kill_process(pid);
            }
        };

        match run_full_session(config, on_claude_started) {
            Ok(pr_url) => {
                let _ = session_manager.set_completed(&thread_session_id, pr_url);
            }
            Err(e) => {
                let _ = session_manager.set_error(&thread_session_id, e.to_string());
                let _ = cleanup_session(&thread_session_id);
            }
        }
    });

    Ok(session_id)
}

#[tauri::command]
pub fn get_session_status(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<SessionInfo, String> {
    state
        .session_manager
        .get_session_info(&session_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cancel_session(state: State<'_, AppState>, session_id: String) -> Result<(), String> {
    let process_id = state
        .session_manager
        .get_process_id(&session_id)
        .map_err(|e| e.to_string())?;

    state
        .session_manager
        .set_error(&session_id, "Session cancelled by user".to_string())
        .map_err(|e| e.to_string())?;

    if let Some(pid) = process_id {
        kill_process(pid).map_err(|e| e.to_string())?;
    }

    cleanup_session(&session_id).map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub fn list_claude_sessions(state: State<'_, AppState>) -> Result<Vec<SessionInfo>, String> {
    state
        .session_manager
        .list_sessions()
        .map_err(|e| e.to_string())
}
