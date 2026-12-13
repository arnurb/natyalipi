"""Optional live experiment tracking: Weights & Biases and TensorBoard.

Both are off by default and both are optional installs:

    pip install -e "rl[wandb]"          # Weights & Biases
    pip install -e "rl[tensorboard]"    # TensorBoard (event files are written with torch, from [train])
    pip install -e "rl[track]"          # both

Typical use in a training script:

    ap = argparse.ArgumentParser()
    add_tracking_args(ap)
    args = ap.parse_args()
    tracker = Tracker.from_args(args, name="volley-ppo-s0", group="volley", config={...})
    model = PPO("MlpPolicy", env)
    tracker.attach(model)                # every SB3 stat (losses, fps, ep_rew_mean) goes to both
    model.learn(1_000_000)
    tracker.log({"eval/return_mean": 3.2}, step=model.num_timesteps)
    tracker.finish()

Nothing here imports wandb, torch or stable-baselines3 until a backend is
actually turned on, so the package's core install stays gymnasium + numpy.

Credentials never go in the repository. W&B reads its API key from
`wandb login` (stored in ~/.netrc) or the WANDB_API_KEY environment variable.
See the "Experiment tracking" section of rl/README.md.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
from pathlib import Path
from typing import Any, Mapping

DEFAULT_PROJECT = "natyalipi-rl"
# In a repo checkout this is rl/runs/ (gitignored): TensorBoard event files go
# to rl/runs/tb/<run>/, W&B's local cache and offline runs to rl/runs/wandb/.
# When installed as a regular package, ./runs in the working directory.
_PKG_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DIR = _PKG_ROOT / "runs" if (_PKG_ROOT / "pyproject.toml").exists() else Path("runs")


def add_tracking_args(parser: argparse.ArgumentParser) -> argparse.ArgumentParser:
    """Add the shared --wandb / --tensorboard flags to a script's argument parser."""
    g = parser.add_argument_group("experiment tracking (optional, off by default)")
    g.add_argument("--wandb", action="store_true", help="stream metrics to Weights & Biases (needs rl[wandb] and `wandb login`)")
    g.add_argument("--wandb-project", default=os.environ.get("WANDB_PROJECT", DEFAULT_PROJECT),
                   help=f"W&B project (default: $WANDB_PROJECT or {DEFAULT_PROJECT})")
    g.add_argument("--wandb-entity", default=os.environ.get("WANDB_ENTITY"),
                   help="W&B user or team that owns the project (default: $WANDB_ENTITY or your default entity)")
    g.add_argument("--wandb-group", default=None, help="W&B group, e.g. one experiment across seeds (default: set by the script)")
    g.add_argument("--wandb-tags", default="", help="comma-separated W&B tags")
    g.add_argument("--wandb-offline", action="store_true", help="log to disk only; upload later with `wandb sync rl/runs/wandb/offline-run-*`")
    g.add_argument("--wandb-save-model", action="store_true", help="upload the trained model file as a W&B artifact")
    g.add_argument("--tensorboard", action="store_true", help="write TensorBoard event files (needs rl[tensorboard] and torch)")
    g.add_argument("--run-name", default=None, help="run name in both tools (default: set by the script)")
    g.add_argument("--track-dir", type=Path, default=DEFAULT_DIR, help=f"local folder for tracking files (default: {DEFAULT_DIR})")
    return parser


