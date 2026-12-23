import type { Metadata } from "next";
import { Sticker } from "../../Sticker.tsx";
import { longDate } from "../../format.ts";
import { getStore } from "../../store.ts";

export const metadata: Metadata = { title: "Check a quote | QuoteCheck", robots: { index: false } };

const TITLES = { valid: "This quote is real", expired: "This quote has expired", changed: "This quote is out of date", invalid: "This is not a real quote" };

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { status, message, payment, delivery } = getStore().verifyQuote((await params).id);
  const quote = payment ?? delivery;
  return (
    <div className="quote-page">
      <div className={status === "valid" ? "finding finding-grounded" : "finding finding-failed"}>
        <h1>{TITLES[status]}</h1>
        <p>{message}</p>
        {quote && (
          <p>
            Issued {longDate(quote.issuedAt)}. {status === "expired" ? "Expired" : "Good until"} {longDate(quote.validUntil)}.
          </p>
        )}
      </div>
      {quote && <Sticker vehicle={quote.vehicle} payment={payment} delivery={delivery} highlight={payment ? "monthlyPayment" : "delivery"} />}
      {quote && <p>If someone told you different numbers for this quote, go with the ones on this page.</p>}
      {payment && !payment.taxAndFeesIncluded && <p>Tax and fees are not included.</p>}
    </div>
  );
}
