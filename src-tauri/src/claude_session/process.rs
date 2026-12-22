use std::path::Path;
use std::process::{Command, Output, Stdio};

#[derive(Debug)]
pub enum ProcessError {
    SpawnFailed(String),
    Io(std::io::Error),
    ProcessFailed { exit_code: Option<i32>, stderr: String },
    InvalidProcessId,
}

impl std::fmt::Display for ProcessError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ProcessError::SpawnFailed(msg) => write!(f, "Failed to spawn Claude: {}", msg),
            ProcessError::Io(e) => write!(f, "IO error: {}", e),
            ProcessError::ProcessFailed { exit_code, stderr } => {
                write!(f, "Claude process failed (exit code: {:?}): {}", exit_code, stderr)
            }
            ProcessError::InvalidProcessId => write!(f, "Refusing to signal an invalid process id"),
        }
    }
}

impl From<std::io::Error> for ProcessError {
    fn from(e: std::io::Error) -> Self {
        ProcessError::Io(e)
    }
}

const ALLOWED_BASH_PATTERNS: &[&str] = &[
    "npm run test",
    "npm run test:*",
    "npm test",
    "cargo test",
    "go test",
    "pytest",
    "jest",
];

pub fn compose_instructions(
    user_instructions: &str,
    additional_instructions: Option<&str>,
    instructions_file_content: Option<&str>,
) -> String {
    let mut full_instructions = String::new();

    full_instructions.push_str(user_instructions);

    if let Some(additional) = additional_instructions {
        if !additional.trim().is_empty() {
            full_instructions.push_str("\n\n## Additional Instructions\n");
            full_instructions.push_str(additional);
        }
    }

    if let Some(file_content) = instructions_file_content {
        if !file_content.trim().is_empty() {
            full_instructions.push_str("\n\n## Instructions from File\n");
            full_instructions.push_str(file_content);
        }
    }

    full_instructions.push_str("\n\n## Important Guidelines\n");
    full_instructions.push_str("- Make the requested changes to the codebase\n");
    full_instructions.push_str("- Run tests to verify your changes work correctly\n");
    full_instructions.push_str("- Do NOT perform any git operations (no git add, commit, push, branch, etc.)\n");
    full_instructions.push_str("- When you have completed all changes and tests pass, simply stop working\n");

    full_instructions
}

pub fn build_claude_command(work_dir: &Path, instructions: &str) -> Command {
    let mut cmd = Command::new("claude");

    let bash_tools: Vec<String> = ALLOWED_BASH_PATTERNS
        .iter()
        .map(|pattern| format!("Bash({})", pattern))
        .collect();
    let allowed_tools = format!("Edit,Write,Read,{}", bash_tools.join(","));

    cmd.current_dir(work_dir)
        .arg("--print")
        .arg("--allowedTools")
        .arg(&allowed_tools)
        .arg("--")
        .arg(instructions)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    cmd
}

pub fn kill_process(process_id: u32) -> Result<(), ProcessError> {
    if process_id == 0 {
        return Err(ProcessError::InvalidProcessId);
    }

    #[cfg(unix)]
    Command::new("kill")
        .arg("-9")
        .arg(process_id.to_string())
        .output()?;

    #[cfg(windows)]
    Command::new("taskkill")
        .args(["/F", "/PID", &process_id.to_string()])
        .output()?;

    Ok(())
}

pub fn run_and_wait(mut cmd: Command, on_spawn: impl FnOnce(u32)) -> Result<Output, ProcessError> {
    let child = cmd
        .spawn()
        .map_err(|e| ProcessError::SpawnFailed(e.to_string()))?;
    on_spawn(child.id());

    let output = child.wait_with_output()?;
    if !output.status.success() {
        return Err(ProcessError::ProcessFailed {
            exit_code: output.status.code(),
            stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
        });
    }

    Ok(output)
}

