import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MessageSquareHeart, Pencil, Trash2, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../lib/firebase.ts';
import type {
  GuidanceFeedbackItem,
  GuidanceFeedbackStats,
  GuidanceHelpfulChoice,
  GuidanceImplementedChoice,
  LanguageCode,
} from '../types/app.ts';

interface GuidanceFeedbackDashboardSectionProps {
  language: LanguageCode;
  isAuthenticated?: boolean;
}

const MODULE_LABELS: Record<string, { en: string; te: string }> = {
  advisor: { en: 'AI Advisor', te: 'AI సలహాదారు' },
  loss_recovery: { en: 'Loss Recovery', te: 'నష్ట నివారణ' },
  sahayak: { en: 'Sahayak', te: 'సహాయక్' },
  voice: { en: 'Voice Assistant', te: 'వాయిస్ సహాయకుడు' },
  start_plan: { en: 'Start Plan', te: 'ప్రారంభ ప్రణాళిక' },
  product_quality: { en: 'Quality & Profit', te: 'నాణ్యత & లాభం' },
  financial_explain: { en: 'Financial Summary AI', te: 'ఆర్థిక వివరణ' },
};

export function GuidanceFeedbackDashboardSection({
  language,
  isAuthenticated = true,
}: GuidanceFeedbackDashboardSectionProps) {
  const isTe = language === 'te';
  const [items, setItems] = useState<GuidanceFeedbackItem[]>([]);
  const [stats, setStats] = useState<GuidanceFeedbackStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editHelpful, setEditHelpful] = useState<GuidanceHelpfulChoice>('yes');
  const [editStatus, setEditStatus] = useState<GuidanceImplementedChoice>('in_progress');
  const [editReason, setEditReason] = useState('');
  const [editResult, setEditResult] = useState('');
  const [editDifficulty, setEditDifficulty] = useState('');
  const [editAdditional, setEditAdditional] = useState('');
  const [saving, setSaving] = useState(false);

  const loadFeedback = async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/guidance-feedback');
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          body?.error ||
            (isTe ? 'అభిప్రాయ చరిత్ర లోడ్ కాలేదు.' : 'Failed to load feedback history.'),
        );
      }
      setItems((body?.feedback as GuidanceFeedbackItem[]) ?? []);
      setStats((body?.stats as GuidanceFeedbackStats) ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'అభిప్రాయ చరిత్ర లోడ్ కాలేదు.'
            : 'Unable to load your feedback history.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFeedback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const startEdit = (item: GuidanceFeedbackItem) => {
    setEditingId(item.id);
    setEditHelpful(item.wasHelpful);
    setEditStatus(item.implementedStatus);
    setEditReason(item.notImplementedReason ?? '');
    setEditResult(item.resultAchieved ?? '');
    setEditDifficulty(item.difficultyFaced ?? '');
    setEditAdditional(item.additionalGuidanceNeeded ?? '');
  };

  const saveEdit = async (id: number) => {
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch(`/api/guidance-feedback/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          wasHelpful: editHelpful,
          implementedStatus: editStatus,
          notImplementedReason: editStatus === 'no' ? editReason.trim() || null : null,
          resultAchieved: editResult.trim() || null,
          difficultyFaced: editDifficulty.trim() || null,
          additionalGuidanceNeeded: editAdditional.trim() || null,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          body?.error ||
            (isTe ? 'అభిప్రాయం అప్‌డేట్ కాలేదు.' : 'Failed to update feedback.'),
        );
      }
      setItems((body?.feedback as GuidanceFeedbackItem[]) ?? []);
      setStats((body?.stats as GuidanceFeedbackStats) ?? null);
      setEditingId(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'అభిప్రాయం అప్‌డేట్ కాలేదు.'
            : 'Failed to update feedback.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/guidance-feedback/${id}`, { method: 'DELETE' });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          body?.error ||
            (isTe ? 'అభిప్రాయం తొలగించలేకపోయాము.' : 'Failed to delete feedback.'),
        );
      }
      setItems((body?.feedback as GuidanceFeedbackItem[]) ?? []);
      setStats((body?.stats as GuidanceFeedbackStats) ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'అభిప్రాయం తొలగించలేకపోయాము.'
            : 'Failed to delete feedback.',
      );
    }
  };

  const helpfulLabel = (v: GuidanceHelpfulChoice) => {
    if (v === 'yes') return isTe ? 'అవును' : 'Yes';
    if (v === 'partially') return isTe ? 'కొంతవరకు' : 'Partially';
    return isTe ? 'కాదు' : 'No';
  };

  const statusLabel = (v: GuidanceImplementedChoice) => {
    if (v === 'yes') return isTe ? 'అమలు చేశాను' : 'Implemented';
    if (v === 'in_progress') return isTe ? 'చేస్తున్నాను' : 'In Progress';
    return isTe ? 'ఇంకా చేయలేదు' : 'Not Implemented';
  };

  const statusBadgeCls = (v: GuidanceImplementedChoice) => {
    if (v === 'yes') return 'bg-emerald-100 text-emerald-900 border-emerald-200';
    if (v === 'in_progress') return 'bg-blue-100 text-blue-900 border-blue-200';
    return 'bg-amber-100 text-amber-900 border-amber-200';
  };

  return (
    <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#111827] flex items-center gap-2">
            <MessageSquareHeart className="w-4 h-4 text-[#14532D]" />
            <span>
              {isTe
                ? `మీ సలహా పురోగతి & అభిప్రాయాలు (${items.length})`
                : `Your Guidance Feedback & Progress (${items.length})`}
            </span>
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {isTe
              ? 'ఇది మీ వ్యక్తిగత ఖాతాకు మాత్రమే కనిపిస్తుంది. AI ఇచ్చిన సూచనలను మీరు అమలు చేసిన పురోగతిని ఇక్కడ చూడవచ్చు.'
              : 'Private to your entrepreneur account. Track which AI suggestions you tried, results achieved, and progress over time.'}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{isTe ? 'లోడ్ అవుతోంది...' : 'Loading your feedback history...'}</span>
        </div>
      ) : items.length === 0 ? (
        <p className="text-xs text-gray-500 py-6 text-center bg-[#F6F8F7] rounded-lg border border-dashed border-gray-300">
          {isTe
            ? 'ఇంకా అభిప్రాయాలు నమోదు కాలేదు. AI సలహాదారు, సహాయక్ లేదా నష్ట నివారణ సలహా కింద ఉన్న "అభిప్రాయం చెప్పండి" బటన్ నొక్కి మీ అనుభవం పంచుకోండి.'
            : 'No guidance feedback recorded yet. Click "Give Feedback" below any AI recommendation to track your progress.'}
        </p>
      ) : (
        <div className="space-y-5">
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-[#F6F8F7]">
                <span className="text-[11px] text-gray-500 block">
                  {isTe ? 'మొత్తం అభిప్రాయాలు' : 'Total Feedback'}
                </span>
                <span className="font-mono-num text-xl font-bold text-[#111827]">{stats.total}</span>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50/70">
                <span className="text-[11px] text-emerald-800 block">
                  {isTe ? 'అమలు చేసినవి' : 'Implemented'}
                </span>
                <span className="font-mono-num text-xl font-bold text-[#14532D]">
                  {stats.implementationCounts.yes}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-blue-50/70">
                <span className="text-[11px] text-blue-800 block">
                  {isTe ? 'ప్రగతిలో ఉన్నవి' : 'In Progress'}
                </span>
                <span className="font-mono-num text-xl font-bold text-blue-900">
                  {stats.implementationCounts.in_progress}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50/40">
                <span className="text-[11px] text-gray-600 block">
                  {isTe ? 'ఉపయోగపడినవి' : 'Rated Helpful'}
                </span>
                <span className="font-mono-num text-xl font-bold text-[#11182D]">
                  {stats.helpfulCounts.yes}
                </span>
              </div>
            </div>
          )}

          {stats && stats.timeline.length > 0 && (
            <div className="border border-[#E2E8E5] rounded-xl p-4">
              <h3 className="text-xs font-semibold text-[#111827] mb-3">
                {isTe ? 'నెలవారీ అమలు పురోగతి' : 'Progress Over Time'}
              </h3>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={stats.timeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="implemented"
                      name={isTe ? 'అమలు చేశాను' : 'Implemented'}
                      fill="#14532D"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="inProgress"
                      name={isTe ? 'చేస్తున్నాను' : 'In Progress'}
                      fill="#2563EB"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="notImplemented"
                      name={isTe ? 'ఇంకా చేయలేదు' : 'Not Implemented'}
                      fill="#D97706"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="divide-y divide-[#E2E8E5]">
            {items.map((item) => {
              const mod = MODULE_LABELS[item.moduleType] ?? { en: item.moduleType, te: item.moduleType };
              const isEditing = editingId === item.id;
              return (
                <div key={item.id} className="py-3.5 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-semibold text-[#14532D]">
                          {isTe ? mod.te : mod.en}
                        </span>
                        <span className={`px-2 py-0.5 rounded border font-semibold ${statusBadgeCls(item.implementedStatus)}`}>
                          {statusLabel(item.implementedStatus)}
                        </span>
                        <span className="text-gray-500">
                          {isTe ? 'ఉపయోగం:' : 'Helpful:'} {helpfulLabel(item.wasHelpful)}
                        </span>
                        <span className="text-gray-400 font-mono-num">
                          {new Date(item.createdAt).toLocaleDateString(isTe ? 'te-IN' : 'en-IN')}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#111827]">{item.guidanceSummary}</p>
                    </div>
                    {!isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="p-1.5 text-gray-400 hover:text-[#14532D]"
                          aria-label={isTe ? 'అప్‌డేట్ చేయండి' : 'Update feedback'}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600"
                          aria-label={isTe ? 'తొలగించండి' : 'Delete feedback'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="p-3 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-2.5 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-semibold text-gray-700 mb-1">
                            {isTe ? 'ఉపయోగపడిందా?' : 'Was it helpful?'}
                          </label>
                          <select
                            value={editHelpful}
                            onChange={(e) => setEditHelpful(e.target.value as GuidanceHelpfulChoice)}
                            className="w-full px-2.5 py-1.5 rounded border border-gray-300 bg-white"
                          >
                            <option value="yes">{isTe ? 'అవును' : 'Yes'}</option>
                            <option value="partially">{isTe ? 'కొంతవరకు' : 'Partially'}</option>
                            <option value="no">{isTe ? 'కాదు' : 'No'}</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-gray-700 mb-1">
                            {isTe ? 'అమలు స్థితి' : 'Implementation status'}
                          </label>
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value as GuidanceImplementedChoice)}
                            className="w-full px-2.5 py-1.5 rounded border border-gray-300 bg-white"
                          >
                            <option value="yes">{isTe ? 'అమలు చేశాను' : 'Yes (Implemented)'}</option>
                            <option value="in_progress">{isTe ? 'చేస్తున్నాను' : 'In Progress'}</option>
                            <option value="no">{isTe ? 'కాదు' : 'No (Not yet)'}</option>
                          </select>
                        </div>
                      </div>
                      {editStatus === 'no' && (
                        <input
                          type="text"
                          value={editReason}
                          onChange={(e) => setEditReason(e.target.value)}
                          placeholder={isTe ? 'ఇంకా చేయలేకపోవడానికి కారణం...' : 'Reason not implemented yet...'}
                          className="w-full px-2.5 py-1.5 rounded border border-gray-300 bg-white"
                        />
                      )}
                      <input
                        type="text"
                        value={editResult}
                        onChange={(e) => setEditResult(e.target.value)}
                        placeholder={isTe ? 'మీకు వచ్చిన ఫలితం...' : 'Result achieved...'}
                        className="w-full px-2.5 py-1.5 rounded border border-gray-300 bg-white"
                      />
                      <input
                        type="text"
                        value={editDifficulty}
                        onChange={(e) => setEditDifficulty(e.target.value)}
                        placeholder={isTe ? 'ఎదురైన ఇబ్బంది...' : 'Difficulty faced...'}
                        className="w-full px-2.5 py-1.5 rounded border border-gray-300 bg-white"
                      />
                      <input
                        type="text"
                        value={editAdditional}
                        onChange={(e) => setEditAdditional(e.target.value)}
                        placeholder={isTe ? 'అవసరమైన అదనపు సలహా...' : 'Additional guidance needed...'}
                        className="w-full px-2.5 py-1.5 rounded border border-gray-300 bg-white"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1 rounded border border-gray-300 bg-white text-gray-700 inline-flex items-center gap-1"
                        >
                          <X className="w-3 h-3" />
                          <span>{isTe ? 'రద్దు' : 'Cancel'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => saveEdit(item.id)}
                          className="px-3 py-1 rounded bg-[#14532D] text-white font-semibold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{isTe ? 'సేవ్ చేయండి' : 'Save Update'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-gray-600">
                      {item.notImplementedReason && (
                        <p>
                          <span className="font-semibold text-gray-700">
                            {isTe ? 'కారణం: ' : 'Reason not tried yet: '}
                          </span>
                          {item.notImplementedReason}
                        </p>
                      )}
                      {item.resultAchieved && (
                        <p>
                          <span className="font-semibold text-emerald-800">
                            {isTe ? 'ఫలితం: ' : 'Result: '}
                          </span>
                          {item.resultAchieved}
                        </p>
                      )}
                      {item.difficultyFaced && (
                        <p>
                          <span className="font-semibold text-amber-800">
                            {isTe ? 'ఇబ్బంది: ' : 'Difficulty: '}
                          </span>
                          {item.difficultyFaced}
                        </p>
                      )}
                      {item.additionalGuidanceNeeded && (
                        <p>
                          <span className="font-semibold text-[#14532D]">
                            {isTe ? 'అదనపు సలహా: ' : 'Needs guidance on: '}
                          </span>
                          {item.additionalGuidanceNeeded}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
