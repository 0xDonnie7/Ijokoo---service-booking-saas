variable "app_name" {
  description = "Used to name everything. Lowercase letters, numbers and dashes."
  type        = string
  default     = "salon-booking"
}

variable "region" {
  type    = string
  default = "eu-west-1"
}

variable "domain" {
  description = "Address of the app, such as book.example.com."
  type        = string
}

variable "hosted_zone_name" {
  description = "Your Route 53 hosted zone, such as example.com."
  type        = string
}

variable "github_repo" {
  description = "The only repository allowed to deploy, as owner/name."
  type        = string
}

variable "alert_email" {
  description = "Gets budget and error alerts."
  type        = string
}

variable "monthly_budget_usd" {
  type    = number
  default = 80
}

variable "create_github_oidc_provider" {
  description = "Set to false if this AWS account already has the GitHub OIDC provider."
  type        = bool
  default     = true
}

variable "protect_database" {
  description = "Blocks accidental deletion and keeps a final snapshot. Set to false before destroying a practice setup."
  type        = bool
  default     = true
}