pub fn run_claude_and_wait(
    work_dir: &Path,
    instructions: &str,
    on_spawn: impl FnOnce(u32),
) -> Result<Output, ProcessError> {
    run_and_wait(build_claude_command(work_dir, instructions), on_spawn)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_compose_instructions_basic() {
        let instructions = compose_instructions("Add dark mode", None, None);

        assert!(instructions.contains("Add dark mode"));
        assert!(instructions.contains("Do NOT perform any git operations"));
    }

    #[test]
    fn test_compose_instructions_with_additional() {
        let instructions = compose_instructions(
            "Add dark mode",
            Some("Use CSS variables for theming"),
            None,
        );

        assert!(instructions.contains("Add dark mode"));
        assert!(instructions.contains("Use CSS variables for theming"));
        assert!(instructions.contains("Additional Instructions"));
    }

    #[test]
    fn test_compose_instructions_with_file_content() {
        let instructions = compose_instructions(
            "Add dark mode",
            None,
            Some("# Detailed Requirements\n- Support system preference"),
        );

        assert!(instructions.contains("Add dark mode"));
        assert!(instructions.contains("Detailed Requirements"));
        assert!(instructions.contains("Instructions from File"));
    }

    #[test]
    fn test_compose_instructions_full() {
        let instructions = compose_instructions(
            "Add dark mode",
            Some("Additional context here"),
            Some("File content here"),
        );

        assert!(instructions.contains("Add dark mode"));
        assert!(instructions.contains("Additional context here"));
        assert!(instructions.contains("File content here"));
    }

    #[test]
    fn test_build_claude_command() {
        let work_dir = std::path::PathBuf::from("/tmp/test");
        let cmd = build_claude_command(&work_dir, "Test instructions");

        let program = cmd.get_program();
        assert_eq!(program, "claude");

        let args: Vec<_> = cmd.get_args().collect();
        assert!(args.contains(&std::ffi::OsStr::new("--print")));
        assert!(args.contains(&std::ffi::OsStr::new("--allowedTools")));
        assert!(args.contains(&std::ffi::OsStr::new("--")));
        assert!(args.contains(&std::ffi::OsStr::new("Test instructions")));
    }

    #[test]
    fn test_allowed_bash_patterns() {
        assert!(ALLOWED_BASH_PATTERNS.contains(&"npm run test"));
        assert!(ALLOWED_BASH_PATTERNS.contains(&"cargo test"));
        assert!(!ALLOWED_BASH_PATTERNS.contains(&"rm -rf /"));
    }

    #[test]
    fn test_run_and_wait_success_reports_pid() {
        let mut cmd = Command::new("echo");
        cmd.arg("hello").stdout(Stdio::piped()).stderr(Stdio::piped());

        let mut pid = 0;
        let output = run_and_wait(cmd, |p| pid = p).unwrap();
        assert!(pid > 0);
        assert!(String::from_utf8_lossy(&output.stdout).contains("hello"));
    }

    #[test]
    fn test_run_and_wait_failure() {
        let mut cmd = Command::new("sh");
        cmd.arg("-c")
            .arg("echo oops >&2; exit 1")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        match run_and_wait(cmd, |_| {}) {
            Err(ProcessError::ProcessFailed { exit_code, stderr }) => {
                assert_eq!(exit_code, Some(1));
                assert!(stderr.contains("oops"));
            }
            other => panic!("expected ProcessFailed, got {:?}", other),
        }
    }

    #[test]
    fn test_run_and_wait_does_not_deadlock_on_large_stderr() {
        let mut cmd = Command::new("sh");
        cmd.arg("-c")
            .arg("head -c 200000 /dev/zero >&2; echo done")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let output = run_and_wait(cmd, |_| {}).unwrap();
        assert_eq!(output.stderr.len(), 200000);
    }

    #[test]
    fn test_kill_process_rejects_pid_zero() {
        assert!(matches!(kill_process(0), Err(ProcessError::InvalidProcessId)));
    }
}
