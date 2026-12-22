use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SessionStatus {
    Initializing,
    Working,
    Completed,
    Error,
}

impl SessionStatus {
    pub fn is_finished(self) -> bool {
        matches!(self, SessionStatus::Completed | SessionStatus::Error)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionInfo {
    pub id: String,
    pub status: SessionStatus,
    pub pr_url: Option<String>,
    pub error_message: Option<String>,
    pub git_directory: String,
    pub instructions: String,
    pub created_at: u64,
}

#[derive(Debug)]
pub struct Session {
    pub info: SessionInfo,
    pub process_id: Option<u32>,
}

impl Session {
    pub fn new(id: String, git_directory: String, instructions: String) -> Self {
        let created_at = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);

        Self {
            info: SessionInfo {
                id,
                status: SessionStatus::Initializing,
                pr_url: None,
                error_message: None,
                git_directory,
                instructions,
                created_at,
            },
            process_id: None,
        }
    }

    pub fn set_working(&mut self, process_id: u32) {
        if self.info.status.is_finished() {
            return;
        }
        self.info.status = SessionStatus::Working;
        self.process_id = Some(process_id);
    }

    pub fn set_completed(&mut self, pr_url: String) {
        if self.info.status.is_finished() {
            return;
        }
        self.info.status = SessionStatus::Completed;
        self.info.pr_url = Some(pr_url);
        self.process_id = None;
    }

    pub fn set_error(&mut self, message: String) {
        if self.info.status.is_finished() {
            return;
        }
        self.info.status = SessionStatus::Error;
        self.info.error_message = Some(message);
        self.process_id = None;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn session() -> Session {
        Session::new(
            "test-id".to_string(),
            "/path/to/repo".to_string(),
            "Add feature X".to_string(),
        )
    }

    #[test]
    fn test_session_new() {
        let session = session();

        assert_eq!(session.info.id, "test-id");
        assert_eq!(session.info.status, SessionStatus::Initializing);
        assert!(session.info.pr_url.is_none());
        assert!(session.info.error_message.is_none());
        assert!(session.process_id.is_none());
    }

    #[test]
    fn test_session_set_working() {
        let mut session = session();
        session.set_working(12345);

        assert_eq!(session.info.status, SessionStatus::Working);
        assert_eq!(session.process_id, Some(12345));
    }

    #[test]
    fn test_session_set_completed() {
        let mut session = session();
        session.set_completed("https://github.com/owner/repo/pull/123".to_string());

        assert_eq!(session.info.status, SessionStatus::Completed);
        assert_eq!(
            session.info.pr_url,
            Some("https://github.com/owner/repo/pull/123".to_string())
        );
    }

    #[test]
    fn test_session_set_error() {
        let mut session = session();
        session.set_error("Something went wrong".to_string());

        assert_eq!(session.info.status, SessionStatus::Error);
        assert_eq!(
            session.info.error_message,
            Some("Something went wrong".to_string())
        );
    }

    #[test]
    fn test_finished_session_cannot_return_to_working() {
        let mut session = session();
        session.set_error("failed fast".to_string());
        session.set_working(42);

        assert_eq!(session.info.status, SessionStatus::Error);
        assert!(session.process_id.is_none());
    }

    #[test]
    fn test_first_terminal_status_wins() {
        let mut session = session();
        session.set_error("Session cancelled by user".to_string());
        session.set_error("process killed".to_string());
        session.set_completed("https://example.com/pr/1".to_string());

        assert_eq!(session.info.status, SessionStatus::Error);
        assert_eq!(
            session.info.error_message,
            Some("Session cancelled by user".to_string())
        );
        assert!(session.info.pr_url.is_none());
    }
}
