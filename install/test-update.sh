#!/bin/bash

# Tests for install/update.sh.
# Runs the real update.sh in mktemp -d directories with stub wget, docker
# and sleep executables first in PATH. No real docker or network is used.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
UPDATE_SH="$SCRIPT_DIR/update.sh"

export GIT_AUTHOR_NAME="Test"
export GIT_AUTHOR_EMAIL="test@example.com"
export GIT_COMMITTER_NAME="Test"
export GIT_COMMITTER_EMAIL="test@example.com"

FAILURES=0
RC=0
CASE_ROOT=""
INSTALL_DIR_TEST=""
STUB_BIN=""
DOCKER_LOG=""
WGET_SOURCE=""
WGET_FAIL_COMPOSE=""
WGET_EMPTY_COMPOSE=""

make_stubs() {
    local bin_dir="$1"
    mkdir -p "$bin_dir"

    cat > "$bin_dir/wget" <<'WGET_EOF'
#!/bin/bash
out=""
url=""
while [ $# -gt 0 ]; do
    case "$1" in
        -qO) out="$2"; shift 2 ;;
        -qO*) out="${1#-qO}"; shift ;;
        -O) out="$2"; shift 2 ;;
        -q) shift ;;
        *) url="$1"; shift ;;
    esac
done
case "$url" in
    *docker-compose.yml)
        if [ "${WGET_FAIL_COMPOSE:-}" = "1" ]; then
            exit 1
        fi
        if [ "${WGET_EMPTY_COMPOSE:-}" = "1" ]; then
            : > "$out"
            exit 0
        fi
        cp "$WGET_SOURCE" "$out"
        ;;
    *nginx/templates/default.conf.template)
        printf 'nginx template\n' > "$out"
        ;;
    *nginx/start.sh)
        printf '#!/bin/sh\n' > "$out"
        ;;
    *.env.example)
        printf 'ADMIN_USER=admin\n' > "$out"
        ;;
    *)
        printf 'stub content\n' > "$out"
        ;;
esac
exit 0
WGET_EOF

    cat > "$bin_dir/docker" <<'DOCKER_EOF'
#!/bin/bash
printf '%s\n' "$*" >> "${DOCKER_LOG:-/dev/null}"
if [ "${1:-}" = "inspect" ]; then
    echo "running"
fi
exit 0
DOCKER_EOF

    cat > "$bin_dir/sleep" <<'SLEEP_EOF'
#!/bin/sh
exit 0
SLEEP_EOF

    chmod +x "$bin_dir/wget" "$bin_dir/docker" "$bin_dir/sleep"
}

setup_stubs() {
    STUB_BIN="$CASE_ROOT/bin"
    DOCKER_LOG="$CASE_ROOT/docker.log"
    : > "$DOCKER_LOG"
    make_stubs "$STUB_BIN"
}

write_compose() {
    printf 'services:\n  dashboard:\n    image: example:%s\n' "$2" > "$1"
}

setup_standalone() {
    # $1 local marker, $2 baseline marker (may be empty), $3 new marker
    INSTALL_DIR_TEST="$CASE_ROOT/install"
    mkdir -p "$INSTALL_DIR_TEST"
    write_compose "$INSTALL_DIR_TEST/docker-compose.yml" "$1"
    cp "$INSTALL_DIR_TEST/docker-compose.yml" "$CASE_ROOT/original-compose"
    if [ -n "$2" ]; then
        write_compose "$INSTALL_DIR_TEST/.docker-compose.yml.dist" "$2"
        cp "$INSTALL_DIR_TEST/.docker-compose.yml.dist" "$CASE_ROOT/original-baseline"
    fi
    write_compose "$CASE_ROOT/new-compose" "$3"
    printf 'ADMIN_USER=admin\n' > "$INSTALL_DIR_TEST/.env"
    WGET_SOURCE="$CASE_ROOT/new-compose"
    WGET_FAIL_COMPOSE=""
    WGET_EMPTY_COMPOSE=""
}

run_update() {
    ( cd "$INSTALL_DIR_TEST" && PATH="$STUB_BIN:$PATH" DOCKER_LOG="$DOCKER_LOG" \
        WGET_SOURCE="$WGET_SOURCE" WGET_FAIL_COMPOSE="$WGET_FAIL_COMPOSE" \
        WGET_EMPTY_COMPOSE="$WGET_EMPTY_COMPOSE" \
        bash "$UPDATE_SH" > "$CASE_ROOT/update.log" 2>&1 )
    RC=$?
}

assert_docker_called() {
    [ -s "$DOCKER_LOG" ] || return 1
}

assert_docker_not_called() {
    [ ! -s "$DOCKER_LOG" ] || return 1
}

assert_no_temp() {
    [ -z "$(find "$INSTALL_DIR_TEST" -name '.docker-compose.yml.tmp.*' -print -quit 2>/dev/null)" ] || return 1
}

