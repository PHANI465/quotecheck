import type { DeliveryQuote, PaymentQuote, Vehicle } from "../src/domain/types.ts";
import type { Field } from "../src/grounding/types.ts";
import { dollars } from "./format.ts";

interface Props {
  vehicle: Vehicle;
  payment?: PaymentQuote | undefined;
  delivery?: DeliveryQuote | undefined;
  /** The line to point out. */
  highlight?: Field | undefined;
}

/** A car's facts laid out like the price sticker in its window. */
export function Sticker({ vehicle: v, payment, delivery, highlight }: Props) {
  const line = (field: Field, label: string, value: string) => (
    <div className={field === highlight ? "line line-marked" : "line"}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <section className="sticker" aria-label={`Tool results for ${v.id}`}>
      <header>
        <p className="sticker-name">
          {v.year} {v.make} {v.model}
        </p>
        <p>
          {v.trim}, {v.color.toLowerCase()}, {v.fuel.toLowerCase()}
        </p>
      </header>
      <dl className={highlight === "price" || highlight === "money" ? "sticker-price line-marked" : "sticker-price"}>
        <dt>Price</dt>
        <dd>{dollars(v.price)}</dd>
      </dl>
      <dl>
        {line("mileage", "Mileage", `${v.mileage.toLocaleString("en-US")} miles`)}
        {line("vehicle", "Vehicle ID", v.id)}
        {line("number", "Location", v.locatedIn)}
      </dl>
      {payment && (
        <dl>
          {line("monthlyPayment", "Monthly payment", dollars(payment.monthlyPayment))}
          {line("downPayment", "Down payment", dollars(payment.downPayment))}
          {line("apr", "APR", `${payment.aprPercent}%`)}
          {line("term", "Loan term", `${payment.termMonths} months`)}
          {line("amountFinanced", "Amount financed", dollars(payment.amountFinanced))}
          {payment.taxAndFeesIncluded && line("salesTax", "Tax and fees", dollars(payment.salesTax + payment.fees))}
          {line("totalInterest", "Total interest", dollars(payment.totalInterest))}
        </dl>
      )}
      {delivery && (
        <dl>{line("delivery", `Delivery to ${delivery.destinationState}`, `${delivery.minDays} to ${delivery.maxDays} days`)}</dl>
      )}
    </section>
  );
}
