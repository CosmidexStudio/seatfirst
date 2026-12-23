import type { Metadata } from 'next';
import { ImportPage } from '../../import/ImportPage';

export const metadata: Metadata = {
  title: 'Import a hall',
  description: 'Turn a cinema’s CAD floor plan or seat list into a 3D hall, fix anything on the plan, and walk through it.',
};

/** `?hall=` opens a hall saved in this browser, `?sample=dxf` the sample drawing, `?practice=1` the practice run. */
export default async function Page({ searchParams }: PageProps<'/import'>) {
  const { hall, sample, practice } = await searchParams;
  const hallId = typeof hall === 'string' ? hall : undefined;
  const demo = hallId ? undefined : practice ? 'practice' : sample ? 'sample' : undefined;
  return <ImportPage key={hallId ?? demo ?? ''} hallId={hallId} demo={demo} />;
}
