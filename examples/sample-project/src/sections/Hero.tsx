import { Button } from '../base/Button';
import './hero.css';

export function Hero() {
  return (
    <section className="hero">
      <h1>Plants delivered weekly</h1>
      <p>Pick a plan, skip any week.</p>
      <Button>See plans</Button>
    </section>
  );
}
