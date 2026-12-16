#!/bin/sh
# 从仓库根目录运行。副本放在 common dir，切回尚未包含这些文件的分支时仍生效。
set -eu
mode=${1:-check}
case "$mode" in install|check|remove) ;; *) echo "usage: $0 install|check|remove" >&2; exit 2;; esac
if git config --get core.hooksPath >/dev/null; then
  echo '检测到自定义 core.hooksPath，请先人工整合，未改动已有配置。' >&2
  exit 1
fi
dest=$(git rev-parse --git-common-dir)/hooks
for name in pre-commit pre-merge-commit pre-push; do
  src=.githooks/$name
  [ "$name" != pre-merge-commit ] || src=.githooks/pre-commit
  [ -f "$src" ] || { echo '请在仓库根目录运行。' >&2; exit 1; }
  target=$dest/$name
  if [ -L "$target" ] || { [ -e "$target" ] && ! cmp -s "$src" "$target"; }; then
    echo "已有其他版本的 $target，未改动任何钩子。" >&2
    exit 1
  fi
  if [ "$mode" = check ] && [ ! -x "$target" ]; then
    echo "$target 未启用" >&2; exit 1
  fi
done
for name in pre-commit pre-merge-commit pre-push; do
  src=.githooks/$name
  [ "$name" != pre-merge-commit ] || src=.githooks/pre-commit
  case "$mode" in
    install) mkdir -p "$dest"; install -m 755 "$src" "$dest/$name";;
    remove) rm -f "$dest/$name";;
  esac
done
echo "Eat What main guard ($mode) OK"
