import type { Metadata } from "next";
import QuizFlow from "./QuizFlow";

export const metadata: Metadata = {
  title: "Your roadmap · VALON MARQS",
  description: "20 taps. A roadmap built on your numbers.",
  robots: { index: true, follow: true },
};

export default function QuizPage() {
  return <QuizFlow />;
}
