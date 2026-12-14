import type { Metadata } from "next";
import ProofFlow from "./ProofFlow";

export const metadata: Metadata = { title: "Post your proof · VALON MARQS" };

export default function ProofPage() {
  return <ProofFlow />;
}
