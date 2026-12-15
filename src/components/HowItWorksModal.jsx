import { APP_CONFIG } from "../config";

// "How it works" sheet: numbered steps, then common questions.
// All wording lives in APP_CONFIG.howItWorks so it can change in one place.
export default function HowItWorksModal({ open, onClose, onContact }) {
  if (!open) return null;
  const { steps = [], faq = [] } = APP_CONFIG.howItWorks ?? {};

  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center animate-fade-in">
      <button
        onClick={onClose}
        aria-label="Close"
        className="absolute inset-0 bg-black/60"
      />

      <div className="safe-bottom relative w-full animate-sheet-up">
        <div className="mx-auto max-h-[85dvh] max-w-md overflow-y-auto rounded-t-3xl bg-surface px-5 pb-6 pt-3 shadow-[var(--shadow-sheet)]">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />

          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-ink">How it works</h2>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-raised text-muted"
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          {steps.length > 0 && (
            <ol className="mb-5 space-y-3">
              {steps.map((step, i) => (
                <li
                  key={step.title}
                  className="flex gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-[var(--shadow-card)]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-green text-sm font-bold text-ground">
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">
                      {step.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-soft">
                      {step.text}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}

          {faq.length > 0 && (
            <>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-green">
                Questions
              </h3>
              <div className="mb-5 space-y-2">
                {faq.map((item) => (
                  <details
                    key={item.q}
                    className="group rounded-xl bg-raised px-3.5 py-3"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink">
                      {item.q}
                      <span className="text-muted transition group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <p className="mt-2 text-sm text-soft">{item.a}</p>
                  </details>
                ))}
              </div>
            </>
          )}

          <button
            onClick={() => {
              onClose();
              onContact?.();
            }}
            className="w-full rounded-2xl border border-line py-3 text-sm font-semibold text-ink transition active:scale-[0.98]"
          >
            Still have a question? Contact us
          </button>
        </div>
      </div>
    </div>
  );
}
