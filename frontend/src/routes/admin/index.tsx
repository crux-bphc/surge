import { useCallback, useEffect, useState } from "react";
import {
  createFileRoute,
  Link,
  Navigate,
  useNavigate,
} from "@tanstack/react-router";
import axios from "axios";
import { Pencil, Plus, Settings, Trash2 } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import LoadingIndicator from "../../components/LoadingIndicator";

export const Route = createFileRoute("/admin/")({
  component: RouteComponent,
});

interface Event {
  id: number;
  name: string;
  desc: string | null;
  createdAt: string;
}

const API = `${import.meta.env.VITE_API_BASE_URL}/event`;
const inputClass =
  "w-full bg-dark-background border border-highlight-light rounded-lg px-3 py-2 text-white focus:outline-none focus:border-accent-purple";

function RouteComponent() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingIndicator />;
  if (!user?.isCruxMember) return <Navigate to="/events" replace />;
  return <AdminPanel />;
}

function AdminPanel() {
  const navigate = useNavigate();
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  // the form is open when draft is set, and edits an event if draft has an id
  const [draft, setDraft] = useState<{
    id?: number;
    name: string;
    desc: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [toDelete, setToDelete] = useState<Event | null>(null);
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const fetchEvents = useCallback(async () => {
    try {
      const res = await axios.get<Event[]>(API);
      setEvents(res.data);
      setLoadFailed(false);
    } catch (err) {
      console.error("Error fetching events:", err);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const openForm = (event?: Event) => {
    setFormError("");
    setDraft(
      event
        ? { id: event.id, name: event.name, desc: event.desc ?? "" }
        : { name: "", desc: "" }
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft?.name.trim()) return;
    const body = { name: draft.name, desc: draft.desc };

    setSaving(true);
    setFormError("");
    try {
      if (draft.id !== undefined) {
        await axios.put(`${API}/${draft.id}`, body);
        setDraft(null);
        await fetchEvents();
      } else {
        const res = await axios.post<Event>(API, body);
        // go straight to adding contests and participants
        navigate({
          to: "/events/$slug/admin",
          params: { slug: res.data.id.toString() },
        });
      }
    } catch (err) {
      console.error("Error saving event:", err);
      setFormError("Could not save the event. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const openDelete = (event: Event) => {
    setConfirmName("");
    setDeleteError("");
    setToDelete(event);
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toDelete || confirmName !== toDelete.name) return;

    setDeleting(true);
    try {
      await axios.delete(`${API}/${toDelete.id}`);
      if (draft?.id === toDelete.id) setDraft(null);
      setToDelete(null);
      await fetchEvents();
    } catch (err) {
      console.error("Error deleting event:", err);
      setDeleteError("Could not delete the event. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingIndicator />;

  return (
    <div className="max-w-7xl m-auto md:p-0">
      <div className="mb-8 pb-6 border-b border-highlight-dark flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            Admin <span className="text-highlight-lighter">Panel</span>
          </h1>
          <p className="text-muted mt-2 text-sm">
            Create events, then manage their contests and participants.
          </p>
        </div>
        <button
          onClick={() => openForm()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker font-medium transition-colors"
        >
          <Plus className="w-4 h-4" /> New Event
        </button>
      </div>

      {draft && (
        <form
          onSubmit={handleSave}
          className="mb-8 rounded-lg bg-highlight-dark p-4 lg:p-6 space-y-4"
        >
          <h2 className="text-xl">
            {draft.id !== undefined ? "Edit Event" : "New Event"}
          </h2>
          <label className="block text-sm text-muted space-y-1">
            <span>Name</span>
            <input
              autoFocus
              required
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="block text-sm text-muted space-y-1">
            <span>Description</span>
            <textarea
              rows={3}
              value={draft.desc}
              onChange={(e) => setDraft({ ...draft, desc: e.target.value })}
              className={inputClass}
            />
          </label>
          {formError && (
            <p role="alert" className="text-sm text-accent-red">
              {formError}
            </p>
          )}
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving || !draft.name.trim()}
              className="px-4 py-2 rounded-lg bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker font-medium transition-colors disabled:opacity-50"
            >
              {draft.id !== undefined ? "Save Changes" : "Create Event"}
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="px-4 py-2 rounded-lg text-muted hover:text-white transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loadFailed ? (
        <div className="text-center py-20 text-accent-red">
          Could not load events. Refresh the page to try again.
        </div>
      ) : events.length === 0 ? (
        <div className="text-center py-20 text-muted">
          No events yet. Create one to get started.
        </div>
      ) : (
        <ul className="space-y-4">
          {events.map((event) => (
            <li
              key={event.id}
              className="rounded-lg bg-highlight-dark p-4 lg:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <h2 className="text-xl break-words">{event.name}</h2>
                {event.desc && (
                  <p className="text-muted text-sm mt-1 break-words">
                    {event.desc}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to="/events/$slug/admin"
                  params={{ slug: event.id.toString() }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker font-medium transition-colors"
                >
                  <Settings className="w-4 h-4" /> Manage
                </Link>
                <button
                  onClick={() => openForm(event)}
                  aria-label={`Edit ${event.name}`}
                  className="p-3 md:p-2 text-muted hover:text-white transition-colors"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => openDelete(event)}
                  aria-label={`Delete ${event.name}`}
                  className="p-3 md:p-2 text-muted hover:text-accent-red transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {toDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleDelete}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-event-title"
            className="bg-highlight-dark rounded-xl p-6 max-w-md w-full space-y-4"
          >
            <h2 id="delete-event-title" className="text-xl font-bold">
              Delete event?
            </h2>
            <p className="text-sm text-muted">
              This permanently deletes the event along with its contests,
              groups, participants and scores.
            </p>
            <label className="block text-sm text-muted space-y-2">
              <span>
                Type <span className="text-white">{toDelete.name}</span> to
                confirm
              </span>
              <input
                autoFocus
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                className={inputClass}
              />
            </label>
            {deleteError && (
              <p role="alert" className="text-sm text-accent-red">
                {deleteError}
              </p>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setToDelete(null)}
                className="px-4 py-2 rounded-lg text-sm text-muted hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deleting || confirmName !== toDelete.name}
                className="px-4 py-2 rounded-lg text-sm bg-accent-red hover:bg-accent-red/80 text-white transition-colors disabled:opacity-50"
              >
                Delete Event
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
