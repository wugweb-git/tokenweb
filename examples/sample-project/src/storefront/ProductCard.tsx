import { Button } from '../base/Button';
import './product-card.css';

export function ProductCard({ name, price, badge }: { name: string; price: string; badge?: string }) {
  return (
    <article className="product-card">
      {badge && <span className="product-card__badge">{badge}</span>}
      <h3>{name}</h3>
      <div className="product-card__price">{price}</div>
      <Button size="sm">Add to basket</Button>
    </article>
  );
}
