#!/usr/bin/env bash
# KuduLite runs this in the extracted zip before creating the Consumption
# package. Stage the CI-built files directly instead of using parallel rsync.
set -euo pipefail
cd "${DEPLOYMENT_SOURCE:?}"
target=${DEPLOYMENT_TARGET:?}
mkdir -p "$target"
cp -R host.json revision.txt requirements.txt scores timer topics .python_packages "$target/"
cmp revision.txt "$target/revision.txt"
test -f "$target/.python_packages/lib/site-packages/openai/__init__.py"
echo "Staged function code and prebuilt dependencies."
