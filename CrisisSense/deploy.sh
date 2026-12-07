#!/usr/bin/env bash
# Run from Cloud Shell in a billing-enabled project. This publishes the simulation.
set -euo pipefail
cd "$(dirname "$0")"
project="${1:?Usage: bash deploy.sh YOUR_PROJECT_ID [REGION]}"
region="${2:-asia-south1}"
command -v gcloud >/dev/null || { echo 'Open Google Cloud Shell and run this script there.' >&2; exit 1; }
node --test
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --project="$project"
gcloud run deploy crisissense --source=. --project="$project" --region="$region" \
  --allow-unauthenticated --update-secrets=GEMINI_API_KEY=crisissense-gemini:latest --min-instances=0 --max-instances=2 --memory=256Mi --cpu=1
url="$(gcloud run services describe crisissense --project="$project" --region="$region" --format='value(status.url)')"
curl --fail --silent --show-error --retry 3 "$url/healthz" | grep -qx ok
curl --fail --silent --show-error --retry 3 "$url/" | grep -q 'CrisisSense'
printf '\nVerified public Cloud Run URL: %s\n' "$url"
