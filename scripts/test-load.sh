#!/bin/sh
# Load test in throw-away containers: a test copy of the app on an empty MongoDB, the same way as
# scripts/test-engine.sh. The real database and the running app are never touched.
#   sh scripts/test-load.sh            → 100, 1000 and 5000 customers
#   sh scripts/test-load.sh 2000       → only 2000
set -eu
cd "$(dirname "$0")/.."
ROOT=$(pwd)
ID="fblf-load-$$"
IMAGE="$ID-image"
LEVELS=${1:-"100 1000 5000"}
WEB=${WEB:-3}    # web processes (WEB=0: one process does everything, as before)
CPUS=${CPUS:-4}  # CPU cores the app may use
echo "== app: $WEB web processes, $CPUS CPUs"
cleanup() {
  docker rm -f "$ID-mongo" "$ID-app" >/dev/null 2>&1 || true
  docker network rm "$ID" >/dev/null 2>&1 || true
  docker image rm "$IMAGE" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

echo "== building the app image"
docker build -q -t "$IMAGE" . >/dev/null
docker network create "$ID" >/dev/null
docker run -d --name "$ID-mongo" --network "$ID" mongo:7 >/dev/null
MONGO="mongodb://$ID-mongo:27017"
until docker exec "$ID-mongo" mongosh --quiet --eval 'db.runCommand({ ping: 1 }).ok' >/dev/null 2>&1; do sleep 1; done

FAILED=0
for N in $LEVELS; do
  docker rm -f "$ID-app" >/dev/null 2>&1 || true
  DB="load_test_$N"
  docker exec "$ID-mongo" mongosh --quiet "$DB" --eval 'db.dropDatabase()' >/dev/null
  # the same shape as production (docker-compose.yml): WEB web processes + the engine, CPUS cores
  docker run -d --name "$ID-app" --network "$ID" --cpus "$CPUS" -e WEB_PROCESSES="$WEB" -e MONGODB_URI="$MONGO" -e DB_NAME="$DB" -e WORKER_KEY=load-test-key "$IMAGE" >/dev/null
  until docker exec "$ID-app" wget -qO- http://127.0.0.1:4000/api/health >/dev/null 2>&1; do sleep 1; done
  # the customers: a separate container, like real people on other computers
  docker run --rm --network "$ID" -e USERS="$N" -e DB_NAME="$DB" -e MONGODB_URI="$MONGO" -e BASE="http://$ID-app:4000" \
    -v "$ROOT/server/test/load.mjs:/app/server/load.mjs:ro" -w /app/server --entrypoint node "$IMAGE" load.mjs || FAILED=1
  docker logs "$ID-app" 2>&1 | grep -iE 'error' | grep -v 'Facebook' | head -5 || true
  docker logs "$ID-mongo" 2>&1 | grep -iE '"s":"(E|F)"|out of memory|too many open' | tail -3 || true
  docker exec "$ID-mongo" mongosh --quiet --eval 'const c=db.serverStatus().connections; print("      database connections now/most:", c.current, "/", c.totalCreated)' || true
done

[ "$FAILED" = 0 ] && echo "\nLOAD TEST PASSED" || { echo "\nLOAD TEST FAILED"; exit 1; }
