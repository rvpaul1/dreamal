use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};

use super::types::{Session, SessionInfo};

#[derive(Debug)]
pub enum SessionError {
    NotFound(String),
    AlreadyExists(String),
    LockPoisoned,
}

impl std::fmt::Display for SessionError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SessionError::NotFound(id) => write!(f, "Session not found: {}", id),
            SessionError::AlreadyExists(id) => write!(f, "Session already exists: {}", id),
            SessionError::LockPoisoned => write!(f, "Failed to acquire session lock"),
        }
    }
}

#[derive(Clone, Default)]
pub struct SessionManager {
    sessions: Arc<Mutex<HashMap<String, Session>>>,
}

impl SessionManager {
    pub fn new() -> Self {
        Self::default()
    }

    fn lock(&self) -> Result<MutexGuard<'_, HashMap<String, Session>>, SessionError> {
        self.sessions.lock().map_err(|_| SessionError::LockPoisoned)
    }

    fn with_session<T>(
        &self,
        id: &str,
        f: impl FnOnce(&mut Session) -> T,
    ) -> Result<T, SessionError> {
        let mut sessions = self.lock()?;
        let session = sessions
            .get_mut(id)
            .ok_or_else(|| SessionError::NotFound(id.to_string()))?;
        Ok(f(session))
    }

    pub fn create_session(
        &self,
        id: String,
        git_directory: String,
        instructions: String,
    ) -> Result<SessionInfo, SessionError> {
        let mut sessions = self.lock()?;

        if sessions.contains_key(&id) {
            return Err(SessionError::AlreadyExists(id));
        }

        let session = Session::new(id.clone(), git_directory, instructions);
        let info = session.info.clone();
        sessions.insert(id, session);

        Ok(info)
    }

    pub fn get_session_info(&self, id: &str) -> Result<SessionInfo, SessionError> {
        self.with_session(id, |s| s.info.clone())
    }

    pub fn set_working(&self, id: &str, process_id: u32) -> Result<(), SessionError> {
        self.with_session(id, |s| s.set_working(process_id))
    }

    pub fn set_completed(&self, id: &str, pr_url: String) -> Result<(), SessionError> {
        self.with_session(id, |s| s.set_completed(pr_url))
    }

    pub fn set_error(&self, id: &str, message: String) -> Result<(), SessionError> {
        self.with_session(id, |s| s.set_error(message))
    }

    pub fn get_process_id(&self, id: &str) -> Result<Option<u32>, SessionError> {
        self.with_session(id, |s| s.process_id)
    }

    pub fn list_sessions(&self) -> Result<Vec<SessionInfo>, SessionError> {
        Ok(self.lock()?.values().map(|s| s.info.clone()).collect())
    }
}

#[cfg(test)]
mod tests {
    use super::super::types::SessionStatus;
    use super::*;

    fn manager_with(ids: &[&str]) -> SessionManager {
        let manager = SessionManager::new();
        for id in ids {
            manager
                .create_session(id.to_string(), "/path/to/repo".to_string(), "Add feature".to_string())
                .unwrap();
        }
        manager
    }

    #[test]
    fn test_create_session() {
        let manager = manager_with(&["test-1"]);
        let info = manager.get_session_info("test-1").unwrap();
        assert_eq!(info.id, "test-1");
        assert_eq!(info.status, SessionStatus::Initializing);
    }

    #[test]
    fn test_create_duplicate_session() {
        let manager = manager_with(&["test-1"]);
        let result = manager.create_session(
            "test-1".to_string(),
            "/path/to/repo".to_string(),
            "Add feature".to_string(),
        );
        assert!(result.is_err());
    }

    #[test]
    fn test_get_nonexistent_session() {
        let manager = SessionManager::new();
        assert!(manager.get_session_info("nonexistent").is_err());
    }

    #[test]
    fn test_set_working() {
        let manager = manager_with(&["test-1"]);
        manager.set_working("test-1", 12345).unwrap();

        let info = manager.get_session_info("test-1").unwrap();
        assert_eq!(info.status, SessionStatus::Working);
        assert_eq!(manager.get_process_id("test-1").unwrap(), Some(12345));
    }

    #[test]
    fn test_new_session_has_no_process_id() {
        let manager = manager_with(&["test-1"]);
        assert_eq!(manager.get_process_id("test-1").unwrap(), None);
    }

    #[test]
    fn test_set_completed() {
        let manager = manager_with(&["test-1"]);
        manager
            .set_completed("test-1", "https://github.com/owner/repo/pull/1".to_string())
            .unwrap();

        let info = manager.get_session_info("test-1").unwrap();
        assert_eq!(info.status, SessionStatus::Completed);
        assert_eq!(
            info.pr_url,
            Some("https://github.com/owner/repo/pull/1".to_string())
        );
    }

    #[test]
    fn test_set_error() {
        let manager = manager_with(&["test-1"]);
        manager
            .set_error("test-1", "Something failed".to_string())
            .unwrap();

        let info = manager.get_session_info("test-1").unwrap();
        assert_eq!(info.status, SessionStatus::Error);
        assert_eq!(info.error_message, Some("Something failed".to_string()));
    }

    #[test]
    fn test_list_sessions() {
        let manager = manager_with(&["test-1", "test-2"]);
        assert_eq!(manager.list_sessions().unwrap().len(), 2);
    }
}
