#!/bin/sh
# Перед каждой публикацией: проверяет тесты и ставит новый номер версии.
# Номер считается по содержимому файлов, поэтому забыть его сменить нельзя.
set -e
cd "$(dirname "$0")/.."
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
for test in tests/*.test.js; do "$JSC" -m "$test"; done
for file in js/*.js; do grep -q "'$file'" sw.js || { echo "Файла $file нет в списке sw.js"; exit 1; }; done
version=$( (cat index.html manifest.webmanifest css/*.css js/*.js icons/*.png; sed '/^const VERSION/d' sw.js) | shasum | cut -c1-10)
sed -i '' "s/^const VERSION = '[^']*'/const VERSION = '$version'/" sw.js
echo "Версия $version готова"
