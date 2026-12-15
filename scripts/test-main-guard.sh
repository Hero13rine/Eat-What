#!/bin/sh
# 只操作临时仓库，不接触实际远端。
set -eu
root=$(git rev-parse --show-toplevel)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
git init -q --bare -b main "$tmp/remote"
git init -q -b main "$tmp/project"
cd "$tmp/project"
git config user.name test
git config user.email test@example.invalid
git remote add origin "$tmp/remote"
git commit -qm base --allow-empty
git push -q origin main
mkdir scripts
cp -R "$root/.githooks" .
cp "$root/scripts/main-guard.sh" scripts/
sh scripts/main-guard.sh install
sh scripts/main-guard.sh check
blocked(){
  if "$@" >"$tmp/out" 2>&1 || ! grep -q "Eat What:" "$tmp/out"; then
    cat "$tmp/out"; echo "预期拦截失败 $*"; exit 1
  fi
  echo "已拦截 $*"
}
blocked git commit --allow-empty -m forbidden
git switch -qc test/guard
git commit -qm change --allow-empty
git push -q origin HEAD
blocked git push origin HEAD:main
blocked git push --force origin HEAD:main
blocked git push origin :main
git switch -q main
blocked git merge --no-ff --no-edit test/guard
git merge --abort
sh scripts/main-guard.sh remove
test ! -e .git/hooks/pre-push
echo "OK"
