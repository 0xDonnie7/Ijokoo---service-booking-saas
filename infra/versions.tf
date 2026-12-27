terraform {
  required_version = ">= 1.9"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 6.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }

  # State is kept in a file on your computer by default. It contains passwords,
  # so never commit it. To keep it in S3 instead, create a private bucket and
  # uncomment this:
  # backend "s3" {
  #   bucket       = "your-terraform-state-bucket"
  #   key          = "salon-booking.tfstate"
  #   region       = "eu-west-1"
  #   encrypt      = true
  #   use_lockfile = true
  # }
}

provider "aws" {
  region = var.region
  default_tags { tags = { Project = var.app_name } }
}
