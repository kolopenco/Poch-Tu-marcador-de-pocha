#!/bin/sh
# Uso: sh tests/java/run.sh <carpeta de JSON-java>
set -e
cd "$(dirname "$0")"
OUT=$(mktemp -d); APP=../../android/app/src/main/java/com/kolopenco/poch
javac -nowarn -encoding UTF-8 -d "$OUT" $(find "$1/src/main/java" -name '*.java') $(find src -name '*.java') $APP/Model.java $APP/Engine.java $APP/Json.java $APP/Backup.java $APP/Cloud.java $APP/Store.java
node fuzz.js
java -cp "$OUT" com.kolopenco.poch.Fuzz /tmp/fuzz.json
java -Dstdout.encoding=UTF-8 -cp "$OUT" com.kolopenco.poch.Net 8792
java -cp "$OUT" com.kolopenco.poch.Conv 8792