case_customised_no_baseline() {
    setup_stubs
    setup_standalone custom "" v2
    run_update
    [ "$RC" = 0 ] || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml" "$CASE_ROOT/original-compose" || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml.new" "$CASE_ROOT/new-compose" || return 1
    [ ! -e "$INSTALL_DIR_TEST/.docker-compose.yml.dist" ] || return 1
    grep -q 'diff docker-compose.yml docker-compose.yml.new' "$CASE_ROOT/update.log" || return 1
    assert_docker_called || return 1
    assert_no_temp || return 1
    return 0
}

case_customised_with_baseline() {
    setup_stubs
    setup_standalone custom v1 v2
    run_update
    [ "$RC" = 0 ] || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml" "$CASE_ROOT/original-compose" || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml.new" "$CASE_ROOT/new-compose" || return 1
    cmp -s "$INSTALL_DIR_TEST/.docker-compose.yml.dist" "$CASE_ROOT/original-baseline" || return 1
    grep -q 'diff docker-compose.yml docker-compose.yml.new' "$CASE_ROOT/update.log" || return 1
    assert_docker_called || return 1
    assert_no_temp || return 1
    return 0
}

case_unmodified_replaced() {
    setup_stubs
    setup_standalone v1 v1 v2
    write_compose "$INSTALL_DIR_TEST/docker-compose.yml.new" stale
    chmod 640 "$INSTALL_DIR_TEST/docker-compose.yml"
    run_update
    [ "$RC" = 0 ] || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml" "$CASE_ROOT/new-compose" || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml.bak" "$CASE_ROOT/original-compose" || return 1
    cmp -s "$INSTALL_DIR_TEST/.docker-compose.yml.dist" "$CASE_ROOT/new-compose" || return 1
    [ ! -e "$INSTALL_DIR_TEST/docker-compose.yml.new" ] || return 1
    [ "$(stat -c %a "$INSTALL_DIR_TEST/docker-compose.yml")" = "640" ] || return 1
    assert_docker_called || return 1
    assert_no_temp || return 1
    return 0
}

case_identical() {
    setup_stubs
    setup_standalone v2 v1 v2
    write_compose "$INSTALL_DIR_TEST/docker-compose.yml.new" stale
    run_update
    [ "$RC" = 0 ] || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml" "$CASE_ROOT/new-compose" || return 1
    cmp -s "$INSTALL_DIR_TEST/.docker-compose.yml.dist" "$CASE_ROOT/new-compose" || return 1
    [ ! -e "$INSTALL_DIR_TEST/docker-compose.yml.new" ] || return 1
    assert_docker_called || return 1
    assert_no_temp || return 1
    return 0
}

case_failed_download() {
    setup_stubs
    setup_standalone v1 v1 v2
    WGET_FAIL_COMPOSE=1
    run_update
    [ "$RC" != 0 ] || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml" "$CASE_ROOT/original-compose" || return 1
    assert_docker_not_called || return 1
    assert_no_temp || return 1
    return 0
}

case_empty_download() {
    setup_stubs
    setup_standalone v1 v1 v2
    WGET_EMPTY_COMPOSE=1
    run_update
    [ "$RC" != 0 ] || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml" "$CASE_ROOT/original-compose" || return 1
    assert_docker_not_called || return 1
    assert_no_temp || return 1
    return 0
}

case_no_temp_files_left() {
    setup_stubs
    setup_standalone v1 v1 v2
    run_update
    [ "$RC" = 0 ] || return 1
    assert_no_temp || return 1
    [ -z "$(find "$INSTALL_DIR_TEST" -name '*tmp*' -print -quit 2>/dev/null)" ] || return 1
    return 0
}

make_git_seed() {
    local seed="$CASE_ROOT/seed"
    SEED="$seed"
    INSTALL_DIR_TEST="$CASE_ROOT/install"
    mkdir -p "$seed"
    git init -q -b main "$seed"
    write_compose "$seed/docker-compose.yml" v1
    printf 'base\n' > "$seed/local.txt"
    git -C "$seed" add docker-compose.yml local.txt
    git -C "$seed" commit -qm initial
    git clone -q "$seed" "$INSTALL_DIR_TEST"
    printf 'ADMIN_USER=admin\n' > "$INSTALL_DIR_TEST/.env"
    write_compose "$CASE_ROOT/new-compose" v2
    WGET_SOURCE="$CASE_ROOT/new-compose"
    WGET_FAIL_COMPOSE=""
    WGET_EMPTY_COMPOSE=""
    setup_stubs
}

update_upstream() {
    write_compose "$SEED/docker-compose.yml" "$1"
    git -C "$SEED" add docker-compose.yml
    git -C "$SEED" commit -qm "upstream $1"
}

