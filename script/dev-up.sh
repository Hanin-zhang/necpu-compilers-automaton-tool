#!/usr/bin/env bash
# 一键启动自动机实验室本地开发环境（后端 Spring Boot + 前端 Vite）。
# 前后端日志实时输出在当前终端，按 Ctrl+C 同时停止前后端。
#
# 用法：
#   ./script/dev-up.sh
#   BACKEND_PORT=18087 FRONTEND_PORT=15173 ./script/dev-up.sh
#
# 环境变量：
#   BACKEND_PORT   后端端口，默认 8080
#   FRONTEND_PORT  前端端口，默认 5173

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

BACKEND_PORT="${BACKEND_PORT:-8080}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"

if [ -t 1 ]; then
  C_RESET=$'\033[0m'
  C_BOLD=$'\033[1m'
  C_DIM=$'\033[2m'
  C_BLUE=$'\033[34m'
  C_GREEN=$'\033[32m'
  C_RED=$'\033[31m'
else
  C_RESET='' C_BOLD='' C_DIM='' C_BLUE='' C_GREEN='' C_RED=''
fi

info() { printf '%s[dev-up]%s %s\n' "$C_BLUE" "$C_RESET" "$*"; }
ok()   { printf '%s[dev-up]%s %s\n' "$C_GREEN" "$C_RESET" "$*"; }
err()  { printf '%s[dev-up]%s %s\n' "$C_RED" "$C_RESET" "$*" >&2; }
die()  { err "$*"; exit 1; }

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "未找到命令 $1，请先安装后重试。"
}

port_pid() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -n 1 || true
}

# 递归收集进程及其所有后代进程（子进程在父进程之前输出）。
collect_tree() {
  local pid="$1" child
  for child in $(pgrep -P "$pid" 2>/dev/null || true); do
    collect_tree "$child"
  done
  printf '%s\n' "$pid"
}

# 给每行日志加上 [backend] / [frontend] 前缀，实时写到终端。
prefix_stream() {
  local tag="$1" color="$2" line
  while IFS= read -r line || [ -n "$line" ]; do
    printf '%s[%s]%s %s\n' "$color" "$tag" "$C_RESET" "$line"
  done
}

BACKEND_PID=""
FRONTEND_PID=""
CLEANED=0

cleanup() {
  [ "$CLEANED" -eq 1 ] && return
  CLEANED=1
  trap - EXIT INT TERM

  local pid p pids all_pids i alive
  all_pids=""
  for pair in "backend:$BACKEND_PID" "frontend:$FRONTEND_PID"; do
    pid="${pair#*:}"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      pids="$(collect_tree "$pid")"
      all_pids="${all_pids}${pids}"$'\n'
      while IFS= read -r p; do
        [ -n "$p" ] && kill "$p" 2>/dev/null || true
      done <<< "$pids"
    fi
  done

  if [ -n "$all_pids" ]; then
    printf '\n%s[dev-up]%s 正在停止前后端...\n' "$C_BLUE" "$C_RESET"
    i=0
    while [ $i -lt 20 ]; do
      alive=0
      while IFS= read -r p; do
        if [ -n "$p" ] && kill -0 "$p" 2>/dev/null; then alive=1; fi
      done <<< "$all_pids"
      [ "$alive" -eq 0 ] && break
      sleep 0.25
      i=$((i + 1))
    done
    if [ "$alive" -ne 0 ]; then
      while IFS= read -r p; do
        if [ -n "$p" ] && kill -0 "$p" 2>/dev/null; then kill -9 "$p" 2>/dev/null || true; fi
      done <<< "$all_pids"
    fi
    ok "已停止。"
  fi
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

start_backend() {
  info "启动后端（端口 ${BACKEND_PORT}）..."
  (
    cd "$ROOT_DIR/backend"
    exec mvn -B -ntp spring-boot:run "-Dspring-boot.run.arguments=--server.port=$BACKEND_PORT"
  ) > >(prefix_stream "backend" "$C_BLUE") 2>&1 &
  BACKEND_PID=$!
  disown "$BACKEND_PID" 2>/dev/null || true
}

start_frontend() {
  info "启动前端（端口 ${FRONTEND_PORT}）..."
  (
    cd "$ROOT_DIR/frontend"
    export API_TARGET="http://127.0.0.1:$BACKEND_PORT"
    exec npm run dev -- --port "$FRONTEND_PORT" --strictPort
  ) > >(prefix_stream "frontend" "$C_GREEN") 2>&1 &
  FRONTEND_PID=$!
  disown "$FRONTEND_PID" 2>/dev/null || true
}

wait_for_url() {
  local url="$1" timeout="$2" label="$3" pid="$4"
  local start=$SECONDS
  while [ $((SECONDS - start)) -lt "$timeout" ]; do
    if ! kill -0 "$pid" 2>/dev/null; then
      err "${label}进程已退出，启动失败。"
      return 1
    fi
    if curl -s -o /dev/null --max-time 2 "$url" 2>/dev/null; then
      return 0
    fi
    sleep 0.5
  done
  err "${label}在 ${timeout}s 内未就绪（$url）。"
  return 1
}

main() {
  require_cmd java
  require_cmd mvn
  require_cmd node
  require_cmd npm
  require_cmd curl

  local holder
  holder="$(port_pid "$BACKEND_PORT")"
  [ -n "$holder" ] && die "后端端口 ${BACKEND_PORT} 已被进程 ${holder} 占用，可用 BACKEND_PORT=其他端口 重试。"
  holder="$(port_pid "$FRONTEND_PORT")"
  [ -n "$holder" ] && die "前端端口 ${FRONTEND_PORT} 已被进程 ${holder} 占用，可用 FRONTEND_PORT=其他端口 重试。"

  if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
    info "未找到 frontend/node_modules，先安装依赖（npm ci）..."
    ( cd "$ROOT_DIR/frontend" && npm ci ) || die "npm ci 失败，请检查网络或 Node.js 版本。"
  fi

  printf '%s自动机实验室本地开发%s（日志实时输出，Ctrl+C 停止前后端）\n\n' "$C_BOLD" "$C_RESET"

  start_backend
  start_frontend

  if ! wait_for_url "http://127.0.0.1:$BACKEND_PORT/api/automata/validate" 180 "后端" "$BACKEND_PID"; then
    exit 1
  fi
  if ! wait_for_url "http://localhost:$FRONTEND_PORT/" 90 "前端" "$FRONTEND_PID"; then
    exit 1
  fi

  printf '\n'
  ok "启动完成"
  printf '  前端页面  %shttp://localhost:%s%s\n' "$C_GREEN" "$FRONTEND_PORT" "$C_RESET"
  printf '  后端接口  http://127.0.0.1:%s（/api 由前端代理）\n' "$BACKEND_PORT"
  printf '  %s按 Ctrl+C 同时停止前后端%s\n\n' "$C_DIM" "$C_RESET"

  # 保持前台运行；任一服务退出则整体退出并清理另一个。
  while true; do
    if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
      err "后端进程已退出。"
      exit 1
    fi
    if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
      err "前端进程已退出。"
      exit 1
    fi
    sleep 1
  done
}

main "$@"
