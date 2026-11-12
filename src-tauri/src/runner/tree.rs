//! Killing a run's whole process tree (docs/spec/test-runner.md, step 5; decided in M2.2).
//!
//! - Windows: the child joins a **job object** created with `KILL_ON_JOB_CLOSE`. `kill` terminates
//!   the job, and dropping the `Tree` closes the handle, which also kills any grandchild that
//!   outlived a normally exited child. Chosen over `taskkill /T /F` because that cannot find
//!   children once their parent is gone and races with processes still starting. One small gap
//!   remains: a grandchild spawned in the instant before the child is assigned to the job.
//!   Every child is created with `CREATE_NO_WINDOW`, so no console window ever appears.
//! - Unix: the child leads its own process group (`process_group(0)`); `kill` sends `SIGKILL` to
//!   the group.

use std::process::{Child, Command};

#[cfg(windows)]
mod job {
    use std::os::windows::io::AsRawHandle;
    use std::process::Child;

    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
        SetInformationJobObject, TerminateJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };

    pub struct Job(HANDLE);

    // The handle is only used from the thread that owns the run.
    unsafe impl Send for Job {}

    impl Job {
        pub fn adopt(child: &Child) -> Option<Job> {
            // SAFETY: plain Win32 calls with valid arguments; the handle is closed in `Drop`.
            unsafe {
                let handle = CreateJobObjectW(std::ptr::null(), std::ptr::null());
                if handle.is_null() {
                    return None;
                }
                let job = Job(handle);
                let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
                info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
                let set = SetInformationJobObject(
                    job.0,
                    JobObjectExtendedLimitInformation,
                    std::ptr::addr_of!(info).cast(),
                    std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
                );
                let assigned = AssignProcessToJobObject(job.0, child.as_raw_handle() as HANDLE);
                (set != 0 && assigned != 0).then_some(job)
            }
        }

        pub fn terminate(&self) {
            // SAFETY: `self.0` is a live job handle.
            unsafe {
                TerminateJobObject(self.0, 1);
            }
        }
    }

    impl Drop for Job {
        fn drop(&mut self) {
            // SAFETY: closing the handle we created; KILL_ON_JOB_CLOSE ends any survivors.
            unsafe {
                CloseHandle(self.0);
            }
        }
    }
}

/// Handle on a started run's process tree.
pub struct Tree {
    #[cfg(windows)]
    job: Option<job::Job>,
    #[cfg(unix)]
    pgid: i32,
    #[cfg(windows)]
    pid: u32,
}

/// Configures the command so its tree can be killed and, on Windows, so no console window appears.
pub fn prepare(command: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }
    #[cfg(not(any(windows, unix)))]
    let _ = command;
}

impl Tree {
    pub fn attach(child: &Child) -> Tree {
        #[cfg(windows)]
        {
            Tree {
                job: job::Job::adopt(child),
                pid: child.id(),
            }
        }
        #[cfg(unix)]
        {
            Tree {
                pgid: child.id() as i32,
            }
        }
    }

    /// Kills the child and everything it started. Safe to call more than once. On Unix, after the
    /// child was reaped, the group id could in theory have been recycled; the window is a few
    /// microseconds and the alternative is leaving stragglers running, so we accept it.
    pub fn kill(&self) {
        #[cfg(windows)]
        {
            match &self.job {
                Some(job) => job.terminate(),
                // Job creation failed (rare): fall back to `taskkill`, still without a window.
                None => {
                    use std::os::windows::process::CommandExt;
                    let _ = Command::new("taskkill")
                        .args(["/PID", &self.pid.to_string(), "/T", "/F"])
                        .creation_flags(0x0800_0000)
                        .output();
                }
            }
        }
        #[cfg(unix)]
        {
            // SAFETY: `killpg` with a group id we created; an error (group already gone) is fine.
            unsafe {
                libc::killpg(self.pgid, libc::SIGKILL);
            }
        }
    }
}