case_git_clean_merge() {
    make_git_seed
    printf 'local change\n' > "$INSTALL_DIR_TEST/local.txt"
    update_upstream v2
    run_update
    [ "$RC" = 0 ] || return 1
    grep -qx 'local change' "$INSTALL_DIR_TEST/local.txt" || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml" "$CASE_ROOT/new-compose" || return 1
    assert_docker_called || return 1
    return 0
}

case_git_conflict() {
    make_git_seed
    write_compose "$INSTALL_DIR_TEST/docker-compose.yml" v-local
    update_upstream v2
    run_update
    [ "$RC" != 0 ] || return 1
    assert_docker_not_called || return 1
    grep -q 'docker-compose.yml' "$CASE_ROOT/update.log" || return 1
    grep -q 'git stash' "$CASE_ROOT/update.log" || return 1
    [ -n "$(git -C "$INSTALL_DIR_TEST" stash list)" ] || return 1
    return 0
}

case_git_fetch_failure_keeps_local_change() {
    make_git_seed
    printf 'local change\n' > "$INSTALL_DIR_TEST/local.txt"
    mv "$SEED" "$CASE_ROOT/seed-moved"
    run_update
    [ "$RC" != 0 ] || return 1
    grep -qx 'local change' "$INSTALL_DIR_TEST/local.txt" || return 1
    [ -z "$(git -C "$INSTALL_DIR_TEST" stash list)" ] || return 1
    grep -q 'Failed to fetch' "$CASE_ROOT/update.log" || return 1
    assert_docker_not_called || return 1
    return 0
}

case_git_second_run_after_conflict() {
    make_git_seed
    write_compose "$INSTALL_DIR_TEST/docker-compose.yml" v-local
    update_upstream v2
    run_update
    [ "$RC" != 0 ] || return 1
    : > "$DOCKER_LOG"
    run_update
    [ "$RC" != 0 ] || return 1
    assert_docker_not_called || return 1
    grep -q 'docker-compose.yml' "$CASE_ROOT/update.log" || return 1
    grep -q 'earlier run' "$CASE_ROOT/update.log" || return 1
    return 0
}

case_git_pull_failure_restores_or_keeps_change() {
    make_git_seed
    write_compose "$INSTALL_DIR_TEST/docker-compose.yml" v-local
    git -C "$INSTALL_DIR_TEST" add docker-compose.yml
    git -C "$INSTALL_DIR_TEST" commit -qm "local v-local"
    printf 'local change\n' > "$INSTALL_DIR_TEST/local.txt"
    update_upstream v2
    run_update
    [ "$RC" != 0 ] || return 1
    assert_docker_not_called || return 1
    if grep -qx 'local change' "$INSTALL_DIR_TEST/local.txt"; then
        :
    elif [ -n "$(git -C "$INSTALL_DIR_TEST" stash list)" ]; then
        :
    else
        return 1
    fi
    grep -q 'Failed to pull' "$CASE_ROOT/update.log" || grep -q 'still in' "$CASE_ROOT/update.log" || return 1
    return 0
}

case_git_clean_tree_keeps_old_stash() {
    make_git_seed
    printf 'stashed change\n' > "$INSTALL_DIR_TEST/local.txt"
    git -C "$INSTALL_DIR_TEST" stash -q
    update_upstream v2
    run_update
    [ "$RC" = 0 ] || return 1
    [ -n "$(git -C "$INSTALL_DIR_TEST" stash list)" ] || return 1
    grep -qx 'base' "$INSTALL_DIR_TEST/local.txt" || return 1
    cmp -s "$INSTALL_DIR_TEST/docker-compose.yml" "$CASE_ROOT/new-compose" || return 1
    assert_docker_called || return 1
    return 0
}

run_case() {
    local name="$1"
    local fn="$2"
    CASE_ROOT="$(mktemp -d)"
    if "$fn"; then
        echo "ok - $name"
    else
        echo "FAIL - $name"
        FAILURES=$((FAILURES + 1))
    fi
    rm -rf "$CASE_ROOT"
}

run_case "customised without baseline kept, .new written" case_customised_no_baseline
run_case "customised with baseline kept" case_customised_with_baseline
run_case "unmodified replaced with .bak and baseline" case_unmodified_replaced
run_case "identical file keeps baseline updated" case_identical
run_case "failed download leaves file intact, no docker" case_failed_download
run_case "empty download leaves file intact, no docker" case_empty_download
run_case "no temp files left" case_no_temp_files_left
run_case "git local change merged cleanly" case_git_clean_merge
run_case "git conflict exits non-zero without docker" case_git_conflict
run_case "git fetch failure keeps local change, no stash" case_git_fetch_failure_keeps_local_change
run_case "git second run after conflict exits without docker" case_git_second_run_after_conflict
run_case "git pull failure restores or keeps change" case_git_pull_failure_restores_or_keeps_change
run_case "git clean tree does not pop older stash" case_git_clean_tree_keeps_old_stash

if [ "$FAILURES" -ne 0 ]; then
    exit 1
fi
exit 0
