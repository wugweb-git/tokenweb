export const Route = createFileRoute("/about")({ component: Page });
function Page() { return <main className="bg-background text-foreground p-4">about</main>; }
