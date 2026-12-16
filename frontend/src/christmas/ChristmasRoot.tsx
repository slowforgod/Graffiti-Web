import { lazy, Suspense } from 'react';
import { CHRISTMAS_ADMIN_PATH } from './rootRedirect';
import TreeScreen from './TreeScreen';
import './christmas.css';

// The wish admin screen is only for admins, so it loads on its own.
const WishAdminScreen = lazy(() => import('./admin/WishAdminScreen'));

interface Props {
  path: string;
}

// The entry of everything under /christmas (W-02): the tree, or the wish admin screen at /christmas/admin.
export default function ChristmasRoot({ path }: Props) {
  if (path === CHRISTMAS_ADMIN_PATH || path === `${CHRISTMAS_ADMIN_PATH}/`) {
    return (
      <Suspense fallback={null}>
        <WishAdminScreen />
      </Suspense>
    );
  }
  return <TreeScreen />;
}
