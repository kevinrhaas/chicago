#!/bin/bash
# The second cloud for cloud play (the owner, 2026-11-29: "Start the AWS fallback now"). Run once in
# AWS CloudShell (the >_ button at the top of the AWS console, Ohio region), signed in as the
# account's owner. Safe to run again: each step checks what is already there.
#
#   curl -fsSL https://raw.githubusercontent.com/kevinrhaas/chicago/dev/chicago/4d/tools/stream/aws/setup-aws.sh \
#     | bash -s -- <starter's Google account id> <email for spending alerts>
#
# The Google account id is the stream-starter@chicago-stream account's numeric "unique id"
# (gcloud iam service-accounts describe stream-starter@chicago-stream.iam.gserviceaccount.com
#  --format 'value(uniqueId)'). It makes, in us-east-2 (Ohio):
#   chicago-stream-starter   a role the starter signs in to with that Google account's identity
#                            token: no AWS key exists anywhere. It may start g6.xlarge / g4dn.xlarge
#                            machines tagged app=chicago-stream, list them, and end them; nothing else
#   chicago-stream-machine   each machine's role: may write its own chicago:* step tags, nothing else
#   chicago-stream           a firewall (security group): HTTPS for the stream, HTTP for its certificate
#   a Spot service role      Amazon's own, needed once per account for Spot machines
#   chicago-stream-monthly   a $50 monthly budget that emails at 80 % and 100 % (the starter's own
#                            ledger, shared with Google's machines, is the hard cap at $90 a month)
# and prints the three values for tools/stream/setup.sh (AWS_ROLE, AWS_SG, AWS_REGION).
set -euo pipefail
GOOGLE_ID=${1:?the starter Google account unique id (a long number)}
EMAIL=${2:?an email address for the spending alerts}
[[ "$GOOGLE_ID" =~ ^[0-9]{15,25}$ ]] || { echo "that does not look like a Google account unique id: $GOOGLE_ID"; exit 1; }
REGION=${AWS_REGION:-us-east-2}
export AWS_DEFAULT_REGION=$REGION
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
echo "account $ACCOUNT, region $REGION"
T=$(mktemp -d)

echo "== the starter's role (signed in to through Google)"
cat > "$T/trust.json" <<JSON
{ "Version": "2012-10-17", "Statement": [ {
  "Effect": "Allow", "Principal": { "Federated": "accounts.google.com" }, "Action": "sts:AssumeRoleWithWebIdentity",
  "Condition": { "StringEquals": { "accounts.google.com:sub": "$GOOGLE_ID", "accounts.google.com:aud": ["$GOOGLE_ID", "chicago-stream-aws"] } } } ] }
JSON
if aws iam get-role --role-name chicago-stream-starter >/dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name chicago-stream-starter --policy-document "file://$T/trust.json"
else
  aws iam create-role --role-name chicago-stream-starter --assume-role-policy-document "file://$T/trust.json" \
    --description "Chicago 4D cloud play starter (Google Cloud Run), via web identity" >/dev/null
fi
cat > "$T/starter.json" <<JSON
{ "Version": "2012-10-17", "Statement": [
  { "Sid": "StartOnlyStreamMachines", "Effect": "Allow", "Action": "ec2:RunInstances", "Resource": "arn:aws:ec2:*:$ACCOUNT:instance/*",
    "Condition": { "StringEquals": { "aws:RequestTag/app": "chicago-stream", "ec2:InstanceType": ["g6.xlarge", "g4dn.xlarge"] } } },
  { "Sid": "WhatAMachineNeeds", "Effect": "Allow", "Action": "ec2:RunInstances", "Resource": [
      "arn:aws:ec2:*::image/*", "arn:aws:ec2:*:$ACCOUNT:image/*", "arn:aws:ec2:*:$ACCOUNT:subnet/*", "arn:aws:ec2:*:$ACCOUNT:security-group/*",
      "arn:aws:ec2:*:$ACCOUNT:volume/*", "arn:aws:ec2:*:$ACCOUNT:network-interface/*", "arn:aws:ec2:*:$ACCOUNT:spot-instances-request/*" ] },
  { "Sid": "TagAtStart", "Effect": "Allow", "Action": "ec2:CreateTags", "Resource": "*", "Condition": { "StringEquals": { "ec2:CreateAction": "RunInstances" } } },
  { "Sid": "EndOnlyStreamMachines", "Effect": "Allow", "Action": "ec2:TerminateInstances", "Resource": "arn:aws:ec2:*:$ACCOUNT:instance/*",
    "Condition": { "StringEquals": { "ec2:ResourceTag/app": "chicago-stream" } } },
  { "Sid": "Look", "Effect": "Allow", "Action": ["ec2:DescribeInstances", "ec2:DescribeImages", "ec2:DescribeSubnets"], "Resource": "*" },
  { "Sid": "HandTheMachineItsRole", "Effect": "Allow", "Action": "iam:PassRole", "Resource": "arn:aws:iam::$ACCOUNT:role/chicago-stream-machine" } ] }
