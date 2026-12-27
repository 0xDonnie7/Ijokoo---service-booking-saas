# Ijokoo

A multi-tenant booking app. Each salon gets its own booking page, team, calendar and
payments, and can only ever see its own data.

**Built with:** Next.js, TypeScript, PostgreSQL, Paystack, Amazon SES, Docker, Terraform, GitHub Actions.

## Part 1: Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer and [Docker Desktop](https://www.docker.com/products/docker-desktop/), open and running.

If you made a `booking-db` container earlier, remove it first, because both use port 5432.
This deletes whatever is in that container: `docker rm -f booking-db`

Open a terminal in this folder:

```bash
npm install
cp .env.example .env
npm run db:up
npm run db:migrate
npm run dev
```

In Windows Command Prompt, use `copy .env.example .env` for the second line.

Open http://localhost:3000 and try it:

1. Set up a salon and add a service.
2. Go to **Settings**, copy your booking link and open it in a private window.
3. Book a time. The practice checkout appears, so no Paystack account is needed.
4. Go back to **Calendar** and find the day you booked.
5. Invite someone from **Team**.

Emails, including invite and password reset links, are printed in the terminal where `npm run dev` is running.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests in a separate `booking_test` database |
| `npm run lint` and `npm run typecheck` | Check the code |
| `docker compose down` | Stops the database and keeps the data |
| `docker compose down -v` | Stops the database and deletes the data |

### Try real Paystack test payments

1. In `.env`, set `PAYMENTS_MODE=paystack` and `PAYSTACK_SECRET_KEY` to your `sk_test_...` key.
2. Restart `npm run dev` and book again. The app checks the payment when the customer returns.

Paystack can't send webhooks to `localhost`. They start working once the app is on AWS.

## How the code is organised

```
app/                 pages and API routes
components/          forms, calendar, slot picker
server/actions/      receive form submissions and check the input
server/auth/         passwords, sessions, roles, rate limits
server/services/     the business rules: start reading in bookings.ts
server/db/           withTenant(), which every salon query goes through
server/paystack/     Paystack calls and webhook signature check
db/migrations/       the tables, tenant separation and double-booking rule
tests/               proof that the hard parts work
infra/               the AWS setup
```

**The three hard parts**

| Problem | Where it's solved |
|---|---|
| Keeping salons apart | `withTenant()` tells PostgreSQL which salon is asking. Row-Level Security hides every other salon, even if a query forgets to filter. The app connects as `app_user`, which can't skip these rules. |
| Double bookings | The `no_double_booking` constraint in `001_init.sql`. The database refuses the second of two simultaneous bookings. |
| Payments | `recordPayment()` confirms a booking only for the exact amount, and repeating it is safe. Money that arrives too late is flagged for refund. |

To change the tables, add a new file such as `db/migrations/002_add_notes.sql`. Never edit one that has already run.
Enable Row-Level Security on every new table that has a `tenant_id`.

## Part 2: Put it on AWS

**This costs money.** Expect very roughly $50 a month while it runs, mostly for the load balancer, database,
container and public IP addresses. Check the [AWS Pricing Calculator](https://calculator.aws) first.
A budget alert is included, but it warns you. It doesn't stop the spending.

Use your own AWS account and your own domain, not your employer's.

### 1. Prepare

- Turn on MFA for the AWS root user, then create an admin user and use that instead.
- Install [Terraform](https://developer.hashicorp.com/terraform/install) and the [AWS CLI](https://aws.amazon.com/cli/), then sign in from your terminal.
- In Route 53, create a hosted zone for your domain. At your registrar, replace the domain's nameservers with
  the four that Route 53 shows. If the domain already has a website or email, copy its DNS records to Route 53 first, or they will stop working.
- Put this folder in a private GitHub repository. Name its main branch `main`.

### 2. Create everything

```bash
cd infra
cp terraform.tfvars.example terraform.tfvars
```

Fill in `terraform.tfvars`, then:

```bash
terraform init
terraform plan
terraform apply
```

Read the plan before you type `yes`. The database takes several minutes. Confirm the alert email that AWS sends you.
If AWS refuses the database because of its backup period, lower `backup_retention_period` in `database.tf`.

`terraform.tfstate` contains passwords. Keep it private and backed up. Git already ignores it.

### 3. Add your Paystack test keys

1. In AWS Secrets Manager, open `salon-booking/paystack` and replace both placeholders.
2. In the Paystack Dashboard, set the test webhook address to the `paystack_webhook_url` that Terraform printed.
3. Generate a webhook signing secret there (`whsec_...`) and use it for `PAYSTACK_WEBHOOK_SECRET`.

### 4. Deploy

In GitHub, open **Settings, Secrets and variables, Actions, Variables**. Add the three values from
`terraform output github_variables`. Push to `main`, or re-run the last workflow.

GitHub tests the code, builds the image, migrates the database and releases the app.
After that, every push to `main` does the same. Your app is at the `app_url` that Terraform printed.

### 5. Turn on email

New SES accounts can only send to addresses you have verified. In the SES console, request **production access**.
Do this early, because AWS reviews it.

### 6. Before real customers

- Make a test booking, pay with a Paystack test card and check that the email arrives.
- Practise restoring a database backup to a new instance.
- Replace the Paystack test keys with live ones, set the live webhook address, then deploy again.
- Give each salon its own Paystack subaccount in **Settings**. Without one, its money goes to your main account.

### Remove everything

Set `protect_database = false` in `terraform.tfvars`, then run `terraform apply` followed by `terraform destroy`.
This permanently deletes the database.

## If something goes wrong

| Problem | Try this |
|---|---|
| `ECONNREFUSED ... 5432` | Open Docker Desktop, then run `npm run db:up` |
| `port is already allocated` | Another PostgreSQL is using port 5432. Stop it, or change the port in `docker-compose.yml` and `.env` |
| `password authentication failed` | You are probably reaching a different PostgreSQL on the same port |
| Deployment says the migration failed | Read the log group `/ecs/salon-booking` in CloudWatch |
| The service keeps restarting on AWS | Check the same logs, and that both Paystack values are filled in |

## Not included yet

Days off and breaks, customers cancelling or moving their own booking, automatic refunds, WhatsApp or SMS
reminders, and charging salons a subscription.
