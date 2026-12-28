import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/brand/Logo';

const NotFound = () => (
  <main className="flex min-h-svh flex-col px-5 py-5 sm:px-10">
    <Logo />
    <div className="my-auto max-w-xl pb-24">
      <h1 className="text-5xl font-bold tracking-tight md:text-6xl">
        Were you looking for <mark className="question-mark">something else?</mark>
      </h1>
      <p className="mb-8 mt-5 text-lg text-muted-foreground">There is no page at this address.</p>
      <Button asChild className="h-12 rounded-xl px-6 text-base">
        <Link to="/">Go to the start page</Link>
      </Button>
    </div>
  </main>
);

export default NotFound;
