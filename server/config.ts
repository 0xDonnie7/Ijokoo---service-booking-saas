export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** The practice checkout runs only when it is asked for by name. */
export const usesFakePayments = () => process.env.PAYMENTS_MODE === "fake";
