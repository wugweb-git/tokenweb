export const Route = createFileRoute("/home")({ component: Page });
function Page() { return <main className="bg-background text-foreground p-4">home</main>; }
