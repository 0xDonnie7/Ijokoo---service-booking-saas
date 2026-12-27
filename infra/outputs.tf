output "app_url" {
  value = "https://${var.domain}"
}

output "paystack_webhook_url" {
  description = "Paste this into the Paystack Dashboard."
  value       = "https://${var.domain}/api/webhooks/paystack"
}

output "github_variables" {
  description = "Add these in GitHub: Settings, Secrets and variables, Actions, Variables."
  value = {
    APP_NAME            = var.app_name
    AWS_REGION          = var.region
    AWS_DEPLOY_ROLE_ARN = aws_iam_role.deploy.arn
  }
}
