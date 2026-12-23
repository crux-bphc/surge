import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import EventCard from "../../components/EventCard";
import ProfileHeader from "../../components/ProfileHeader";
import { useAuth } from "../../context/AuthContext";
import LoadingIndicator from "../../components/LoadingIndicator";
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import AdminEventsModal from "../../components/AdminEventsModal";

export const Route = createFileRoute("/events/")({
  component: RouteComponent,
  // ?view=manage opens the admin modal, so it survives a refresh and the back button closes it
  validateSearch: (search: Record<string, unknown>): { view?: "manage" } =>
    search.view === "manage" ? { view: "manage" } : {},
});

interface Event {
  id: number;
  name: string;
  desc: string;
  createdAt: string;
}

function RouteComponent() {
  const { user, loading: authLoading } = useAuth();
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const { view } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const showManage = view === "manage" && !!user?.isCruxMember;

  const fetchEvents = useCallback(() => {
    axios.get(`${import.meta.env.VITE_API_BASE_URL}/event`)
      .then((res) => {setEvents(res.data); })
      .catch((err) => {console.error("Error fetching events:", err); })
      .finally(() => {setLoading(false); });
  }, []);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  const closeManage = useCallback(
    () => navigate({ search: {}, replace: true }),
    [navigate]
  );

  if (loading || authLoading) return <LoadingIndicator />;

  return (
    <div className="max-w-7xl m-auto p-4 md:p-0">
      <div className="mb-8 border-b border-highlight-dark">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold">
              Ongoing <span className="text-highlight-lighter">Events</span>
            </h1>
          </div>
          <div className="flex items-center gap-4">
            {user?.isCruxMember && (
              <button
                onClick={() => navigate({ search: { view: "manage" } })}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-highlight-dark hover:bg-highlight-light text-white font-medium transition-colors"
              >
                <Settings className="w-4 h-4" /> Manage
              </button>
            )}
            <ProfileHeader
              cfRating={user?.cfRating || undefined}
              className="hidden md:flex"
            />
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {events.length > 0 ? ( events.map((event) => (
            <EventCard
              key={event.id}
              title={event.name}
              subtitle={event.desc}
              slug={event.id.toString()}
            />
          ))
        ) : ( <div className="text-center py-20 text-muted"> no active events found </div> )}
      </div>

      {showManage && (
        <AdminEventsModal onClose={closeManage} onChanged={fetchEvents} />
      )}
    </div>
  );
}
