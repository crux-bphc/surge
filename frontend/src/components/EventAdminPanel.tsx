import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { 
  Trash2, Pencil, Users, UserPlus, User, Mail, CheckCircle, History, RefreshCw 
} from 'lucide-react';

interface GroupMember {
  email: string;
  participantId: number;
}

interface Group {
  id: string;
  name: string;
  members: GroupMember[];
}

interface Participant {
  participantId: number;
  name: string | null;
  email: string;
  cfHandle: string | null;
}

interface PastContest {
  contestId: string;
  name: string;
  date: string;
  duration: string;
}

const emailRegex = /^f\d{8}@hyderabad\.bits-pilani\.ac\.in$/;
const scrollbar = "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-highlight-light [&::-webkit-scrollbar-thumb]:rounded-full";

interface EventAdminPanelProps {
  eventId: number;
}

// contests, participants and groups for one event, shown inside the manage events modal
export default function EventAdminPanel({ eventId }: EventAdminPanelProps) {
  const [contestId, setContestId] = useState('');
  const [isContestSaved, setIsContestSaved] = useState(false);

  const [groups, setGroups] = useState<Group[]>([]);
  const [pastContests, setPastContests] = useState<PastContest[]>([]);
  
  const [participants, setParticipants] = useState<Participant[]>([]); // people in the event without a group
  const [participantEmails, setParticipantEmails] = useState('');
  const [participantToRemove, setParticipantToRemove] = useState<Participant | null>(null);

  const [newGroupName, setNewGroupName] = useState('');
  const [currentUserEmail, setCurrentUserEmail] = useState('');
  const [currentGroupMembers, setCurrentGroupMembers] = useState<string[]>([]); // simplified draft list (emails only)
  const groupFormRef = useRef<HTMLDivElement>(null);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  
  const [groupToDelete, setGroupToDelete] = useState<{ id: string; name: string } | null>(null);
  const [contestToDelete, setContestToDelete] = useState<{ contestId: string; name: string } | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const eventRes = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/event/${eventId}`);
      if (eventRes.data && eventRes.data.contests) {
        setPastContests(eventRes.data.contests.map((c: any) => ({
          contestId: c.id.toString(),
          name: c.name,
          date: new Date(c.startTime).toLocaleDateString(),
          duration: `${Math.floor(c.durationMinutes / 60)}h ${c.durationMinutes % 60}m`
        })));
      }
      const groupsRes = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/event/${eventId}/groups`);
      if (groupsRes.data) {
        setGroups(groupsRes.data);
      }
      const participantsRes = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/event/${eventId}/participants`);
      setParticipants(participantsRes.data);
    } catch (err) {
      console.error("error fetching data:", err);
    }
  }, [eventId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // escape closes an open confirmation before it can reach the modal (which listens on bubble)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !(participantToRemove || groupToDelete || contestToDelete)) return;
      e.stopPropagation();
      setParticipantToRemove(null);
      setGroupToDelete(null);
      setContestToDelete(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [participantToRemove, groupToDelete, contestToDelete]);

  const handleSaveContest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contestId.trim()) return;
    try {
      await axios.post(`${import.meta.env.VITE_API_BASE_URL}/event/contests`, {
        contestId: parseInt(contestId),
        eventId: eventId
      });
      
      await fetchData();
      setIsContestSaved(true);
      setContestId('');
      setTimeout(() => setIsContestSaved(false), 3000);
    } catch (err: any) {
      console.error("error adding contest:", err);
      const detail = err.response?.data?.detail || err.response?.data?.message || "check console for details";
      alert(`failed to add contest: ${detail}`);
    }
  };

  const handleRefreshLeaderboard = async (cid: string) => {
    try {
      await axios.post(`${import.meta.env.VITE_API_BASE_URL}/event/contest/${cid}/sync`);
      alert("sync job added to queue");
    } catch (err) {
      console.error("error syncing leaderboard:", err);
      alert("failed to queue sync job.");
    }
  };

  const handleAddParticipants = async (e: React.FormEvent) => {
    e.preventDefault();
    const members = [...new Set(participantEmails.toLowerCase().split(/[,\s]+/).filter(Boolean))];
    if (members.length === 0) return;
    try {
      const res = await axios.post(`${import.meta.env.VITE_API_BASE_URL}/event/${eventId}/participants`, { members });
      // leave the emails that weren't found in the box so they can be fixed
      setParticipantEmails(res.data.failedMembers.join('\n'));
      await fetchData();
      if (res.data.failedMembers.length > 0) {
        alert(`these people haven't signed up on surge yet: ${res.data.failedMembers.join(', ')}`);
      }
    } catch (err) {
      console.error("error adding participants:", err);
      alert("failed to add participants.");
    }
  };

  const confirmRemoveParticipant = async () => {
    if (!participantToRemove) return;
    try {
      await axios.delete(`${import.meta.env.VITE_API_BASE_URL}/event/participants/${participantToRemove.participantId}`);
      await fetchData();
      setParticipantToRemove(null);
    } catch (err) {
      console.error("error removing participant:", err);
      alert("failed to remove participant.");
    }
  };

