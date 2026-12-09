import { X } from 'lucide-react';
import './button.css';

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="button button--secondary button--sm" aria-label="Close" onClick={onClick}>
      <X size={16} strokeWidth={2} />
    </button>
  );
}
