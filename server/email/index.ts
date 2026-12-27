import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

let ses: SESv2Client | undefined;

/**
 * Never throws: a booking must not fail because an email did.
 * Failures are logged, where CloudWatch can pick them up.
 */
export async function sendEmail(message: { to: string; subject: string; text: string }) {
  if (process.env.EMAIL_MODE !== "ses") {
    if (process.env.EMAIL_MODE !== "off") {
      console.log(
        `\n----- Email to ${message.to} -----\n${message.subject}\n\n${message.text}\n-----\n`,
      );
    }
    return;
  }
  try {
    ses ??= new SESv2Client({});
    await ses.send(
      new SendEmailCommand({
        FromEmailAddress: process.env.EMAIL_FROM,
        Destination: { ToAddresses: [message.to] },
        Content: {
          Simple: {
            Subject: { Data: message.subject, Charset: "UTF-8" },
            Body: { Text: { Data: message.text, Charset: "UTF-8" } },
          },
        },
      }),
    );
  } catch (error) {
    console.error("EMAIL_FAILED", message.subject, error);
  }
}
