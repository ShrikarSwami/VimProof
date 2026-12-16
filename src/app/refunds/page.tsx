import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";
import { BUSINESS } from "@/lib/legal";

export const metadata: Metadata = { title: "Refund policy · VALON MARQS" };

export default function Refunds() {
  return (
    <LegalPage title="Refund policy">
      <p>
        Everything on this site is free. There are no payments, subscriptions or hidden fees here, so there is nothing to refund.
      </p>
      <p>
        If you later buy a service from {BUSINESS.legalName}, its price, billing and refund terms will be in your written agreement
        before you pay. Questions? See the contact details below.
      </p>
    </LegalPage>
  );
}
