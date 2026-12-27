#!/usr/bin/env bash
# Called by GitHub Actions. Needs APP (the Terraform app_name) and IMAGE.
set -euo pipefail

echo "Registering a new version with $IMAGE"
aws ecs describe-task-definition --task-definition "$APP" --query taskDefinition |
  jq --arg image "$IMAGE" '.containerDefinitions[0].image = $image
    | {family, taskRoleArn, executionRoleArn, networkMode, containerDefinitions,
       requiresCompatibilities, cpu, memory, runtimePlatform} | with_entries(select(.value != null))' \
  > task.json
TASK_DEF=$(aws ecs register-task-definition --cli-input-json file://task.json \
  --query taskDefinition.taskDefinitionArn --output text)

NETWORK=$(aws ecs describe-services --cluster "$APP" --services "$APP" \
  --query 'services[0].networkConfiguration' --output json)

echo "Running database migrations"
TASK=$(aws ecs run-task --cluster "$APP" --task-definition "$TASK_DEF" --launch-type FARGATE \
  --network-configuration "$NETWORK" \
  --overrides '{"containerOverrides":[{"name":"app","command":["node","scripts/migrate.mjs"]}]}' \
  --query 'tasks[0].taskArn' --output text)
aws ecs wait tasks-stopped --cluster "$APP" --tasks "$TASK"
CODE=$(aws ecs describe-tasks --cluster "$APP" --tasks "$TASK" \
  --query 'tasks[0].containers[0].exitCode' --output text)
if [ "$CODE" != "0" ]; then
  echo "Migration failed (exit code $CODE). The running version was not changed."
  echo "Read the log group /ecs/$APP in CloudWatch."
  exit 1
fi

echo "Releasing"
COUNT=$(aws ecs describe-services --cluster "$APP" --services "$APP" \
  --query 'services[0].desiredCount' --output text)
if [ "$COUNT" = "0" ]; then COUNT=1; fi # the first deployment starts the service
aws ecs update-service --cluster "$APP" --service "$APP" \
  --task-definition "$TASK_DEF" --desired-count "$COUNT" >/dev/null
aws ecs wait services-stable --cluster "$APP" --services "$APP"

LIVE=$(aws ecs describe-services --cluster "$APP" --services "$APP" \
  --query 'services[0].taskDefinition' --output text)
if [ "$LIVE" != "$TASK_DEF" ]; then
  echo "The new version failed its health checks, so ECS went back to the old one."
  exit 1
fi
echo "Live."