const handleAddMemberToDraft = (e: React.SyntheticEvent) => {
  e.preventDefault();
  
  const inputString = currentUserEmail.trim();
  if (!inputString) return;

  // Split by commas or any whitespaces (\s)
  const allEmails= inputString
    .split(/[,\s]+/)
    .map(email => email.trim());

  const incomingEmails = [...new Set(allEmails)];

  // Filter out invalid or duplicate emails
  const validEmails= incomingEmails.filter(email => 
    emailRegex.test(email) && !currentGroupMembers.includes(email)
  );

  if (validEmails.length > 0) {
    setCurrentGroupMembers([...currentGroupMembers, ...validEmails]);
  }
  setCurrentUserEmail('');
};
  
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;

    try {
      if (editingGroupId) {
        const originalGroup = groups.find(g => g.id === editingGroupId);
        const originalEmails = new Set(originalGroup?.members.map(m => m.email) ?? []);
        const currentEmails = new Set(currentGroupMembers);

        const removedParticipants = originalGroup?.members.filter(m => !currentEmails.has(m.email)) ?? [];
        await Promise.all(
          removedParticipants.map(m =>
            axios.delete(`${import.meta.env.VITE_API_BASE_URL}/event/participants/${m.participantId}`)
          )
        );

        // add new members and update name
        const res = await axios.put(`${import.meta.env.VITE_API_BASE_URL}/event/groups/${editingGroupId}`, {
          name: newGroupName.trim(),
          members: currentGroupMembers.filter(e => !originalEmails.has(e)), // add new ones
          eventId: eventId
        });
        
        if (res.data.failedMembers?.length > 0) {
          alert(`group updated, but these members weren't found in system: ${res.data.failedMembers.join(', ')}`);
        }
      } else {
        const res = await axios.post(`${import.meta.env.VITE_API_BASE_URL}/event/groups`, {
          name: newGroupName.trim(),
          members: currentGroupMembers,
          eventId: eventId
        });

        if (res.data.failedMembers?.length > 0) {
          alert(`group created, but these members weren't found in system: ${res.data.failedMembers.join(', ')}`);
        }
      }
      
      await fetchData();
      setNewGroupName('');
      setCurrentGroupMembers([]);
      setEditingGroupId(null);
    } catch (err) {
      console.error("error saving group:", err);
      alert("failed to save group.");
    }
  };

  const handleStartEdit = (group: Group) => {
    setEditingGroupId(group.id);
    setNewGroupName(group.name);
    setCurrentGroupMembers(group.members.map(m => m.email));
    groupFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCancelEdit = () => {
    setEditingGroupId(null);
    setNewGroupName('');
    setCurrentGroupMembers([]);
  };

  const confirmDeleteGroup = async () => {
    if (!groupToDelete) return;
    try {
      await axios.delete(`${import.meta.env.VITE_API_BASE_URL}/event/groups/${groupToDelete.id}`);
      if (editingGroupId === groupToDelete.id) handleCancelEdit();
      await fetchData();
      setGroupToDelete(null);
    } catch (err) {
      console.error("error deleting group:", err);
      alert("failed to delete group.");
    }
  };

  const confirmDeleteContest = async () => {
    if (!contestToDelete) return;
    try {
      await axios.delete(`${import.meta.env.VITE_API_BASE_URL}/event/contest/${contestToDelete.contestId}`);
      await fetchData();
      setContestToDelete(null);
    } catch (err) {
      console.error("error deleting contest:", err);
      alert("failed to delete contest.");
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-highlight-dark rounded-lg p-5">
        <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
          <History className="w-5 h-5 text-highlight-lighter" />
          Contests
        </h2>
        {/* small screens get cards, the table doesn't fit */}
        <div className="lg:hidden space-y-3">
          {pastContests.length === 0 && (
            <p className="text-sm text-muted">No contests added yet.</p>
          )}
          {pastContests.map((contest) => (
            <div key={contest.contestId} className="rounded-lg border border-highlight-light bg-dark-background/50 p-4">
              <h3 className="font-bold text-white break-words">{contest.name}</h3>
              <p className="text-sm text-muted mt-1">
                #{contest.contestId} · {contest.date} · {contest.duration}
              </p>
              <div className="flex items-center gap-2 mt-3">
                <button
                  onClick={() => handleRefreshLeaderboard(contest.contestId)}
                  className="flex-1 bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 text-sm transition-colors"
                >
                  <RefreshCw className="w-4 h-4" /> Refresh Leaderboard
                </button>
                <button
                  aria-label={`Delete ${contest.name}`}
                  onClick={() => setContestToDelete({ contestId: contest.contestId, name: contest.name })}
                  className="text-muted hover:text-accent-red p-3"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden lg:block overflow-x-auto rounded-lg border border-highlight-light bg-dark-background/50">
          <table className="w-full text-left border-collapse text-sm">
            <thead> 
              <tr className="border-b border-highlight-light text-muted uppercase tracking-wider">
                <th className="py-3 px-4">Contest ID</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4 text-center">Actions</th>
                <th className="py-3 px-4 text-center"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-highlight-light/50 text-card-light">
              {pastContests.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-muted">No contests added yet.</td>
                </tr>
              )}
              {pastContests.map((contest, idx) => (
                <tr key={idx} className="hover:bg-highlight-light/20">
                  <td className="py-3 px-4 font-mono font-bold text-white">{contest.contestId}</td>
                  <td className="py-3 px-4">{contest.name}</td>
                  <td className="py-3 px-4">{contest.date}</td>
                  <td className="py-3 px-4 text-muted">{contest.duration}</td>
                  <td className="py-3 px-4 text-center">
                    <button 
                      onClick={() => handleRefreshLeaderboard(contest.contestId)}
                      className="bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker py-1.5 px-3 rounded flex items-center gap-1.5 text-xs transition-colors mx-auto"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Refresh Leaderboard
                    </button>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button 
                      onClick={() => setContestToDelete({ contestId: contest.contestId, name: contest.name })}
                      className="text-muted hover:text-accent-red p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-1 space-y-6">

          <div className="bg-highlight-dark rounded-lg p-5">
            <h2 className="text-lg font-semibold text-white mb-3">Deploy New Contest</h2>
            <form onSubmit={handleSaveContest} className="space-y-3">
              <input
                type="text"
                placeholder="Contest ID (e.g. 1091)"
                value={contestId}
                onChange={(e) => setContestId(e.target.value)}
                className="w-full bg-dark-background border border-highlight-light rounded-lg px-3 py-2 text-white focus:outline-none focus:border-accent-purple"
              />
              <button
                type="submit"
                disabled={!contestId.trim()}
                className="w-full bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker font-medium py-2 px-4 rounded-lg flex justify-center items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isContestSaved ? <React.Fragment><CheckCircle className="w-4 h-4" /> Live</React.Fragment> : 'Push Contest'}
              </button>           
            </form>
          </div>

          <div className="bg-highlight-dark rounded-lg p-5">
            <h2 className="text-lg font-semibold text-white mb-1">Add Participants</h2>
            <p className="text-muted text-sm mb-3">For people competing without a group.</p>
            <form onSubmit={handleAddParticipants} className="space-y-3">
              <textarea
                rows={3}
                aria-label="Participant emails"
                placeholder="Emails, separated by commas or new lines"
                value={participantEmails}
                onChange={(e) => setParticipantEmails(e.target.value)}
                className="w-full bg-dark-background border border-highlight-light rounded-lg px-3 py-2 text-base lg:text-sm text-white focus:outline-none focus:border-accent-purple"
              />
              <button
                type="submit"
                disabled={!participantEmails.trim()}
                className="w-full bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker font-medium py-2 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Add Participants
              </button>
            </form>
          </div>

          <div ref={groupFormRef} className={`scroll-mt-4 bg-highlight-dark border rounded-lg p-5 ${editingGroupId ? 'border-accent-yellow' : 'border-transparent'}`}>
            <h2 className="text-lg font-semibold text-white mb-4">
              {editingGroupId ? 'Edit Group' : 'Create Group'}
            </h2>
            <form onSubmit={handleFormSubmit} className="space-y-4">
              <input
                type="text"
                placeholder="Group Name"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="w-full bg-dark-background border border-highlight-light rounded-lg px-3 py-2 text-white focus:outline-none focus:border-accent-purple"
                required
              />

              <div className="border border-highlight-light rounded-lg p-3 bg-dark-background/50 space-y-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Mail className="absolute left-3 top-3 lg:top-2.5 h-4 w-4 text-muted" />
                    <input
                      type="text"
                      placeholder="Add user email"
                      value={currentUserEmail}
                      onChange={(e) => setCurrentUserEmail(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddMemberToDraft(e);
                        }
                      }}
                      className="w-full bg-dark-background border border-highlight-light rounded-lg pl-9 pr-3 py-2 text-base lg:text-sm text-white focus:outline-none focus:border-accent-purple"
                    />              
                  </div>
                  <button
                    type="button"
                    onClick={handleAddMemberToDraft}
                    className="bg-highlight-light hover:bg-highlight-light/80 text-white rounded-lg px-3 transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                  </button>
                </div>
                {currentGroupMembers.length > 0 && (
                  <div className="flex justify-between items-center text-xs text-muted px-1 border-b border-highlight-light pb-1.5">
                    <span>Members ({currentGroupMembers.length})</span>
                    <button 
                      type="button"
                      onClick={() => setCurrentGroupMembers([])}
                      className="text-accent-red hover:text-accent-red/80 transition-colors font-medium"
                    >
                      Clear All
                    </button>
                  </div>
                )}
                <div className={`space-y-1.5 max-h-36 overflow-y-auto pr-2 ${scrollbar}`}>
                  {currentGroupMembers.map((email, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-highlight-dark rounded px-2 py-1 text-xs">
                      <span className="truncate text-card-light font-mono">{email}</span>
                      <button type="button" onClick={() => setCurrentGroupMembers(currentGroupMembers.filter((_, i) => i !== idx))} aria-label={`Remove ${email}`} className="shrink-0 text-accent-red hover:text-accent-red/80 p-3 -my-1 -mr-2 lg:p-0 lg:m-0">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={!newGroupName.trim()}
                className={`w-full font-medium py-2 rounded-lg flex justify-center items-center gap-2 transition-colors disabled:opacity-50 ${editingGroupId ? 'bg-accent-yellow hover:bg-accent-yellow/80 text-highlight-darker' : 'bg-accent-purple hover:bg-accent-purple/80 text-highlight-darker'}`}
              >
                {editingGroupId ? 'Save Modifications' : 'Create Group'}
              </button>
              
              {editingGroupId && (
                <button type="button" onClick={handleCancelEdit} className="w-full bg-highlight-light hover:bg-highlight-light/80 py-1.5 rounded-lg text-sm transition-colors">
                  Cancel
                </button>
              )}
            </form>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <User className="text-highlight-lighter w-5 h-5" /> Without a Group ({participants.length})
          </h2>
          <div className={`bg-highlight-dark rounded-lg p-4 mb-8 space-y-1 max-h-72 overflow-y-auto ${scrollbar}`}>
            {participants.length === 0 && (
              <p className="text-sm text-muted">No individual participants.</p>
            )}
            {participants.map((p) => (
              <div key={p.participantId} className="flex items-center justify-between gap-2 text-xs bg-dark-background rounded px-2 py-1.5 text-card-light">
                <div className="min-w-0 flex-1 lg:flex lg:justify-between lg:gap-2">
                  <div className="truncate">{p.email}</div>
                  <div className={`truncate lg:shrink-0 ${p.cfHandle ? 'text-muted lg:text-card-light' : 'text-accent-yellow'}`}>
                    {p.cfHandle ?? 'no CF handle'}
                  </div>
                </div>
                <button aria-label={`Remove ${p.email}`} onClick={() => setParticipantToRemove(p)} className="shrink-0 text-muted hover:text-accent-red p-3 -my-1.5 -mr-2 lg:p-1 lg:m-0">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="text-highlight-lighter w-5 h-5" /> Groups ({groups.length})
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groups.map((group) => (
              <div key={group.id} className={`bg-highlight-dark border rounded-lg p-4 flex flex-col ${editingGroupId === group.id ? 'border-accent-yellow' : 'border-transparent'}`}>
                <div className="flex justify-between items-start mb-3">
                  <h3 className="text-lg font-bold text-white truncate">{group.name}</h3>
                  <div className="flex shrink-0 -mt-2 -mr-2 lg:m-0 lg:gap-1">
                    <button aria-label={`Edit ${group.name}`} onClick={() => handleStartEdit(group)} className="text-muted hover:text-white p-3 lg:p-1">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => setGroupToDelete({ id: group.id, name: group.name })} aria-label={`Delete ${group.name}`} className="text-muted hover:text-accent-red p-3 lg:p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs bg-dark-background text-card-light px-2 py-1 rounded w-fit mb-3">
                  <Users className="w-3 h-3" /> {group.members.length} Members
                </div>

                <div className={`space-y-1 max-h-40 overflow-y-auto pr-2 ${scrollbar}`}>
                  {group.members.map((m, idx) => (
                    <div key={idx} className="text-xs bg-dark-background rounded px-2 py-1.5 font-mono text-card-light truncate">
                      {m.email}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {participantToRemove && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={(e) => { e.stopPropagation(); setParticipantToRemove(null); }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="remove-participant-title" onClick={(e) => e.stopPropagation()} className="bg-highlight-dark rounded-lg p-6 max-w-sm w-full">
            <h3 id="remove-participant-title" className="text-xl font-bold text-white mb-2">Remove Participant?</h3>
            <p className="text-card-light mb-6 text-sm break-words">This will remove {participantToRemove.email} and their scores from this event.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setParticipantToRemove(null)} className="px-4 py-2 rounded text-sm text-card-light hover:bg-highlight-light transition-colors">
                Cancel
              </button>
              <button onClick={confirmRemoveParticipant} className="px-4 py-2 rounded text-sm bg-accent-red hover:bg-accent-red/80 text-white transition-colors">
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {groupToDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={(e) => { e.stopPropagation(); setGroupToDelete(null); }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="delete-group-title" onClick={(e) => e.stopPropagation()} className="bg-highlight-dark rounded-lg p-6 max-w-sm w-full">
            <h3 id="delete-group-title" className="text-xl font-bold text-white mb-2">Delete Group?</h3>
            <p className="text-card-light mb-6 text-sm">This will permanently remove "{groupToDelete.name}".</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setGroupToDelete(null)} className="px-4 py-2 rounded text-sm text-card-light hover:bg-highlight-light transition-colors">
                Cancel
              </button>
              <button onClick={confirmDeleteGroup} className="px-4 py-2 rounded text-sm bg-accent-red hover:bg-accent-red/80 text-white transition-colors">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {contestToDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={(e) => { e.stopPropagation(); setContestToDelete(null); }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="delete-contest-title" onClick={(e) => e.stopPropagation()} className="bg-highlight-dark rounded-lg p-6 max-w-sm w-full">
            <h3 id="delete-contest-title" className="text-xl font-bold text-white mb-2">Delete Contest?</h3>
            <p className="text-card-light mb-6 text-sm">This will permanently remove "{contestToDelete.name}".</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setContestToDelete(null)} className="px-4 py-2 rounded text-sm text-card-light hover:bg-highlight-light transition-colors">
                Cancel
              </button>
              <button onClick={confirmDeleteContest} className="px-4 py-2 rounded text-sm bg-accent-red hover:bg-accent-red/80 text-white transition-colors">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
