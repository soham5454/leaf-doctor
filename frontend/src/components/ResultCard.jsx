const GUIDANCE_SECTIONS = [
  {
    key: 'symptoms',
    title: 'Symptoms',
    icon: 'visibility',
    cardClass: 'bg-[#FEF3C7] border-2 border-[#F59E0B] text-[#451A03]',
    iconWrapClass: 'bg-[#F59E0B] text-[#FFFDF7]',
    headingClass: 'text-[#451A03]',
  },
  {
    key: 'treatment',
    title: 'Treatment',
    icon: 'medical_services',
    cardClass: 'bg-[#DCFCE7] border-2 border-[#16A34A] text-[#052E16]',
    iconWrapClass: 'bg-[#166534] text-[#FFFDF7]',
    headingClass: 'text-[#052E16]',
  },
  {
    key: 'prevention',
    title: 'Prevention',
    icon: 'shield',
    cardClass: 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#082F49]',
    iconWrapClass: 'bg-[#075985] text-[#FFFDF7]',
    headingClass: 'text-[#082F49]',
  },
];

/**
 * Circular SVG ring displaying the AI confidence percentage.
 */
function ConfidenceRing({ confidence, isConfident }) {
  const clamped = Math.max(0, Math.min(100, Number(confidence) || 0));
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const displayValue = Number.isInteger(clamped)
    ? `${clamped}%`
    : `${clamped.toFixed(1)}%`;

  const strokeColor = isConfident ? '#15803D' : '#D97706';
  const trackColor = isConfident ? '#DCFCE7' : '#FEF3C7';
  const valueColor = isConfident ? 'text-[#0D3B22]' : 'text-[#92400E]';

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <div className="relative w-20 h-20 flex items-center justify-center">
        <svg
          className="w-20 h-20 -rotate-90"
          viewBox="0 0 80 80"
          role="img"
          aria-label={`AI confidence ${displayValue}`}
        >
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke={trackColor}
            strokeWidth="8"
          />
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <span
          className={`absolute font-display text-[17px] font-extrabold tabular-nums ${valueColor}`}
        >
          {displayValue}
        </span>
      </div>
      <span className="text-[11px] font-bold uppercase tracking-wide text-ink-warm">
        AI confidence
      </span>
    </div>
  );
}

/**
 * Displays confident diagnosis or uncertain escalation in the Sunlit Harvest
 * poster style with a circular AI confidence ring and colour-coded cards.
 */
