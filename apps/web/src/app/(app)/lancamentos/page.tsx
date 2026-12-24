"use client";

import { Suspense } from "react";
import { TransactionsView } from "@/features/transactions/TransactionsView";

export default function Page() {
  return (
    <Suspense>
      <TransactionsView />
    </Suspense>
  );
}
