#!/usr/bin/env bash
set -euo pipefail

SHORT_SHA="${1:-}"
BUILD_DIR="${2:-}"
COMPOSE_FILE="/opt/exit-window/compose.yaml"
CONTAINER_NAME="exit-window"

if [[ ! "$SHORT_SHA" =~ ^[0-9a-f]{7,40}$ ]]; then
  echo "Invalid commit SHA: '$SHORT_SHA'" >&2
  exit 1
fi

if [[ -z "$BUILD_DIR" || ! -d "$BUILD_DIR" ]]; then
  echo "Invalid build directory: '$BUILD_DIR'" >&2
  exit 1
fi

cleanup() {
  rm -rf "$BUILD_DIR"
}
trap cleanup EXIT

NEW_IMAGE="exit-window:${SHORT_SHA}"
PREV_IMAGE="$(awk '/^[[:space:]]*image:[[:space:]]*/ {print $2; exit}' "$COMPOSE_FILE")"

echo "Building ${NEW_IMAGE} from ${BUILD_DIR}..."
docker build -t "$NEW_IMAGE" "$BUILD_DIR"

echo "Backing up ${COMPOSE_FILE} (previous image: ${PREV_IMAGE:-unknown})..."
sudo cp "$COMPOSE_FILE" "${COMPOSE_FILE}.prev"
sudo cp "$COMPOSE_FILE" "${COMPOSE_FILE}.bak.pre-${SHORT_SHA}-$(date -u +%Y%m%dT%H%M%SZ)"

sudo python3 - "$COMPOSE_FILE" "$NEW_IMAGE" <<'PY'
import re, sys
path, new_image = sys.argv[1], sys.argv[2]
content = open(path, "r", encoding="utf-8").read()
updated, count = re.subn(r'^([ \t]*image:[ \t]*).*$', rf'\g<1>{new_image}', content, count=1, flags=re.MULTILINE)
if count != 1:
    raise SystemExit(f"Expected 1 image: line in {path}, found {count}")
open(path, "w", encoding="utf-8").write(updated)
PY

rollback() {
  echo "Deployment failed; rolling back to ${PREV_IMAGE:-previous compose}..." >&2
  docker logs --tail 60 "$CONTAINER_NAME" >&2 || true
  sudo cp "${COMPOSE_FILE}.prev" "$COMPOSE_FILE"
  sudo docker compose -f "$COMPOSE_FILE" up -d
  exit 1
}

echo "Starting container with ${NEW_IMAGE}..."
sudo docker compose -f "$COMPOSE_FILE" up -d

echo "Waiting for ${CONTAINER_NAME} to become healthy..."
HEALTHY=0
for _ in $(seq 1 20); do
  STATUS="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$CONTAINER_NAME" 2>/dev/null || echo "missing")"
  if [[ "$STATUS" == "healthy" ]]; then
    HEALTHY=1
    break
  fi
  sleep 3
done

if [[ "$HEALTHY" != "1" ]]; then
  echo "Container did not become healthy (last status: ${STATUS:-unknown})" >&2
  rollback
fi

echo "Running local HTTP smoke check..."
if ! curl -fsS http://127.0.0.1:18190/ | grep -q "Exit Window"; then
  echo "Local HTTP smoke check failed" >&2
  rollback
fi

echo "Pruning older exit-window images (keeping newest 3 + active/previous)..."
mapfile -t OLD_TAGS < <(docker images exit-window --format '{{.Repository}}:{{.Tag}}' | grep -v '<none>' | tail -n +4)
for img in "${OLD_TAGS[@]}"; do
  if [[ "$img" != "$NEW_IMAGE" && "$img" != "$PREV_IMAGE" ]]; then
    docker rmi "$img" || true
  fi
done

echo "Deploy succeeded: ${NEW_IMAGE}"
