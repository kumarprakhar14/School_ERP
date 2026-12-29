import { Check, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Button from '../ui/Button';

/**
 * Numbered first-use onboarding checklist card.
 *
 * Shared by AdminDashboard ("Campus Setup Checklist") and AccountsDashboard
 * ("Fees Setup Checklist") so every brand-new tenant gets the same guided start.
 *
 * @param {React.Component} icon - Lucide icon for the header tile.
 * @param {String} title - Card heading.
 * @param {String} subtitle - Muted one-liner under the heading.
 * @param {Array} steps - [{ title, desc, actionLabel?, path?, onClick?, completed? }]
 *   - `completed` steps render struck through with a check tile and a secondary button.
 *   - `path` routes navigate; `path` starting with '#' calls `onAnchorStep(id)`.
 *   - Steps with no `actionLabel`/`path`/`onClick` render as informational (no button).
 * @param {Function} onAnchorStep - Called with the id (without '#') for in-page anchor steps.
 */
export default function OnboardingChecklist({ icon: Icon, title, subtitle, steps = [], onAnchorStep }) {
  const navigate = useNavigate();

  const handleStepAction = (step) => {
    if (step.onClick) {
      step.onClick();
      return;
    }
    if (!step.path) return;
    if (step.path.startsWith('#')) {
      onAnchorStep?.(step.path.substring(1));
      return;
    }
    navigate(step.path);
  };

  return (
    <div className="bg-surface border border-hairline rounded-2xl p-6">
      <div className="flex items-center gap-3 mb-5 border-b border-hairline pb-4">
        {Icon && (
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5" />
          </div>
        )}
        <div>
          <h2 className="font-heading text-lg font-bold text-ink">{title}</h2>
          {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
        </div>
      </div>

      <div className="space-y-3">
        {steps.map((step, idx) => {
          const canAct = Boolean(step.actionLabel && (step.path || step.onClick));
          return (
            <div key={idx} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 bg-surface-subtle rounded-xl border border-hairline gap-4">
              <div className="flex items-start gap-3">
                <div className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${step.completed ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-surface border-hairline text-ink-muted'}`}>
                  {step.completed ? <Check className="w-3.5 h-3.5" /> : <span className="text-xs font-bold tabular-nums">{idx + 1}</span>}
                </div>
                <div>
                  <h3 className={`text-sm font-semibold ${step.completed ? 'text-ink-muted line-through' : 'text-ink'}`}>{step.title}</h3>
                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{step.desc}</p>
                </div>
              </div>
              {canAct && (
                <Button
                  size="sm"
                  variant={step.completed ? 'secondary' : 'primary'}
                  onClick={() => handleStepAction(step)}
                >
                  {step.actionLabel} <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}