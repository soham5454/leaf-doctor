import { useEffect, useRef, useState } from 'react';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png'];

const CROP_OPTIONS = [
  'Apple',
  'Cherry',
  'Corn',
  'Grape',
  'Peach',
  'Pepper',
  'Potato',
  'Strawberry',
  'Tomato',
  'Other/not sure',
];

/**
 * Pure botanical poster illustration with zero text inside the graphic.
 */
function SunlitLeafIllustration() {
  return (
    <svg
      viewBox="0 0 400 300"
      className="w-full h-full block"
      role="img"
      aria-label="Illustration of a sunlit green crop leaf"
    >
      <defs>
        <linearGradient id="bgSky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#072414" />
          <stop offset="55%" stopColor="#0D3B22" />
          <stop offset="100%" stopColor="#14532D" />
        </linearGradient>
        <radialGradient id="sunHalo" cx="72%" cy="28%" r="48%">
          <stop offset="0%" stopColor="#BEF264" stopOpacity="0.95" />
          <stop offset="35%" stopColor="#A3E635" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#BEF264" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="leafMain" x1="0.1" y1="0.9" x2="0.9" y2="0.1">
          <stop offset="0%" stopColor="#166534" />
          <stop offset="52%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#BEF264" />
        </linearGradient>
        <linearGradient id="leafShadow" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#0A331C" />
          <stop offset="100%" stopColor="#15803D" />
        </linearGradient>
        <linearGradient id="leafBack" x1="0" y1="0.8" x2="1" y2="0.2">
          <stop offset="0%" stopColor="#14532D" />
          <stop offset="100%" stopColor="#4ADE80" stopOpacity="0.85" />
        </linearGradient>
      </defs>

      {/* Deep sunlit forest backdrop */}
      <rect width="400" height="300" fill="url(#bgSky)" />

      {/* Warm golden sun halo */}
      <circle cx="288" cy="84" r="145" fill="url(#sunHalo)" />
      <circle cx="288" cy="84" r="52" fill="#BEF264" opacity="0.92" />

      {/* Soft diagonal sunlit hills */}
      <path
        d="M0 245 Q110 205 220 245 T400 230 L400 300 L0 300 Z"
        fill="#072414"
        opacity="0.7"
      />
      <path
        d="M0 265 Q130 230 260 268 T400 250 L400 300 L0 300 Z"
        fill="#14532D"
        opacity="0.55"
      />

      {/* Secondary background leaf */}
      <path
        d="M155 245 C92 225 58 158 78 92 C142 108 192 156 176 238 Z"
        fill="url(#leafBack)"
        opacity="0.78"
      />
      <path
        d="M164 238 C142 182 114 134 86 104"
        fill="none"
        stroke="#072414"
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity="0.55"
      />

      {/* Main focal leaf */}
      <path
        d="M126 244 C118 142 186 68 308 56 C300 176 226 250 126 244 Z"
        fill="url(#leafMain)"
      />
      {/* Shaded lower half of main leaf for poster depth */}
      <path
        d="M126 244 C180 186 242 124 308 56 C300 176 226 250 126 244 Z"
        fill="url(#leafShadow)"
        opacity="0.45"
      />

      {/* Stem & central midrib */}
      <path
        d="M92 276 Q116 256 126 244 C182 184 242 122 294 69"
        fill="none"
        stroke="#072414"
        strokeWidth="6"
        strokeLinecap="round"
      />

      {/* Crisp botanical lateral veins */}
      <g
        fill="none"
        stroke="#ECFCCB"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.72"
      >
        <path d="M165 202 Q152 162 172 128" />
        <path d="M202 164 Q194 128 214 98" />
        <path d="M240 126 Q236 96 256 76" />
        <path d="M165 202 Q204 210 232 192" opacity="0.55" />
        <path d="M202 164 Q238 172 264 152" opacity="0.55" />
        <path d="M240 126 Q268 132 286 116" opacity="0.55" />
      </g>

      {/* Subtle sunlit dew droplets */}
      <circle cx="198" cy="116" r="6" fill="#FFFDF7" opacity="0.78" />
      <circle cx="196" cy="114" r="2" fill="#FFFFFF" />
      <circle cx="242" cy="166" r="4.5" fill="#BEF264" opacity="0.82" />
      <circle cx="154" cy="176" r="3.5" fill="#FFFDF7" opacity="0.65" />
    </svg>
  );
}

