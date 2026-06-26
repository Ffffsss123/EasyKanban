import { Redirect } from 'expo-router';

import { useKompleteFlow } from '@/state/kompleteflow-provider';

export default function IndexScreen() {
  const { isAuthenticated, isBootstrapping } = useKompleteFlow();

  if (isBootstrapping) {
    return null;
  }

  return <Redirect href={isAuthenticated ? '/(tabs)/home' : '/login'} />;
}
