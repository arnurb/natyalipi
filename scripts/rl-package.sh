#!/usr/bin/env bash
# Build the natyalipi-rl sdist and wheel into rl/dist, then install the wheel in
# a fresh virtual environment and run the RL tests against that install.
# Needs Node, npm ci already run, and Python 3.10+. Used by CI and release-rl.yml.
set -euo pipefail
cd "$(dirname "$0")/.."

npm run rl:build --silent
rm -rf rl/dist
work="$(mktemp -d)"
trap 'rm -rf "$work" rl/build' EXIT

python3 -m venv "$work/tools"
"$work/tools/bin/pip" install --quiet build twine
"$work/tools/bin/python" -m build rl --outdir rl/dist
"$work/tools/bin/twine" check --strict rl/dist/*
# Without this file the package installs but cannot run a single game.
"$work/tools/bin/python" -m zipfile -l rl/dist/*.whl | grep natyalipi_rl/runner.mjs > /dev/null

python3 -m venv "$work/clean"
"$work/clean/bin/pip" install --quiet rl/dist/*.whl pytest
cp -r rl/tests "$work/tests"
cd "$work"
clean/bin/python -c "import natyalipi_rl; assert '$work/clean' in natyalipi_rl.__file__, natyalipi_rl.__file__"
clean/bin/python -m pytest tests -q
