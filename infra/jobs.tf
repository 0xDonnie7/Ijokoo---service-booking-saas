# Calls /api/jobs/run every 5 minutes to send reminders and free unpaid slots.
resource "aws_cloudwatch_event_connection" "jobs" {
  name               = "${var.app_name}-jobs"
  authorization_type = "API_KEY"
  auth_parameters {
    api_key {
      key   = "x-jobs-key"
      value = random_password.jobs.result
    }
  }
}

resource "aws_cloudwatch_event_api_destination" "jobs" {
  name                             = "${var.app_name}-jobs"
  invocation_endpoint              = "https://${var.domain}/api/jobs/run"
  http_method                      = "POST"
  invocation_rate_limit_per_second = 1
  connection_arn                   = aws_cloudwatch_event_connection.jobs.arn
}

resource "aws_cloudwatch_event_rule" "jobs" {
  name                = "${var.app_name}-jobs"
  schedule_expression = "rate(5 minutes)"
}

resource "aws_iam_role" "events" {
  name = "${var.app_name}-events"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "events.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy" "events" {
  name = "call-jobs"
  role = aws_iam_role.events.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "events:InvokeApiDestination"
      Resource = aws_cloudwatch_event_api_destination.jobs.arn
    }]
  })
}

resource "aws_cloudwatch_event_target" "jobs" {
  rule     = aws_cloudwatch_event_rule.jobs.name
  arn      = aws_cloudwatch_event_api_destination.jobs.arn
  role_arn = aws_iam_role.events.arn
}
