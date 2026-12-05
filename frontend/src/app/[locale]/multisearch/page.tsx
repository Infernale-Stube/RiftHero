import { Suspense } from 'react';
import MultiSearchView from '@/components/MultiSearchView';

export const revalidate = 60;

export default function MultiSearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1600px] px-4 py-12 text-center text-zinc-400">
          Loading Multi-Search...
        </div>
      }
    >
      <MultiSearchView />
    </Suspense>
  );
}
