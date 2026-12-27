resource "random_password" "db_admin" {
  length  = 32
  special = false
}

resource "random_password" "db_app" {
  length  = 32
  special = false
}

resource "random_password" "jobs" {
  length  = 48
  special = false
}

resource "aws_db_subnet_group" "main" {
  name       = var.app_name
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_instance" "main" {
  identifier     = var.app_name
  engine         = "postgres"
  engine_version = "17"
  instance_class = "db.t4g.micro"

  allocated_storage     = 20
  max_allocated_storage = 100
  storage_type          = "gp3"
  storage_encrypted     = true

  db_name  = "booking"
  username = "postgres"
  password = random_password.db_admin.result

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.db.id]
  publicly_accessible    = false

  # The AWS Free plan may limit how many days of backups you can keep.
  backup_retention_period   = 7
  deletion_protection       = var.protect_database
  skip_final_snapshot       = !var.protect_database
  final_snapshot_identifier = "${var.app_name}-final"
}

locals {
  db_address = "${aws_db_instance.main.address}:5432/booking?sslmode=verify-full"
}

resource "aws_secretsmanager_secret" "app" {
  name                    = "${var.app_name}/app"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "app" {
  secret_id = aws_secretsmanager_secret.app.id
  secret_string = jsonencode({
    DATABASE_URL       = "postgres://app_user:${random_password.db_app.result}@${local.db_address}"
    DATABASE_ADMIN_URL = "postgres://postgres:${random_password.db_admin.result}@${local.db_address}"
    JOBS_SECRET        = random_password.jobs.result
  })
}

# Terraform creates this with placeholders. You put the real keys in with the AWS
# Console, so they never appear in Terraform's state file.
resource "aws_secretsmanager_secret" "paystack" {
  name                    = "${var.app_name}/paystack"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "paystack" {
  secret_id = aws_secretsmanager_secret.paystack.id
  secret_string = jsonencode({
    PAYSTACK_SECRET_KEY     = "replace-me"
    PAYSTACK_WEBHOOK_SECRET = "replace-me"
  })
  lifecycle {
    ignore_changes = [secret_string]
  }
}
