import { useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, MessageSquareHeart } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  GuidanceFeedbackItem,
  GuidanceHelpfulChoice,
  GuidanceImplementedChoice,
  GuidanceModuleType,
  LanguageCode,
} from '../types/app.ts';

interface GuidanceFeedbackCardProps {
  language: LanguageCode;
  moduleType: GuidanceModuleType;
  guidanceSummary: string;
  recommendationId?: number | null;
  onSaved?: (item: GuidanceFeedbackItem) => void;
}

export function GuidanceFeedbackCard({
  language,
  moduleType,
  guidanceSummary,
  recommendationId = null,
  onSaved,
}: GuidanceFeedbackCardProps) {
  const isTe = language === 'te';
  const [wasHelpful, setWasHelpful] = useState<GuidanceHelpfulChoice>('yes');
  const [implementedStatus, setImplementedStatus] = useState<GuidanceImplementedChoice>('in_progress');
  const [notImplementedReason, setNotImplementedReason] = useState('');
  const [resultAchieved, setResultAchieved] = useState('');
  const [difficultyFaced, setDifficultyFaced] = useState('');
  const [additionalGuidanceNeeded, setAdditionalGuidanceNeeded] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedItem, setSavedItem] = useState<GuidanceFeedbackItem | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await authFetch('/api/guidance-feedback', {
        method: 'POST',
        body: JSON.stringify({
          recommendationId,
          moduleType,
          guidanceSummary:
            guidanceSummary.trim().slice(0, 280) ||
            (isTe ? 'AI వ్యాపార సూచన' : 'AI business guidance'),
          wasHelpful,
          implementedStatus,
          notImplementedReason: implementedStatus === 'no' ? notImplementedReason.trim() : null,
          resultAchieved: resultAchieved.trim() || null,
          difficultyFaced: difficultyFaced.trim() || null,
          additionalGuidanceNeeded: additionalGuidanceNeeded.trim() || null,
          language,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          body?.error ||
            (isTe
              ? 'మీ అభిప్రాయాన్ని సేవ్ చేయలేకపోయాము. దయచేసి మళ్ళీ ప్రయత్నించండి.'
              : 'Could not save your feedback. Please try again.'),
        );
      }
      if (body?.item) {
        setSavedItem(body.item as GuidanceFeedbackItem);
        onSaved?.(body.item as GuidanceFeedbackItem);
      }
      setExpanded(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'అభిప్రాయం సేవ్ కాలేదు.'
            : 'Failed to save feedback.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (savedItem) {
    return (
      <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-sm text-emerald-950">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              {isTe
                ? 'ధన్యవాదాలు! మీ అభిప్రాయం సేవ్ అయింది.'
                : 'Thank you! Your feedback has been saved.'}
            </p>
            <p className="text-xs text-emerald-800 mt-0.5">
              {isTe
                ? 'మీ తదుపరి సలహాలను మరింత సులభంగా, మీ అనుభవానికి తగ్గట్లు ఇస్తాము. మీ డ్యాష్‌బోర్డ్‌లో దీనిని ఎప్పుడైనా అప్‌డేట్ చేయవచ్చు.'
                : 'Future AI guidance will learn from this experience to give you more practical steps. You can update progress anytime on your Dashboard.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setSavedItem(null);
            setExpanded(true);
          }}
          className="text-xs font-semibold text-[#14532D] hover:underline shrink-0 self-start sm:self-center"
        >
          {isTe ? 'మళ్ళీ అభిప్రాయం ఇవ్వండి' : 'Share Another Update'}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-[#E2E8E5] bg-[#F6F8F7] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareHeart className="w-4 h-4 text-[#14532D] shrink-0" />
          <div>
            <p className="text-xs font-semibold text-[#111827]">
              {isTe
                ? 'ఈ సలహాపై మీ అభిప్రాయం (వ్యాపార యజమాని కోసం మాత్రమే)'
                : 'Entrepreneur Guidance Feedback (Private to Your Account)'}
            </p>
            <p className="text-[11px] text-gray-600">
              {isTe
                ? 'మీ అనుభవం చెబితే, తదుపరి AI సలహాలను ఇంకా బాగా ఇస్తాము. ఇది మీ లెక్కలను మార్చదు.'
                : 'Share how this suggestion worked for you so future AI guidance improves. This never alters your financial ledger.'}
            </p>
          </div>
        </div>
        {!expanded && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="px-3 py-1.5 rounded-lg bg-white border border-[#14532D]/30 text-xs font-semibold text-[#14532D] hover:bg-emerald-50 shrink-0"
          >
            {isTe ? 'అభిప్రాయం చెప్పండి' : 'Give Feedback'}
          </button>
        )}
      </div>

      {expanded && (
        <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-[#E2E8E5]">
          {error && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Q1: Helpful? */}
            <div>
              <p className="text-xs font-semibold text-gray-700 mb-1.5">
                {isTe ? '1. ఈ సలహా మీకు ఉపయోగపడిందా?' : '1. Was this guidance helpful?'}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { value: 'yes', en: 'Yes', te: 'అవును' },
                    { value: 'partially', en: 'Partially', te: 'కొంతవరకు' },
                    { value: 'no', en: 'No', te: 'కాదు' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setWasHelpful(opt.value)}
                    className={`py-2 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                      wasHelpful === opt.value
                        ? 'bg-[#14532D] border-[#14532D] text-white'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {isTe ? opt.te : opt.en}
                  </button>
                ))}
              </div>
            </div>

            {/* Q2: Implemented? */}
            <div>
              <p className="text-xs font-semibold text-gray-700 mb-1.5">
                {isTe ? '2. ఈ సూచనను మీరు అమలు చేశారా?' : '2. Did you implement this suggestion?'}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { value: 'yes', en: 'Yes', te: 'అవును' },
                    { value: 'in_progress', en: 'In Progress', te: 'చేస్తున్నాను' },
                    { value: 'no', en: 'No', te: 'కాదు' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setImplementedStatus(opt.value)}
                    className={`py-2 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                      implementedStatus === opt.value
                        ? 'bg-[#14532D] border-[#14532D] text-white'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {isTe ? opt.te : opt.en}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Non-judgmental follow-up when not implemented */}
          {implementedStatus === 'no' && (
            <div className="p-3 rounded-lg bg-white border border-amber-200/80">
              <label className="block text-xs font-semibold text-gray-800 mb-1">
                {isTe
                  ? 'పర్వాలేదు — దీనిని ఇప్పుడు చేయడం ఎందుకు కష్టంగా అనిపించింది?'
                  : 'No worries — what made it difficult to try this suggestion right now?'}
              </label>
              <p className="text-[11px] text-gray-500 mb-1.5">
                {isTe
                  ? 'సమయం లేకపోవడం, డబ్బు సమస్య లేదా వేరే కారణం ఏదైనా పంచుకోవచ్చు. మీ పరిస్థితికి తగ్గట్టు సులభమైన సలహా ఇస్తాము.'
                  : 'Every business moves at its own pace. Sharing the reason helps us suggest simpler, more realistic options next time.'}
              </p>
              <textarea
                rows={2}
                value={notImplementedReason}
                onChange={(e) => setNotImplementedReason(e.target.value)}
                placeholder={
                  isTe
                    ? 'ఉదా: ప్రస్తుతం చేతిలో డబ్బు తక్కువగా ఉంది, లేదా సరుకు దొరకలేదు...'
                    : 'e.g., Busy week, limited cash right now, or supplier was closed...'
                }
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {isTe ? '3. మీకు ఏ ఫలితం వచ్చింది?' : '3. What result did you get?'}
              </label>
              <textarea
                rows={2}
                value={resultAchieved}
                onChange={(e) => setResultAchieved(e.target.value)}
                placeholder={
                  isTe
                    ? 'ఉదా: కస్టమర్లు పెరిగారు, ఖర్చు తగ్గింది...'
                    : 'e.g., Saved ₹500 on transport, more repeat buyers...'
                }
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {isTe ? '4. మీకు ఏ ఇబ్బంది ఎదురైంది?' : '4. What difficulty did you face?'}
              </label>
              <textarea
                rows={2}
                value={difficultyFaced}
                onChange={(e) => setDifficultyFaced(e.target.value)}
                placeholder={
                  isTe
                    ? 'ఉదా: అప్పులు వసూలు చేయడం కష్టమైంది...'
                    : 'e.g., Customers asked for credit, hard to track daily...'
                }
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {isTe ? '5. మీకు ఇంకా ఏ సలహా కావాలి?' : '5. What additional guidance do you need?'}
              </label>
              <textarea
                rows={2}
                value={additionalGuidanceNeeded}
                onChange={(e) => setAdditionalGuidanceNeeded(e.target.value)}
                placeholder={
                  isTe
                    ? 'ఉదా: ధరలు ఎలా నిర్ణయించాలి, లోన్ వివరాలు...'
                    : 'e.g., How to price items fairly, simple ledger tips...'
                }
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setExpanded(false)}
              className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              {isTe ? 'మూసివేయి' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isTe ? 'అభిప్రాయం సేవ్ చేయండి' : 'Save Feedback'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
