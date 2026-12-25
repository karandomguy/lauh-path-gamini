#!/bin/bash
# Puts the voice server on Google Cloud Run, in Mumbai. Run it in Google's Cloud Shell:
#   bash deploy.sh           sets it up, or updates it
#   bash deploy.sh new-key   the same, with another Sarvam key
# It sleeps while nobody plays, and there is never more than one of it.
set -euo pipefail
cd "$(dirname "$0")"

name=lauh-path-gamini
region=asia-south1
page="${PAGE:-https://karandomguy.github.io/lauh-path-gamini/}"
project="${PROJECT:-$(gcloud config get-value project 2>/dev/null)}"
[ -n "$project" ] && [ "$project" != "(unset)" ] || { echo "Pick a project first: gcloud config set project YOUR_PROJECT_ID"; exit 1; }
g() { gcloud --project "$project" --quiet "$@"; }
# New accounts and permissions take a moment to arrive everywhere at Google.
patiently() { for rest in 10 20 40 60; do "$@" && return; echo "Not ready yet. Trying again in $rest seconds."; sleep "$rest"; done; "$@"; }

echo "1/4  Switching on what we need in $project"
g services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com

secret="$name-sarvam-key"
if [ "${1:-}" = new-key ] || ! g secrets describe "$secret" >/dev/null 2>&1; then
  read -rsp "2/4  Paste your Sarvam API key and press Enter. You will not see it here: " key; echo
  key="$(printf %s "$key" | tr -d '[:space:]')"
  [ -n "$key" ] || { echo "That was empty. Run this again."; exit 1; }
  g secrets describe "$secret" >/dev/null 2>&1 || g secrets create "$secret" --replication-policy=automatic
  printf %s "$key" | g secrets versions add "$secret" --data-file=- >/dev/null
  unset key
else
  echo "2/4  Keeping the Sarvam key you gave before"
fi

echo "3/4  An account for the server that can read this one key and nothing else"
server="$name@$project.iam.gserviceaccount.com"
g iam service-accounts describe "$server" >/dev/null 2>&1 || g iam service-accounts create "$name" --display-name "Lauh Path Gamini voice server"
patiently g secrets add-iam-policy-binding "$secret" --member "serviceAccount:$server" --role roles/secretmanager.secretAccessor >/dev/null
builder="$(g projects describe "$project" --format 'value(projectNumber)')-compute@developer.gserviceaccount.com"
g iam service-accounts describe "$builder" >/dev/null 2>&1 || g services enable compute.googleapis.com # this creates it
patiently g projects add-iam-policy-binding "$project" --member "serviceAccount:$builder" --role roles/run.builder --condition None >/dev/null

echo "4/4  Building it and starting it. This takes a few minutes"
patiently g run deploy "$name" --source . --region "$region" \
  --service-account "$server" --set-secrets "SARVAM_API_KEY=$secret:latest" --set-env-vars "PAGE=$page" \
  --no-invoker-iam-check --min-instances 0 --max-instances 1 --concurrency 60 --cpu 1 --memory 512Mi --timeout 600

url="$(g run services describe "$name" --region "$region" --format 'value(status.url)')"
echo
echo "It answers: $(curl -sS --max-time 60 "$url/hello")"
echo "Your voice server: $url"
echo "Put that address in .github/workflows/page.yml, after VOICE_SERVER."
echo "To remove it: gcloud run services delete $name --region $region --project $project"
