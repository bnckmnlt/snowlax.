import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Mic,
  Plus,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import type { ResumeVoiceProfile } from '../types/career';
import { scanResumeWithAi } from '../services/careerAiApi';

interface ResumeVoiceProfilePanelProps {
  profile: ResumeVoiceProfile;
  onChangeProfile: (next: ResumeVoiceProfile) => void;
  onBackToPipeline?: () => void;
}

const VOICE_PRESETS: Array<{ label: string; sample: string; notes: string }> = [
  {
    label: 'Direct & Conversational',
    sample:
      'Usually when I walk through a project, I start with what was broken for users and how I tracked down the root cause. I keep my sentences pretty short and practical so it sounds like a real conversation with a teammate.',
    notes: 'Short to medium spoken sentences, natural transitions ("Usually", "So what I did was"), zero corporate buzzwords.',
  },
  {
    label: 'Structured First-Person Builder',
    sample:
      'In my last role I owned the frontend architecture, and the main challenge we hit was slow page loads on complex dashboards. I partnered with backend to batch the queries, which cut load times in half.',
    notes: 'Clear cause-and-effect structure, concrete ownership verbs ("I owned", "I partnered"), easy to pronounce aloud.',
  },
  {
    label: 'Calm & Thoughtful Explainer',
    sample:
      'The way I approach ambiguous requirements is by writing a quick prototype first, then checking trade-offs with design and product before we commit. That helps everyone see edge cases early.',
    notes: 'Calm, measured pacing, explains reasoning step-by-step using everyday words.',
  },
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] ?? '' : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read uploaded PDF file.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read uploaded text file.'));
    reader.readAsText(file);
  });
}

