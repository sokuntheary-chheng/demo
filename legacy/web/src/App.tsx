import { NavLink, Route, Routes } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import FindLocations from "./pages/FindLocations";
import LocationResults from "./pages/LocationResults";
import LocationDetails from "./pages/LocationDetails";
import CompareLocations from "./pages/CompareLocations";
import AiAdvisor from "./pages/AiAdvisor";
import SavedResearch from "./pages/SavedResearch";
import ResearchHistory from "./pages/ResearchHistory";
import Settings from "./pages/Settings";

const NAV = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/discover", label: "Find Locations" },
  { to: "/results", label: "Location Results" },
  { to: "/compare", label: "Compare" },
  { to: "/advisor", label: "AI Advisor" },
  { to: "/research/saved", label: "Saved Research" },
  { to: "/research/history", label: "Research History" },
  { to: "/settings", label: "Settings" },
];

export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div>
            <span className="text-lg font-bold text-teal-700">UrbanScope</span>
            <span className="ml-2 text-xs text-slate-500">Discover Opportunities. Choose Smarter.</span>
          </div>
          <nav className="flex flex-wrap gap-1 text-sm">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded px-3 py-1.5 ${isActive ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-100"}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/discover" element={<FindLocations />} />
          <Route path="/results" element={<LocationResults />} />
          <Route path="/locations/:id" element={<LocationDetails />} />
          <Route path="/compare" element={<CompareLocations />} />
          <Route path="/advisor" element={<AiAdvisor />} />
          <Route path="/research/saved" element={<SavedResearch />} />
          <Route path="/research/history" element={<ResearchHistory />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  );
}

function NotFound() {
  return (
    <div className="rounded border border-slate-200 bg-white p-6">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-slate-500">Use the navigation above to reach a workspace.</p>
    </div>
  );
}