class Tracker:
    """One run's sinks. Every method is a no-op when no backend is on."""

    def __init__(
        self,
        *,
        wandb: bool = False,
        tensorboard: bool = False,
        name: str | None = None,
        group: str | None = None,
        config: Mapping[str, Any] | None = None,
        project: str = DEFAULT_PROJECT,
        entity: str | None = None,
        tags: list[str] | tuple[str, ...] = (),
        offline: bool = False,
        save_model: bool = False,
        job_type: str | None = None,
        directory: Path | str = DEFAULT_DIR,
    ):
        self.name = name
        self.save_model = save_model
        self.offline = offline
        self.directory = Path(directory)
        self.run = None  # wandb Run
        self.writer = None  # torch SummaryWriter
        self.tb_dir: Path | None = None
        config = _plain(dict(config or {}))

        if tensorboard:
            try:
                from torch.utils.tensorboard import SummaryWriter
            except ImportError as e:
                raise SystemExit(
                    "--tensorboard needs torch and tensorboard: pip install -e \"rl[train,tensorboard]\"") from e
            self.tb_dir = self.directory / "tb" / _safe(name or "run")
            self.writer = SummaryWriter(log_dir=str(self.tb_dir))
            # The run's settings, readable in TensorBoard's Text tab.
            self.writer.add_text("config", "```\n" + json.dumps(config, indent=2) + "\n```", 0)

        if wandb:
            try:
                import wandb as wb
            except ImportError as e:
                raise SystemExit("--wandb needs the wandb package: pip install -e \"rl[wandb]\"") from e
            self.directory.mkdir(parents=True, exist_ok=True)
            self.run = wb.init(
                project=project,
                entity=entity,
                name=name,
                group=group,
                tags=list(tags) or None,
                job_type=job_type,
                config=config,
                dir=str(self.directory),
                mode="offline" if offline else None,
            )

    @classmethod
    def from_args(cls, args: argparse.Namespace, *, name: str | None = None, group: str | None = None,
                  config: Mapping[str, Any] | None = None, job_type: str | None = None) -> "Tracker":
        """Build from add_tracking_args flags. Flags given on the command line win over the script's defaults."""
        return cls(
            wandb=args.wandb,
            tensorboard=args.tensorboard,
            name=args.run_name or name,
            group=args.wandb_group or group,
            config=config,
            project=args.wandb_project,
            entity=args.wandb_entity,
            tags=[t.strip() for t in args.wandb_tags.split(",") if t.strip()],
            offline=args.wandb_offline,
            save_model=args.wandb_save_model,
            job_type=job_type,
            directory=args.track_dir,
        )

    @property
    def enabled(self) -> bool:
        return self.run is not None or self.writer is not None

    @property
    def url(self) -> str | None:
        """The live W&B page for this run, when online."""
        if self.run is None or self.offline:
            return None
        return getattr(self.run, "url", None)

    def log(self, metrics: Mapping[str, Any], step: int) -> None:
        """Log numeric metrics at a step (e.g. environment timesteps). Non-numbers and NaN are skipped."""
        if not self.enabled:
            return
        clean = {k: float(v) for k, v in metrics.items() if _is_number(v)}
        if not clean:
            return
        if self.writer is not None:
            for k, v in clean.items():
                self.writer.add_scalar(k, v, step)
        if self.run is not None:
            self.run.log(clean, step=step)

    def summary(self, values: Mapping[str, Any]) -> None:
        """Final numbers for the run (W&B run summary; TensorBoard text)."""
        values = _plain(dict(values))
        if self.run is not None:
            self.run.summary.update(values)
        if self.writer is not None:
            self.writer.add_text("summary", "```\n" + json.dumps(values, indent=2) + "\n```", 0)

    def log_file(self, path: Path | str, *, kind: str = "model", name: str | None = None) -> None:
        """Upload a file (a model .zip, a replay .json) to W&B as a versioned artifact."""
        if self.run is None:
            return
        import wandb as wb

        path = Path(path)
        art = wb.Artifact(_safe(name or f"{self.name or 'run'}-{path.stem}"), type=kind)
        art.add_file(str(path))
        self.run.log_artifact(art)

    def save_model_file(self, path: Path | str) -> None:
        """log_file for the trained model, if --wandb-save-model was given."""
        if self.save_model:
            self.log_file(path, kind="model")

    def attach(self, model) -> None:
        """Send everything a Stable-Baselines3 model logs (train/*, rollout/*, time/*) to this tracker.

        Also lets callbacks write extra values with `self.logger.record(...)` and
        `self.logger.dump(self.num_timesteps)`, as SB3's own EvalCallback does.
        """
        if not self.enabled:
            return
        model.set_logger(_sb3_logger(self))

    def finish(self) -> None:
        if self.writer is not None:
            self.writer.flush()
            self.writer.close()
            self.writer = None
        if self.run is not None:
            self.run.finish()
            self.run = None

    def __enter__(self) -> "Tracker":
        return self

    def __exit__(self, *exc) -> None:
        self.finish()


def _sb3_logger(tracker: Tracker):
    """A Stable-Baselines3 Logger whose only output forwards each dump to the tracker."""
    from stable_baselines3.common.logger import KVWriter, Logger

    class TrackerWriter(KVWriter):  # SB3 only writes to KVWriter subclasses
        def write(self, key_values, key_excluded, step: int = 0) -> None:
            keep = {}
            for k, v in key_values.items():
                excluded = key_excluded.get(k) or ()
                if "tensorboard" in excluded or "wandb" in excluded:
                    continue
                keep[k] = v
            tracker.log(keep, step)

        def close(self) -> None:
            pass

    return Logger(folder=None, output_formats=[TrackerWriter()])


def _is_number(v: Any) -> bool:
    if isinstance(v, bool):
        return True
    try:
        f = float(v)
    except (TypeError, ValueError):
        return False
    return not math.isnan(f) and getattr(v, "ndim", 0) == 0


def _safe(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "-", s).strip("-") or "run"


def _plain(v: Any) -> Any:
    """Make a config JSON-safe (Paths, tuples, numpy scalars)."""
    if isinstance(v, Mapping):
        return {str(k): _plain(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_plain(x) for x in v]
    if isinstance(v, (str, int, float, bool)) or v is None:
        return v
    if hasattr(v, "item"):
        try:
            return v.item()
        except Exception:
            pass
    return str(v)
