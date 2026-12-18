import { useParams } from "react-router-dom";

export default function LocationDetails() {
  const { id } = useParams();

  return (
    <div className="rounded border border-slate-200 bg-white p-6">
      <h1 className="text-2xl font-bold">Location Details</h1>
      <p className="mt-1 text-sm text-slate-500">
        Candidate <code className="rounded bg-slate-100 px-1">{id}</code> — score breakdown, evidence, and data
        sources. (Phase 7)
      </p>
    </div>
  );
}
