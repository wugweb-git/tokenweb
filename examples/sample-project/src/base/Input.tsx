import './input.css';

type InputProps = { label: string; invalid?: boolean } & React.InputHTMLAttributes<HTMLInputElement>;

export function Input({ label, invalid, ...rest }: InputProps) {
  return (
    <label>
      <span>{label}</span>
      <input className="input" aria-invalid={invalid} {...rest} />
    </label>
  );
}
