import './button.css';

type ButtonProps = {
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md';
  disabled?: boolean;
  children: React.ReactNode;
  onClick?: () => void;
};

export function Button({ variant = 'primary', size = 'md', disabled, children, onClick }: ButtonProps) {
  return (
    <button className={`button button--${variant} button--${size}`} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
