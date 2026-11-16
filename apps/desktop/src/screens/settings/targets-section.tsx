import { AlertCircle, Check, Laptop, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAppConfig, useServices } from "../../shell/context";
import type { TargetCheckResult } from "../../shell/targets";

/**
 * Settings > Targets: the `linux` execution target (ADR 0013, M2.5). Detects the installed WSL
 * distros, picks the default one, overrides it per course, and runs the Settings > Health checks
 * for the target (WSL, distro, login shell, `timeout`, and GPU when a lesson requires it).
 * Windows only: on Linux the `linux` target is the host itself; macOS has no `linux` target.
 */
export function TargetsSection() {
  const { appConfig, targets, libraryController } = useServices();
  const { config } = useAppConfig();

  const [distros, setDistros] = useState<readonly string[] | null>(null);
  const [distroError, setDistroError] = useState<string | null>(null);
  const [courses, setCourses] = useState<readonly string[]>([]);
  const [checks, setChecks] = useState<readonly TargetCheckResult[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [withGpu, setWithGpu] = useState(false);

  const linux = config.targets.linux;
  const defaultDistro = linux.distro ?? "";
  const overrides = linux.courses ?? {};

  const reloadDistros = useCallback(() => {
    targets
      ?.listDistros()
      .then((found) => {
        setDistros(found);
        setDistroError(null);
      })
      .catch((error: unknown) => {
        setDistros([]);
        setDistroError(error instanceof Error ? error.message : String(error));
      });
  }, [targets]);

  useEffect(() => {
    reloadDistros();
    libraryController.library
      .listCourses()
      .then((listing) => {
        setCourses(listing.map((c) => c.folder));
      })
      .catch(() => {
        setCourses([]);
      });
  }, [reloadDistros, libraryController]);

  // A default that no longer exists (distro uninstalled) would silently break lessons.
  const missingDefault =
    distros !== null &&
    distros.length > 0 &&
    linux.distro !== undefined &&
    !distros.includes(linux.distro)
      ? `The configured distro "${linux.distro}" is not installed. Pick another one.`
      : null;
  const shownDistroError = distroError ?? missingDefault;

  const runChecks = useCallback(() => {
    setChecking(true);
    targets
      ?.check(defaultDistro === "" ? null : defaultDistro, withGpu)
      .then((results) => {
        setChecks(results);
      })
      .catch((error: unknown) => {
        setChecks([
          {
            id: "check",
            ok: false,
            detail: error instanceof Error ? error.message : String(error),
          },
        ]);
      })
      .finally(() => {
        setChecking(false);
      });
  }, [targets, defaultDistro, withGpu]);

  if (targets === undefined) {
    return null; // A test or shell without the linux-target service: nothing to configure here.
  }

  return (
    <div className="settings-section">
      <div className="settings-section-header">
        <h2 className="settings-section-title">
          <Laptop size={16} /> Execution Targets
        </h2>
        <p className="settings-section-desc">
          Lessons run on this computer (host) by default. Lessons that ask for the linux target run
          inside one WSL distro; pick the default here and, if you like, a different distro per
          course.
        </p>
      </div>

      <div className="settings-field-group">
        <div className="settings-field">
          <label htmlFor="linux-distro-select" className="settings-field-label">
            Default Linux distro (WSL)
          </label>
          <select
            id="linux-distro-select"
            aria-label="Default Linux distro"
            className="settings-select"
            value={defaultDistro}
            onChange={(e) => {
              appConfig
                .setLinuxDistro(e.target.value === "" ? undefined : e.target.value)
                .catch(() => undefined);
            }}
          >
            <option value="">None (linux lessons cannot run)</option>
            {(distros ?? []).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        {shownDistroError !== null ? (
          <p className="settings-section-desc" role="alert">
            <AlertCircle size={14} /> {shownDistroError}
          </p>
        ) : null}

        {courses.length > 0 && (distros?.length ?? 0) > 0 ? (
          <div className="settings-field">
            <span className="settings-field-label">Per-course distro overrides</span>
            {courses.map((course) => (
              <div key={course} className="settings-field">
                <label htmlFor={`distro-for-${course}`} className="settings-field-label">
                  {course}
                </label>
                <select
                  id={`distro-for-${course}`}
                  aria-label={`Distro for ${course}`}
                  className="settings-select"
                  value={overrides[course] ?? ""}
                  onChange={(e) => {
                    appConfig
                      .setCourseDistro(course, e.target.value === "" ? undefined : e.target.value)
                      .catch(() => undefined);
                  }}
                >
                  <option value="">Use the default</option>
                  {(distros ?? []).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        ) : null}

        <div className="settings-actions-row">
          <button
            type="button"
            className="settings-btn"
            data-testid="check-target-btn"
            disabled={checking}
            onClick={runChecks}
          >
            <RefreshCw size={14} /> {checking ? "Checking..." : "Check the target"}
          </button>
          <label>
            <input
              type="checkbox"
              aria-label="Also check the GPU on the target"
              checked={withGpu}
              onChange={(e) => {
                setWithGpu(e.target.checked);
              }}
            />{" "}
            GPU check (nvidia-smi)
          </label>
          {checks?.map((c) => (
            <span
              key={c.id}
              className={`settings-status-badge ${
                c.ok ? "settings-status-success" : "settings-status-error"
              }`}
              data-testid={`target-check-${c.id}`}
            >
              {c.ok ? <Check size={14} /> : <AlertCircle size={14} />}
              {c.detail}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
