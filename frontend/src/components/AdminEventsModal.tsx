import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { ArrowLeft, Pencil, Plus, Settings, Trash2, X } from "lucide-react";
import LoadingIndicator from "./LoadingIndicator";
import EventAdminPanel from "./EventAdminPanel";

interface Event {
  id: number;
  name: string;
  desc: string | null;
  createdAt: string;
}

interface AdminEventsModalProps {
  // the event being managed, or undefined for the list of events
  eventId?: number;
  onSelectEvent: (eventId: number | undefined) => void;
  onClose: () => void;
  // lets the page behind refresh its list after a change
  onChanged: () => void;
}

const API = `${import.meta.env.VITE_API_BASE_URL}/event`;
const inputClass =
  "w-full bg-dark-background border border-highlight-light rounded-lg px-3 py-2 text-white focus:outline-none focus:border-accent-purple";

export default function AdminEventsModal({
  eventId,
  onSelectEvent,
  onClose,
  onChanged,
}: AdminEventsModalProps) {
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

  const scrollRef = useRef<HTMLDivElement>(null);
  const selectedEvent =
    eventId === undefined ? undefined : events.find((e) => e.id === eventId);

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

  // keep the page behind from scrolling while the modal is open
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // escape closes the delete confirmation first, then goes back to the list, then closes the modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (toDelete) setToDelete(null);
      else if (eventId !== undefined) onSelectEvent(undefined);
      else onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toDelete, eventId, onSelectEvent, onClose]);

  // start each view at the top
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [eventId]);

  const openForm = (event?: Event) => {
    setFormError("");
    setDraft(
      event
        ? { id: event.id, name: event.name, desc: event.desc ?? "" }
        : { name: "", desc: "" }
    );
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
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
        onChanged();
      } else {
        const res = await axios.post<Event>(API, body);
        setDraft(null);
        await fetchEvents();
        onChanged();
        // go straight to adding contests and participants
        onSelectEvent(res.data.id);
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
      onChanged();
    } catch (err) {
      console.error("Error deleting event:", err);
      setDeleteError("Could not delete the event. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 md:p-4"
      onClick={() => !draft && eventId === undefined && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-events-title"
        onClick={(e) => e.stopPropagation()}
        className={`bg-dark-background md:border md:border-highlight-dark md:rounded-xl w-full h-full md:h-auto md:max-h-[90vh] flex flex-col shadow-xl ${eventId === undefined ? "max-w-3xl" : "max-w-6xl"}`}
      >
        <div className="relative p-4 md:p-6 border-b border-highlight-dark flex flex-wrap items-center justify-between gap-3">
          {eventId === undefined ? (
            <div className="pr-10 md:pr-0">
              <h2 id="manage-events-title" className="text-2xl font-bold">
                Manage <span className="text-highlight-lighter">Events</span>
              </h2>
              <p className="text-muted mt-1 text-sm">
                Create events, then manage their contests and participants.
              </p>
            </div>
          ) : (
            <div className="pr-10 md:pr-0 min-w-0">
              <button
                onClick={() => onSelectEvent(undefined)}
                className="inline-flex items-center gap-1 text-muted hover:text-white transition-colors mb-2 text-sm"
              >
                <ArrowLeft className="w-4 h-4" /> All Events
              </button>
              <h2
                id="manage-events-title"
                className="text-2xl font-bold break-words"
              >
                {selectedEvent?.name}
              </h2>
              <p className="text-muted mt-1 text-sm">
                Manage contests, participants and groups.
              </p>
            </div>
          )}
          <div className="flex items-center gap-2">
            {eventId === undefined && (
              <button
                onClick={() => openForm()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker font-medium transition-colors"
              >
                <Plus className="w-4 h-4" /> New Event
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close"
              className="absolute top-2 right-2 md:static p-3 md:p-2 text-muted hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 md:p-6">
          {eventId !== undefined ? (
            loading ? (
              <LoadingIndicator />
            ) : selectedEvent ? (
              <EventAdminPanel key={eventId} eventId={eventId} />
            ) : (
              <div className="text-center py-20 text-muted">
                {loadFailed
                  ? "Could not load the event. Refresh the page to try again."
                  : "This event doesn't exist. It may have been deleted."}
              </div>
            )
          ) : (
            <>
              {draft && (
                <form
                  onSubmit={handleSave}
                  className="mb-6 rounded-lg bg-highlight-dark p-4 space-y-4"
                >
                  <h3 className="text-xl">
                    {draft.id !== undefined ? "Edit Event" : "New Event"}
                  </h3>
                  <label className="block text-sm text-muted space-y-1">
                    <span>Name</span>
                    <input
                      autoFocus
                      required
                      value={draft.name}
                      onChange={(e) =>
                        setDraft({ ...draft, name: e.target.value })
                      }
                      className={inputClass}
                    />
                  </label>
                  <label className="block text-sm text-muted space-y-1">
                    <span>Description</span>
                    <textarea
                      rows={3}
                      value={draft.desc}
                      onChange={(e) =>
                        setDraft({ ...draft, desc: e.target.value })
                      }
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

              {loading ? (
                <LoadingIndicator />
              ) : loadFailed ? (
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
                      className="rounded-lg bg-highlight-dark p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <h3 className="text-xl break-words">{event.name}</h3>
                        {event.desc && (
                          <p className="text-muted text-sm mt-1 break-words">
                            {event.desc}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => onSelectEvent(event.id)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker font-medium transition-colors"
                        >
                          <Settings className="w-4 h-4" /> Manage
                        </button>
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
            </>
          )}
        </div>
      </div>

      {toDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={(e) => {
            // don't let this reach the backdrop of the main modal
            e.stopPropagation();
            setToDelete(null);
          }}
        >
          <form
            onSubmit={handleDelete}
            onClick={(e) => e.stopPropagation()}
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
