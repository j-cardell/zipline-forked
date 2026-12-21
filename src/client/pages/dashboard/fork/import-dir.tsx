import ImportDirPage from '@/components/fork/ImportDirPage';
import { useTitle } from '@/lib/client/hooks/useTitle';

export function Component() {
  useTitle('Import Directory');

  return <ImportDirPage />;
}

Component.displayName = 'Dashboard/Upload/ImportDir';
