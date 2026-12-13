"""Export a trained SB3 PPO MlpPolicy to JSON so a web page can run it.

    python rl/benchmarks/export_policy.py rl/benchmarks/results/adaptive/focus/seed0.zip public/research/agents/focus.json

Writes the actor only (obs -> tanh MLP -> action logits) with 5 significant
digits; the page picks the arg-max action, as the greedy evaluations do.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import torch
from stable_baselines3 import PPO


def export(zip_path: Path, out: Path, meta: dict | None = None) -> None:
    model = PPO.load(zip_path, device="cpu")
    pol = model.policy
    layers = []
    linears = [m for m in pol.mlp_extractor.policy_net if isinstance(m, torch.nn.Linear)] + [pol.action_net]
    for lin in linears:
        layers.append({
            "w": [[float(f"{v:.5g}") for v in row] for row in lin.weight.detach().numpy().tolist()],
            "b": [float(f"{v:.5g}") for v in lin.bias.detach().numpy().tolist()],
        })
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"format": "natyalipi-mlp", "activation": "tanh", "layers": layers, "meta": meta or {"source": zip_path.name}}, separators=(",", ":")))
    print(f"wrote {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    export(Path(sys.argv[1]), Path(sys.argv[2]), json.loads(sys.argv[3]) if len(sys.argv) > 3 else None)