export default function ResultCard({
  result,
  previewUrl,
  selectedFile,
  onReset,
}) {
  if (!result) return null;

  const isConfident = result.status === 'confident';
  const guidance = result.guidance ?? {};
  const isGuidanceUnavailable = result.guidance_available === false;
  const sourceLabel =
    result.source === 'model'
      ? 'Our model'
      : result.source === 'gemini'
        ? 'Gemini'
        : null;
  const sourceIcon = result.source === 'model' ? 'eco' : 'auto_awesome';

  return (
    <div className="flex-1 flex flex-col justify-between gap-5">
      <main className="flex-1 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {result.demo && (
            <div
              role="status"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FEF3C7] text-[#78350F] border-2 border-[#F59E0B] text-[13px] font-bold"
            >
              <span
                className="material-symbols-outlined icon-filled text-[18px]"
                aria-hidden="true"
              >
                science
              </span>
              <span>Demo result — not a real diagnosis</span>
            </div>
          )}

          {!result.demo && sourceLabel && (
            <div
              role="status"
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-bold ${
                result.source === 'model'
                  ? 'bg-lime text-on-lime'
                  : 'bg-forest-deep text-lime border border-lime/40'
              }`}
            >
              <span
                className="material-symbols-outlined icon-filled text-[17px]"
                aria-hidden="true"
              >
                {sourceIcon}
              </span>
              <span>Diagnosed by: {sourceLabel}</span>
            </div>
          )}
        </div>

        {/* Primary Ivory Poster Card */}
        <section className="bg-ivory text-ink rounded-3xl p-5 shadow-poster-card flex flex-col gap-4">
          {previewUrl && (
            <div className="w-full aspect-[4/3] rounded-3xl overflow-hidden bg-forest-deep flex items-center justify-center">
              <img
                src={previewUrl}
                alt={
                  selectedFile
                    ? `Uploaded leaf: ${selectedFile.name}`
                    : 'Uploaded leaf preview'
                }
                className="w-full h-full object-contain"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-4 px-1">
            <div className="min-w-0 flex flex-col gap-1">
              <h1 className="font-display text-[28px] leading-tight font-extrabold text-ink text-balance break-words">
                {isConfident
                  ? result.display_name
                  : 'Could not confirm disease'}
              </h1>
              {!isConfident &&
                result.display_name &&
                result.display_name !== 'Unknown' && (
                  <p className="text-[14px] font-bold text-[#92400E]">
                    Possible: {result.display_name}
                  </p>
                )}
            </div>

            <ConfidenceRing
              confidence={result.confidence}
              isConfident={isConfident}
            />
          </div>

          {!isConfident && (
            <p className="font-body text-[16px] leading-relaxed text-ink-warm px-1 text-pretty">
              We&apos;re not sure about this result. The photo may be unclear or
              in heavy shadow. Do not spray yet—check with a crop expert first.
            </p>
          )}
        </section>

        {isConfident ? (
          isGuidanceUnavailable ? (
            <article
              role="status"
              className="bg-ivory-warm border-2 border-forest/20 text-ink rounded-3xl p-5 shadow-poster-card flex items-start gap-3"
            >
              <span
                className="material-symbols-outlined icon-filled text-[24px] text-ink-warm shrink-0"
                aria-hidden="true"
              >
                info
              </span>
              <p className="font-body text-[16px] font-medium leading-relaxed text-ink">
                {result.guidance_message || 'Guidance is unavailable right now.'}
              </p>
            </article>
          ) : (
            /* Colour-coded Guidance Cards (only rendered when non-empty) */
            GUIDANCE_SECTIONS.map(
              ({ key, title, icon, cardClass, iconWrapClass, headingClass }) => {
                const items = guidance[key] ?? [];
                if (items.length === 0) return null;

                return (
                  <article
                    key={key}
                    className={`${cardClass} rounded-3xl p-5 shadow-poster-card flex flex-col gap-3`}
                  >
                    <header className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${iconWrapClass}`}
                      >
                        <span
                          className="material-symbols-outlined icon-filled text-[22px]"
                          aria-hidden="true"
                        >
                          {icon}
                        </span>
                      </div>
                      <h2
                        className={`font-display text-[22px] font-extrabold ${headingClass}`}
                      >
                        {title}
                      </h2>
                    </header>
                    <ul className="flex flex-col gap-2 font-body text-[16px] font-medium leading-relaxed list-disc pl-6 tabular-nums">
                      {items.map((item, index) => (
                        <li key={`${key}-${index}`}>{item}</li>
                      ))}
                    </ul>
                  </article>
                );
              }
            )
          )
        ) : (
          /* Expert Escalation Card */
          <article className="bg-[#FEF3C7] border-2 border-[#D97706] text-[#451A03] rounded-3xl p-5 shadow-poster-card flex flex-col gap-3">
            <header className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#B45309] text-[#FFFDF7] flex items-center justify-center shrink-0">
                <span
                  className="material-symbols-outlined icon-filled text-[22px]"
                  aria-hidden="true"
                >
                  support_agent
                </span>
              </div>
              <div className="flex flex-col">
                <h2 className="font-display text-[22px] leading-tight font-extrabold text-[#451A03]">
                  Ask a Crop Expert
                </h2>
                <span className="text-[14px] font-bold text-[#92400E] tabular-nums">
                  Kisan Call Center · 1800-180-1551
                </span>
              </div>
            </header>

            <p className="font-body text-[16px] font-medium leading-relaxed text-[#451A03]">
              Speak free with a Krishi Vigyan Kendra (KVK) officer in your
              language before buying any spray.
            </p>

            <a
              href="tel:18001801551"
              className="min-h-[56px] w-full px-5 py-3 rounded-full bg-[#92400E] text-[#FFFDF7] font-display text-[18px] font-extrabold inline-flex items-center justify-center gap-2.5 transition-colors duration-200 hover:bg-[#78350F] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#92400E]"
            >
              <span
                className="material-symbols-outlined icon-filled text-[22px]"
                aria-hidden="true"
              >
                call
              </span>
              <span>Call Kisan Helpline</span>
            </a>
          </article>
        )}
      </main>

      <footer className="flex flex-col items-center gap-3 pt-1">
        <button
          type="button"
          onClick={onReset}
          className="w-full min-h-[68px] px-6 py-4 rounded-full bg-lime text-on-lime font-display text-[21px] font-extrabold inline-flex items-center justify-center gap-3 shadow-sun-glow transition-all duration-200 hover:bg-lime-vivid active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime cursor-pointer"
        >
          <span
            className="material-symbols-outlined icon-filled text-[28px]"
            aria-hidden="true"
          >
            photo_camera
          </span>
          <span>{isConfident ? 'Scan Another Leaf' : 'Retake Leaf Photo'}</span>
        </button>

        <p className="text-center font-body text-[13px] font-medium text-ivory/80 leading-snug">
          This is an AI-assisted guide, not a replacement for expert advice.
        </p>
      </footer>
    </div>
  );
}
