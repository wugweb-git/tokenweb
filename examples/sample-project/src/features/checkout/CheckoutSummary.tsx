import { Button } from '../../base/Button';
import './checkout.css';

export function CheckoutSummary({ total, saved }: { total: string; saved?: string }) {
  return (
    <aside className="checkout-summary">
      <div className="checkout-summary__total">Total {total}</div>
      {saved && <div className="checkout-summary__saved">You save {saved}</div>}
      <Button>Pay now</Button>
    </aside>
  );
}
