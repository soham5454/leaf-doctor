import { useEffect, useRef, useState } from 'react';
import { predictDisease } from './api.js';
import ImageUploader from './components/ImageUploader.jsx';
import ResultCard from './components/ResultCard.jsx';

export default function App() {
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'result' | 'error'
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const requestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleReset = () => {
    // Invalidate any in-flight request so a cancelled scan cannot overwrite UI state
    requestIdRef.current += 1;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setResult(null);
    setErrorMessage('');
    setStatus('idle');
  };

  const handleDiagnose = async (file, crop = 'Other/not sure') => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    const objectUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(objectUrl);
    setResult(null);
    setErrorMessage('');
    setStatus('loading');

    try {
      const data = await predictDisease(file, crop);
      if (requestIdRef.current !== requestId) return;
      setResult(data);
      setStatus('result');
    } catch (error) {
      if (requestIdRef.current !== requestId) return;
      setErrorMessage(
        error?.message || 'Something went wrong. Please try again.'
      );
      setStatus('error');
    }
  };

  const isResultConfident = result?.status === 'confident';

  return (
    <div className="bg-forest text-ivory font-body antialiased min-h-screen">
      <div className="max-w-md mx-auto min-h-screen flex flex-col justify-between px-5 py-6 gap-6">
        {/* Header */}
        <header className="flex items-center justify-between gap-3">
          {status === 'idle' ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-full bg-lime text-on-lime flex items-center justify-center shadow-sun-glow shrink-0">
                  <span
                    className="material-symbols-outlined icon-filled text-[26px]"
                    aria-hidden="true"
                  >
                    spa
                  </span>
                </div>
                <span className="font-display text-[24px] font-extrabold tracking-tight text-ivory truncate">
                  Leaf Doctor
                </span>
              </div>
              <span className="shrink-0 px-3.5 py-1.5 rounded-full bg-forest-deep text-lime text-[14px] font-bold">
                India Crop Care
              </span>
            </>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleReset}
                aria-label="Go back to camera"
                className="w-12 h-12 rounded-full bg-forest-deep text-lime inline-flex items-center justify-center shrink-0 transition-colors duration-200 hover:bg-lime hover:text-on-lime focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime cursor-pointer"
              >
                <span
                  className="material-symbols-outlined text-[24px]"
                  aria-hidden="true"
                >
                  arrow_back
                </span>
              </button>
              <span className="font-display text-[24px] font-extrabold tracking-tight text-ivory truncate">
                {status === 'loading' && 'Analysing Leaf'}
                {status === 'result' &&
                  (isResultConfident ? 'Diagnosis Result' : 'Scan Unclear')}
                {status === 'error' && 'Scan Failed'}
              </span>
            </div>
          )}
        </header>

        {/* Idle / Upload Screen */}
        {status === 'idle' && <ImageUploader onDiagnose={handleDiagnose} />}

        {/* Analysing Screen: Animated scanning beam, no checklist or progress % */}
        {status === 'loading' && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <main className="flex-1 flex flex-col justify-center gap-5">
              <section
                role="status"
                aria-live="polite"
                className="bg-ivory text-ink rounded-3xl p-5 shadow-poster-card flex flex-col gap-5"
              >
                {previewUrl && (
                  <div className="relative w-full aspect-[4/3] rounded-3xl overflow-hidden bg-forest-deep flex items-center justify-center">
                    <img
                      src={previewUrl}
                      alt={
                        selectedFile
                          ? `Uploaded leaf: ${selectedFile.name}`
                          : 'Uploaded leaf preview'
                      }
                      className="w-full h-full object-contain"
                    />
                    {/* Animated scanning beam */}
                    <div
                      className="pointer-events-none absolute inset-0 overflow-hidden"
                      aria-hidden="true"
                    >
                      <div className="scan-beam w-full h-1/4 bg-gradient-to-b from-transparent via-lime/35 to-lime/80 border-b-[3px] border-lime shadow-[0_8px_24px_rgba(190,242,100,0.85)]" />
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-2 px-1 text-center">
                  <h1 className="font-display text-[30px] leading-tight font-extrabold text-ink text-balance">
                    Analysing your leaf...
                  </h1>
                  <p className="font-body text-[17px] leading-normal text-ink-warm text-pretty">
                    Hold on for a few seconds while we examine the photo.
                  </p>
                </div>
              </section>
            </main>

            <footer className="flex flex-col items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleReset}
                className="py-2.5 px-6 text-[16px] font-bold text-lime underline underline-offset-4 hover:text-ivory transition-colors duration-200 cursor-pointer"
              >
                Cancel Scan
              </button>
            </footer>
          </div>
        )}

        {/* Diagnosis / Uncertain Result Screen */}
        {status === 'result' && (
          <ResultCard
            result={result}
            previewUrl={previewUrl}
            selectedFile={selectedFile}
            onReset={handleReset}
          />
        )}

        {/* Error Screen */}
        {status === 'error' && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <main className="flex-1 flex flex-col justify-center gap-5">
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

                <div
                  role="alert"
                  className="rounded-2xl bg-[#FEE2E2] border-2 border-[#DC2626] p-4 flex flex-col gap-2 text-[#7F1D1D]"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="material-symbols-outlined icon-filled text-[24px] text-[#DC2626] shrink-0"
                      aria-hidden="true"
                    >
                      error
                    </span>
                    <h1 className="font-display text-[22px] font-extrabold text-[#7F1D1D]">
                      Could not check this leaf
                    </h1>
                  </div>
                  <p className="font-body text-[16px] font-medium leading-relaxed">
                    {errorMessage}
                  </p>
                </div>
              </section>
            </main>

            <footer className="flex flex-col items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleReset}
                className="w-full min-h-[68px] px-6 py-4 rounded-full bg-lime text-on-lime font-display text-[21px] font-extrabold inline-flex items-center justify-center gap-3 shadow-sun-glow transition-all duration-200 hover:bg-lime-vivid active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime cursor-pointer"
              >
                <span
                  className="material-symbols-outlined icon-filled text-[28px]"
                  aria-hidden="true"
                >
                  photo_camera
                </span>
                <span>Try Again</span>
              </button>
            </footer>
          </div>
        )}
      </div>
    </div>
  );
}
