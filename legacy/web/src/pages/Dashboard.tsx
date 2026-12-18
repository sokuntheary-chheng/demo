import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient, ApiError } from "../services/api-client";

type HealthStatus = "checking" | "ok" | "error";

interface Health {
  status: string;
  service: string;
}

interface Readiness {
  status: string;
  database: string;
}

export default function Dashboard() {
  const [api, setApi] = useState<HealthStatus>("checking");
  const [db, setDb] = useState<HealthStatus>("checking");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get<Health>("/health")
      .then(() => !cancelled && setApi("ok"))
      .catch((e: ApiError) => {
        if (!cancelled) {
          setApi("error");
          setError(e.message);
        }
      });

    apiClient
      .get<Readiness>("/ready")
      .then(() => !cancelled && setDb("ok"))
      .catch((e: ApiError) => {
        if (!cancelled) {
          setDb("error");
          setError(e.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const badge = (s: HealthStatus) =>
    s === "ok" ? (
      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Connected</span>
    ) : s === "error" ? (
      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Unavailable</span>
    ) : (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">Checking…</span>
    );

  return (
    <div className="space-y-6">
      <div className="rounded border border-slate-200 bg-white p-6">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          UrbanScope helps you discover, evaluate, and compare coffee-shop locations in Phnom Penh using open
          geographic data, spatial analysis, and an explainable suitability score.
        </p>

        <div className="mt-4 flex gap-6 text-sm">
          <div className="flex items-center gap-2">API {badge(api)}</div>
          <div className="flex items-center gap-2">Database {badge(db)}</div>
        </div>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/discover"
          className="rounded border border-slate-200 bg-white p-4 hover:border-teal-600 hover:shadow-sm"
        >
          <h2 className="font-semibold text-teal-700">Start a discovery →</h2>
          <p className="mt-1 text-sm text-slate-500">Set up your business profile and search an area.</p>
        </Link>
        <Link
          to="/research/saved"
          className="rounded border border-slate-200 bg-white p-4 hover:border-teal-600 hover:shadow-sm"
        >
          <h2 className="font-semibold text-teal-700">Open saved research →</h2>
          <p className="mt-1 text-sm text-slate-500">Revisit saved locations and comparisons.</p>
        </Link>
      </div>
    </div>
  );
}
