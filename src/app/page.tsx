"use client";

import { useState, useEffect } from "react";

type Transaction = {
  BookingDateTime?: string;
  Amount?: string;
  Currency?: string;
  CurrencyExchange?: {
    InstructedAmount?: { Amount: string; Currency: string };
  };
  CreditDebitIndicator?: string;
  TransactionInformation?: string;
};

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
    const err = params.get("error");
    if (err) {
      setError(decodeURIComponent(err));
    }
  }, []);

  async function handleGetTransactions() {
    setError(null);
    setTransactions([]);
    setLoading(true);
    try {
      const accountsRes = await fetch("/api/hsbc/accounts");
      if (accountsRes.status === 401) {
        const authRes = await fetch("/api/hsbc/auth");
        const authJson = await authRes.json();
        if (authJson.error) {
          const msg = authJson.details
            ? `${authJson.error}\n\nChi tiết HSBC: ${authJson.details}`
            : authJson.error;
          throw new Error(msg);
        }
        if (authJson.url) {
          window.location.href = authJson.url;
          return;
        }
      }
      if (!accountsRes.ok) {
        const j = await accountsRes.json().catch(() => ({}));
        throw new Error(j.error || "Failed to get accounts");
      }
      const accountsData = await accountsRes.json();
      const accounts = accountsData.accounts ?? [];
      const firstAccountId = accounts[0]?.AccountId;
      if (!firstAccountId) {
        setError("No accounts found");
        setLoading(false);
        return;
      }
      const txRes = await fetch(
        `/api/hsbc/transactions?accountId=${encodeURIComponent(firstAccountId)}`
      );
      if (!txRes.ok) {
        const j = await txRes.json().catch(() => ({}));
        throw new Error(j.error || "Failed to get transactions");
      }
      const txData = await txRes.json();
      setTransactions(txData.transactions ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  function formatDate(iso?: string) {
    if (!iso) return "-";
    try {
      return new Date(iso).toLocaleDateString();
    } catch {
      return iso;
    }
  }

  function amount(t: Transaction) {
    const amt = t.Amount ?? t.CurrencyExchange?.InstructedAmount?.Amount;
    const currency =
      t.Currency ??
      t.CurrencyExchange?.InstructedAmount?.Currency ??
      "";
    if (amt == null) return "-";
    const prefix = t.CreditDebitIndicator === "Credit" ? "" : "-";
    return `${prefix}${amt} ${currency}`.trim();
  }

  return (
    <div className="min-h-screen bg-zinc-50 p-8 dark:bg-zinc-950">
      <main className="mx-auto max-w-4xl">
        <h1 className="mb-6 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
          HSBC UK Open Banking – Transactions
        </h1>
        {error && (
          <div
            className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
            role="alert"
          >
            {error}
          </div>
        )}
        <button
          type="button"
          onClick={handleGetTransactions}
          disabled={loading}
          className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? "Loading…" : "Get Transactions"}
        </button>
        {transactions.length > 0 && (
          <div className="mt-8 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800">
                <tr>
                  <th className="p-3 font-medium">Booking date</th>
                  <th className="p-3 font-medium">Amount</th>
                  <th className="p-3 font-medium">Credit/Debit</th>
                  <th className="p-3 font-medium">Description</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t, i) => (
                  <tr
                    key={i}
                    className="border-b border-zinc-100 dark:border-zinc-800"
                  >
                    <td className="p-3">{formatDate(t.BookingDateTime)}</td>
                    <td className="p-3">{amount(t)}</td>
                    <td className="p-3">{t.CreditDebitIndicator ?? "-"}</td>
                    <td className="p-3">
                      {t.TransactionInformation ?? "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
