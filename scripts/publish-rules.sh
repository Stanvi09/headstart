#!/bin/bash
# Publishes firestore.rules to the Firebase project using the Firebase Rules REST API.
# Run in Google Cloud Shell:  curl -sL https://raw.githubusercontent.com/Stanvi09/headstart/main/scripts/publish-rules.sh | bash
set -e
P=${1:-headstart-12b97}
REF=${2:-main}
API=https://firebaserules.googleapis.com/v1/projects/$P
curl -sfL https://raw.githubusercontent.com/Stanvi09/headstart/$REF/firestore.rules -o /tmp/r.rules
echo "Downloaded rules: $(wc -l < /tmp/r.rules) lines"
T=$(gcloud auth print-access-token)
H=(-H "Authorization: Bearer $T" -H "x-goog-user-project: $P" -H "Content-Type: application/json")
python3 -c "import json;print(json.dumps({'source':{'files':[{'name':'firestore.rules','content':open('/tmp/r.rules').read()}]}}))" > /tmp/body.json
curl -s -X POST "${H[@]}" "$API/rulesets" -d @/tmp/body.json > /tmp/rs.json
NAME=$(python3 -c "import json;d=json.load(open('/tmp/rs.json'));print(d.get('name',''))")
if [ -z "$NAME" ]; then echo "RULESET FAILED:"; cat /tmp/rs.json; exit 1; fi
echo "Ruleset created: $NAME"
REL="projects/$P/releases/cloud.firestore"
OUT=$(curl -s -X PATCH "${H[@]}" "$API/releases/cloud.firestore" -d "{\"release\":{\"name\":\"$REL\",\"rulesetName\":\"$NAME\"}}")
if echo "$OUT" | grep -q '"rulesetName"'; then echo "RULES PUBLISHED (updated release)"; exit 0; fi
OUT2=$(curl -s -X POST "${H[@]}" "$API/releases" -d "{\"name\":\"$REL\",\"rulesetName\":\"$NAME\"}")
if echo "$OUT2" | grep -q '"rulesetName"'; then echo "RULES PUBLISHED (new release)"; exit 0; fi
echo "RELEASE FAILED:"; echo "$OUT"; echo "$OUT2"; exit 1