/**
 * Sunlit Harvest poster upload and preview screen supporting camera capture,
 * gallery selection, drag-and-drop, and JPG/PNG & 5 MB validation.
 */
export default function ImageUploader({ onDiagnose }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedCrop, setSelectedCrop] = useState('Other/not sure');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const validateAndSetFile = (file) => {
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setError('Please pick a JPG or PNG photo.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('That photo is over 5 MB. Please choose a smaller one.');
      return;
    }

    setError('');
    setSelectedFile(file);
  };

  const handleInputChange = (event) => {
    const file = event.target.files?.[0];
    validateAndSetFile(file);
    // Reset input value so re-selecting the same file still triggers onChange
    event.target.value = '';
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    validateAndSetFile(file);
  };

  const handleCameraClick = () => {
    cameraInputRef.current?.click();
  };

  const handleGalleryClick = () => {
    galleryInputRef.current?.click();
  };

  const handleFrameKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleGalleryClick();
    }
  };

  const handleClear = () => {
    setSelectedFile(null);
    setError('');
  };

  const handleDiagnoseClick = () => {
    if (selectedFile) {
      onDiagnose?.(selectedFile, selectedCrop);
    }
  };

  const cropSelector = (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor="crop-selector"
        className="text-[14px] font-bold text-ink px-1"
      >
        Which crop is this leaf from?
      </label>
      <div className="relative">
        <select
          id="crop-selector"
          value={selectedCrop}
          onChange={(e) => setSelectedCrop(e.target.value)}
          className="w-full appearance-none rounded-2xl bg-ivory-warm border-2 border-forest/20 px-4 py-3 pr-10 text-[16px] font-bold text-ink focus:border-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-lime cursor-pointer"
        >
          {CROP_OPTIONS.map((crop) => (
            <option key={crop} value={crop}>
              {crop}
            </option>
          ))}
        </select>
        <span
          className="material-symbols-outlined pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[22px] text-forest"
          aria-hidden="true"
        >
          expand_more
        </span>
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col justify-between gap-6">
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png"
        capture="environment"
        onChange={handleInputChange}
        className="hidden"
        aria-label="Take a leaf photo with camera"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png"
        onChange={handleInputChange}
        className="hidden"
        aria-label="Upload a leaf photo from gallery"
      />

      {!selectedFile ? (
        <>
          <main className="flex-1 flex flex-col justify-center gap-5">
            <section className="bg-ivory text-ink rounded-3xl p-5 shadow-poster-card flex flex-col gap-4">
              <div
                role="button"
                tabIndex={0}
                onClick={handleGalleryClick}
                onKeyDown={handleFrameKeyDown}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                aria-label="Choose or drop a leaf photo"
                className={`w-full aspect-[4/3] rounded-3xl overflow-hidden bg-forest-deep cursor-pointer transition-transform duration-200 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lime ${
                  isDragging ? 'ring-4 ring-lime scale-[0.99]' : ''
                }`}
              >
                <SunlitLeafIllustration />
              </div>

              <div className="flex flex-col gap-2 px-1">
                <h1 className="font-display text-[32px] leading-tight font-extrabold text-ink text-balance">
                  Healthy leaves, stronger harvest
                </h1>
                <p className="font-body text-[17px] leading-normal text-ink-warm text-pretty">
                  Snap one clear leaf photo in daylight to check disease and
                  safe treatment.
                </p>
              </div>

              {cropSelector}

              <div className="flex items-center gap-2.5 bg-ivory-warm rounded-2xl px-4 py-3">
                <span
                  className="material-symbols-outlined icon-filled text-[22px] text-forest shrink-0"
                  aria-hidden="true"
                >
                  tips_and_updates
                </span>
                <span className="text-[15px] font-bold text-ink">
                  Keep the leaf flat and out of heavy shadow
                </span>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-2xl bg-[#FEE2E2] border-2 border-[#DC2626] px-4 py-3 flex items-start gap-2.5 text-[#7F1D1D]"
                >
                  <span
                    className="material-symbols-outlined icon-filled text-[22px] text-[#DC2626] shrink-0"
                    aria-hidden="true"
                  >
                    error
                  </span>
                  <p className="text-[15px] font-bold leading-snug">{error}</p>
                </div>
              )}
            </section>
          </main>

          <footer className="flex flex-col items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleCameraClick}
              className="w-full min-h-[68px] px-6 py-4 rounded-full bg-lime text-on-lime font-display text-[21px] font-extrabold inline-flex items-center justify-center gap-3 shadow-sun-glow transition-all duration-200 hover:bg-lime-vivid active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime cursor-pointer"
            >
              <span
                className="material-symbols-outlined icon-filled text-[28px]"
                aria-hidden="true"
              >
                photo_camera
              </span>
              <span>Take Leaf Photo</span>
            </button>
            <button
              type="button"
              onClick={handleGalleryClick}
              className="py-2 px-4 text-[16px] font-bold text-lime underline underline-offset-4 hover:text-ivory transition-colors duration-200 cursor-pointer"
            >
              Upload from phone gallery
            </button>
          </footer>
        </>
      ) : (
        <>
          <main className="flex-1 flex flex-col justify-center gap-5">
            <section className="bg-ivory text-ink rounded-3xl p-5 shadow-poster-card flex flex-col gap-4">
              <div className="w-full aspect-[4/3] rounded-3xl overflow-hidden bg-forest-deep flex items-center justify-center">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={`Preview of ${selectedFile.name}`}
                    className="w-full h-full object-contain"
                  />
                )}
              </div>

              <div className="flex flex-col gap-2 px-1">
                <h1 className="font-display text-[30px] leading-tight font-extrabold text-ink text-balance">
                  Ready to check
                </h1>
                <p className="font-body text-[17px] leading-normal text-ink-warm text-pretty">
                  Make sure the leaf is clear and well lit before scanning.
                </p>
              </div>

              {cropSelector}

              <div className="flex items-center gap-2.5 bg-ivory-warm rounded-2xl px-4 py-3 min-w-0">
                <span
                  className="material-symbols-outlined icon-filled text-[22px] text-forest shrink-0"
                  aria-hidden="true"
                >
                  check_circle
                </span>
                <span className="text-[15px] font-bold text-ink truncate min-w-0">
                  {selectedFile.name}
                </span>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-2xl bg-[#FEE2E2] border-2 border-[#DC2626] px-4 py-3 flex items-start gap-2.5 text-[#7F1D1D]"
                >
                  <span
                    className="material-symbols-outlined icon-filled text-[22px] text-[#DC2626] shrink-0"
                    aria-hidden="true"
                  >
                    error
                  </span>
                  <p className="text-[15px] font-bold leading-snug">{error}</p>
                </div>
              )}
            </section>
          </main>

          <footer className="flex flex-col items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleDiagnoseClick}
              className="w-full min-h-[68px] px-6 py-4 rounded-full bg-lime text-on-lime font-display text-[21px] font-extrabold inline-flex items-center justify-center gap-3 shadow-sun-glow transition-all duration-200 hover:bg-lime-vivid active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime cursor-pointer"
            >
              <span
                className="material-symbols-outlined icon-filled text-[28px]"
                aria-hidden="true"
              >
                document_scanner
              </span>
              <span>Diagnose Leaf</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="py-2 px-4 text-[16px] font-bold text-lime underline underline-offset-4 hover:text-ivory transition-colors duration-200 cursor-pointer"
            >
              Choose a different photo
            </button>
          </footer>
        </>
      )}
    </div>
  );
}
