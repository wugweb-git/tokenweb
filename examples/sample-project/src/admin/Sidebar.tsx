import './sidebar.css';

export function Sidebar({ current }: { current: string }) {
  const items = ['Orders', 'Products', 'Customers'];
  return (
    <nav className="admin-sidebar" aria-label="Admin">
      {items.map((item) => (
        <a key={item} href={`/admin/${item.toLowerCase()}`} aria-current={item === current ? 'page' : undefined}>
          {item}
        </a>
      ))}
    </nav>
  );
}