JSON
aws iam put-role-policy --role-name chicago-stream-starter --policy-name chicago-stream-starter --policy-document "file://$T/starter.json"

echo "== each machine's role"
cat > "$T/ec2-trust.json" <<'JSON'
{ "Version": "2012-10-17", "Statement": [ { "Effect": "Allow", "Principal": { "Service": "ec2.amazonaws.com" }, "Action": "sts:AssumeRole" } ] }
JSON
aws iam get-role --role-name chicago-stream-machine >/dev/null 2>&1 \
  || aws iam create-role --role-name chicago-stream-machine --assume-role-policy-document "file://$T/ec2-trust.json" \
       --description "Chicago 4D cloud play machine: writes its own step tags" >/dev/null
cat > "$T/machine.json" <<JSON
{ "Version": "2012-10-17", "Statement": [ { "Effect": "Allow", "Action": "ec2:CreateTags", "Resource": "arn:aws:ec2:*:$ACCOUNT:instance/*",
  "Condition": { "StringEquals": { "ec2:ResourceTag/app": "chicago-stream" },
    "ForAllValues:StringEquals": { "aws:TagKeys": ["chicago:stage", "chicago:ready", "chicago:host"] } } } ] }
JSON
aws iam put-role-policy --role-name chicago-stream-machine --policy-name chicago-stream-machine --policy-document "file://$T/machine.json"
aws iam get-instance-profile --instance-profile-name chicago-stream-machine >/dev/null 2>&1 || {
  aws iam create-instance-profile --instance-profile-name chicago-stream-machine >/dev/null
  aws iam add-role-to-instance-profile --instance-profile-name chicago-stream-machine --role-name chicago-stream-machine
}

echo "== Spot service role"
aws iam create-service-linked-role --aws-service-name spot.amazonaws.com >/dev/null 2>&1 || true

echo "== firewall"
VPC=$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text)
[ "$VPC" != None ] || { echo "no default network in $REGION: make one with 'aws ec2 create-default-vpc' and run this again"; exit 1; }
SG=$(aws ec2 describe-security-groups --filters Name=group-name,Values=chicago-stream Name=vpc-id,Values="$VPC" --query 'SecurityGroups[0].GroupId' --output text)
if [ "$SG" = None ]; then
  SG=$(aws ec2 create-security-group --group-name chicago-stream --vpc-id "$VPC" \
    --description "Chicago 4D cloud play: the stream (443) and its certificate (80)" --query GroupId --output text)
  aws ec2 authorize-security-group-ingress --group-id "$SG" --ip-permissions \
    'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]' 'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]' >/dev/null
fi

echo "== spending alert"
if ! aws budgets describe-budget --account-id "$ACCOUNT" --budget-name chicago-stream-monthly >/dev/null 2>&1; then
  cat > "$T/budget.json" <<'JSON'
{ "BudgetName": "chicago-stream-monthly", "BudgetLimit": { "Amount": "50", "Unit": "USD" }, "TimeUnit": "MONTHLY", "BudgetType": "COST" }
JSON
  cat > "$T/alerts.json" <<JSON
[ { "Notification": { "NotificationType": "ACTUAL", "ComparisonOperator": "GREATER_THAN", "Threshold": 80, "ThresholdType": "PERCENTAGE" },
    "Subscribers": [ { "SubscriptionType": "EMAIL", "Address": "$EMAIL" } ] },
  { "Notification": { "NotificationType": "ACTUAL", "ComparisonOperator": "GREATER_THAN", "Threshold": 100, "ThresholdType": "PERCENTAGE" },
    "Subscribers": [ { "SubscriptionType": "EMAIL", "Address": "$EMAIL" } ] } ]
JSON
  aws budgets create-budget --account-id "$ACCOUNT" --budget "file://$T/budget.json" --notifications-with-subscribers "file://$T/alerts.json"
fi

echo "== GPU quota (Ohio)"
for code in L-DB2E81BA L-3819A6DF; do
  aws service-quotas get-service-quota --service-code ec2 --quota-code "$code" --query 'Quota.[QuotaName,Value]' --output text || true
done
echo "(a g6.xlarge needs 4 in both; request them in the Service Quotas console if they are 0)"

echo
echo "for tools/stream/setup.sh (Google side), run it with:"
echo "  AWS_ROLE=arn:aws:iam::$ACCOUNT:role/chicago-stream-starter AWS_SG=$SG AWS_REGION=$REGION bash chicago/4d/tools/stream/setup.sh"
echo "then build the AWS image here in CloudShell: bash build-ami.sh (tools/stream/aws/build-ami.sh)"
