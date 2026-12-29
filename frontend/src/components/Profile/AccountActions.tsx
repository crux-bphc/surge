import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader, Trash2, User, X } from "lucide-react";
import axios from "axios";
import { useAuth } from "../../context/AuthContext";

const API = import.meta.env.VITE_API_BASE_URL;

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  error: string | null;
  confirmLabel: string;
  confirmClassName: string;
  loading: boolean;
  onConfirm: () => Promise<void>;
}

function ConfirmationModal({
  isOpen,
  onClose,
  title,
  description,
  error,
  confirmLabel,
  confirmClassName,
  loading,
  onConfirm,
}: ConfirmationModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-highlight-dark border border-[#25293E] text-white p-6 rounded-lg w-full max-w-md shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => {
            if (!loading) onClose();
          }}
          disabled={loading}
          className="absolute top-3 right-3 text-gray-400 hover:text-white hover:cursor-pointer disabled:opacity-50 disabled:pointer-events-none transition-colors"
        >
          <X size={20} />
        </button>
        <h3 className="text-lg font-bold mb-2">{title}</h3>
        <p className="text-sm text-gray-400 mb-6">{description}</p>
        {error && <p className="text-red-400 text-sm mb-4">{error}</p>}
        <div className="flex gap-3 pt-4">
          <button
            onClick={onClose}
            disabled={loading}
            className="flex-1 bg-[#25293E] hover:bg-[#333952] hover:cursor-pointer border border-[#25293E] text-gray-300 text-sm font-medium py-2.5 rounded-lg disabled:opacity-50 disabled:pointer-events-none transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`flex-1 ${confirmClassName} hover:cursor-pointer text-sm font-medium py-2.5 rounded-lg disabled:opacity-50 disabled:pointer-events-none transition-colors flex items-center justify-center gap-2`}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader className="w-4 h-4 animate-spin" />
                {confirmLabel}
              </span>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AccountActions() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [cfModalOpen, setCfModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [cfLoading, setCfLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUnlinkCf = async () => {
    setError(null);
    setCfLoading(true);
    try {
      const res = await axios.post(`${API}/profile/unlink-cf`, {}, {
        withCredentials: true,
      });
      setUser(res.data.user);
      setCfModalOpen(false);
      navigate({ to: "/" });
    } catch (err: any) {
      setError(err.response?.data?.message || "Failed to unlink Codeforces handle.");
    } finally {
      setCfLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    setError(null);
    setDeleteLoading(true);
    try {
      await axios.delete(`${API}/profile`, { withCredentials: true });
      setUser(null);
      navigate({ to: "/" });
    } catch (err: any) {
      setError(err.response?.data?.message || "Failed to delete account.");
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <section className="mt-12">
      <div className="bg-highlight-dark border border-[#25293E] rounded-xl p-6">
        <h2 className="text-lg font-bold mb-6 text-white">Account Settings</h2>

        <div className="space-y-5">
          {/* Change Codeforces Username */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border border-[#25293E] rounded-lg bg-[#171923]">
            <div className="flex items-center gap-3">
              <User className="w-5 h-5 text-highlight-lighter shrink-0" />
              <div>
                <h3 className="font-semibold text-white">Change Codeforces Username</h3>
                <p className="text-xs text-gray-400 mt-1">
                  Unlink your Codeforces handle. Synced submissions, contest
                  history, and ratings are cleared so you can re-verify this
                  handle, a renamed handle, or a new Codeforces account via
                  Codeforces OIDC or Compilation Error. Your POTD history,
                  event participation, and wrapped stats are preserved.
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                setError(null);
                setCfModalOpen(true);
              }}
              className="bg-[#1f4e79] hover:bg-[#2a6a9e] hover:cursor-pointer border border-white/10 text-white text-sm font-semibold px-4 py-2 rounded-lg shadow-md hover:scale-105 hover:shadow-lg transition shrink-0 whitespace-nowrap w-fit"
            >
              Change Username
            </button>
          </div>

          {/* Delete Account */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border border-[#25293E] rounded-lg bg-[#171923]">
            <div className="flex items-center gap-3">
              <Trash2 className="w-5 h-5 text-red-400 shrink-0" />
              <div>
                <h3 className="font-semibold text-red-400">Delete Account</h3>
                <p className="text-xs text-gray-400 mt-1">
                  Permanently delete your account and all associated data from
                  the database. This action cannot be undone.
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                setError(null);
                setDeleteModalOpen(true);
              }}
              className="bg-red-600/20 hover:bg-red-600/40 hover:cursor-pointer border border-red-500/30 text-red-400 text-sm font-semibold px-4 py-2 rounded-lg shadow-md hover:scale-105 hover:shadow-lg transition shrink-0 whitespace-nowrap w-fit"
            >
              Delete Account
            </button>
          </div>
        </div>
      </div>

      {cfModalOpen && (
        <ConfirmationModal
          isOpen={cfModalOpen}
          onClose={() => setCfModalOpen(false)}
          title="Change Codeforces Username"
          description={
            "This will unlink your Codeforces account and clear your synced " +
            "submissions, contests, and ratings. Your local Surge data (POTD, " +
            "events, wrapped) will be kept. After confirming, you can verify " +
            "the same, renamed, or a new Codeforces handle."
          }
          error={error}
          confirmLabel="Unlink Handle"
          confirmClassName="bg-[#1f4e79] hover:bg-[#2a6a9e] border border-white/10 text-white"
          loading={cfLoading}
          onConfirm={handleUnlinkCf}
        />
      )}

      {deleteModalOpen && (
        <ConfirmationModal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Delete Account"
          description={
            "This will permanently remove your account and all associated " +
            "records from the database. You will be logged out and returned to " +
            "the login screen. This cannot be undone."
          }
          error={error}
          confirmLabel="Delete Account"
          confirmClassName="bg-red-600 hover:bg-red-500 border border-red-500/30 text-white"
          loading={deleteLoading}
          onConfirm={handleDeleteAccount}
        />
      )}
    </section>
  );
}