export const ResumeVoiceProfilePanel: React.FC<ResumeVoiceProfilePanelProps> = ({
  profile,
  onChangeProfile,
  onBackToPipeline,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [pendingPdfBase64, setPendingPdfBase64] = useState<string | null>(null);

  const updateField = <K extends keyof ResumeVoiceProfile>(
    key: K,
    value: ResumeVoiceProfile[K]
  ) => {
    onChangeProfile({
      ...profile,
      [key]: value,
      updatedAtMs: Date.now(),
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);
    setScanSuccess(null);

    if (file.size > 6 * 1024 * 1024) {
      setScanError('Please choose a PDF or text file under 6 MB.');
      return;
    }

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    try {
      if (isPdf) {
        const b64 = await readFileAsBase64(file);
        setPendingPdfBase64(b64);
        onChangeProfile({
          ...profile,
          sourceFileName: file.name,
          updatedAtMs: Date.now(),
        });
        await runAiResumeScan({
          mimeType: 'application/pdf',
          base64Data: b64,
          fileName: file.name,
        });
      } else {
        const text = await readFileAsText(file);
        setPendingPdfBase64(null);
        onChangeProfile({
          ...profile,
          sourceFileName: file.name,
          rawResumeText: text.slice(0, 24_000),
          updatedAtMs: Date.now(),
        });
        await runAiResumeScan({
          resumeText: text.slice(0, 24_000),
          fileName: file.name,
        });
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to read selected file.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const runAiResumeScan = async (override?: {
    mimeType?: string;
    base64Data?: string;
    resumeText?: string;
    fileName?: string;
  }) => {
    setScanError(null);
    setScanSuccess(null);

    const usePdf = Boolean(override?.base64Data || pendingPdfBase64);
    const textToScan = (override?.resumeText ?? profile.rawResumeText).trim();

    if (!usePdf && !textToScan) {
      setScanError('Upload a PDF/TXT resume or paste your resume text below before scanning.');
      return;
    }

    setIsScanning(true);
    try {
      const scanned = await scanResumeWithAi(
        usePdf
          ? {
              mimeType: 'application/pdf',
              base64Data: override?.base64Data ?? pendingPdfBase64 ?? '',
            }
          : {
              resumeText: textToScan,
            }
      );

      onChangeProfile({
        ...profile,
        sourceFileName: override?.fileName ?? profile.sourceFileName,
        rawResumeText: override?.resumeText ?? profile.rawResumeText,
        candidateName: scanned.candidateName || profile.candidateName,
        candidateHeadline: scanned.candidateHeadline || profile.candidateHeadline,
        summary: scanned.summary || profile.summary,
        coreSkills: scanned.coreSkills.length > 0 ? scanned.coreSkills : profile.coreSkills,
        experienceHighlights:
          scanned.experienceHighlights.length > 0
            ? scanned.experienceHighlights
            : profile.experienceHighlights,
        updatedAtMs: Date.now(),
      });

      setScanSuccess(
        `Scanned ${override?.fileName || 'resume'} and extracted ${scanned.coreSkills.length} skills & ${scanned.experienceHighlights.length} experience highlights.`
      );
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Could not scan resume with AI right now.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleAddSkill = () => {
    const trimmed = newSkillInput.trim();
    if (!trimmed) return;
    if (!profile.coreSkills.includes(trimmed)) {
      updateField('coreSkills', [...profile.coreSkills, trimmed]);
    }
    setNewSkillInput('');
  };

  const handleRemoveSkill = (skill: string) => {
    updateField(
      'coreSkills',
      profile.coreSkills.filter((s) => s !== skill)
    );
  };

  return (
    <div className="h-full overflow-y-auto bg-[#F8F9FB] px-5 py-6 lg:px-8">
      <div className="mx-auto max-w-[1120px]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold text-[#0F2942]">
              AI-Assisted Candidate Profile &amp; Spoken Voice Calibration
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
              Scan your PDF resume once, then tailor answers in your own voice.
            </h2>
          </div>

          {onBackToPipeline && (
            <button
              type="button"
              onClick={onBackToPipeline}
              className="min-h-[38px] rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] whitespace-nowrap shrink-0"
            >
              Back to Role Pipeline
            </button>
          )}
        </div>

        {scanError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{scanError}</span>
          </div>
        )}

        {scanSuccess && !scanError && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{scanSuccess}</span>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* =================================================================
              LEFT COLUMN (Span 7): PDF / Resume Scanner & Extracted Facts
             ================================================================= */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-[#0F2942]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  01. Resume / PDF Scanner
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  id="resume-file-upload"
                  type="file"
                  accept=".pdf,.txt,.md,application/pdf,text/plain"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <label
                  htmlFor="resume-file-upload"
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0 text-[#0F2942]" aria-hidden="true" />
                  <span>{isScanning ? 'Scanning PDF...' : 'Upload PDF / TXT'}</span>
                </label>

                <button
                  type="button"
                  onClick={() => runAiResumeScan()}
                  disabled={isScanning}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 shrink-0 ${isScanning ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isScanning ? 'Scanning...' : 'Scan Pasted Text'}</span>
                </button>
              </div>
            </div>

            {profile.sourceFileName && (
              <p className="mt-3 font-mono text-xs text-slate-500">
                Last scanned file: {profile.sourceFileName}
              </p>
            )}

            {/* Paste Resume Fallback */}
            <div className="mt-4">
              <label
                htmlFor="resume-raw-text"
                className="block text-xs font-semibold text-slate-700"
              >
                Or paste resume text / LinkedIn experience summary
              </label>
              <textarea
                id="resume-raw-text"
                rows={4}
                value={profile.rawResumeText}
                onChange={(e) => {
                  setPendingPdfBase64(null);
                  updateField('rawResumeText', e.target.value);
                }}
                placeholder="Paste your resume text here if you don't have a PDF handy, then click Scan Pasted Text..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Structured Extracted Fields (Editable) */}
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-candidate-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Your Name
                </label>
                <input
                  id="profile-candidate-name"
                  type="text"
                  value={profile.candidateName}
                  onChange={(e) => updateField('candidateName', e.target.value)}
                  placeholder="e.g., Alex Rivera"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-headline"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Primary Role Headline
                </label>
                <input
                  id="profile-headline"
                  type="text"
                  value={profile.candidateHeadline}
                  onChange={(e) => updateField('candidateHeadline', e.target.value)}
                  placeholder="e.g., Senior Full-Stack & Frontend Engineer"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="profile-summary"
                className="block text-xs font-semibold text-slate-700"
              >
                Extracted Background Summary
              </label>
              <textarea
                id="profile-summary"
                rows={2}
                value={profile.summary}
                onChange={(e) => updateField('summary', e.target.value)}
                placeholder="Concise summary extracted from your PDF resume (or write 1–2 sentences)..."
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Core Skills */}
            <div className="mt-4">
              <label
                htmlFor="profile-add-skill"
                className="block text-xs font-semibold text-slate-700"
              >
                Core Skills ({profile.coreSkills.length})
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="profile-add-skill"
                  type="text"
                  value={newSkillInput}
                  onChange={(e) => setNewSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSkill();
                    }
                  }}
                  placeholder="Add a skill (e.g., TypeScript, React, SQL)..."
                  className="h-9 flex-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddSkill}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>

              {profile.coreSkills.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-700">
                  {profile.coreSkills.map((skill) => (
                    <span key={skill} className="inline-flex items-center gap-1 font-medium">
                      <span>{skill}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill)}
                        aria-label={`Remove skill ${skill}`}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Key Quantified Experience Highlights */}
            <div className="mt-4">
              <label
                htmlFor="profile-highlights"
                className="block text-xs font-semibold text-slate-700"
              >
                Key Experience Highlights (one achievement per line — woven into interview answers)
              </label>
              <textarea
                id="profile-highlights"
                rows={4}
                value={profile.experienceHighlights.join('\n')}
                onChange={(e) =>
                  updateField(
                    'experienceHighlights',
                    e.target.value
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean)
                  )
                }
                placeholder="Built multi-tenant analytics dashboard reducing query time by 42%&#10;Led migration of legacy checkout flow for 120k daily users"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
              />
            </div>
          </section>

          {/* =================================================================
              RIGHT COLUMN (Span 5): Natural Sentence Structure & Voice Coach
             ================================================================= */}
          <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <div>
              <div className="flex items-center gap-2 border-b border-slate-200 pb-4">
                <Mic className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  02. Your Spoken Sentence Structure
                </h3>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Most AI interview tools rewrite your thoughts into stiff, robotic paragraphs that
                feel unnatural to pronounce out loud. Provide 2–4 sentences in the exact cadence
                you naturally construct sentences—<strong>snowlax.</strong> adopts your personal
                phrasing while fixing grammatical slips.
              </p>

              {/* Quick Starter Cadence Presets */}
              <div className="mt-4">
                <p className="text-xs font-semibold text-slate-700">
                  Load a starter cadence (or write your own below)
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {VOICE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        onChangeProfile({
                          ...profile,
                          voiceSample: preset.sample,
                          speakingStyleNotes: preset.notes,
                          updatedAtMs: Date.now(),
                        })
                      }
                      className="rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <label
                  htmlFor="voice-sample-textarea"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Your Natural Sentence Structure Sample
                </label>
                <textarea
                  id="voice-sample-textarea"
                  rows={5}
                  value={profile.voiceSample}
                  onChange={(e) => updateField('voiceSample', e.target.value)}
                  placeholder="Write 2–4 sentences exactly how you naturally talk in an interview—for example: 'Usually when I tackle a bug, I check the logs first and talk with whoever touched that service recently. I prefer keeping things simple so the team can ship fast...'"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2.5 text-base sm:text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="mt-4">
                <label
                  htmlFor="speaking-style-notes"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Pronunciation &amp; Phrasing Preferences
                </label>
                <textarea
                  id="speaking-style-notes"
                  rows={3}
                  value={profile.speakingStyleNotes}
                  onChange={(e) => updateField('speakingStyleNotes', e.target.value)}
                  placeholder="e.g., Avoid long multi-clause sentences or tongue-twister jargon; keep contractions like I've / we're; fix tense & preposition grammar."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500">
              Saved automatically on this device. Resume scans run statelessly so your documents are
              never retained externally.
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
