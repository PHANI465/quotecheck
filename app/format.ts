export const dollars = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(value) ? 0 : 2 });

/** Fixed to UTC, so the server and the browser print the same date. */
export const longDate = (iso: string) => `${new Date(iso).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })} (UTC)`;
