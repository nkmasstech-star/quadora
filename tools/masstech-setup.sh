#!/bin/bash
# Mass tech website: let GitHub (repo nkmasstech-star/quadora) deploy Hosting with no stored key, and let the Malabar
# repo publish its Firestore rules. Run once in Cloud Shell.
P=masstech-apps; REPO=nkmasstech-star/quadora
N=$(gcloud projects describe $P --format='value(projectNumber)')
SA=masstech-deploy@$P.iam.gserviceaccount.com
gcloud config set project $P
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com firebasehosting.googleapis.com firebase.googleapis.com cloudresourcemanager.googleapis.com serviceusage.googleapis.com
gcloud iam service-accounts describe $SA >/dev/null 2>&1 || gcloud iam service-accounts create masstech-deploy --display-name="Mass tech website deploy"
sleep 8
for R in roles/firebasehosting.admin roles/serviceusage.serviceUsageConsumer roles/firebase.viewer; do
  gcloud projects add-iam-policy-binding $P --member=serviceAccount:$SA --role=$R --condition=None -q >/dev/null && echo "role $R ok"
done
gcloud iam workload-identity-pools describe github --location=global >/dev/null 2>&1 || gcloud iam workload-identity-pools create github --location=global --display-name=GitHub
gcloud iam workload-identity-pools providers describe github --location=global --workload-identity-pool=github >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc github --location=global --workload-identity-pool=github \
    --issuer-uri=https://token.actions.githubusercontent.com \
    --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository \
    --attribute-condition="assertion.repository=='$REPO'"
gcloud iam service-accounts add-iam-policy-binding $SA --role=roles/iam.workloadIdentityUser \
  --member=principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github/attribute.repository/$REPO >/dev/null && echo "binding ok"
# Malabar: its existing push sender may also publish Firestore rules (admin panel rules)
gcloud projects add-iam-policy-binding malabar-results --member=serviceAccount:malabar-push@malabar-results.iam.gserviceaccount.com --role=roles/firebaserules.admin --condition=None -q >/dev/null && echo "malabar rules role ok"
gcloud services enable firebaserules.googleapis.com --project=malabar-results
echo "PROJECT_NUMBER=$N"
echo "=== MASSTECH SETUP FINISHED ==="
