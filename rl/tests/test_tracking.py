"""Optional experiment tracking (natyalipi_rl.tracking).

The W&B and TensorBoard tests skip when those optional extras are not
installed. W&B runs in offline mode: nothing is uploaded and no account is needed.
"""

import argparse
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from natyalipi_rl.tracking import Tracker, add_tracking_args  # noqa: E402


def parse(*argv):
    return add_tracking_args(argparse.ArgumentParser()).parse_args(list(argv))


def test_off_by_default_and_a_no_op():
    args = parse()
    assert not args.wandb and not args.tensorboard
    t = Tracker.from_args(args, name="x", config={"a": 1})
    assert not t.enabled and t.url is None
    t.log({"loss": 1.0}, step=1)
    t.summary({"done": True})
    t.log_file(__file__)
    t.attach(object())  # never touches the model when off
    t.finish()


def test_flags_override_script_defaults(tmp_path):
    args = parse("--run-name", "mine", "--wandb-group", "g", "--wandb-tags", "a, b,,", "--track-dir", str(tmp_path))
    assert args.run_name == "mine" and args.wandb_group == "g" and args.track_dir == tmp_path
    t = Tracker.from_args(args, name="default", group="default")
    assert t.name == "mine"


def test_tensorboard_writes_event_files(tmp_path):
    pytest.importorskip("torch.utils.tensorboard")
    t = Tracker(tensorboard=True, name="volley/ppo seed0", config={"path": tmp_path, "n": (1, 2)}, directory=tmp_path)
    t.log({"eval/return_mean": 1.5, "skip_nan": float("nan"), "skip_text": "hi"}, step=10)
    t.finish()
    events = list((tmp_path / "tb" / "volley-ppo-seed0").glob("events.out.tfevents.*"))
    assert events

    from tensorboard.backend.event_processing.event_accumulator import EventAccumulator

    acc = EventAccumulator(str(events[0].parent))
    acc.Reload()
    assert acc.Tags()["scalars"] == ["eval/return_mean"]
    assert acc.Scalars("eval/return_mean")[0].value == 1.5


def test_wandb_offline_run(tmp_path, monkeypatch):
    pytest.importorskip("wandb")
    monkeypatch.delenv("WANDB_API_KEY", raising=False)
    monkeypatch.setenv("WANDB_SILENT", "true")
    model = tmp_path / "model.zip"
    model.write_bytes(b"weights")
    t = Tracker(wandb=True, offline=True, name="offline-test", config={"game": "volley"}, directory=tmp_path,
                save_model=True)
    assert t.enabled
    t.log({"eval/return_mean": 2.0}, step=5)
    t.summary({"final": 2.0})
    t.save_model_file(model)
    t.finish()
    runs = list((tmp_path / "wandb").glob("offline-run-*"))
    assert runs and list(runs[0].glob("*.wandb"))


def test_sb3_stats_reach_the_tracker(tmp_path):
    pytest.importorskip("stable_baselines3")
    pytest.importorskip("torch.utils.tensorboard")
    from stable_baselines3 import PPO

    from natyalipi_rl.vec_env import NatyalipiVecEnv

    env = NatyalipiVecEnv("volley", n_envs=2, seed=0)
    model = PPO("MlpPolicy", env, n_steps=32, batch_size=32, n_epochs=1, seed=0, device="cpu")
    t = Tracker(tensorboard=True, name="sb3", directory=tmp_path)
    t.attach(model)
    model.learn(128)
    t.finish()
    env.close()

    from tensorboard.backend.event_processing.event_accumulator import EventAccumulator

    acc = EventAccumulator(str(tmp_path / "tb" / "sb3"))
    acc.Reload()
    tags = set(acc.Tags()["scalars"])
    assert {"time/fps", "train/value_loss", "train/entropy_loss"} <= tags
