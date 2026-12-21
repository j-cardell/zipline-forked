import SharesPage from '@/components/fork/SharesPage';
import { useTitle } from '@/lib/client/hooks/useTitle';

export function Component() {
  useTitle('Shares');

  return <SharesPage />;
}

Component.displayName = 'Dashboard/Shares';
